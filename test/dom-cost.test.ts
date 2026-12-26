// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UaView, defineUaView } from '@unified-analytics/dom';
import { catalog, moreSamples, runQuery, samples } from '@unified-analytics/fixtures';
import { registerLinkPainter } from '@unified-analytics/flow/dom';
import { registerGeoPainters } from '@unified-analytics/geo/dom';
import { registerPartitionPainter } from '@unified-analytics/partition/dom';
import { buildScene, customMarks, expand, registerMark, resolve, type Spec, type TextNode } from '@unified-analytics/core';
import { text } from '../packages/dom/src/dom.ts';
import { Keys, crossMarks, rowsAt } from '../packages/dom/src/keys.ts';
import { resample } from '../packages/dom/src/motion.ts';

// What a view does once and what it leaves alone, which is what one of thousands of rows or points costs. Nothing here
// is timed: each test counts what is built, written or put in the document, or holds a short way to what the long way
// round would say. This document lays nothing out, so a test that needs sizes hands them out.
defineUaView(); registerGeoPainters(); registerLinkPainter(); registerPartitionPainter();

/** A view of these inputs, once it is drawn. */
function drawn(inputs: { spec: unknown; result: unknown; catalog: unknown }): Promise<UaView> {
  const view = document.body.appendChild(new UaView());
  return new Promise((done, fail) => {
    view.addEventListener('ua-drawn', () => done(view), { once: true });
    view.addEventListener('ua-refused', (e) => fail(new Error((e as CustomEvent).detail.message)), { once: true });
    Object.assign(view, inputs);
  });
}
const all = { ...samples, ...moreSamples };

