// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { NO_VALUE, SPLIT_PLAIN, UaView, defineUaView, hold } from '@unified-analytics/dom';
import { catalog, runQuery } from '@unified-analytics/fixtures';
import { registerGeoPainters, geoPainter } from '@unified-analytics/geo/dom';
import { partitionPainter, registerPartitionPainter } from '@unified-analytics/partition/dom';
import type { Layer, Query, Result, Spec } from '@unified-analytics/core';
import { BASE_CSS } from '../packages/dom/src/view.ts';
import { run } from './helpers.ts';

// A place with no value is an outline with nothing in it (NO_VALUE in tokens.ts), wherever a ramp says every value by a
// fill. What wears it is read off the element's own stylesheets, matched against the view the element painted.
defineUaView(); registerGeoPainters(); registerPartitionPainter();

const LINE = /color-mix\(.*\)(?=;)/.exec(NO_VALUE.stroke)![0];
const rules = Array.from([BASE_CSS, geoPainter.css, partitionPainter.css].join('\n').replace(/\/\*[^]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)).filter((m) => m[2]!.includes(LINE)).map((m) => m[1]!.trim());

/** A view of `spec` and its answer, painted, for as long as a test has a question of it. */
async function painted(spec: Spec, change: (r: Result) => Result = (r) => r): Promise<UaView> {
  const view = document.body.appendChild(new UaView()), said = new Promise<string>((done) => { for (const e of ['ua-drawn', 'ua-refused']) view.addEventListener(e, () => done(e)); });
  Object.assign(view, { spec, result: change(runQuery(spec.query, 'typical')), catalog });
  expect(await said).toBe('ua-drawn');
  return view;
}
/** What wears the outline in a view's own tree, by its node's key; a grid's dot is told from its cell. */
const wearing = (root: ShadowRoot) => rules.flatMap((of) => Array.from(root.querySelectorAll(of.replace('::before', '')), (el) => ({ el, key: el.getAttribute('data-key') + (of.endsWith('::before') ? ' (dot)' : '') })));
/** The keys of what wears it in a view of `spec` and its answer. */
async function outlined(spec: Spec, change?: (r: Result) => Result): Promise<string[]> {
  const view = await painted(spec, change), keys = wearing(view.shadowRoot!).map((w) => w.key);
  view.remove();
  return keys.sort();
}
/** An answer with nothing for `field` in the rows at `at`. */
const without = (field: string, ...at: number[]) => (r: Result): Result => ({ ...r, rows: r.rows.map((row, i) => (at.includes(i) ? { ...row, [field]: null } : row)) });
const spec = (query: Query, ...layers: Layer[]): Spec => ({ spec: 'view/0', query, layers });

/** The pairs of a grid that an answer has nothing for, by their keys: the ones it says so of, and the ones it has no row for. */
const empty = (r: Result, x: string, y: string, f: string) => [...new Set(r.rows.map((o) => o[x]))].flatMap((a) => [...new Set(r.rows.map((o) => o[y]))].flatMap((b) => (r.rows.some((o) => o[x] === a && o[y] === b && o[f] != null) ? [] : [a + ':' + b])));

