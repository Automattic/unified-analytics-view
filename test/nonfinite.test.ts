import { describe, expect, it } from 'vitest';
import { buildScene, expand, facets, resolve } from '@unified-analytics/core';
import type { Result, Row } from '@unified-analytics/core';
import { catalog, facetSamples, moreSamples, runQuery, samples } from '@unified-analytics/fixtures';
import { errOf as err } from './helpers.ts';

// A metric's value is a finite number or null. Anything else used to reach a line's `d`, a bar's ratios and the tldr
// value as "NaN"; it is refused once, in buildScene (checkValues in packages/core/src/scene.ts), which resolve() goes through.
const spec = samples.trend!.spec, q = spec.query;
const fresh = (): Result => structuredClone(runQuery(q, 'typical'));
const rest = ', and a metric\'s value is a finite number or null. Send null from the query layer where there is no figure: it is drawn as a gap and written as a dash.';
const scene = (result: Result) => { const plan = resolve(spec, result, catalog); return { plan, scene: buildScene(plan, q, result, catalog) }; };
// JSON writes NaN as null, so the numbers are looked at themselves.
const numbers = (v: unknown): number[] => (typeof v === 'number' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(numbers) : []);

describe('a value that is not a finite number', () => {
  it.each([[NaN, 'NaN'], [Infinity, 'Infinity'], [-Infinity, '-Infinity'], ['abc', '"abc"'], [undefined, 'undefined']])('%s in a row is refused, by field and row', (v, said) => {
    const result = fresh();
    result.rows[2]!.visitors = v as number;
    expect(err(() => resolve(spec, result, catalog))).toBe('The result has "visitors": ' + said + ' in row 3' + rest);
  });
  it('is refused in the totals, in a companion and in totalsBy, and by buildScene called alone', () => {
    const plan = resolve(spec, fresh(), catalog);
    const put = (at: (r: Result) => Row, f: string) => { const result = fresh(); at(result)[f] = NaN; return err(() => buildScene(plan, q, result, catalog)); };
    expect(put((r) => r.totals, 'visitors')).toBe('The result has "visitors": NaN in its totals' + rest);
    expect(put((r) => r.rows[0]!, 'visitors@previous')).toBe('The result has "visitors@previous": NaN in row 1' + rest);
    expect(put((r) => (r.totalsBy = { channel: [{ channel: 'Search' }, {}] }).channel[1]!, 'visitors')).toBe('The result has "visitors": NaN in row 2 of totalsBy["channel"]' + rest);
  });
  it('null is still no value: a gap in the line, a dash for the number, and no NaN anywhere in the scene', () => {
    const result = fresh();
    result.rows[2]!.visitors = null;
    result.totals.visitors = null;
    const { plan, scene: s } = scene(result);
    expect(numbers(s.nodes).every(Number.isFinite)).toBe(true);
    expect(JSON.stringify(s.nodes) + plan.text).not.toMatch(/NaN|Infinity/);
    expect(s.nodes.find((n) => n.key === 'value')).toMatchObject({ text: '–' });
  });
  // A number dimension is a bin on a linear x, with its `@end` beside it: the same rule, since the scale is made of them.
  it.each([[NaN, 'NaN'], [Infinity, 'Infinity'], ['abc', '"abc"'], [undefined, 'undefined']])('%s in a number dimension, or in its end, is refused by field and row', (v, said) => {
    const h = moreSamples.histogram!.spec, tail = ', and a number dimension\'s value is a finite number or null. Send the bin\'s start and end as numbers from the query layer, or give the dimension "type": "categorical" in the catalog where its values are names.';
    for (const f of ['load_time', 'load_time@end']) {
      const result = structuredClone(runQuery(h.query, 'typical'));
      result.rows[1]![f] = v as number;
      expect(err(() => resolve(h, result, catalog))).toBe('The result has "' + f + '": ' + said + ' in row 2' + tail);
    }
  });
  it('null in a number dimension is still no value, as it was: no NaN in the scene', () => {
    const h = moreSamples.histogram!.spec, result = structuredClone(runQuery(h.query, 'typical'));
    result.rows[1]!.load_time = null;
    result.rows[2]!['load_time@end'] = null;
    const plan = resolve(h, result, catalog), s = buildScene(plan, h.query, result, catalog);
    expect(numbers(s.nodes).every(Number.isFinite)).toBe(true);
  });
  it('a dimension\'s value is not a metric\'s, and is written as it comes', () => {
    const result = runQuery(samples.pages!.spec.query, 'typical');
    result.rows[0]!.page = 'NaN';
    expect(() => resolve(samples.pages!.spec, result, catalog)).not.toThrow();
  });
});

