import { describe, expect, it } from 'vitest';
import { formats, type Catalog, type Result, type Row, type Spec } from '@unified-analytics/core';
import { ofUnbounded } from './helpers.ts';

// A catalog with no visits, people or pages in it. Whatever a view says of these is said from the catalog and the query.
const catalog: Catalog = {
  metrics: {
    revenue: { label: 'Revenue', unit: 'usd', polarity: 'up', rangeTotal: 'sum of daily' },
    bounce: { label: 'Bounce rate', unit: 'ratio', polarity: 'down' },
    back: { label: 'Came back', unit: 'count', polarity: 'up' },
    engaged: { label: 'Avg. engaged time', unit: 's', polarity: 'up' },
    carts: { label: 'Open carts', unit: 'count', polarity: 'none', instant: true },
    held: { label: 'Value held', unit: 'eur', polarity: 'none', instant: true },
  },
  dimensions: {
    day: { label: 'Day', type: 'time' },
    sku: { label: 'SKU', type: 'categorical' },
    country: { label: 'Country', type: 'categorical', values: 'country' },
    quantile: { label: 'Quantile', type: 'number', unit: 'ratio' },
  },
};
const result = (totals: Result['totals'], rows: Row[] = [], range = '28d'): Result => ({ rows, totals, meta: { range, compare: null, notes: [], empty: !rows.length && range !== 'now' } });
const view = (metric: string, by?: string, use?: string): Spec => ({ spec: 'view/0', ...(use && { use }), query: { metrics: [metric], ...(by && { by: [by] }), ...(!catalog.metrics[metric]!.instant && { range: '28d' }) } });
/** Everything a view says in words: its prose, and the text of each node of its scene. */
const said = (spec: Spec, res: Result) => {
  const { plan, scene } = ofUnbounded(spec, res, spec.query, catalog);
  return { prose: plan.text, texts: scene.nodes.flatMap((n) => (n.kind === 'text' ? [n.text] : [])) };
};

// A tick, a line's end and an entry of a legend are keyed by their value written as a string, which is "null" for a value
// that is none, a country's code and a bare number. What each says is the value's name, as its readout has it.
describe('a value is named as its readout names it, wherever a key stands for it', () => {
  const NONE = formats().dimension(null, catalog.dimensions.country!), COUNTRIES = ['DE', null, 'FR'], NAMES = ['Germany', NONE, 'France'], DAYS = ['2026-09-08', '2026-09-09'], SKUS = ['A-100', null];
  const pairs = (a: string, as: Row[string][], b: string, bs: Row[string][]) => as.flatMap((x, i) => bs.map((y, j): Row => ({ [a]: x, [b]: y, revenue: 9 - i - j })));
  const texts = (part: string, layers: Spec['layers'], by: string[], rows: Row[], totalsBy?: Result['totalsBy']) => {
    const { scene } = ofUnbounded({ spec: 'view/0', query: { metrics: ['revenue'], by, range: '28d' }, layers: layers! }, { ...result({ revenue: 60 }, rows), ...(totalsBy && { totalsBy }) }, undefined, catalog);
    return scene.nodes.flatMap((n) => (n.kind === 'text' && n.part === part ? [n.text] : []));
  };
  it('along a plot\'s axis, and each of two rows of one value', () => {
    const bars = [{ mark: 'bar', encode: { x: 'country', y: 'revenue' } }];
    expect(texts('x-axis', bars, ['country'], COUNTRIES.map((country, i) => ({ country, revenue: 9 - i })))).toEqual(NAMES);
    expect(texts('x-axis', bars, ['country'], ['DE', null, 'DE', null].map((country, i) => ({ country, revenue: 9 - i })))).toEqual(['Germany', NONE, 'Germany', NONE]);
  });
  it('at the ends of a plot\'s lines, and in its legend', () => {
    const lines = [{ mark: 'line', encode: { x: 'day', y: 'revenue', color: 'country' } }], rows = pairs('day', DAYS, 'country', COUNTRIES);
    for (const part of ['labels', 'legend']) expect(texts(part, lines, ['day', 'country'], rows), part).toEqual(NAMES);
    // A share is a percentage and a day a date there, as on an axis of their own.
    expect(texts('legend', [{ mark: 'line', encode: { x: 'day', y: 'revenue', color: 'quantile' } }], ['day', 'quantile'], pairs('day', DAYS, 'quantile', [0.5, 0.95]))).toEqual(['50%', '95%']);
    expect(texts('legend', [{ mark: 'bar', encode: { x: 'sku', y: 'revenue', color: 'day' } }], ['sku', 'day'], pairs('sku', ['A-100'], 'day', DAYS))).toEqual(['Sep 8', 'Sep 9']);
  });
  it('in the legend of a list\'s divided rows, for a value the rows have and one only the engine\'s totals do', () => {
    const bars = [{ mark: 'bar', stack: 'zero' as const, encode: { y: 'sku', x: 'revenue', color: 'country' } }], totalsBy = { sku: SKUS.map((sku, i) => ({ sku, revenue: 24 - i })), country: [...COUNTRIES, 'IT'].map((country, i) => ({ country, revenue: 20 - i })) };
    expect(texts('legend', bars, ['sku', 'country'], pairs('sku', SKUS, 'country', COUNTRIES), totalsBy)).toEqual([...NAMES, 'Italy']);
    expect(texts('legend-top', bars, ['sku', 'country'], pairs('sku', SKUS, 'country', COUNTRIES), totalsBy)[0]).toMatch(/^Germany /);
  });
  it('and by a name that is its own: the same day of two years is said in full, and a share is not rounded to the next', () => {
    const legend = (by: string, vs: Row[string][]) => texts('legend', [{ mark: 'bar', encode: { x: 'sku', y: 'revenue', color: by } }], ['sku', by], pairs('sku', ['A-100'], by, vs));
    expect(legend('day', ['2025-09-08', '2026-09-08', '2026-09-09'])).toEqual(['2025-09-08', '2026-09-08', 'Sep 9']);
    expect(legend('quantile', [0.5, 0.99, 0.995, 0.999])).toEqual(['50%', '99%', '99.5%', '99.9%']);
    // Two values that are both none have the one name there is for none.
    expect(legend('country', ['DE', null, ''])).toEqual(['Germany', NONE, NONE]);
  });
  it('along both axes of a grid', () => {
    const cells = [{ mark: 'cell', encode: { x: 'country', y: 'sku', color: 'revenue' } }], rows = pairs('sku', SKUS, 'country', COUNTRIES);
    expect(texts('x-axis', cells, ['sku', 'country'], rows)).toEqual(NAMES);
    expect(texts('y-axis', cells, ['sku', 'country'], rows)).toEqual(['A-100', NONE]);
  });
});

