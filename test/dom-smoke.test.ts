// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { UaView, defineUaView } from '@unified-analytics/dom';
import { catalog, facetSamples, moreSamples, runQuery, samples } from '@unified-analytics/fixtures';
import { registerLinkPainter } from '@unified-analytics/flow/dom';
import { registerGeoPainters } from '@unified-analytics/geo/dom';
import { registerPartitionPainter } from '@unified-analytics/partition/dom';
import type { Spec } from '@unified-analytics/core';

// The one suite with a DOM: the element itself, painting every sample into a document that lays nothing out. It holds
// that a view paints, says so, and puts each thing in the structure a stylesheet reads; where a thing lands in px is
// still the capture's to show. A painter that throws, or that leaves a cell out of its column, fails here and not in
// a host.
defineUaView(); registerGeoPainters(); registerLinkPainter(); registerPartitionPainter();

/** A view of these inputs, once it says where it stands: drawn or refused. */
function drawn(inputs: { spec?: unknown; result?: unknown; catalog?: unknown }): Promise<UaView> {
  const view = document.body.appendChild(new UaView());
  return new Promise((done, fail) => {
    const late = setTimeout(() => fail(new Error('the view said nothing in two seconds: state ' + view.getAttribute('state'))), 2000);
    for (const said of ['ua-drawn', 'ua-refused']) view.addEventListener(said, (e) => { if (e.target === view) { clearTimeout(late); done(view); } });
    Object.assign(view, inputs);
  });
}
const all = { ...samples, ...moreSamples, ...facetSamples };