// A row has a value for each of the query's dimensions and metrics, and null is one. A key that is not there is a field
// lost on the way: read past, it was "undefined" on an axis, a bar at no place, or a share of "NaN%", by what drew it.
describe('a row that lacks a field of the query', () => {
  const metric = ' of the query\'s metrics. Send null from the query layer where there is no figure: it is drawn as a gap and written as a dash.';
  const dimension = ' of the query\'s dimensions. Send null from the query layer where the row has no value of it.';
  const all = { ...samples, ...moreSamples };
  it.each(Object.keys(all))('%s is refused by field and row, past the first row as in it', (name) => {
    const s = all[name]!.spec, query = expand(s).query;
    for (const i of [0, 2]) for (const [fields, tail] of [[query.by || [], dimension], [query.metrics, metric]] as const) for (const f of fields) {
      const result = structuredClone(runQuery(query, 'typical'));
      if (!result.rows[i]) continue;
      delete result.rows[i]![f];
      expect(err(() => resolve(s, result, catalog))).toBe('The result has no "' + f + '" in row ' + (i + 1) + ', and a row has a value for each' + tail);
    }
  });
  it('is refused in the totals, and in the totals for each value of a dimension the query is by', () => {
    const result = fresh();
    delete result.totals.visitors;
    expect(err(() => resolve(spec, result, catalog))).toBe('The result has no "visitors" in its totals, and they have a value for each' + metric);
    const two = moreSamples.marimekko!.spec, split = structuredClone(runQuery(two.query, 'typical')), [, d] = two.query.by!;
    delete split.totalsBy![d!]![1]!.visitors;
    expect(err(() => resolve(two, split, catalog))).toBe('The result has no "visitors" in row 2 of totalsBy["' + d + '"], and a row has a value for each' + metric);
  });
  it('is refused by a facet, by the row it is in the whole answer', () => {
    const multiples = facetSamples.multiples!.spec, f = multiples.facet as string;
    for (const [field, tail] of [[f, dimension], [multiples.query.metrics[0]!, metric]] as const) {
      const result = structuredClone(runQuery(multiples.query, 'typical')), last = result.rows.length;
      delete result.rows[last - 1]![field];
      expect(err(() => facets(multiples, result, catalog))).toBe('The result has no "' + field + '" in row ' + last + ', and a row has a value for each' + tail);
    }
  });
  it('a companion is not asked for: the period before is rightly missing from a row that is new', () => {
    const s = moreSamples.league!.spec, result = structuredClone(runQuery(expand(s).query, 'typical')), previous = expand(s).query.metrics[0] + '@previous';
    expect(Object.keys(result.rows[2]!)).toContain(previous);
    delete result.rows[2]![previous];
    const plan = resolve(s, result, catalog), said = JSON.stringify(buildScene(plan, expand(s).query, result, catalog).nodes);
    expect(said).not.toMatch(/NaN|undefined/);
  });
});

describe('an answer missing a part', () => {
  it.each([['rows', 'its rows, a list with one for each value of the query\'s dimensions'], ['totals', 'each metric\'s total over every row it stands for, or null where the engine has none'], ['meta', 'what it is of: its range, its comparison, its notes and the filter it applied']])('with no "%s" is refused, naming what to send', (part, what) => {
    const result = fresh() as unknown as Record<string, unknown>;
    delete result[part];
    expect(err(() => resolve(spec, result as unknown as Result, catalog))).toBe('The result has no "' + part + '". An answer is { rows, totals, meta }: send "' + part + '" as ' + what + ' (reference, section 5).');
    result[part] = part === 'rows' ? {} : [];
    expect(err(() => resolve(spec, result as unknown as Result, catalog))).toBe('The result\'s "' + part + '" is ' + (part === 'rows' ? 'an object' : 'a list') + '. An answer is { rows, totals, meta }: send "' + part + '" as ' + what + ' (reference, section 5).');
  });
  it('is refused by a facet as by a view', () => {
    const multiples = facetSamples.multiples!.spec, result = structuredClone(runQuery(multiples.query, 'typical')) as unknown as Record<string, unknown>;
    delete result.totals;
    expect(err(() => facets(multiples, result as unknown as Result, catalog))).toMatch(/^The result has no "totals"\. /);
  });
  it('is refused whole where there is none', () => {
    expect(err(() => resolve(spec, undefined as unknown as Result, catalog))).toBe('There is no result. Pass the answer the engine returned for this spec\'s query, as { rows, totals, meta } (reference, section 5).');
  });
});
