import { describe, expect, it } from 'vitest';
import { WORDS, buildScene, expand, facets, formatBin, formatDimension, formats, most, resolve, type DimensionDef, type Result, type Row, type SceneNode, type Spec } from '@unified-analytics/core';
import { catalog, facetSamples, moreSamples, runQuery, samples } from '@unified-analytics/fixtures';
import { readout, readoutAt, readoutLines } from '../packages/dom/src/keys.ts';

/* A row's value of a dimension may be null, or an empty string: the engine counted it and has no name for it. A dash is
 * what a view writes for a figure there is none of, so a name that was a dash read as one, and an empty string was a
 * blank beside its bar. Such a value is said in words, one entry of WORDS, wherever a value is said. */
const all = { ...samples, ...moreSamples }, none = [null, ''];
/** A sample's answer with one value of `d` called `to` in the rows and in the totals: the first in its own order that does not lead, since a leader with no name is not said. */
const called = (spec: Spec, d: string, to: Row[string]): Result => {
  const { query } = expand(spec), result = structuredClone(runQuery(query, 'typical')), of = result.totalsBy?.[d] ?? result.rows, top = most(of, query.metrics[0]!)![d], was = of.map((r) => r[d]).find((v) => v !== top);
  for (const r of [...result.rows, ...(result.totalsBy?.[d] ?? [])]) if (r[d] === was) r[d] = to;
  return result;
};
const texts = (spec: Spec, result: Result) => { const plan = resolve(spec, result, catalog); return { layout: plan.layout, prose: plan.text, nodes: buildScene(plan, expand(spec).query, result, catalog).nodes.filter((n): n is SceneNode & { text: string } => n.kind === 'text') }; };
const cases = Object.entries(all).flatMap(([name, s]) => (s.spec.query.by ?? []).filter((d) => catalog.dimensions[d]!.type === 'categorical').map((d) => [name, d] as const));
/* The parts that say the key of a value and not the value, until issue 9's ticks and legends say it: "null" there is theirs to mend. */
const KEYED = ['cartesian x-axis', 'cartesian legend', 'cartesian labels', 'matrix x-axis', 'matrix y-axis', 'rows legend'];

describe('a value with no name', () => {
  it('is "Unknown", of any kind of dimension, and a figure there is none of is still a dash', () => {
    const kinds: DimensionDef[] = [{ label: 'Channel', type: 'categorical' }, { label: 'Country', type: 'categorical', values: 'country' }, { label: 'Day', type: 'time' }, { label: 'Load time', type: 'number', unit: 's' }];
    for (const dim of kinds) expect(formatDimension(null, dim), dim.label).toBe('Unknown');
    for (const dim of kinds.slice(0, 2)) expect(formatDimension('', dim), dim.label).toBe('Unknown');
    expect([formatBin(null, null), formatBin(null, 10)]).toEqual(['Unknown', 'Unknown']);
    expect(formats().value(null, catalog.metrics.visitors!)).toBe('–');
    // It is a word of the view's own, so a container says it in its own.
    expect(formats('de', { unknown: 'Unbekannt' }).dimension(null, kinds[0]!)).toBe('Unbekannt');
  });
  it.each(cases)('%s by %s: the scene says what it says of a value the engine called by that word', (name, d) => {
    const spec = all[name]!.spec, said = texts(spec, called(spec, d, WORDS.unknown));
    for (const v of none) {
      const got = texts(spec, called(spec, d, v)), theirs = (n: SceneNode) => KEYED.includes(got.layout + ' ' + n.part);
      expect(got.prose).toBe(said.prose);
      expect(got.nodes.filter((n) => !theirs(n)).map((n) => [n.part, n.text])).toEqual(said.nodes.filter((n) => !theirs(n)).map((n) => [n.part, n.text]));
    }
  });
  it('is the title of its view in a facet, a time too', () => {
    for (const [name, { spec }] of Object.entries(facetSamples)) for (const v of none) expect(facets(spec, called(spec, spec.facet!, v), catalog).map((f) => [f.label, f.spec.title]), name).toContainEqual(['Unknown', 'Unknown']);
    const byDay: Spec = { spec: 'view/0', use: 'bar-list', facet: 'date.day', query: { metrics: ['visitors'], by: ['channel', 'date.day'], range: '28d' } };
    expect(facets(byDay, called(byDay, 'date.day', null), catalog).map((f) => f.label).slice(0, 3)).toEqual(['Unknown', 'Sep 9', 'Sep 10']);
  });
  it('is said by the readout of a row, of a point of several series, and of each series there', () => {
    const q = { metrics: ['visitors'], by: ['date.day', 'device'] }, rows = none.map((device) => ({ 'date.day': '2026-09-08', device, visitors: 5 }));
    for (const r of rows) expect(readout(r, q, catalog, [])).toBe('Sep 8, Unknown: Visitors 5');
    expect(readoutAt(rows, undefined, q, catalog, 'date.day', 'device')).toBe('Sep 8: Visitors (Unknown 5, Unknown 5)');
    expect(readoutLines(rows, undefined, q, catalog, 'date.day', 'device').lines.map((l) => l.name)).toEqual(['Unknown', 'Unknown']);
  });
});

/* What a `text` layer says is a value too. It printed the row's own field, so a null was the word "null". */
describe('a text layer', () => {
  const said = (text: string, rows: Row[], layers: Spec['layers'] = [{ mark: 'dot', encode: { x: 'visitors', y: 'revenue' } }, { mark: 'text', encode: { x: 'visitors', y: 'revenue', text } }]) => {
    const spec: Spec = { spec: 'view/0', query: { metrics: ['visitors', 'revenue'], by: ['page'] }, layers }, result: Result = { rows, totals: { visitors: 60, revenue: 60 }, meta: { compare: null, notes: [] } };
    return buildScene(resolve(spec, result, catalog), spec.query, result, catalog).nodes.flatMap((n) => (n.kind === 'text' && (n.part === 'point-labels' || n.part === 'rows') ? [n.text] : []));
  };
  const rows = (vs: Row[string][], more: (i: number) => Row = () => ({})): Row[] => vs.map((page, i) => ({ page, visitors: 10 * (i + 1), revenue: 10 * (i + 1), ...more(i) }));

  it('names a value with no name, at a point of a plot', () => {
    expect(said('page', rows(['/pricing', ...none]))).toEqual(['/pricing', 'Unknown', 'Unknown']);
  });
  it('says nothing of a figure there is none of at a point, as in a grid and on a map, and a dash in a column', () => {
    const some = rows(['/pricing', '/docs'], (i) => ({ 'visitors@share': i ? null : 5, 'page@note': i ? null : 'first' }));
    expect(said('visitors@share', some)).toEqual(['5']);
    expect(said('page@note', some)).toEqual(['first']);
    expect(said('page@note', some, [{ mark: 'text', encode: { y: 'page', text: 'page' } }, { mark: 'text', encode: { y: 'page', text: 'page@note' } }])).toEqual(['/pricing', 'first', '/docs', '–']);
  });
});
