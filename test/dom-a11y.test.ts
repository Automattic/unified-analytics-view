// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { UaView, defineUaView } from '@unified-analytics/dom';
import { catalog, moreSamples, runQuery, samples } from '@unified-analytics/fixtures';
import { registerPartitionPainter } from '@unified-analytics/partition/dom';
import type { Spec, Where } from '@unified-analytics/core';
import { DOTS_CSS } from '../packages/dom/src/dots.ts';

// What a view owes a reader who does not see it or does not point at it, where a document with no layout can hold it
// (docs/accessibility-audit.md). This document lays nothing out, so everything in it is given a box: a point with no
// box is no option (keys.ts), and a view would have none.
defineUaView(); registerPartitionPainter();
const box = { left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10, x: 0, y: 0 };
Object.defineProperty(Element.prototype, 'getBoundingClientRect', { configurable: true, value: () => box });
Object.defineProperty(Element.prototype, 'getClientRects', { configurable: true, value: () => [box] });

function drawn(inputs: { spec?: unknown; result?: unknown; catalog?: unknown; rules?: unknown }): Promise<UaView> {
  const view = document.body.appendChild(new UaView());
  return new Promise((done, fail) => {
    const late = setTimeout(() => fail(new Error('the view said nothing in two seconds: state ' + view.getAttribute('state'))), 2000);
    for (const said of ['ua-drawn', 'ua-refused']) view.addEventListener(said, (e) => { if (e.target === view) { clearTimeout(late); done(view); } }, { once: true });
    Object.assign(view, inputs);
  });
}
const again = (view: UaView) => new Promise((r) => view.addEventListener('ua-drawn', r, { once: true }));
const all = { ...samples, ...moreSamples };

describe('what is selected, said', () => {
  it('says the series selected at a point in the point\'s name, where they are not all of them', async () => {
    const spec = all.stacked!.spec as Spec, result = runQuery(spec.query, 'typical'), view = await drawn({ spec, result, catalog });
    const day = result.rows[0]!['date.day'] as string, options = () => [...view.shadowRoot!.querySelectorAll('[data-hits] > [role="option"]')];   // the points, and not the legend's entries, which are options of their own (Decided 88)
    const said = (where: Where | null) => { view.selected = where; return options().map((o) => [o.getAttribute('aria-label')!, o.getAttribute('aria-selected')]); };
    expect(options().length).toBeGreaterThan(1);
    const plain = said(null);
    for (const [name, on] of plain) { expect(name).not.toContain('selected'); expect(on).toBe('false'); }
    // One series at one point: the point is not selected, and says which of its series is.
    const one = said({ 'date.day': day, device: 'Desktop' });
    expect(one[0]).toEqual([plain[0]![0] + '; selected: Desktop', 'false']);
    expect(one.slice(1)).toEqual(plain.slice(1));
    // A whole series: every point says it.
    for (const [name, on] of said({ device: ['Desktop', 'Tablet'] })) { expect(name).toMatch(/; selected: Desktop, Tablet$/); expect(on).toBe('false'); }
    // While a series is chosen in a point the name is that series' own, and says whether that one is selected.
    const holder = view.shadowRoot!.querySelector<HTMLElement>('[data-hits]')!, press = (key: string) => holder.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    press('ArrowRight'); press('ArrowUp');
    expect(options()[0]!.getAttribute('aria-label')).toBe('Sep 8, Desktop: Visitors 217; selected: Desktop');
    press('ArrowUp');
    expect(options()[0]!.getAttribute('aria-label')).toBe('Sep 8, Mobile: Visitors 173');
    press('Escape');
    expect(options()[0]!.getAttribute('aria-label')).toBe(plain[0]![0] + '; selected: Desktop, Tablet');
    // A whole point is selected as an option is, and its name says nothing more.
    expect(said({ 'date.day': day })[0]).toEqual([plain[0]![0], 'true']);
    expect(said(null)).toEqual(plain);
    // Only an option is named: what is not on show is its holder's picture.
    for (const el of holder.querySelectorAll('[role="presentation"]')) expect(el.hasAttribute('aria-label')).toBe(false);
    view.remove();
  });
});

describe('a view whose host keeps no selection', () => {
  it('says of nothing whether it is selected, and proposes nothing when a point or a row is activated', async () => {
    for (const name of ['trend', 'pages']) {
      const spec = all[name]!.spec as Spec, view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog, rules: { select: false } }), root = view.shadowRoot!;
      let said = 0;
      view.addEventListener('ua-select', () => said++);
      const options = [...root.querySelectorAll('.uav-body [role="option"]')];
      expect(options.length).toBeGreaterThan(2);
      expect(options.filter((o) => o.hasAttribute('aria-selected'))).toEqual([]);
      const holder = root.querySelector<HTMLElement>('.uav-body [tabindex="0"]')!, press = (key: string) => holder.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      press('ArrowDown'); press('ArrowRight'); press('Enter'); press(' ');
      expect(holder.querySelector('[data-focus]')).not.toBeNull();       // the keys still step, and focus is drawn
      expect(said).toBe(0);
      // And a filter a host sets all the same marks nothing, since nothing would say it to assistive technology.
      const dim = spec.query.by![0]!, value = options[1]!.getAttribute('data-row')!;
      view.selected = { [dim]: value };
      expect(root.querySelectorAll('[data-selected]').length).toBe(0);
      view.remove();
    }
  });
});

