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
