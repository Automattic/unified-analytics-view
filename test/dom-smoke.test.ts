// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { UaBoard, UaView, defineUaBoard, defineUaView, type BoardChange } from '@unified-analytics/dom';
import { boardSamples, catalog, facetSamples, moreSamples, runQuery, samples } from '@unified-analytics/fixtures';
import { registerLinkPainter } from '@unified-analytics/flow/dom';
import { registerGeoPainters } from '@unified-analytics/geo/dom';
import { registerPartitionPainter } from '@unified-analytics/partition/dom';
import type { Board, Query, Result, Spec } from '@unified-analytics/core';
import { POINTS_CSS, measurePoints } from '../packages/dom/src/layouts/points.ts';

// The one suite with a DOM: the element itself, painting every sample into a document that lays nothing out. It holds
// that a view paints, says so, and puts each thing in the structure a stylesheet reads; where a thing lands in px is
// still the capture's to show. A painter that throws, or that leaves a cell out of its column, fails here and not in
// a host.
defineUaView(); defineUaBoard(); registerGeoPainters(); registerLinkPainter(); registerPartitionPainter();

/** A view of these inputs, once it says where it stands: drawn or refused. */
function drawn(inputs: { spec?: unknown; result?: unknown; catalog?: unknown; rules?: unknown }): Promise<UaView> {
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

  it('proposes the run a mouse is dragged along, on a plot whose x is a time or a number, and frames it while it is dragged', async () => {
    const spec = samples.trend!.spec, result = runQuery(spec.query, 'typical'), view = await drawn({ spec, result, catalog });
    const hits = Array.from(view.shadowRoot!.querySelectorAll<HTMLElement>('.uav-hits > [data-row]')), day = (i: number) => result.rows[i]!['date.day'];
    const said: { key: unknown; where: unknown; how: unknown }[] = [];
    view.addEventListener('ua-select', (e) => said.push((e as CustomEvent).detail));
    const send = (i: number, type: string, init: object = {}) => hits[i]!.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true, pointerType: 'mouse', button: 0, buttons: 1, clientX: i * 20, ...init }));
    const frame = () => view.shadowRoot!.querySelector<HTMLElement>('.uav-drag > i');
    send(3, 'pointerdown');
    expect(frame()).toBeNull();                                            // a press alone is no drag
    send(6, 'pointermove');
    // The frame runs from where the first day stands along x, the line its rule is at, to where the last one stands.
    const at = (i: number) => Number(hits[i]!.style.getPropertyValue('--uav-x')) + Number(hits[i]!.style.getPropertyValue('--uav-c')) * Number(hits[i]!.style.getPropertyValue('--uav-w'));
    expect(Number(frame()!.style.getPropertyValue('--uav-x'))).toBeCloseTo(at(3));
    expect(Number(frame()!.style.getPropertyValue('--uav-w'))).toBeCloseTo(at(6) - at(3));
    send(6, 'pointerup', { buttons: 0 });
    expect(frame()).toBeNull();
    expect(said).toEqual([{ key: null, where: { 'date.day': { from: day(3), to: day(6) } }, how: 'pick' }]);
    // Dragged back the way, it is the same run, and with Shift it is one to reach to.
    send(6, 'pointerdown'); send(4, 'pointermove'); send(2, 'pointermove'); send(2, 'pointerup', { buttons: 0, shiftKey: true });
    expect(said[1]).toEqual({ key: null, where: { 'date.day': { from: day(2), to: day(6) } }, how: 'extend' });
    // Back where it began it is no run, and neither is a touch, which is a scroll, or a button that is not the first.
    send(5, 'pointerdown'); send(7, 'pointermove'); send(5, 'pointermove'); expect(frame()).toBeNull(); send(5, 'pointerup', { buttons: 0 });
    send(1, 'pointerdown', { pointerType: 'touch' }); send(4, 'pointermove', { pointerType: 'touch' }); send(4, 'pointerup', { pointerType: 'touch', buttons: 0 });
    send(1, 'pointerdown', { button: 2, buttons: 2 }); send(4, 'pointermove', { buttons: 2 }); send(4, 'pointerup', { button: 2, buttons: 0 });
    // A button let go where the view could not see it ends the drag at the next move.
    send(1, 'pointerdown'); send(4, 'pointermove'); send(5, 'pointermove', { buttons: 0 }); expect(frame()).toBeNull(); send(5, 'pointerup', { buttons: 0 });
    // A hand that slips onto the next point has not dragged: under half an em it is still a press, and a click on the
    // point it pressed, though the browser sends the click itself to neither point.
    await new Promise((r) => setTimeout(r));                               // past the click the last drag would end in
    send(3, 'pointerdown'); send(4, 'pointermove', { clientX: 62 }); expect(frame()).toBeNull(); send(4, 'pointerup', { buttons: 0, clientX: 62 });
    expect(said.pop()).toEqual({ key: String(day(3)), where: { 'date.day': day(3) }, how: 'pick' });
    // Escape gives a drag up, and so does letting go where the view does not hear it: the next drag over it is another's.
    send(1, 'pointerdown'); send(4, 'pointermove'); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); expect(frame()).toBeNull(); send(4, 'pointerup', { buttons: 0 });
    send(1, 'pointerdown'); window.dispatchEvent(new PointerEvent('pointerup')); send(4, 'pointermove'); expect(frame()).toBeNull(); send(4, 'pointerup', { buttons: 0 });
    // And a second pointer's moves are not the drag's.
    send(1, 'pointerdown'); send(4, 'pointermove', { pointerId: 7 }); expect(frame()).toBeNull(); send(1, 'pointerup', { buttons: 0 });
    expect(said).toHaveLength(2);
    view.remove();
  });

  it('frames a drag along bars from the first bar\'s own edge to the last one\'s, inside the shares they stand in', async () => {
    const spec: Spec = { spec: 'view/0', title: 'Pageviews by day', layers: [{ mark: 'bar', encode: { x: 'date.day', y: 'pageviews' } }], query: { metrics: ['pageviews'], by: ['date.day'], range: '28d' } };
    const view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog }), root = view.shadowRoot!;
    const hits = Array.from(root.querySelectorAll<HTMLElement>('.uav-hits > [data-row]')), n = (el: HTMLElement, name: string) => Number(el.style.getPropertyValue(name));
    const bar = (i: number) => root.querySelector<HTMLElement>(`.uav-bars > [data-row="${hits[i]!.getAttribute('data-row')}"]`)!;
    for (const [i, type] of [[2, 'pointerdown'], [5, 'pointermove']] as const) hits[i]!.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true, pointerType: 'mouse', button: 0, buttons: 1, clientX: i * 20 }));
    const frame = root.querySelector<HTMLElement>('.uav-drag > i')!;
    expect(n(frame, '--uav-x')).toBeCloseTo(n(bar(2), '--uav-x'));
    expect(n(frame, '--uav-x') + n(frame, '--uav-w')).toBeCloseTo(n(bar(5), '--uav-x') + n(bar(5), '--uav-w'));
    expect(n(frame, '--uav-x')).toBeGreaterThan(n(hits[2]!, '--uav-x'));     // the share reaches past the bar, half way to the next
    hits[5]!.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, composed: true, pointerType: 'mouse', button: 0, buttons: 0, clientX: 100 }));
    view.remove();
  });

  it('proposes no run along values that have no order of their own', async () => {
    const spec: Spec = { spec: 'view/0', title: 'Visitors by channel', layers: [{ mark: 'bar', encode: { x: 'channel', y: 'visitors' } }], query: { metrics: ['visitors'], by: ['channel'], range: '28d' } };
    const view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog }), hits = Array.from(view.shadowRoot!.querySelectorAll<HTMLElement>('.uav-hits > [data-row]'));
    let said = 0;
    view.addEventListener('ua-select', () => said++);
    expect(hits.length).toBeGreaterThan(2);
    for (const [i, type] of [[0, 'pointerdown'], [2, 'pointermove'], [2, 'pointerup']] as const) hits[i]!.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true, pointerType: 'mouse', button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: i * 20 }));
    expect(view.shadowRoot!.querySelector('.uav-drag')).toBeNull();
    expect(said).toBe(0);
    view.remove();
  });

  it('draws a line\'s unfinished day as a dot of its own, joined to nothing and with no dash, its series\' pattern among them', async () => {
    const spec = moreSamples.series!.spec as Spec, view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog });
    const paths = [...view.shadowRoot!.querySelectorAll<SVGPathElement>('.uav-plot path')], dots = paths.filter((el) => /^M[^LC]*Z$/.test(el.getAttribute('d')!));
    expect(dots.length).toBe(3);
    expect(dots.map((el) => el.style.strokeDasharray)).toEqual(['none', 'none', 'none']);
    // A line through its days keeps what its series wears.
    expect(paths.filter((el) => !dots.includes(el)).map((el) => el.style.strokeDasharray)).toEqual(['', '', '']);
  });
  it('offers no drag where its host keeps no selection, and proposes no run', async () => {
    const spec = samples.trend!.spec, result = runQuery(spec.query, 'typical');
    const view = await drawn({ spec, result, catalog, rules: { select: false } }), root = view.shadowRoot!;
    const hits = Array.from(root.querySelectorAll<HTMLElement>('.uav-hits > [data-row]'));
    let said = 0;
    view.addEventListener('ua-select', () => said++);
    const send = (i: number, type: string, init: object = {}) => hits[i]!.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true, pointerType: 'mouse', button: 0, buttons: 1, clientX: i * 40, ...init }));
    send(3, 'pointerdown'); send(6, 'pointermove');
    expect(root.querySelector('.uav-drag')).toBeNull();
    send(6, 'pointerup', { buttons: 0 });
    expect(said).toBe(0);
    view.remove();
  });

  it('paints a context path behind the bars, wherever the spec lists it', async () => {
    // A band of the typical range under a day's bars: an opaque tint painted over them hides their tops.
    const band = { mark: 'area', encode: { x: 'date.day', y: 'response_time@lower', y2: 'response_time@upper' }, role: 'context' };
    const bars = { mark: 'bar', encode: { x: 'date.day', y: 'response_time' } };
    for (const layers of [[band, bars], [bars, band]]) {
      const spec = { spec: 'view/0', title: 'Response time', query: { metrics: ['response_time'], by: ['date.day'], range: '28d' }, layers };
      const view = await drawn({ spec, result: runQuery(spec.query as Spec['query'], 'typical'), catalog });
      const plot = view.shadowRoot!.querySelector('.uav-plot')!, order = [...plot.children];
      const area = plot.querySelector('path[data-fill]')!, under = order.find((c) => c.contains(area))!;
      expect(order.indexOf(under)).toBeLessThan(order.indexOf(plot.querySelector(':scope > .uav-bars')!));
      // Nothing of the band is left in the SVG over the bars, where the plot's lines stay.
      expect(plot.querySelectorAll('svg:not(.uav-ground) path[data-fill]')).toHaveLength(0);
      // It is not the radial layout's second ring, which the readout is placed by when a series is held (keys.ts).
      expect(plot.querySelector('.uav-under')).toBeNull();
      view.remove();
    }
  });

  it('lays a context path\'s pattern under the bars with it', async () => {
    // Stacked context areas are drawn in their full paint, so each after the first has its pattern. Laid over the bars,
    // it would cross them where the area is.
    const spec = { spec: 'view/0', title: 'Page views by channel', query: { metrics: ['pageviews'], by: ['date.day', 'channel'], range: '28d' },
      layers: [{ mark: 'area', encode: { x: 'date.day', y: 'pageviews', color: 'channel' }, stack: 'zero', role: 'context' }, { mark: 'bar', encode: { x: 'date.day', y: 'pageviews', color: 'channel' } }] };
    const view = await drawn({ spec, result: runQuery(spec.query as Spec['query'], 'typical'), catalog, rules: { patterns: true } });
    const plot = view.shadowRoot!.querySelector('.uav-plot')!, order = [...plot.children], bars = order.indexOf(plot.querySelector(':scope > .uav-bars')!);
    const areas = new Set([...plot.querySelectorAll('svg.uav-ground path[data-fill]')].map((p) => p.getAttribute('data-key')));
    const laid = [...plot.querySelectorAll('.uav-hatch > i')].filter((i) => areas.has(i.getAttribute('data-key')));
    expect(laid.length).toBeGreaterThan(0);
    for (const i of laid) expect(order.indexOf(i.parentElement!)).toBeLessThan(bars);
    view.remove();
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
  it('draws a dot at a value with its label on the point, and says the label wherever the row is named', async () => {
    const spec = moreSamples.noted!.spec as Spec, view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog }), root = view.shadowRoot!;
    // The dot is one of the plot's, and its label one of the labels on points, which a fit rule gives up before the marks.
    expect([...root.querySelectorAll('.uav-dots > i')].map((el) => el.getAttribute('data-row'))).toEqual(['2026-09-16']);
    expect([...root.querySelectorAll('.uav-point-labels > span')].map((el) => el.textContent)).toEqual(['Newsletter']);
    // Its type is the label face's, which the label token sizes, and no size of its own.
    expect(root.querySelector('.uav-point-labels > span')!.classList.contains('uav-f-label')).toBe(true);
    // The labels are a picture, hidden from assistive technology: the row's own name says the note (test/readout.test.ts), and so does the table.
    expect(root.querySelector('.uav-point-labels')!.getAttribute('aria-hidden')).toBe('true');
    // One row of many has a dot, so the holder does not say its dots are of every row: a selected point keeps its share of the frame.
    expect(root.querySelector('.uav-dots')!.hasAttribute('data-every')).toBe(false);
    const again = new Promise((r) => view.addEventListener('ua-drawn', r, { once: true }));
    view.toggleAttribute('table', true); await again;
    expect([...root.querySelectorAll('.uav-table tbody th')].map((el) => el.textContent).filter((t) => t!.includes('Newsletter'))).toEqual(['Sep 16, Newsletter']);
    view.remove();
  });
  it('says a label at a value in a table of two dimensions, on the header of the dimension along x, down the side or across', async () => {
    const enc = { x: 'date.day', y: 'visitors', color: 'channel' }, layers = [{ mark: 'line', encode: enc }, { mark: 'dot', encode: enc, at: '2026-09-16', label: 'Newsletter' }];
    for (const [by, cell] of [[['date.day', 'channel'], 'tbody th'], [['channel', 'date.day'], 'thead th']] as const) {
      const spec = { spec: 'view/0', title: 'By channel', query: { metrics: ['visitors'], by: [...by], range: '28d' }, layers } as Spec, view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog });
      const again = new Promise((r) => view.addEventListener('ua-drawn', r, { once: true }));
      view.toggleAttribute('table', true); await again;
      const said = [...view.shadowRoot!.querySelectorAll('.uav-table th')].filter((el) => el.textContent!.includes('Newsletter'));
      expect(said.map((el) => el.textContent), by.join()).toEqual(['Sep 16, Newsletter']);
      expect(said[0]!.matches('.uav-table ' + cell), by.join()).toBe(true);
      view.remove();
    }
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

