import { describe, expect, it } from 'vitest';
import { buildScene, expand, explain, resolve, type Result, type Row, type Spec } from '@unified-analytics/core';
import { catalog, moreSamples, runQuery, samples } from '@unified-analytics/fixtures';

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