describe('a view as it is drawn', () => {
  it('has given each point its role by the time it is first measured: a stylesheet reads it, and a point given it later is styled again', async () => {
    const without: number[] = [];
    const read = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { without.push((this.getRootNode() as ShadowRoot).querySelectorAll('[data-hits] > :not([role])').length); return new DOMRect(0, 0, 800, 300); });
    try {
      for (const { spec } of [samples.trend!, samples.pages!]) {
        const view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog });
        expect(view.shadowRoot!.querySelectorAll('[data-hits] > *').length).toBeGreaterThan(5);
        expect(new Set(without)).toEqual(new Set([0]));
        view.remove(); without.length = 0;
      }
    } finally { read.mockRestore(); }
  });

  it('builds its scene once each time it draws', async () => {
    let built = 0;
    const spec = moreSamples.treemap!.spec, mark = customMarks().get('partition')!, hold = { spec, result: runQuery(spec.query, 'typical'), catalog };
    registerMark('partition', { ...mark, scene: (view) => (built++, mark.scene(view)) });
    try {
      const view = await drawn(hold), again = new Promise((r) => view.addEventListener('ua-drawn', r, { once: true }));
      expect(built).toBe(1);
      view.result = { ...hold.result };
      await again;
      expect(built).toBe(2);
      view.remove();
    } finally { registerMark('partition', mark); }
  });

  /** A list of two columns of figures, under headers shorter than any of them: a column's room is then its figures' own. */
  const columns = () => {
    const spec: Spec = { spec: 'view/0', title: 'Pages', query: { metrics: ['pageviews', 'visitors'], by: ['page'], range: '28d' },
      layers: [{ mark: 'bar', encode: { y: 'page', x: 'pageviews' } }, { mark: 'text', encode: { y: 'page', text: 'page' } }, { mark: 'text', encode: { y: 'page', text: 'pageviews' }, align: 'end' }, { mark: 'text', encode: { y: 'page', text: 'visitors' }, align: 'end' }] };
    const result = runQuery(spec.query, 'typical'), fewer = { ...result, rows: result.rows.map((r) => ({ ...r, pageviews: Math.ceil(Number(r.pageviews) / 1000), visitors: Math.ceil(Number(r.visitors) / 1000) })) };
    return { spec, result, fewer, catalog: { ...catalog, metrics: { ...catalog.metrics, pageviews: { ...catalog.metrics.pageviews!, label: 'P' }, visitors: { ...catalog.metrics.visitors!, label: 'V' } } } };
  };
  const cells = (of: UaView, which = '.uav-row > span') => [...of.shadowRoot!.querySelectorAll<HTMLElement>(which)];
  const hand = async (view: UaView, result: UaView['result']) => { const again = new Promise((r) => view.addEventListener('ua-drawn', r, { once: true })); view.result = result; await again; };

  it('leaves a name that says what it said, and writes a new figure in the text it has', async () => {
    const { spec, result, fewer, catalog: short } = columns(), view = await drawn({ spec, result, catalog: short }), fresh = await drawn({ spec, result: fewer, catalog: short });
    const texts = cells(view).map((el) => el.firstChild), seen: MutationRecord[] = [], watch = new MutationObserver((r) => seen.push(...r));
    watch.observe(view.shadowRoot!.querySelector('.uav-rows')!, { subtree: true, childList: true, characterData: true });
    await hand(view, { ...result });
    expect([...seen, ...watch.takeRecords()]).toEqual([]);                 // the same figures: nothing is written
    await hand(view, fewer);
    expect(cells(view).every((el, i) => el.firstChild === texts[i])).toBe(true);
    expect(cells(view).map((el) => el.outerHTML)).toEqual(cells(fresh).map((el) => el.outerHTML));
    watch.disconnect(); view.remove(); fresh.remove();
    // What is no one text is replaced by one, whatever it held: an arrow in its box, both forms, nothing.
    const el = document.createElement('span'), says = (words: string, more = {}) => { text(el, { kind: 'text', part: 'number', key: 'k', paint: 'ink', font: 'value', anchor: 'start', text: words, ...more } as TextNode); return el.innerHTML; };
    for (const [before, more] of [['▲ 5%', {}], ['5 percent', { short: '5%' }], ['', {}]] as const) { says(before, more); expect(says('5%')).toBe('5%'); }
    expect(says('')).toBe('');
  });
  it('reads a list\'s faces outside its rows, and says each column\'s room once where new figures leave it as it was', async () => {
    // Nothing is laid out here, so the measured pass is handed what it reads: a view 800 px wide, in no box, and a text 7 px a character.
    const read = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { const room = this.className === 'uav-room', width = room ? 800 : 7 * (this.textContent ?? '').length, height = room ? 0 : 12; return { x: 0, y: 0, left: 0, top: 0, right: width, bottom: height, width, height, toJSON: () => ({}) }; });
    const { spec, result, fewer, catalog: short } = columns(), view = await drawn({ spec, result, catalog: short }), fresh = await drawn({ spec, result: fewer, catalog: short });
    const rooms = (of: UaView) => cells(of, '.uav-columns, .uav-body [data-rank]').map((el) => el.style.getPropertyValue('--uav-need')), first = rooms(view);
    expect(first.length).toBe(2 + result.rows.length);                     // the headers', the second one's and the second figure's of each row
    expect(first.every((n) => n.endsWith('px)'))).toBe(true);              // as the pass read them, and not as core reckons them
    const body = view.shadowRoot!.querySelector('.uav-body')!, seen: MutationRecord[] = [], watch = new MutationObserver((r) => seen.push(...r)), written = () => [...seen.splice(0), ...watch.takeRecords()];
    watch.observe(body, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'], attributeOldValue: true });
    // The same figures. What joins or leaves the grid the rows are in has every row laid out again, and so has a room
    // that is said one way as the list paints and another once it is measured.
    await hand(view, { ...result });
    for (const r of written()) if (r.target === body) expect(r.type).toBe('attributes'); else if (r.type === 'attributes') expect(r.oldValue).toBe((r.target as Element).getAttribute('style'));
    expect(rooms(view)).toEqual(first);
    // Shorter ones: each column has the room that a list drawn new gives it.
    await hand(view, fewer);
    expect(rooms(view)).toEqual(rooms(fresh)); expect(rooms(view)).not.toEqual(first);
    watch.disconnect(); read.mockRestore(); view.remove(); fresh.remove();
  });
});