describe('a board, drawn whole', () => {
  // <ua-board> is handed a board, a catalog and the function that answers a query, and draws every view with no more
  // from its host (reference, Decided 99). It keeps the board: a view's proposal is folded in, and the views asked again.
  const { board } = boardSamples.traffic!;
  /** A board of these inputs, once it says it is drawn or refused; `asked` is every query the function was handed. */
  function boarded(inputs: { board?: unknown; catalog?: unknown; run?: unknown }): Promise<{ el: UaBoard; asked: string[] }> {
    const el = document.body.appendChild(new UaBoard()), asked: string[] = [];
    return new Promise((done, fail) => {
      const late = setTimeout(() => fail(new Error('the board said nothing in two seconds: state ' + el.getAttribute('state'))), 2000);
      for (const said of ['ua-drawn', 'ua-refused']) el.addEventListener(said, () => { clearTimeout(late); done({ el, asked }); }, { once: true });
      const run = inputs.run as ((q: Query, v: { key: string }) => Result) | undefined;
      Object.assign(el, { ...inputs, ...(run && { run: (q: Query, v: { key: string; spec: Spec }) => { asked.push(v.key); return run(q, v); } }) });
    });
  }
  const said = (el: UaBoard, name: string) => new Promise<CustomEvent>((r) => el.addEventListener(name, (e) => r(e as CustomEvent), { once: true }));
  const cards = (el: UaBoard) => [...el.shadowRoot!.querySelectorAll<HTMLElement>('.uab-card')];
  const view = (el: UaBoard, key: string) => el.shadowRoot!.querySelector<HTMLElement>(`.uab-card[data-key="${key}"] > ua-view`) as UaView;

  it('draws a card for each view, titled, in the board\'s order, the one along time wide, and says once that it is drawn', async () => {
    const { el, asked } = await boarded({ board, catalog, run: (q: Query) => runQuery(q) });
    expect(el.getAttribute('state')).toBe('drawn');
    expect(cards(el).map((c) => [c.dataset.key, c.querySelector('h2')!.textContent, c.hasAttribute('data-wide')])).toEqual(board.views.map((v) => [v.title, v.title, v.title === 'Visitors by day']));
    expect(cards(el).every((c) => c.querySelector('ua-view')!.getAttribute('state') === 'drawn')).toBe(true);
    expect(asked.sort()).toEqual(board.views.map((v) => v.title!).sort());
    expect(el.shadowRoot!.querySelector('[part="cards"]')!.getAttribute('aria-label')).toBe('Traffic');
    // The card is the board's to place, a part of it for a host's own layout, and its view is named once: by the view.
    const card = cards(el)[2]!;
    expect(card.getAttribute('part')).toBe('card');
    expect(card.hasAttribute('aria-labelledby')).toBe(false);
    expect(card.querySelector('ua-view')!.shadowRoot!.querySelector('.uav')!.getAttribute('aria-label')).toBe('Channels');
    el.remove();
  });

  it('keeps the board: a view\'s proposal is folded in, said as ua-change, the other views asked again, and the view marks it', async () => {
    const { el, asked } = await boarded({ board, catalog, run: (q: Query) => runQuery(q) });
    let selects = 0;
    document.addEventListener('ua-select', () => selects++);
    asked.length = 0;
    const changed = said(el, 'ua-change'), drawnAgain = said(el, 'ua-drawn');
    view(el, 'Channels').shadowRoot!.querySelector('.uav-body')!.dispatchEvent(new CustomEvent('ua-select', { bubbles: true, composed: true, detail: { key: 'Search', where: { channel: 'Search' }, how: 'pick' } }));
    const change = (await changed).detail as BoardChange;
    expect(change).toMatchObject({ view: 'Channels', proposal: { where: { channel: 'Search' }, how: 'pick' }, board: { query: { where: { channel: 'Search' } } } });
    await drawnAgain;
    expect(el.board!.query!.where).toEqual({ channel: 'Search' });
    // The list that made the selection keeps every value and marks it; the rest are asked again, filtered by it.
    expect(asked.sort()).toEqual(['Devices', 'Top pages', 'Visitors', 'Visitors by day']);
    expect(view(el, 'Channels').selected).toEqual({ channel: 'Search' });
    expect(view(el, 'Devices').spec!.query.where).toEqual({ channel: 'Search' });
    // The view's own proposal goes no further than the board, which is what keeps it.
    expect(selects).toBe(0);
    el.remove();
  });

  it('lets a host take a proposal over, and keeps no board it was not handed', async () => {
    const { el } = await boarded({ board, catalog, run: (q: Query) => runQuery(q) });
    el.addEventListener('ua-change', (e) => e.preventDefault(), { once: true });
    const changed = said(el, 'ua-change');
    view(el, 'Devices').shadowRoot!.querySelector('.uav-body')!.dispatchEvent(new CustomEvent('ua-select', { bubbles: true, composed: true, detail: { key: 'Mobile', where: { device: 'Mobile' } } }));
    expect((await changed).defaultPrevented).toBe(true);
    expect(el.board).toBe(board);
    el.remove();
  });

  it('draws only the answer to the last query a view asked, and says a query that failed in its card', async () => {
    let slow: ((r: Result) => void) | null = null;
    const first: Board = { ...board, views: board.views.slice(2, 4) };
    const { el } = await boarded({ board: first, catalog, run: (q: Query, v: { key: string }) => (v.key === 'Devices' && q.where ? Promise.reject(new Error('The engine is down. Try again.')) : runQuery(q)) });
    // A slow answer to an old query, and a quick one to the new: the old one is dropped when it comes.
    el.run = (q: Query, v: { key: string }) => (q.range === '7d' ? runQuery(q) : new Promise<Result>((r) => { if (v.key === 'Channels') slow = r; }));
    await new Promise((r) => setTimeout(r, 0));
    expect(slow).not.toBeNull();
    el.board = { ...first, query: { range: '7d' } };
    await said(el, 'ua-drawn');
    expect(view(el, 'Channels').spec!.query.range).toBe('7d');
    slow!(runQuery({ ...board.views[2]!.query, range: '28d' }));
    await new Promise((r) => setTimeout(r, 20));
    expect(view(el, 'Channels').spec!.query.range).toBe('7d');
    el.run = (q: Query) => (q.where ? Promise.reject(new Error('The engine is down. Try again.')) : runQuery(q));
    el.board = { ...first, query: { where: { channel: 'Search' } } };
    await said(el, 'ua-drawn');
    const card = el.shadowRoot!.querySelector<HTMLElement>('.uab-card[data-key="Devices"]')!;
    expect(card.querySelector<HTMLElement>('.uab-card-error')!.hidden).toBe(false);
    expect(card.querySelector('.uab-card-error')!.textContent).toBe('The engine is down. Try again.');
    expect(card.querySelector<HTMLElement>('ua-view')!.hidden).toBe(true);
    el.remove();
  });

  it('waits for what it has not been handed, takes a board from markup, and refuses one no surface could draw, naming the fix', async () => {
    const waiting = document.body.appendChild(new UaBoard());
    waiting.catalog = catalog; waiting.board = board;
    await new Promise((r) => setTimeout(r, 20));
    expect(waiting.getAttribute('state')).toBe('loading');
    const drawn = said(waiting, 'ua-drawn');
    waiting.run = (q: Query) => runQuery(q);
    await drawn;
    waiting.remove();
    const marked = document.body.appendChild(document.createElement('ua-board')) as UaBoard;
    marked.append(Object.assign(document.createElement('script'), { type: 'application/json', textContent: JSON.stringify(board) }));
    marked.lastElementChild!.setAttribute('data-for', 'board');
    const fromMarkup = said(marked, 'ua-drawn');
    Object.assign(marked, { catalog, run: (q: Query) => runQuery(q) });
    await fromMarkup;
    expect(cards(marked).length).toBe(5);
    marked.remove();
    const { el } = await boarded({ board: { views: [] }, catalog, run: (q: Query) => runQuery(q) });
    expect(el.getAttribute('state')).toBe('refused');
    expect(el.shadowRoot!.querySelector('.uab-error')!.textContent).toMatch(/A board needs "views"/);
    el.remove();
  });

  it('asks no view again for new rules, a new catalog or a child that is not an input, and says a missing answer in its card', async () => {
    const { el, asked } = await boarded({ board, catalog, run: (q: Query) => runQuery(q) });
    asked.length = 0;
    const again = said(el, 'ua-drawn');
    el.rules = { locale: 'de' }; el.catalog = { ...catalog }; el.append(document.createComment('a framework\'s marker'));
    await again;
    expect(asked).toEqual([]);
    expect(view(el, 'Channels').rules).toEqual({ locale: 'de' });
    const missing = said(el, 'ua-drawn');
    el.run = (q: Query, v: { key: string }) => (v.key === 'Devices' ? (undefined as unknown as Result) : runQuery(q));
    await missing;
    expect(el.shadowRoot!.querySelector('.uab-card[data-key="Devices"] > .uab-card-error')!.textContent).toMatch(/^The view "Devices" has no answer: run\(\) gave undefined for its query\. Return the result/);
    el.remove();
  });

  it('stands a host\'s control in the card of the view it names, after the title, and redraws nothing for it', async () => {
    const { el, asked } = await boarded({ board, catalog, run: (q: Query) => runQuery(q) });
    asked.length = 0;
    const control = Object.assign(document.createElement('button'), { textContent: 'Top 10' });
    control.slot = 'Top pages';
    el.append(control);
    await new Promise((r) => setTimeout(r, 20));
    const slot = el.shadowRoot!.querySelector<HTMLSlotElement>('.uab-card[data-key="Top pages"] > [part="head"] > slot')!;
    expect(slot.name).toBe('Top pages');
    expect(slot.previousElementSibling!.textContent).toBe('Top pages');
    expect(slot.assignedElements()).toEqual([control]);
    // Every other card's slot is empty, and no view was asked again.
    expect(cards(el).filter((c) => c.querySelector('slot')!.assignedElements().length).map((c) => c.dataset.key)).toEqual(['Top pages']);
    expect(asked).toEqual([]);
    el.remove();
  });

  it('hands the table switch on to every view', async () => {
    const { el } = await boarded({ board, catalog, run: (q: Query) => runQuery(q) });
    el.setAttribute('table', '');
    expect(cards(el).every((c) => c.querySelector('ua-view')!.hasAttribute('table'))).toBe(true);
    el.remove();
  });
});