describe('a place with no value', () => {
  const hours: Query = { metrics: ['visitors'], by: ['weekday', 'hour'], range: '28d' }, holed = without('visitors', 0, 40);
  const cell: Layer = { mark: 'cell', encode: { x: 'hour', y: 'weekday', color: 'visitors' } }, dot: Layer = { mark: 'dot', encode: { x: 'hour', y: 'weekday', size: 'visitors' } };
  const none = empty(holed(runQuery(hours, 'typical')), 'hour', 'weekday', 'visitors');

  it('is an outline in a grid, where the answer says nothing of a pair and where it has no row of it, and so is the swatch for it', async () => {
    expect(none.length).toBeGreaterThan(2);
    expect(await outlined(spec(hours, cell), holed)).toEqual([...none.map((k) => 'primary:cell:' + k), 'ramp:none'].sort());
  });
  it('is a ring for a dot of a grid, and its cell has a fill or an outline of its own', async () => {
    expect(await outlined(spec(hours, dot), holed)).toEqual(none.map((k) => `primary:dot:${k} (dot)`).sort());
    // The dots say one metric and the cells another, and only the dots have nothing to say.
    const both: Query = { ...hours, metrics: ['visitors', 'pageviews'] }, r = runQuery(both, 'typical'), gone = without('pageviews', 0)(r);
    const keys = await outlined(spec(both, cell, { ...dot, role: 'context', encode: { ...dot.encode, size: 'pageviews' } }), () => gone);
    expect(keys).toEqual([...empty(gone, 'hour', 'weekday', 'visitors').map((k) => 'primary:cell:' + k), ...empty(gone, 'hour', 'weekday', 'pageviews').map((k) => `primary:cell:${k} (dot)`), 'ramp:none'].sort());
  });
  it('is an outline for a bar or a dot a metric paints, which stands at its own value, and a fill again where the ramp is gone', async () => {
    const pages: Query = { metrics: ['visitors', 'page_conversion'], by: ['page'], range: '28d', limit: 8 }, at = (i: number) => runQuery(pages, 'typical').rows[i]!.page;
    const bar: Layer = { mark: 'bar', encode: { x: 'page', y: 'visitors', color: 'page_conversion' } };
    expect(await outlined(spec(pages, bar), without('page_conversion', 2))).toEqual(['primary:bar:' + at(2), 'ramp:none']);
    expect(await outlined(spec(pages, { ...bar, mark: 'dot' }), without('page_conversion', 2))).toEqual(['primary:dot:' + at(2), 'ramp:none']);
    // A plot too small for its ramp draws every mark in one paint, this one too.
    expect(SPLIT_PLAIN['[data-legend]:not([data-tone])']).toContain('--uav-plain: var(--uav-paint);');
    expect(NO_VALUE.box).toMatch(/^background: var\(--uav-plain, none\); box-shadow: inset 0 0 0 [^;]+ var\(--uav-plain, [^;]+;$/);
  });
  it('is an outline on a map, whether or not the answer has a row for the region, and the land under symbols is filled', async () => {
    const lands: Query = { metrics: ['visitors'], by: ['country'], range: '28d' }, map = (channel: string): Layer => ({ mark: 'geo', encode: { x: 'country', [channel]: 'visitors' } });
    const keys = await outlined(spec(lands, map('color')), without('visitors', 0)), code = runQuery(lands, 'typical').rows.map((r) => 'primary:geo:' + r.country);
    expect(keys).toContain(code[0]); expect(keys).toContain('ramp:none');
    expect(keys.filter((k) => code.slice(1).includes(k))).toEqual([]);
    expect(keys.length).toBeGreaterThan(100);
    expect(await outlined(spec(lands, map('size')))).toEqual([]);
  });
  it('is a whole outline on a map: it is drawn after every region that has a value, whose edge would lie on half of it', async () => {
    const lands: Query = { metrics: ['visitors'], by: ['country'], range: '28d' }, map = spec(lands, { mark: 'geo', encode: { x: 'country', color: 'visitors' } });
    const view = await painted(map, without('visitors', 0, 3)), root = view.shadowRoot!, order = [...root.querySelectorAll('.uav-plot > svg path')];
    const lines = wearing(root).map((w) => order.indexOf(w.el)).filter((i) => i >= 0), listed = [...root.querySelectorAll('.uav-regions > path')];
    // The two with a row and nothing in it are in the list still, and drawn last in it.
    expect(listed.length).toBe(runQuery(lands, 'typical').rows.length);
    expect(lines.filter((i) => listed.includes(order[i]!)).length).toBe(2);
    expect(Math.min(...lines)).toBeGreaterThan(Math.max(...order.flatMap((el, i) => (lines.includes(i) ? [] : [i]))));
    // What the pointer is over wears no edge, so none is drawn over the outlines for it. What the keys chose wears one.
    const over = () => root.querySelectorAll('.uav-over > path').length, one = listed.find((el) => el.hasAttribute('data-none'))!;
    for (const [how, n] of [['pointer', 0], ['keys', 1], [null, 0]] as const) { hold(one, how); await Promise.resolve(); expect(over(), String(how)).toBe(n); }
    view.remove();
  });
  it('is an outline in a treemap, and a box divided into others is their ground, and is filled', async () => {
    const one: Query = { metrics: ['pageviews', 'visitors'], by: ['channel'], range: '28d' }, box: Layer = { mark: 'partition', encode: { x: 'channel', size: 'pageviews', color: 'visitors' } };
    expect(await outlined(spec(one, box), without('visitors', 1))).toEqual(['primary:partition:' + runQuery(one, 'typical').rows[1]!.channel, 'ramp:none']);
    const two: Query = { metrics: ['pageviews', 'visitors'], by: ['section', 'page'], range: '28d' }, kids: Layer = { mark: 'partition', encode: { x: 'section', detail: 'page', size: 'pageviews', color: 'visitors' } };
    expect(await outlined(spec(two, kids))).toEqual([]);
    // A box inside another has the view's ground in it, and not the fill of the box it stands on.
    const { section, page } = runQuery(two, 'typical').rows[1]!;
    expect(await outlined(spec(two, kids), without('visitors', 1))).toEqual([`primary:partition:${section}:${page}`, 'ramp:none']);
    expect(partitionPainter.css).toMatch(/\.uav-kids i\[data-none\] \{ background: var\(--ua-charts-color-background, [^;]+\); \}/);
  });
  it('is not what a whole has left over: the cells of a hundred and the seats of a half circle that no row has are filled', async () => {
    const some: Query = { metrics: ['visitors'], by: ['channel'], range: '28d', limit: 2 };
    for (const unit of [{ mark: 'unit', encode: { x: 'visitors', color: 'channel' } }, { mark: 'unit', sweep: 'half', encode: { angle: 'visitors', color: 'channel' } }] as Layer[]) {
      expect(run(spec(some, unit), 700).ratio.nodes.filter((n) => n.key.includes('#rest') && n.paint === 'seq.none').length, unit.sweep).toBeGreaterThan(5);
      expect(await outlined(spec(some, unit)), unit.sweep).toEqual([]);
    }
  });
  it('weighs less than the frame of what is selected, which takes its line\'s place', () => {
    // Both are a shadow inside the edge. The one that asks for the state wins by its weight, wherever it is written.
    expect(rules.filter((of) => !of.includes('data-layout=') && !of.endsWith('::before'))).toEqual([':is(.uav-ramp, .uav-cells, .uav-bars, .uav-dots, .uav-points) i:where([data-none]:not([data-unit], [data-dot~="alone"]))']);
  });
});
