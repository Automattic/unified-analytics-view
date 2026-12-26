// A total may be null, where the engine has no figure for the range, and a share is of the engine's total. `t[m] || 1`
// used to divide by one, and said a share of 431800%. With no total, or one of zero, no
// percentage is said and no segment has a length: the value is said in its place. The rows are never summed.
import { describe, expect, it } from 'vitest';
import { explain, type Catalog, type Result, type Row, type SceneNode, type Spec } from '@unified-analytics/core';
import { ofUnbounded } from './helpers.ts';

const catalog: Catalog = {
  metrics: { visitors: { label: 'Visitors', unit: 'count', polarity: 'up' } },
  dimensions: { channel: { label: 'Channel', type: 'categorical' }, hour: { label: 'Hour', type: 'categorical' }, day: { label: 'Day', type: 'time' } },
};
const rows = [{ channel: 'Search', visitors: 4318 }, { channel: 'Direct', visitors: 2000 }];
const pairs = [{ channel: 'Search', hour: '9', visitors: 4318 }, { channel: 'Direct', hour: '10', visitors: 2000 }];
const days = [{ day: '2026-10-01', channel: 'Search', visitors: 4318 }, { day: '2026-10-01', channel: 'Direct', visitors: 2000 }];
const totalsBy = { channel: rows, hour: [{ hour: '9', visitors: 4318 }, { hour: '10', visitors: 2000 }], day: [{ day: '2026-10-01', visitors: null }] };
const result = (rows: Row[], total: number | null, more: Partial<Result> = {}): Result => ({ rows, totals: { visitors: total }, meta: { range: '28d', compare: null, notes: [], empty: false }, ...more });
const view = (spec: Spec, res: Result) => { const { plan, scene } = ofUnbounded(spec, res, spec.query, catalog); return { text: plan.text, nodes: scene.nodes }; };
const q = { metrics: ['visitors'], by: ['channel'] };
const specs: Record<string, [Spec, Result['rows'], Partial<Result>]> = {
  band: [{ spec: 'view/0', use: 'share-bar', query: q }, rows, {}],
  pie: [{ spec: 'view/0', layers: [{ mark: 'arc', encode: { angle: 'visitors', color: 'channel' } }], query: q }, rows, {}],
  two: [{ spec: 'view/0', layers: [{ mark: 'bar', stack: 'normalize', encode: { x: 'hour', y: 'visitors', color: 'channel' } }], query: { metrics: ['visitors'], by: ['channel', 'hour'] } }, pairs, { totalsBy }],
  time: [{ spec: 'view/0', layers: [{ mark: 'bar', stack: 'normalize', encode: { x: 'day', y: 'visitors', color: 'channel' } }], query: { metrics: ['visitors'], by: ['day', 'channel'] } }, days, { totalsBy }],
  grid: [{ spec: 'view/0', layers: [{ mark: 'cell', encode: { x: 'hour', y: 'channel', color: 'visitors' } }], query: { metrics: ['visitors'], by: ['hour', 'channel'] } }, pairs, { totalsBy }],
};
const shown = (name: string, total: number | null) => { const [spec, rs, more] = specs[name]!, v = view(spec, result(rs, total, more)); return { ...v, said: [v.text, ...v.nodes.flatMap((n) => (n.kind === 'text' && /^(number|legend)/.test(n.part) ? [n.text] : []))].join(' | ') }; };
// What follows the number in the sentence: the leader of the query's first dimension, where it is categorical.
const leader: Record<string, string> = { band: ' The top channel is Search.', pie: ' The top channel is Search.', two: ' The top channel is Search.', time: '', grid: ' The top hour is 9.' };

/** What a band, a circle, a grid of glyphs or seats is drawn as: each thing's row, its share of the whole and its paint. */
const shape = (nodes: SceneNode[]) => nodes.flatMap((n) => (n.part === 'band' && n.kind === 'rect' ? [[n.row, n.w, n.paint]] : n.part === 'radial' && n.kind === 'arc' ? [[n.row, n.a1 - n.a0, n.paint]] : n.part === 'radial' && n.kind === 'circle' ? [[n.row, undefined, n.paint]] : []));