describe('a row held after another', () => {
  // A point with no box is no option (keys.ts), so everything has one.
  const box = { left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10, x: 0, y: 0 } as DOMRect;
  beforeEach(() => { vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(box); vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([box] as unknown as DOMRectList); });
  afterEach(() => { vi.restoreAllMocks(); });

  // From one row to another only what is drawn from the two is written (Keys.#show). So a view that knows what it held is
  // put through the same steps as one that is made to forget it before each, as a measured pass does (name()), and goes
  // over every atom: they are the same after each, in every state, every name, the crosshair and the readout.
  const says = (view: UaView) => ['.uav-body', '.uav-readout'].flatMap((part) => view.shadowRoot!.querySelector(part)!.outerHTML.replace(/uav-clip-\d+/g, 'uav-clip').split(/(?<=>)(?=<)/));   // a clip's name is its own on the page (chrome/pattern.ts)
  const make = async (name: string) => {
    const painted = vi.spyOn(Keys.prototype, 'paint'), spec = all[name]!.spec as Spec, view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog }), keys = painted.mock.contexts.at(-1) as Keys | undefined;
    painted.mockRestore();
    return { view, keys: keys!, body: view.shadowRoot!.querySelector<HTMLElement>('.uav-body')! };
  };
  const over = (el: Element | null | undefined) => el?.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
  const press = (body: HTMLElement, key: string) => body.querySelector('[data-hits]')?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

  it.each(Object.keys(all))('is held in "%s" as it would be by going over every atom, by the pointer and by the keys', async (name) => {
    const still = vi.spyOn(Math, 'random').mockReturnValue(0.5);           // a trend's arrow waits a while of its own (dom.ts)
    const knows = await make(name), forgets = await make(name), atoms = (body: HTMLElement) => [...body.querySelectorAll('[data-row]')], n = atoms(knows.body).length;
    const both = (step: (body: HTMLElement) => void) => { forgets.keys.name(); step(knows.body); step(forgets.body); const as = says(forgets.view); expect(says(knows.view).filter((el, i) => el !== as[i])).toEqual([]); };
    both(() => {});
    for (const at of [0, 1, 1, n >> 1, n - 1, 2]) both((body) => over(atoms(body)[at]));
    both((body) => body.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' })));
    // Along the points, then a series chosen at one and carried to the next, and back to the whole point.
    for (const key of ['ArrowRight', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowUp', 'Escape']) both((body) => press(body, key));
    // A series' key held takes the place of a point, and a point takes its place again.
    for (const at of [1, 0]) both((body) => { over(atoms(body)[at]); over(body.querySelector('.uav-legend [data-series], .uav-labels [data-series]')); });
    both((body) => over(atoms(body)[1]));
    still.mockRestore(); knows.view.remove(); forgets.view.remove();
  });

  it('is left alone as the pointer crosses what is drawn in it, until its readout goes or it moves', async () => {
    const { view, body } = await make('stacked'), root = view.shadowRoot!, tip = root.querySelector<HTMLElement>('.uav-readout')!, row = body.querySelectorAll<HTMLElement>('[data-hits] > [data-row]')[1]!;
    const bar = [...body.querySelectorAll('.uav-bars > [data-row]')].find((el) => el.getAttribute('data-row') === row.getAttribute('data-row'))!;
    let written = 0;
    const seen = new MutationObserver((list) => { written += list.length; }), count = async (act: () => void) => { seen.takeRecords(); written = 0; act(); written += seen.takeRecords().length; await Promise.resolve(); return written; };
    seen.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
    expect(await count(() => over(row))).toBeGreaterThan(0);
    expect(tip.hidden).toBe(false);
    expect(await count(() => { over(row); over(bar); })).toBe(0);
    // A scroll takes the readout away, and the pointer brings it back.
    tip.hidden = true;
    expect(await count(() => over(row))).toBeGreaterThan(0);
    expect(tip.hidden).toBe(false);
    // The view moved under a pointer that stayed: the readout is placed over the row again.
    const was = tip.style.top;
    row.getBoundingClientRect = () => ({ ...box, top: 500, bottom: 510 }) as DOMRect;
    expect(await count(() => over(row))).toBeGreaterThan(0);
    expect(tip.style.top).not.toBe(was);
    view.remove();
  });

  it('says the same of one row asked for alone, which is how the pointer asks, in every sample', () => {
    let said = 0;
    for (const { spec } of [...Object.values(samples), ...Object.values(moreSamples)]) {
      const q = expand(spec).query, result = runQuery(q), plan = resolve(spec, result, catalog), scene = buildScene(plan, q, result, catalog), { rows, split } = rowsAt(scene, q, result);
      const all = crossMarks(scene, plan.layers, rows, catalog, split);
      for (const row of scene.rows ?? []) { const own = crossMarks(scene, plan.layers, rows, catalog, split, undefined, row); expect([...own]).toEqual(all.has(row) ? [[row, all.get(row)]] : []); said += own.size; }
    }
    expect(said).toBeGreaterThan(100);
  });
});

describe('a line that takes its new shape', () => {
  it('reads the old shape where a search from its start would, asked in any order and with two points at one x', () => {
    // The first point at an x or past it, said plainly. The points are drawn from a few places, so that many share one.
    const plain = (from: { x: number; y: number }[], x: number) => {
      const i = from.findIndex((p) => p.x >= x), a = from[i - 1], b = from[i] ?? from[from.length - 1]!;
      return !a || b.x <= x ? b.y : a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x);
    };
    let seed = 7;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647, points = (n: number) => Array.from({ length: n }, () => ({ x: Math.round(next() * 40) / 40, y: next() }));
    for (let n = 1; n <= 60; n++) {
      const from = points(n).sort((a, b) => a.x - b.x), to = [{ x: 0, y: 0 }, ...points(30), { x: 1, y: 0 }];
      expect(resample(from, to).map((p) => p.y)).toEqual(to.map((p) => plain(from, p.x)));
    }
  });
});