describe('a row of a list whose name is cut short', () => {
  /** The list of a sample, with what shows over it. Nothing is laid out here, so a cell is cut by saying so, as the measured pass does. */
  const list = async (name: string) => {
    const spec = all[name]!.spec as Spec, view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog }), root = view.shadowRoot!, body = root.querySelector<HTMLElement>('.uav-body')!;
    const cells = (i: number) => [...root.querySelectorAll('.uav-row')[i]!.querySelectorAll<HTMLElement>('span')], tip = root.querySelector<HTMLElement>('.uav-readout')!;
    const over = (el: HTMLElement, pointerType: string) => el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, composed: true, pointerType }));
    /** What a browser sends for a finger put down on the glass and lifted, in its order. */
    const tap = (el: HTMLElement) => {
      over(el, 'touch');
      for (const type of ['pointerdown', 'pointerup', 'pointerout']) el.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true, pointerType: 'touch' }));
      body.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'touch' }));
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    };
    return { view, root, cells, tap, over, tip, says: () => (tip.hidden ? null : tip.textContent), chip: () => root.querySelector('.uav-whole')?.textContent ?? null };
  };
  const name = '/blog/analytics-without-cookies', said = name + ': Page views 455';

  it('has a readout that says it whole, which a touch\'s first press shows and the next leaves up as it activates the row', async () => {
    const { view, cells, tap, says, chip } = await list('pages'), sent: unknown[] = [];
    view.addEventListener('ua-activate', (e) => sent.push((e as CustomEvent).detail.row.page));
    expect(cells(6)[0]!.textContent).toBe(name);
    tap(cells(6)[0]!);
    expect(says()).toBeNull();                                             // whole, the row is its own readout
    cells(6)[0]!.dataset.label = 'cut';
    tap(cells(1)[0]!); expect(says()).toBeNull();
    tap(cells(6)[0]!);
    expect([says(), chip(), sent]).toEqual([said, null, []]);
    tap(cells(6)[0]!);
    expect([says(), chip(), sent]).toEqual([said, null, [name]]);
    view.remove();
  });
  it('shows it as the keyboard comes to the row, and under a mouse in place of the name\'s own chip', async () => {
    const { view, root, cells, over, says, chip } = await list('pages'), holder = root.querySelector<HTMLElement>('[data-hits]')!;
    cells(6)[0]!.dataset.label = 'cut';
    const down = () => holder.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    const seen = Array.from({ length: 8 }, () => { down(); return says(); });
    expect(seen).toEqual([null, null, null, null, null, null, said, null]);
    over(cells(6)[0]!, 'mouse');
    expect([says(), chip()]).toEqual([said, null]);
    over(cells(7)[0]!, 'mouse');
    expect([says(), chip()]).toEqual([null, null]);
    view.remove();
  });
  it('comes at once, where the readout of a row whose name is whole waits', async () => {
    const { view, cells, over, says, tip } = await list('league');
    over(cells(2)[0]!, 'mouse');
    expect(says()).toMatch(/^\/blog\/launch-notes: Page views 2,105, previous period 640/);   // more than the row says, its name whole
    expect(tip.hasAttribute('data-cut')).toBe(false);
    cells(3)[1]!.dataset.label = 'cut';
    over(cells(3)[0]!, 'mouse');
    expect(tip.hasAttribute('data-cut')).toBe(true);
    over(cells(2)[0]!, 'mouse');
    expect(tip.hasAttribute('data-cut')).toBe(false);
    view.remove();
  });
  it('and so has a row with a column given up for room, which is in the page and not to be read', async () => {
    const { view, cells, over, says, tip } = await list('conversions');
    over(cells(3)[0]!, 'mouse');
    expect(says()).toBeNull();
    const last = cells(3).at(-1)!;
    last.dataset.label = 'cut';
    over(cells(2)[0]!, 'mouse'); over(cells(3)[0]!, 'mouse');
    expect(says()).toContain(last.textContent);
    expect(tip.hasAttribute('data-cut')).toBe(false);                      // it says its name and its first value, so this one waits
    view.remove();
  });
  it('has it as soon as the view\'s room cuts the name of a row that is held, and none once the name is whole again', async () => {
    // What tells a view that its room has changed, and a room to change.
    const Observer = globalThis.ResizeObserver;
    let told = () => {};
    globalThis.ResizeObserver = class { constructor(f: () => void) { told = f; } observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
    try {
      const { view, root, cells, says } = await list('pages'), room = root.querySelector('.uav-room')!, holder = root.querySelector<HTMLElement>('[data-hits]')!;
      const resize = (width: number) => { Object.defineProperty(room, 'getBoundingClientRect', { configurable: true, value: () => ({ ...box, width, right: width }) }); told(); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); };
      for (let i = 0; i < 7; i++) holder.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
      expect(says()).toBeNull();
      cells(6)[0]!.dataset.label = 'cut';
      await resize(170);
      expect(says()).toBe(said);
      delete cells(6)[0]!.dataset.label;
      await resize(346);
      expect(says()).toBeNull();
      view.remove();
    } finally { globalThis.ResizeObserver = Observer; }
  });
});

