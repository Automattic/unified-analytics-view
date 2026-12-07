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