// A note with little room. happy-dom lays nothing out, so each label here is handed its box, and the measured pass is
// held to what it writes for a stylesheet to read: how it looks is still the capture's.
describe('a note with little room', () => {
  /** A plot's labels, 400 by 200 with an em of 10, each of these: where its point is, how wide its words are, and whether it is a note. */
  function labels(of: { x: number; t: number; w: number; note?: boolean }[], height = 200): HTMLElement[] {
    const body = document.body.appendChild(document.createElement('div')), holder = body.appendChild(document.createElement('div'));
    holder.className = 'uav-point-labels'; holder.style.fontSize = '10px';
    const box = (width: number, height: number) => ({ x: 0, y: 0, left: 0, top: 0, right: width, bottom: height, width, height, toJSON: () => ({}) }) as DOMRect;
    holder.getBoundingClientRect = () => box(400, height);
    const spans = of.map(({ x, t, w, note }) => {
      const el = holder.appendChild(document.createElement('span'));
      if (note) el.className = 'uav-f-label';
      el.style.setProperty('--uav-x', String(x)); el.style.setProperty('--uav-t', String(t));
      el.getBoundingClientRect = () => box(w, 12); el.getClientRects = () => [box(w, 12)] as unknown as DOMRectList;
      return el;
    });
    measurePoints(body); body.remove();
    return spans;
  }

  it('is cut sooner in a narrow plot, and is kept inside the plot at either edge', () => {
    expect(POINTS_CSS).toContain('.uav-point-labels span.uav-f-label { max-inline-size: min(24ch, 45%); }');
    const [first, last] = labels([{ x: 0, t: 0.5, w: 100, note: true }, { x: 1, t: 0.5, w: 100, note: true }]);
    expect(first!.style.getPropertyValue('--uav-nudge')).toBe('50px');
    expect(last!.style.getPropertyValue('--uav-nudge')).toBe('-50px');
  });

  it('stands under its point where it has no room over it, and a value on a point does not', () => {
    expect(POINTS_CSS).toContain('.uav-point-labels span[data-under] {');
    const [top, mid, value] = labels([{ x: 0.2, t: 1, w: 40, note: true }, { x: 0.5, t: 0.5, w: 40, note: true }, { x: 0.8, t: 1, w: 40 }]);
    expect([top, mid, value].map((el) => el!.hasAttribute('data-under'))).toEqual([true, false, false]);
    // A plot too short to hold it under its point keeps it over.
    const [low] = labels([{ x: 0.5, t: 0.99, w: 40, note: true }], 14);
    expect(low!.hasAttribute('data-under')).toBe(false);
  });

  it('gives way to a note written before it where the two would collide, and neither to one clear of it', () => {
    const [a, b, c] = labels([{ x: 0.5, t: 0.5, w: 80, note: true }, { x: 0.55, t: 0.5, w: 80, note: true }, { x: 0.9, t: 0.5, w: 40, note: true }]);
    expect([a, b, c].map((el) => el!.hasAttribute('data-thin'))).toEqual([false, true, false]);
  });
});
