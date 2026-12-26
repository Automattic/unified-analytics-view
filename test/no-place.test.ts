import { describe, expect, it } from 'vitest';
import { buildScene, expand, explain, facets, resolve, type CircleNode, type Result, type Row, type Spec } from '@unified-analytics/core';
import { catalog, facetSamples, moreSamples, runQuery, samples } from '@unified-analytics/fixtures';

/* A row with no value along a time or a quantity. A null is no value and never zero (reference, section 4), so such a
 * row has no place there, as one with no value on y has none up a plot: it is no mark's, and no scale's. It was drawn
 * at 0, which put a bin that was never measured at the axis's foot, or refused by a tick that could not say its date.
 * A category has a place for no value, named as one, so nothing here is of a category. */
const all = { ...samples, ...moreSamples };
const answer = (spec: Spec): Result => structuredClone(runQuery(expand(spec).query, 'typical'));
const drawn = (spec: Spec, result: Result) => { const plan = resolve(spec, result, catalog); return { plan, scene: buildScene(plan, expand(spec).query, result, catalog) }; };
/** The fields a row stands by: a time or a number on a plot's x or a grid's sides, and a plot's metric on x. */
const measured = (spec: Spec): string[] => {
  const { layout, layers } = resolve(spec, answer(spec), catalog);
  if (layout !== 'cartesian' && layout !== 'matrix') return [];
  const on = layers.flatMap((l) => (l.encode?.x2 != null ? [] : layout === 'matrix' ? [l.encode?.x, l.encode?.y] : [l.encode?.x])).filter((f): f is string => typeof f === 'string');
  return [...new Set(on)].filter((f) => (f in catalog.metrics ? layout === 'cartesian' : catalog.dimensions[f]!.type !== 'categorical'));
};
/** The sample's answer with one row that has no value of `f`, and the same answer without that row. */
const without = (spec: Spec, f: string, i: number) => {
  const gap = answer(spec), cut = answer(spec), row = gap.rows[i]!;
  for (const k of Object.keys(row)) if (k === f || k === f + '@end') row[k] = null;
  cut.rows.splice(i, 1);
  return { gap, cut };
};
const cases = Object.entries(all).flatMap(([name, s]) => measured(s.spec).map((f) => [name, f] as const));

describe('a row with no value along a time or a quantity', () => {
  it('is asked of every plot and grid that has one', () => {
    expect(cases.map(([name]) => name)).toEqual(expect.arrayContaining(['trend', 'series', 'histogram', 'density', 'overlap', 'scatter', 'rug', 'fitted', 'calendar', 'stripes', 'bins2d']));
  });
  it.each(cases)('%s by %s: the view is drawn as it is without the row', (name, f) => {
    const spec = all[name]!.spec, n = answer(spec).rows.length;
    // The first row too: a plot reads off it whether its bins have ends.
    for (const i of [0, Math.floor(n / 2), n - 1]) {
      const { gap, cut } = without(spec, f, i), a = drawn(spec, gap), b = drawn(spec, cut);
      expect(a.scene).toEqual(b.scene);
      expect(a.plan).toEqual(b.plan);
    }
  });
  it.each(cases)('%s by %s: with no such value in any row there is no mark, and nothing at no place', (name, f) => {
    const spec = all[name]!.spec, result = answer(spec);
    for (const r of result.rows) for (const k of Object.keys(r)) if (k === f || k === f + '@end') r[k] = null;
    const { scene } = drawn(spec, result);
    expect(scene.nodes.filter((n) => n.layer === 'data' && 'row' in n && n.row != null)).toEqual([]);
    expect(JSON.stringify(scene)).not.toMatch(/NaN|"null"/);
  });
  it('may be several in columns as wide as their shares, which refuse a second row for a pair that has a place', () => {
    const { spec: channels } = moreSamples.marimekko!, x = 'date.day', by = [x, 'device'];
    const spec: Spec = { ...channels, layers: channels.layers!.map((l) => ({ ...l, encode: { ...l.encode, x } })), query: { ...channels.query, by, range: '7d' } }, result = answer(spec), row = result.rows[0]!;
    const two = { ...result, rows: [{ ...row, [x]: null }, { ...row, [x]: null }, ...result.rows] };
    expect(drawn(spec, two).scene).toEqual(drawn(spec, result).scene);
    expect(() => drawn(spec, { ...two, rows: [...two.rows, row] })).toThrow('Rows 3 and ' + (two.rows.length + 1) + ' of the result are both of the "date.day" ' + JSON.stringify(row[x]) + ' and the "device" ' + JSON.stringify(row.device) + ', and a column as wide as its share has one place for the two.');
  });
  it('explain() says how many there are, and along what', () => {
    const spec = moreSamples.histogram!.spec, { gap } = without(spec, 'load_time', 3), n = gap.rows.length;
    const said = (result: Result) => explain(spec, result, catalog).entries.filter((b) => /not drawn/.test(b.what));
    expect(said(gap)).toEqual([{ what: '1 of ' + n + ' rows not drawn', from: 'result', why: 'it has no "load_time", and a row stands along that axis at its value of it. The table lists it', lever: 'have the engine send its "load_time"' }]);
    gap.rows[5]!.load_time = null;
    expect(said(gap)).toEqual([{ what: '2 of ' + n + ' rows not drawn', from: 'result', why: 'they have no "load_time", and a row stands along that axis at its value of it. The table lists them', lever: 'have the engine send their "load_time"' }]);
    expect(said(answer(spec))).toEqual([]);
    // A list has a row for every one of its values, and so has a category a place: neither says anything of them.
    for (const [name, f] of [['pages', 'page'], ['grouped', 'channel']] as const) { const result = answer(all[name]!.spec); (result.rows[2] as Row)[f] = null; expect(explain(all[name]!.spec, result, catalog).entries.filter((b) => /not drawn/.test(b.what))).toEqual([]); }
  });
});