describe.each([[null], [0]])('a share view whose total is %s', (total) => {
  it.each(Object.keys(specs))('%s: says the value, and no percentage', (name) => {
    const v = shown(name, total);
    expect(v.text).toBe('Visitors: ' + (total == null ? 'no figure' : '0') + ' in the last 28 days.' + leader[name]);
    expect(v.said).not.toMatch(/%|NaN|Infinity|null/);
  });
  it('a band and a pie are drawn whole and painted as no value, since no segment has a length, and the legend says each value', () => {
    const band = shown('band', total).nodes, pie = shown('pie', total).nodes, texts = (ns: typeof band) => ns.flatMap((n) => (n.kind === 'text' && n.part !== 'number' ? [n.text] : []));
    expect(shape(band)).toEqual([['Search', 0, 'series.1'], ['Direct', 0, 'series.2'], [undefined, 1, 'seq.none']]);
    expect(shape(pie)).toEqual([['Search', 0, 'series.1'], ['Direct', 0, 'series.2'], [undefined, 1, 'seq.none']]);
    for (const ns of [band, pie]) expect(texts(ns)).toEqual(['Search', '4,318', 'Direct', '2,000', 'Search 4,318']);
    expect(band.find((n) => n.key === 'sub')).toMatchObject({ text: 'Top: Search' });
  });
  it('a donut keeps its hole, a half circle its half, and a circle divided twice is one shape with no second ring', () => {
    const arc = (more: object, encode: object = {}, by: string[] = ['channel']): Spec => ({ spec: 'view/0', layers: [{ mark: 'arc', encode: { angle: 'visitors', color: 'channel', ...encode }, ...more }], query: { metrics: ['visitors'], by } });
    const whole = (spec: Spec, rs = rows, more = {}) => { const ns = view(spec, result(rs, total, more)).nodes; expect(ns.filter((n) => n.kind === 'arc').flatMap((n) => [n.a0, n.a1, n.r0, n.r1]).every(Number.isFinite)).toBe(true); return ns.filter((n) => n.part === 'radial' && n.row == null); };
    expect(whole(arc({}, { radius: 0.6 }))).toMatchObject([{ key: 'primary:arc#rest', a0: 0, a1: 1, r0: 0.6, r1: 1, paint: 'seq.none', layer: 'data', role: 'primary' }]);
    expect(whole(arc({ sweep: 'half' }, { radius: 0.6 }))).toMatchObject([{ a0: -0.25, a1: 0.25, r0: 0.6, r1: 1, paint: 'seq.none' }]);
    expect(whole(arc({}, { radius: 0.3, detail: 'hour' }, ['channel', 'hour']), pairs, { totalsBy })).toMatchObject([{ a0: 0, a1: 1, r0: 0.3, r1: 1, paint: 'seq.none' }]);
  });
  it('a stack normalized over an x the engine totals as null stands at no height', () => {
    expect(shown('time', total).nodes.flatMap((n) => (n.kind === 'rect' && n.part === 'plot' ? [n.y] : []))).toEqual([0, 0]);
  });
});
it('with a total, a share is still said', () => {
  expect(shown('band', 6318).said).toBe('Visitors: 6,318 in the last 28 days. The top channel is Search, at 68%. | 6,318 | Search 68% | Search | 68% | Direct | 32% | Search 68%');
  expect(shown('grid', 6318).text).toBe('Visitors: 6,318 in the last 28 days. The top hour is 9.');
});

// Nothing is a share of a null (reference, section 4). A null divided by a total is 0, and a row with no figure read as
// one of none: "Direct 0%" in the legend, and "The top channel is Search, at 0%" where no row had a figure.
describe('a value there is none of, beside a total', () => {
  const unit: Spec = { spec: 'view/0', layers: [{ mark: 'unit', encode: { x: 'visitors', color: 'channel' } }], query: q };
  const seats: Spec = { spec: 'view/0', layers: [{ mark: 'unit', sweep: 'half', encode: { angle: 'visitors', color: 'channel' } }], query: q };
  const shares: [string, Spec][] = [['band', specs.band![0]], ['pie', specs.pie![0]], ['a grid of a hundred', unit], ['seats', seats]];
  const said = (spec: Spec, rs: Row[], more: Partial<Result> = {}) => { const v = view(spec, result(rs, 8000, more)); return { text: v.text, sub: v.nodes.flatMap((n) => (n.key === 'sub' && n.kind === 'text' ? [n.text] : [])), legend: v.nodes.flatMap((n) => (n.kind === 'text' && /^legend/.test(n.part) ? [n.text] : [])) }; };
  it.each(shares)('%s: is a dash in the legend, and a value of zero is still 0%%', (_, spec) => {
    expect(said(spec, [{ channel: 'Search', visitors: 4000 }, { channel: 'Direct', visitors: null }, { channel: 'Email', visitors: 0 }]).legend).toEqual(['Search', '50%', 'Direct', '–', 'Email', '0%', 'Search 50%']);
  });
  it.each(shares)('%s: leads nothing where no value has a figure, in the sentence, the note and the legend\'s one line', (_, spec) => {
    const none = said(spec, [{ channel: 'Search', visitors: null }, { channel: 'Direct', visitors: null }]);
    expect(none).toEqual({ text: 'Visitors: 8,000 in the last 28 days.', sub: [], legend: ['Search', '–', 'Direct', '–', 'Search –'] });
  });
  it('a divided list: the legend\'s one line has a dash', () => {
    const spec: Spec = { spec: 'view/0', layers: [{ mark: 'text', encode: { y: 'hour', text: 'hour' } }, { mark: 'bar', stack: 'zero', encode: { y: 'hour', x: 'visitors', color: 'channel' } }], query: { metrics: ['visitors'], by: ['hour', 'channel'] } };
    const v = view(spec, result(pairs, 8000, { totalsBy: { hour: totalsBy.hour, channel: rows.map((r) => ({ ...r, visitors: null })) } }));
    expect(v.nodes.find((n) => n.key === 'legend-top')).toMatchObject({ text: 'Search –' });
  });
});

