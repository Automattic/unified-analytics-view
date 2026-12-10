import { describe, expect, it } from 'vitest';
import { WASH, nodePaint } from '@unified-analytics/dom';
import { buildScene, resolve, type Catalog, type Layer, type Result, type Spec } from '@unified-analytics/core';

/* What the sidebar test case asked of the grammar: a metric's unit in every place its value is said, a mark painted
 * by which way its metric went, and rows painted by a field. On a catalog and results of its own. */
const catalog: Catalog = {
  metrics: {
    engaged: { label: 'Engaged time', unit: 's', polarity: 'up' },
    finished: { label: 'Read to the end', unit: 'ratio', polarity: 'up' },
    bounces: { label: 'Bounces', unit: 'count', polarity: 'down' },
    visitors: { label: 'Visitors', unit: 'count', polarity: 'none' },
  },
  dimensions: { 'date.day': { label: 'Day', type: 'time' }, source: { label: 'Source', type: 'categorical' } },
};
const days = (m: string, values: number[], now: number, before: number | null): Result => ({
  rows: values.map((v, i) => ({ 'date.day': '2026-10-0' + (i + 1), [m]: v, [m + '@previous']: v })), totals: { [m]: now, [m + '@previous']: before }, meta: { range: '3d', compare: 'previous', notes: [] } });
const trend = (m: string, paint?: string): Spec => ({ query: { metrics: [m], by: ['date.day'], range: '3d', compare: 'previous' }, layers: [{ mark: 'line', encode: { x: 'date.day', y: m }, ...(paint && { paint }) }] });
const scene = (spec: Spec, result: Result, w = 500) => { const plan = resolve(spec, result, catalog); return { plan, scene: buildScene(plan, spec.query, result, catalog) }; };
const text = (s: ReturnType<typeof scene>, key: string) => { const n = s.scene.nodes.find((x) => x.key === key); return n && n.kind === 'text' ? n.text : undefined; };

describe('a metric\'s unit', () => {
  it('is in the tldr value, the axis and the prose, for a time and for a rate', () => {
    const time = scene(trend('engaged'), days('engaged', [200, 228, 240], 228, 209));
    expect(text(time, 'value')).toBe('3m 48s');
    expect(time.scene.nodes.filter((n) => n.part === 'y-axis' && n.kind === 'text').map((n) => (n as { text: string }).text)).toContain('1m 40s');
    expect(time.plan.text).toContain('Engaged time: 3m 48s');
    const rate = scene(trend('finished'), days('finished', [0.4, 0.38, 0.36], 0.38, 0.396));
    expect(text(rate, 'value')).toBe('38%');
    expect(rate.scene.nodes.filter((n) => n.part === 'y-axis' && n.kind === 'text').map((n) => (n as { text: string }).text)).toContain('40%');
  });
});

describe('paint: "delta"', () => {
  const paint = (m: string, now: number, before: number | null, p = 'delta') => scene(trend(m, p), days(m, [1, 2, 3], now, before)).scene.nodes.find((n) => n.kind === 'path')!.paint;
  it('is good or bad by which way the metric went and which way is better', () => {
    expect(paint('engaged', 228, 209)).toBe('delta.good');
    expect(paint('engaged', 200, 209)).toBe('delta.bad');
    expect(paint('bounces', 228, 209)).toBe('delta.bad');
  });
  it('is the layer\'s own paint where there is no change to judge', () => {
    expect(paint('visitors', 228, 209)).toBe('series.1');   // no way is better
    expect(paint('engaged', 228, null)).toBe('series.1');   // no prior period
    expect(paint('engaged', 209, 209)).toBe('series.1');    // no change
    expect(paint('engaged', 228, 209, 'series.3')).toBe('series.3');
  });
});