/* A value that the rows have and the engine's totals leave out. The totals say the order of a dimension's values, and
 * what is not in them went without a word: a series, a row of a grid, a view of a facet. It is drawn after the ones they
 * say. A mark whose place is the total itself has none, and is refused, as a treemap's box is. */
describe('a value the engine\'s totals leave out', () => {
  const cut = (result: Result, d: string) => { const v = result.totalsBy![d]![1]![d]; return { v, result: { ...result, totalsBy: { ...result.totalsBy, [d]: result.totalsBy![d]!.filter((r) => r[d] !== v) } } }; };
  const marks = (spec: Spec, result: Result) => drawn(spec, result).scene.nodes.filter((n) => n.layer === 'data' && n.kind !== 'text').map((n) => n.key).sort();
  const pairs = Object.entries(all).flatMap(([name, s]) => (s.spec.query.by?.length === 2 ? s.spec.query.by.map((d) => [name, d] as const) : []));
  // What is as wide, as tall or as long as the total for a value of the dimension, or is a share of it.
  const placed: Record<string, string> = { 'treemap section': 'no box to put it in', 'sunburst device': 'no segment to divide', 'marimekko channel': 'nothing for it to be a share of', 'sankey channel': 'no node to run it from', 'sankey landing': 'no node to run it to' };

  it.each(pairs)('%s by %s: every row is still drawn, or the value is refused by name', (name, d) => {
    const spec = all[name]!.spec, whole = answer(spec), { v, result } = cut(whole, d), so = placed[name + ' ' + d];
    if (so) expect(() => drawn(spec, result)).toThrow('The result has a row for the "' + d + '" "' + v + '", and totalsBy["' + d + '"] has no total for it, so there is ' + so + '. Return a total for every "' + d + '" the rows hold.');
    else expect(marks(spec, result)).toEqual(marks(spec, whole));
  });
  it('is refused in a list whose bars are shares of its row\'s total, as in a plot', () => {
    const { spec } = moreSamples.divided!, shares = { ...spec, layers: spec.layers!.map((l) => (l.mark === 'bar' ? { ...l, stack: 'normalize' as const } : l)) }, { v, result } = cut(answer(spec), 'channel');
    expect(() => drawn(shares, result)).toThrow('The result has a row for the "channel" "' + v + '", and totalsBy["channel"] has no total for it, so there is nothing for it to be a share of. Return a total for every "channel" the rows hold.');
    expect(marks(shares, answer(spec))).toEqual(marks(spec, answer(spec)));
  });
  it('comes after the values the totals say, and leaves their paint as it was', () => {
    const spec = moreSamples.series!.spec, { v, result } = cut(answer(spec), 'device');
    expect(drawn(spec, result).scene.series).toEqual([...result.totalsBy!.device!.map((r) => r.device), v]);
  });
  it('has a view in a facet, which says its total is not known', () => {
    for (const [name, { spec }] of Object.entries(facetSamples).filter(([, s]) => s.spec.query.by!.length === 2)) {
      const { v, result } = cut(structuredClone(runQuery(spec.query)), spec.facet!), views = facets(spec, result, catalog);
      expect(views.at(-1)!.key, name).toBe(v);
      expect(views.at(-1)!.result.rows.length, name).toBeGreaterThan(0);
      expect(Object.values(views.at(-1)!.result.totals).every((t) => t === null), name).toBe(true);
    }
  });
});

/* A dot sized by a metric that its row has no figure for. It has its place, by its two others, and no size: the least
 * step is a figure's, and says a little where nothing is known. So it is drawn with no size, as a grid draws one, and in
 * no one's colour. */
describe('a dot with no value for its size', () => {
  const { spec } = moreSamples.bubble!, whole = answer(spec), f = spec.layers!.find((l) => l.mark === 'dot')!.encode!.size as string, result = { ...whole, rows: whole.rows.map((r, i) => (i ? r : { ...r, [f]: null })) };
  const dots = (r: Result) => drawn(spec, r).scene.nodes.filter((n): n is CircleNode => n.kind === 'circle' && n.part === 'points');
  it('has no size, and is in muted ink, where it stands', () => {
    const [none, ...rest] = dots(result), [was, ...others] = dots(whole);
    expect(was!.size).toBeGreaterThan(0);
    expect([none!.key, none!.x, none!.y, none!.size, none!.paint, none!.opacity]).toEqual([was!.key, was!.x, was!.y, undefined, 'ink.muted', undefined]);
    expect(rest.map((n) => n.paint)).toEqual(others.map((n) => n.paint));
    expect(rest.every((n) => n.size! >= 1)).toBe(true);
  });
});