// [what it is, the spec, the result, the prose, and what the scene must say among its texts]
const cases: [string, Spec, Result, string, string[]][] = [
  ['an empty range of money, with marks', view('revenue', 'day', 'line'), result({ revenue: 0 }), 'Revenue: nothing recorded in the last 28 days.', ['Revenue: nothing in this period yet']],
  ['an empty range of money, the number alone', view('revenue'), result({ revenue: 0 }), 'Revenue: nothing recorded in the last 28 days.', ['$0', 'Revenue: nothing yet']],
  ['an empty rate', view('bounce'), result({ bounce: null }), 'Bounce rate: nothing recorded in the last 28 days.', ['0%', 'Bounce rate: nothing yet']],
  ['an empty range of a metric whose label is no noun', view('back', 'day', 'line'), result({ back: 0 }), 'Came back: nothing recorded in the last 28 days.', ['Came back: nothing in this period yet']],
  ['an empty length of time, by a dimension', view('engaged', 'sku', 'bar-list'), result({ engaged: null }), 'Avg. engaged time: nothing recorded in the last 28 days.', ['Avg. engaged time: nothing in this period yet']],
  ['money over a range', view('revenue'), result({ revenue: 4333 }, [{ revenue: 4333 }]), 'Revenue: $4,333 in the last 28 days. This is a sum of daily counts, not a unique count.', ['$4,333', 'Sum of daily counts']],
  ['an instant count, no dimension', view('carts'), result({ carts: 3 }, [], 'now'), 'Open carts: 3 right now.', ['3', 'right now']],
  ['an instant count of one', view('carts'), result({ carts: 1 }, [], 'now'), 'Open carts: 1 right now.', ['1', 'right now']],
  ['an instant count, by a dimension', view('carts', 'sku', 'bar-list'), result({ carts: 3 }, [{ sku: 'A-100', carts: 2 }, { sku: 'B-200', carts: 1 }], 'now'), 'Open carts: 3 right now.', ['3', 'right now', 'A-100']],
  ['an instant count at zero, by a dimension', view('carts', 'sku', 'bar-list'), result({ carts: 0 }, [], 'now'), 'Open carts: 0 right now.', ['0', 'right now']],
  ['an instant count the engine sent no total for', view('carts'), result({ carts: null }, [], 'now'), 'Open carts: no figure right now.', ['–', 'right now']],
  ['an instant amount of money, by country', view('held', 'country', 'bar-list'), result({ held: 1250 }, [{ country: 'DE', held: 900 }, { country: 'FR', held: 350 }], 'now'), 'Value held: €1,250 right now.', ['€1,250', 'right now', 'Germany']],
  ['an instant count whose top value is null', view('carts', 'sku', 'bar-list'), result({ carts: 9 }, [{ sku: null, carts: 9 }], 'now'), 'Open carts: 9 right now.', ['9', '–']],
  ['a ranking with a null value and codes', view('revenue', 'country', 'bar-list'), result({ revenue: 60 }, [{ country: 'DE', revenue: 30 }, { country: null, revenue: 20 }, { country: 'FR', revenue: 10 }]), 'Revenue: $60 in the last 28 days. This is a sum of daily counts, not a unique count. The top country is Germany.', ['Germany', '–', 'France']],
  ['shares whose leader has no name, and codes', view('revenue', 'country', 'share-bar'), result({ revenue: 60 }, [{ country: null, revenue: 40 }, { country: 'DE', revenue: 20 }]), 'Revenue: $60 in the last 28 days. This is a sum of daily counts, not a unique count.', ['–', 'Germany']],
];

describe('the words of a view come from the catalog and the query', () => {
  it.each(cases)('%s', (_, spec, res, prose, texts) => {
    const got = said(spec, res);
    expect(got.prose).toBe(prose);
    for (const t of texts) expect(got.texts, t).toContain(t);
    // No name core could only know by being told one, and no field read off a row that the query did not ask for.
    for (const s of [got.prose, ...got.texts]) expect(s).not.toMatch(/visit|people|person|nobody|page|site|undefined|null|NaN/i);
  });
});