describe('the element, in a document', () => {
  it.each(Object.keys(all))('paints "%s" and says it is drawn', async (name) => {
    const spec = all[name]!.spec as Spec, view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog });
    const root = view.shadowRoot!, error = root.querySelector<HTMLElement>('.uav-error')!;
    expect(error.hidden ? '' : error.textContent).toBe('');
    expect(view.getAttribute('state')).toBe('drawn');
    if (spec.facet == null) {
      expect(root.querySelector<HTMLElement>('.uav')!.hidden).toBe(false);
      expect(root.querySelector('.uav-prose')!.textContent).not.toBe('');
      expect(root.querySelectorAll('.uav-body [data-key]').length + root.querySelectorAll('.uav-number [data-key], .uav-number *').length).toBeGreaterThan(0);
    } else expect(root.querySelectorAll('.uav-facet-view').length).toBeGreaterThan(1);
    view.remove();
  });

  it('says it is refused, with what is wrong, and loading while an input is still to come', async () => {
    const spec = samples.pages!.spec, result = runQuery(spec.query, 'typical');
    const bad = await drawn({ spec: { ...spec, layers: [{ mark: 'wedge' }] }, result, catalog });
    expect(bad.getAttribute('state')).toBe('refused');
    expect(bad.shadowRoot!.querySelector('.uav-error')!.textContent).not.toBe('');
    // A host that says it in its own way has it from the event, and hides the view's.
    const told = new Promise<CustomEvent>((r) => bad.addEventListener('ua-refused', (e) => r(e as CustomEvent), { once: true }));
    bad.spec = { ...spec, layers: [{ mark: 'wedge2' }] };
    expect((await told).detail.message).toBe(bad.shadowRoot!.querySelector('.uav-error')!.textContent);
    const waiting = document.body.appendChild(new UaView());
    Object.assign(waiting, { spec, catalog });
    await new Promise((r) => setTimeout(r, 20));
    expect(waiting.getAttribute('state')).toBe('loading');
    // And it is absent from the moment an input changes until the view has caught up.
    const said = new Promise((r) => waiting.addEventListener('ua-drawn', r, { once: true }));
    waiting.result = result;
    expect(waiting.hasAttribute('state')).toBe(false);
    await said;
    expect(waiting.getAttribute('state')).toBe('drawn');
    bad.remove(); waiting.remove();
  });

  it('lists what a limit left out in the table, over the total', async () => {
    const spec = samples.pages!.spec, result = { ...runQuery(spec.query, 'typical'), other: { [spec.query.metrics[0]!]: 17 } };
    const view = await drawn({ spec, result, catalog });
    // The table is made when it is asked for, and the view says when it has caught up.
    const again = new Promise((r) => view.addEventListener('ua-drawn', r, { once: true }));
    view.toggleAttribute('table', true); await again;
    const rows = [...view.shadowRoot!.querySelectorAll('.uav-table tbody tr')];
    expect(rows.at(-1)!.textContent).toMatch(/^Others\s*17/);
    view.remove();
  });
  it('makes a series\' legend entry a thing to choose: it brings its series out, and proposes the filter the series is', async () => {
    const spec = moreSamples.series!.spec, result = runQuery(spec.query, 'typical'), view = await drawn({ spec, result, catalog }), root = view.shadowRoot!;
    const split = spec.query.by![1]!, legend = root.querySelector<HTMLElement>('.uav-legend[data-names]')!, entries = [...legend.children] as HTMLElement[], names = entries.map((el) => el.getAttribute('data-series')!);
    const paths = () => [...root.querySelectorAll('.uav-plot path[data-series]')], state = (el: Element) => [el.getAttribute('data-interaction'), el.hasAttribute('data-focus'), el.getAttribute('data-emphasis')];
    // A listbox of its own, after the points', and each entry an option by its name.
    expect([legend.getAttribute('role'), legend.getAttribute('tabindex'), legend.getAttribute('aria-label'), legend.getAttribute('aria-orientation')]).toEqual(['listbox', '0', catalog.dimensions[split]!.label, 'horizontal']);
    expect(entries.map((el) => [el.getAttribute('role'), el.getAttribute('aria-selected')])).toEqual(names.map(() => ['option', 'false']));
    // The pointer over an entry holds it, and every atom of its series is Highlighted with the rest of the plot Dimmed. No point is held.
    entries[1]!.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    expect(entries.map(state)).toEqual([[null, false, null], ['hover', false, 'highlighted'], [null, false, null]]);
    expect(paths().length).toBeGreaterThan(2);
    for (const p of paths()) expect(p.getAttribute('data-emphasis')).toBe(p.getAttribute('data-series') === names[1] ? 'highlighted' : 'dimmed');
    expect(root.querySelector('.uav-labels [data-series="' + names[1] + '"]')!.getAttribute('data-emphasis')).toBe('highlighted');
    expect(root.querySelectorAll('.uav-hits [data-interaction]').length).toBe(0);
    // A click proposes the series as the filter it is, and how it was activated. The view keeps nothing.
    const proposed: unknown[] = []; let activated = 0;
    view.addEventListener('ua-select', (e) => proposed.push((e as CustomEvent).detail)); view.addEventListener('ua-activate', () => activated++);
    entries[1]!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    entries[1]!.dispatchEvent(new MouseEvent('click', { bubbles: true, metaKey: true }));
    expect(proposed).toEqual([{ key: names[1], where: { [split]: names[1] }, how: 'pick' }, { key: names[1], where: { [split]: names[1] }, how: 'toggle' }]);
    expect(activated).toBe(0);                                             // a series is no row to activate
    expect(entries[1]!.hasAttribute('data-selected')).toBe(false);
    // The host keeps it, and the entry says so with every atom of its series. The mouse leaving lets go of the entry, never of the selection.
    view.selected = { [split]: names[1]! };
    expect(entries.map((el) => el.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false']);
    legend.parentElement!.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
    expect(root.querySelectorAll('.uav-body [data-emphasis], .uav-body [data-interaction]').length).toBe(0);
    expect(entries[1]!.hasAttribute('data-selected')).toBe(true);
    // The keys: nothing chosen on focus, the arrows step and stop at the ends, Enter activates, Escape lets go.
    const key = (k: string, more: object = {}) => legend.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...more }));
    legend.focus();
    expect(entries.some((el) => el.hasAttribute('data-focus'))).toBe(false);
    key('ArrowRight'); key('ArrowRight'); key('ArrowRight'); key('ArrowRight');
    expect(entries.map(state)).toEqual([[null, false, null], [null, false, null], [null, true, 'highlighted']]);
    expect(legend.getAttribute('aria-activedescendant')).toBe(entries[2]!.id);
    key('Enter', { shiftKey: true });
    expect(proposed[2]).toEqual({ key: names[2], where: { [split]: names[2] }, how: 'extend' });
    key('Escape');
    expect(root.querySelectorAll('.uav-body [data-emphasis], .uav-body [data-focus]').length).toBe(0);
    expect(legend.hasAttribute('aria-activedescendant')).toBe(false);
    // A point chosen takes the key's place.
    key('ArrowLeft');
    root.querySelector('.uav-hits [data-row]')!.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    expect(entries.some((el) => el.hasAttribute('data-focus'))).toBe(false);
    expect(root.querySelectorAll('.uav-hits [data-interaction]').length).toBe(1);
    view.remove();
  });
  it('keeps what a click is for when the click moves focus between the points and the legend', async () => {
    const spec = moreSamples.series!.spec, view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog }), root = view.shadowRoot!;
    const box = root.querySelector<HTMLElement>('[data-hits]')!, legend = root.querySelector<HTMLElement>('.uav-legend[data-names]')!, entry = legend.children[1] as HTMLElement, point = box.querySelector<HTMLElement>('[data-row]')!;
    let proposed = 0, activated = 0;
    view.addEventListener('ua-select', () => proposed++); view.addEventListener('ua-activate', () => activated++);
    const over = (el: Element) => el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' })), click = (el: Element) => el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    // The press that comes before a click moves focus, and the holder it left says so on the body both listen on.
    box.focus(); over(entry); legend.focus(); click(entry);
    expect([proposed, activated]).toEqual([1, 0]);
    expect(entry.getAttribute('data-emphasis')).toBe('highlighted');
    over(point); box.focus(); click(point);
    expect([proposed, activated]).toEqual([2, 1]);
    // Focus leaving the legend for somewhere else lets go of the entry the keys chose.
    legend.focus(); legend.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    expect(legend.querySelectorAll('[data-focus]').length).toBe(1);
    legend.blur();
    expect(root.querySelectorAll('.uav-body [data-focus], .uav-body [data-emphasis]').length).toBe(0);
    view.remove();
  });
  it('sets back the other series\' dots with their lines when a series is chosen whole', async () => {
    const spec: Spec = { spec: 'view/0', title: 'Visitors by channel', query: { metrics: ['visitors'], by: ['date.week', 'channel'], range: '14d' },
      layers: [{ mark: 'line', encode: { x: 'date.week', y: 'visitors', color: 'channel' } }, { mark: 'dot', encode: { x: 'date.week', y: 'visitors', color: 'channel' } }] };
    const view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog }), root = view.shadowRoot!, entry = root.querySelector<HTMLElement>('.uav-legend[data-names]')!.children[1] as HTMLElement;
    const dots = [...root.querySelectorAll('.uav-dots i[data-series]')], said = () => dots.map((d) => d.getAttribute('data-emphasis'));
    expect(dots.length).toBeGreaterThan(2);
    entry.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    expect(said()).toEqual(dots.map((d) => (d.getAttribute('data-series') === entry.getAttribute('data-series') ? 'highlighted' : 'dimmed')));
    view.remove();
  });
  it('tells what is held one way in every view: its marks Highlighted and every other mark Dimmed, from a mark or from its key', async () => {
    const over = (el: Element) => el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    const view = async (name: string) => { const spec = { ...samples, ...moreSamples }[name]!.spec as Spec, v = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog }); return { v, root: v.shadowRoot! }; };
    const said = (els: Element[]) => els.map((el) => el.getAttribute('data-emphasis'));
    // A point of a plot of bars: the bars at it, of every series, and no others.
    const bars = await view('stacked'), point = bars.root.querySelectorAll('.uav-hits [data-row]')[3]!, marks = [...bars.root.querySelectorAll('.uav-bars i')];
    over(point);
    expect(marks.length).toBeGreaterThan(6);
    expect(said(marks)).toEqual(marks.map((m) => (m.getAttribute('data-row') === point.getAttribute('data-row') ? 'highlighted' : 'dimmed')));
    // A point of a plot of lines has no mark of its own, and a line runs through every point: nothing stands back.
    const lines = await view('series');
    over(lines.root.querySelectorAll('.uav-hits [data-row]')[3]!);
    expect(lines.root.querySelectorAll('.uav-body [data-emphasis]').length).toBe(0);
    // A whole divided by colour, from its segment and from its legend's entry: the same.
    const band = await view('mix'), segments = [...band.root.querySelectorAll('.uav-band > i')], entry = band.root.querySelector('.uav-legend > span[data-row="' + segments[1]!.getAttribute('data-row') + '"]')!;
    over(segments[1]!); const fromMark = said(segments);
    band.root.querySelector('.uav-body')!.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
    expect(said(segments).every((e) => e == null)).toBe(true);
    over(entry);
    expect(said(segments)).toEqual(fromMark);
    expect(fromMark).toEqual(segments.map((_, i) => (i === 1 ? 'highlighted' : 'dimmed')));
    // A grid's cells keep their own, by the same rule.
    const grid = await view('heatmap'), cells = [...grid.root.querySelectorAll('[role="gridcell"]')];
    over(cells[5]!);
    expect(said(cells)).toEqual(cells.map((_, i) => (i === 5 ? 'highlighted' : 'dimmed')));
    // A treemap's box stands back with everything in it, set back once: a box in the held one, or round it, is of it.
    const tree = await view('treemap'), boxes = [...tree.root.querySelectorAll('[role="treeitem"]')], kid = boxes.find((b) => b.parentElement!.closest('[role="treeitem"]'))!, parent = kid.parentElement!.closest('[role="treeitem"]')!;
    over(kid);
    for (const b of boxes) expect(b.getAttribute('data-emphasis')).toBe(b === kid ? 'highlighted' : b === parent || b.parentElement!.closest('[data-emphasis="dimmed"]') ? null : 'dimmed');
    expect(boxes.filter((b) => b.getAttribute('data-emphasis') === 'dimmed').length).toBeGreaterThan(1);
    // A segment of a row is a mark: a whisker stands back with its box.
    const box = await view('box'), at = box.root.querySelectorAll('.uav-hits [data-row]')[1]!, whiskers = [...box.root.querySelectorAll('.uav-ranges i')];
    over(at);
    expect(whiskers.length).toBeGreaterThan(2);
    expect(said(whiskers)).toEqual(whiskers.map((w) => (w.getAttribute('data-row') === at.getAttribute('data-row') ? 'highlighted' : 'dimmed')));
    // A row held whole brings out every arc under it, and the body does not say a series is held: the looks of one
    // series brought out, the outline on its arc and a light dot drawn whole, are not for a row.
    const rings = await view('sunburst'), body = rings.root.querySelector('.uav-body')!, slice = rings.root.querySelector('svg[data-hits] > path')!;
    over(slice);
    expect(rings.root.querySelectorAll('.uav-under [data-emphasis="highlighted"]').length).toBeGreaterThan(1);
    expect(body.hasAttribute('data-held-series')).toBe(false);
    over(rings.root.querySelector('.uav-under [data-series]')!);
    expect(body.hasAttribute('data-held-series')).toBe(true);
    expect(rings.root.querySelectorAll('.uav-under [data-emphasis="highlighted"]').length).toBe(1);
    // Under a map's symbols the regions are the ground, and no mark: none stands back.
    const symbols = await view('symbols'), symbol = symbols.root.querySelectorAll('.uav-points > i')[1]!;
    over(symbol);
    expect(symbols.root.querySelectorAll('.uav-points > [data-emphasis="dimmed"]').length).toBeGreaterThan(1);
    expect(symbols.root.querySelectorAll('.uav-land [data-emphasis]').length).toBe(0);
    for (const { v } of [bars, lines, band, grid, tree, box, rings, symbols]) v.remove();
  });
  it('leaves an entry for a metric alone: no filter says a metric, so its legend is no listbox', async () => {
    const spec = moreSamples.dual!.spec, view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog }), legend = view.shadowRoot!.querySelector<HTMLElement>('.uav-legend')!;
    expect(legend.children.length).toBeGreaterThan(1);
    expect([legend.getAttribute('role'), legend.getAttribute('tabindex')]).toEqual([null, null]);
    expect(view.shadowRoot!.querySelector('.uav-labels')!.getAttribute('aria-hidden')).toBe('true');
    legend.children[0]!.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    expect(view.shadowRoot!.querySelectorAll('.uav-body [data-emphasis], .uav-body [data-interaction]').length).toBe(0);
    view.remove();
  });
  it('gives every column of a list its header and its cells in one track', async () => {
    const spec: Spec = { spec: 'view/0', title: 'Pages', query: { metrics: ['pageviews', 'visitors'], by: ['page'], range: '28d' },
      layers: [{ mark: 'bar', encode: { y: 'page', x: 'pageviews' } }, { mark: 'text', encode: { y: 'page', text: 'page' } }, { mark: 'text', encode: { y: 'page', text: 'pageviews' }, align: 'end' }, { mark: 'text', encode: { y: 'page', text: 'visitors' }, align: 'end' }] };
    const view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog }), root = view.shadowRoot!;
    const col = (el: Element) => (el as HTMLElement).style.getPropertyValue('--uav-col');
    const heads = [...root.querySelectorAll('.uav-columns > span')].map(col), cells = [...root.querySelector('.uav-row')!.querySelectorAll(':scope > span')].map(col);
    expect(heads.length).toBe(3);
    // A header is marked where it has a definition, unless the container says not: the rule is an attribute a stylesheet reads.
    expect(root.querySelector('.uav')!.hasAttribute('data-definitions')).toBe(true);
    const again = new Promise((r) => view.addEventListener('ua-drawn', r, { once: true }));
    view.rules = { definitions: false }; await again;
    expect(root.querySelector('.uav')!.hasAttribute('data-definitions')).toBe(false);
    expect(heads.every(Boolean)).toBe(true);
    // The two headers of values stand over the row's two values.
    expect(heads.slice(1).sort()).toEqual(cells.filter((c, i) => i > 0).sort());
    view.remove();
  });
});