describe('color in rows', () => {
  const result: Result = { rows: [['Search', 'Other', 40], ['AI assistants', 'Watched', 8], ['Direct', 'Other', 10]].map(([source, kind, visitors]) => ({ source, 'source@kind': kind, visitors })),
    totals: { visitors: 58 }, meta: { range: '3d', compare: null, notes: [] } };
  const list = (color: string): Spec => ({ query: { metrics: ['visitors'], by: ['source'], range: '3d' }, layers: [{ mark: 'bar', encode: { y: 'source', x: 'visitors', color } }, { mark: 'text', encode: { y: 'source', text: 'source' } }] as Layer[] });
  const bars = (color: string) => scene(list(color), result).scene.nodes.filter((n) => n.kind === 'rect').map((n) => n.paint);
  it('the rows\' own dimension is a colour for each row', () => expect(bars('source')).toEqual(['series.1', 'series.2', 'series.3']));
  it('a companion of it paints the rows that share a value alike', () => expect(bars('source@kind')).toEqual(['series.1', 'series.2', 'series.1']));
  it('a metric paints each row a step of the ramp by its value, and the ramp is the key (Decided 97)', () => {
    const drawn = scene(list('visitors'), result).scene;
    expect(drawn.nodes.filter((n) => n.kind === 'rect' && n.part === 'rows').map((n) => n.paint)).toEqual(['seq.10', 'seq.1', 'seq.1']);
    expect(drawn.nodes.filter((n) => n.kind === 'rect' && n.part === 'rows').every((n) => n.legend && n.tone == null)).toBe(true);
    expect(drawn.parts).toContain('ramp');
  });
  it('a dot by detail is a step for its own pair\'s value, and the ramp is of the pairs', () => {
    const long: Result = { rows: [['Search', '2026-10-01', 1], ['Search', '2026-10-02', 9], ['Direct', '2026-10-01', 5], ['Direct', '2026-10-02', 5]].map(([source, day, visitors]) => ({ source, 'date.day': day, visitors })),
      totals: { visitors: 20 }, totalsBy: { source: [{ source: 'Search', visitors: 10 }, { source: 'Direct', visitors: 10 }] }, meta: { range: '3d', compare: null, notes: [] } };
    const spec: Spec = { query: { metrics: ['visitors'], by: ['source', 'date.day'], range: '3d' }, layers: [{ mark: 'dot', encode: { y: 'source', x: 'visitors', color: 'visitors', detail: 'date.day' } }, { mark: 'text', encode: { y: 'source', text: 'source' } }] as Layer[] };
    const dots = scene(spec, long).scene.nodes.filter((n) => n.part === 'rows' && n.kind !== 'row' && n.kind !== 'text');
    expect(dots.map((n) => n.paint)).toEqual(['seq.1', 'seq.10', 'seq.6', 'seq.6']);
    expect(dots.every((n) => n.legend)).toBe(true);
  });
  it('a previous period keeps the compare paint, under a current bar shaded by its value', () => {
    const before: Result = { ...result, rows: result.rows.map((r) => ({ ...r, 'visitors@previous': (r.visitors as number) / 2 })), totals: { visitors: 58, 'visitors@previous': 29 }, meta: { ...result.meta, compare: 'previous' } };
    const spec: Spec = { query: { metrics: ['visitors'], by: ['source'], range: '3d', compare: 'previous' }, layers: [{ mark: 'bar', encode: { y: 'source', x: 'visitors', color: 'visitors' }, series: 'previous' }, { mark: 'bar', encode: { y: 'source', x: 'visitors', color: 'visitors' } }] as Layer[] };
    const paints = scene(spec, before).scene.nodes.filter((n) => n.kind === 'rect' && n.row === 'Search').map((n) => [n.key.split(':')[0], n.paint]);
    expect(paints).toEqual([['comparison', 'compare'], ['primary', 'seq.10']]);
  });
  it('a range\'s bands are no marks a ramp could key', () => {
    const ranged: Spec = { query: { metrics: ['visitors'], by: ['source'], range: '3d' }, layers: [{ mark: 'bar', encode: { y: 'source', color: 'visitors' } }, { mark: 'tick', encode: { y: 'source', x: 'visitors' } }] as Layer[] };
    expect(scene(ranged, result).scene.parts).not.toContain('ramp');
  });
  it('anything else is an error that names the fix', () => {
    const by = { query: { metrics: ['visitors'], by: ['source', 'date.day'], range: '3d' } };
    expect(() => scene({ ...list('date.day'), ...by }, result)).toThrow(/Encode "source" or one of the query's metrics on color, or remove it/);
    // A tick takes no metric on color in a list, so the fix does not name one.
    expect(() => scene({ ...by, layers: [{ mark: 'tick', encode: { y: 'source', x: 'visitors', color: 'date.day' } }] as Layer[] }, result)).toThrow(/for rows that go together\. Encode "source" on color, or remove it\.$/);
  });
});

describe('a tint, and text in a series colour', () => {
  const visitors = (use: string, by: string): Spec => ({ use, query: { metrics: ['visitors'], by: [by], range: '3d' } });
  const flat: Result = { rows: [{ 'date.day': '2026-10-01', source: 'Search', visitors: 4 }, { 'date.day': '2026-10-02', source: 'Direct', visitors: 6 }], totals: { visitors: 10 }, meta: { range: '3d', compare: null, notes: [] } };
  it('the fill under a line and a row\'s bar behind its label are tints, and the line is not', () => {
    const plot = scene(visitors('line', 'date.day'), flat).scene.nodes.filter((n) => n.kind === 'path').map((n) => [n.key, n.tone]);
    expect(plot).toEqual([['context:area', 'soft'], ['primary:line', undefined]]);
    expect(scene(visitors('bar-list', 'source'), flat).scene.nodes.filter((n) => n.kind === 'rect').every((n) => n.tone === 'soft')).toBe(true);
  });
  it('a tint is the paint\'s soft colour, seen through, and the paint at its opacity where the tokens have none', () => {
    // The theme's tint is mixed toward transparent: an opaque one would hide what it lies on, a second band of a fan or the bars under a band.
    // With no token, the paint is at the node's own opacity, 20%, once the two shares are taken together.
    expect(nodePaint({ paint: 'series.2', kind: 'rect', tone: 'soft', opacity: 0.2 })).toBe('color-mix(in srgb, var(--ua-charts-color-series-2-soft, color-mix(in srgb, var(--ua-charts-color-series-2, var(--uav-series-2, #5aa61b)) 28.57%, transparent)) 70%, transparent)');
    // What shows of the paint is the two shares together: the node's own opacity, and no more than WASH of any tint.
    const shown = (opacity?: number) => nodePaint({ paint: 'series.2', kind: 'rect', tone: 'soft', ...(opacity != null && { opacity }) }).match(/[\d.]+(?=%)/g)!.map(Number).reduce((a, b) => a * b / 100);
    expect(shown(0.14)).toBeCloseTo(14, 1);
    expect(shown(0.35)).toBeCloseTo(35, 1);
    expect(shown()).toBeCloseTo(WASH * 100, 1);
    expect(nodePaint({ paint: 'series.2', kind: 'rect', opacity: 0.4 })).toBe('var(--ua-charts-color-series-2, var(--uav-series-2, #5aa61b))');
  });
  it('text in a series colour takes the step for text, and other text its own paint', () => {
    expect(nodePaint({ paint: 'series.3', kind: 'text' })).toBe('var(--ua-charts-color-series-3-text, var(--ua-charts-color-series-3, color-mix(in srgb, var(--uav-series-3, #7d8df2) 60%, currentColor)))');
    expect(nodePaint({ paint: 'ink.muted', kind: 'text' })).toBe(nodePaint({ paint: 'ink.muted', kind: 'rect' }));
  });
});