// A share view with no share to draw is one empty shape, as a grid of a hundred has been: a blank said nothing of what
// was meant to be there. It is one thing painted as no value, and no part of it is any row's.
describe('a share view with no share to draw', () => {
  const none = rows.map((r) => ({ ...r, visitors: null })), zero = rows.map((r) => ({ ...r, visitors: 0 }));
  const unit: Spec = { spec: 'view/0', layers: [{ mark: 'unit', encode: { x: 'visitors', color: 'channel' } }], query: q };
  const seats: Spec = { spec: 'view/0', layers: [{ mark: 'unit', sweep: 'half', encode: { angle: 'visitors', color: 'channel' } }], query: q };
  const all: [string, Spec, number][] = [['band', specs.band![0], 1], ['pie', specs.pie![0], 1], ['a grid of a hundred', unit, 100], ['seats', seats, 100]];
  const cases: [string, Row[], number | null][] = [['no total and no value', none, null], ['a total of zero', zero, 0], ['a total, and no row with a value', none, 6318]];
  it.each(all.flatMap(([name, spec, n]) => cases.map(([what, rs, total]) => [name, what, spec, n, rs, total] as const)))('%s, with %s: is drawn whole and painted as no value', (_, _what, spec, n, rs, total) => {
    const drawn = shape(view(spec, result([...rs], total)).nodes), rest = drawn.filter(([row]) => row == null);
    expect(rest.length).toBe(n);
    for (const [, , paint] of rest) expect(paint).toBe('seq.none');
    for (const [, share] of drawn.filter(([row]) => row != null)) expect(share).toBe(0);
  });
  it('with a share to draw, there is no such shape, though the rows leave some of the total', () => {
    for (const name of ['band', 'pie']) expect(shape(view(specs[name]![0], result([rows[0]!, none[1]!], 6318)).nodes).map(([row]) => row)).toEqual(['Search', 'Direct']);
    expect(shape(view(seats, result(rows, null)).nodes).every(([row]) => row != null)).toBe(true);           // seats are each row's own value, so they need no total
  });
  it('says why, and what would change it', () => {
    const why = (spec: Spec, rs: Row[], total: number | null) => explain(spec, result([...rs], total), catalog).entries.filter((e) => /no value/.test(e.what));
    expect(why(specs.band![0], rows, null)).toEqual([{ part: 'band', what: 'drawn whole, in the paint of no value', from: 'use "share-bar": layers[0].encode.x', why: 'a segment is its share of the engine\'s total of "visitors", and the result has no total. The legend says each value', lever: 'have the engine send a total of "visitors"' }]);
    expect(why(specs.pie![0], zero, 0)).toEqual([{ part: 'radial', what: 'drawn whole, in the paint of no value', from: 'layers[0].encode.angle', why: 'a segment is its share of the engine\'s total of "visitors", and that total is 0. The legend says each value' }]);
    expect(why(seats, none, 6318)).toMatchObject([{ part: 'radial', why: 'a segment is its share of the engine\'s total of "visitors", and no row has a value above 0. The legend says each value' }]);
    expect(why(specs.band![0], rows, 6318)).toEqual([]);
    expect(why(seats, rows, null)).toEqual([]);
  });
});