describe('the table', () => {
  it('is a tab stop while it is wider or taller than its box, so the keys can scroll it, and no longer', async () => {
    const spec = all.heatmap!.spec as Spec, view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog }), fig = view.shadowRoot!.querySelector<HTMLElement>('.uav')!;
    let wide = 500;
    Object.defineProperty(fig, 'scrollWidth', { configurable: true, get: () => wide });
    Object.defineProperty(fig, 'clientWidth', { configurable: true, get: () => 300 });
    expect(fig.hasAttribute('tabindex')).toBe(false);                       // the marks are showing, and scroll nothing
    let said = again(view); view.toggleAttribute('table', true); await said;
    expect(fig.getAttribute('tabindex')).toBe('0');
    wide = 300; said = again(view); view.result = runQuery(spec.query, 'typical'); await said;
    expect(fig.hasAttribute('tabindex')).toBe(false);
    wide = 500; said = again(view); view.toggleAttribute('table', false); await said;
    expect(fig.hasAttribute('tabindex')).toBe(false);
    view.remove();
  });
  it('keeps the stop while the keyboard is on it, though the table no longer scrolls, and gives it up when focus leaves', async () => {
    const spec = all.heatmap!.spec as Spec, view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog }), fig = view.shadowRoot!.querySelector<HTMLElement>('.uav')!;
    let wide = 500;
    Object.defineProperty(fig, 'scrollWidth', { configurable: true, get: () => wide });
    Object.defineProperty(fig, 'clientWidth', { configurable: true, get: () => 300 });
    let said = again(view); view.toggleAttribute('table', true); await said;
    fig.focus();
    expect(view.shadowRoot!.activeElement).toBe(fig);
    wide = 300; said = again(view); view.result = runQuery(spec.query, 'typical'); await said;
    expect(fig.getAttribute('tabindex')).toBe('0');
    expect(view.shadowRoot!.activeElement).toBe(fig);
    fig.blur(); await new Promise((r) => setTimeout(r));
    expect(fig.hasAttribute('tabindex')).toBe(false);
    view.remove();
  });
  it('is a tab stop as soon as it is drawn, in a view that was its sentence alone until its table was asked for', async () => {
    const spec = all.heatmap!.spec as Spec, view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog }), fig = view.shadowRoot!.querySelector<HTMLElement>('.uav')!;
    // Under the prose the table has no box, and so nothing to scroll: it has one once the pass has taken the prose off.
    Object.defineProperty(fig, 'scrollWidth', { configurable: true, get: () => (fig.getAttribute('data-fit') === 'prose' ? 300 : 500) });
    Object.defineProperty(fig, 'clientWidth', { configurable: true, get: () => 300 });
    fig.setAttribute('data-fit', 'prose');
    const said = again(view); view.toggleAttribute('table', true); await said;
    expect(fig.getAttribute('tabindex')).toBe('0');
    view.remove();
  });
});

describe('a treemap\'s table', () => {
  it('has no heading with nothing in it: a treemap\'s foot is blank under its second dimension', async () => {
    const spec = all.treemap!.spec as Spec, view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog });
    const said = again(view); view.toggleAttribute('table', true); await said;
    const heads = [...view.shadowRoot!.querySelectorAll('.uav-table th')];
    expect(heads.length).toBeGreaterThan(3);
    expect(heads.filter((h) => !h.textContent)).toEqual([]);
    expect(view.shadowRoot!.querySelectorAll('.uav-table tfoot td').length).toBe(1 + spec.query.metrics.length);
    view.remove();
  });
});

describe('under forced colours', () => {
  const forced = DOTS_CSS.split('@media (forced-colors: active) {')[1]!;
  it('shows a number in dots as its words wherever it stands, a circle\'s middle among them, and no screen behind them', () => {
    // The middle of a circle sets its screen with a selector of two classes, which the rule that takes the screen away must match.
    expect(DOTS_CSS).toContain('.uav-hole .uav-glyphs { display: inline-flex;');
    expect(forced).toContain('.uav-glyphs, .uav-hole .uav-glyphs { display: none; }');
    // The unlit cells are a tint of the text's colour, and forced colours draw a tint whole.
    expect(forced).toContain('.uav-glyphs::before, .uav-number:has(> b .uav-glyphs)::before { content: none; }');
    expect(forced).toContain('.uav-glyphs-text {');
  });
});
