import { describe, expect, it } from 'vitest';
import { type Catalog, type Result, type Row, type Spec } from '@unified-analytics/core';
import { ofUnbounded } from './helpers.ts';
import { partialNote } from '../packages/core/src/prose.ts';
import { endedIn } from '../packages/core/src/scene.ts';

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
    joined: { label: 'Joined', type: 'time' },
    sku: { label: 'SKU', type: 'categorical' },
    country: { label: 'Country', type: 'categorical', values: 'country' },
  },
};
const result = (totals: Result['totals'], rows: Row[] = [], range = '28d'): Result => ({ rows, totals, meta: { range, compare: null, notes: [], empty: !rows.length && range !== 'now' } });
const view = (metric: string, by?: string, use?: string): Spec => ({ spec: 'view/0', ...(use && { use }), query: { metrics: [metric], ...(by && { by: [by] }), ...(!catalog.metrics[metric]!.instant && { range: '28d' }) } });
/** Everything a view says in words: its prose, and the text of each node of its scene. */
const said = (spec: Spec, res: Result) => {
  const { plan, scene } = ofUnbounded(spec, res, spec.query, catalog);
  return { prose: plan.text, texts: scene.nodes.flatMap((n) => (n.kind === 'text' ? [n.text] : [])) };
};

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

// An incomplete bucket at the end of a range is still filling. One with a whole bucket after it is over: the range began
// inside it, and it holds all it will. The two are said in two ways, so that no day long past is said to be going on.
describe('what follows a value from an incomplete bucket', () => {
  const day = (n: number, partial = false, more: Row = {}): Row => ({ day: '2026-09-' + String(n).padStart(2, '0'), carts: n, partial, ...more });
  const said = (rows: Row[], by = ['day']) => { const ended = endedIn({ metrics: ['carts'], by }, result({ carts: 1 }, rows), catalog); return rows.map((r) => partialNote(r, undefined, ended(r))); };
  it('is "so far" where it is the last, and "partial" where a whole one comes after it', () => {
    expect(said([day(7, true), day(8), day(9), day(10, true)])).toEqual(['partial', '', '', 'so far']);
    expect(said([day(7), day(8, true), day(9)])).toEqual(['', 'partial', '']);
  });
  it('goes by the time a row is of and not by its place, so a ranking of days says the same of each', () => {
    expect(said([day(10, true), day(8), day(7, true), day(9)])).toEqual(['so far', '', 'partial', '']);
  });
  it('is "so far" of each of several at the end, and of every one where none is whole: nothing says they are over', () => {
    expect(said([day(8), day(9, true), day(10, true)])).toEqual(['', 'so far', 'so far']);
    expect(said([day(9, true), day(10, true)])).toEqual(['so far', 'so far']);
  });
  it('is "so far" of today where the answer runs on past it, with the period before and no figure of its own', () => {
    const ahead = { ...day(9), carts: null, 'carts@previous': 4 };
    expect(said([day(6, true), day(7), day(8, true), ahead])).toEqual(['partial', '', 'so far', '']);
  });
  it('says the same of each series of a day', () => {
    const both = (n: number, partial = false) => ['A-100', 'B-200'].map((sku) => day(n, partial, { sku }));
    expect(said([...both(7, true), ...both(8), ...both(9, true)], ['day', 'sku'])).toEqual(['partial', 'partial', '', '', 'so far', 'so far']);
  });
  it('holds two dimensions of time to both: a group that joined first is no sign that the day it is counted on is over', () => {
    const rows = [day(7, true, { joined: '2026-09-07' }), day(8, false, { joined: '2026-09-07' }), day(8, false, { joined: '2026-09-08' }), day(9, true, { joined: '2026-09-07' })];
    expect(said(rows, ['joined', 'day'])).toEqual(['partial', '', '', 'so far']);
  });
  it('is "so far" of a row with no time to tell by', () => {
    expect(said([{ sku: 'A-100', carts: 2, partial: true }, { sku: 'B-200', carts: 1 }], ['sku'])).toEqual(['so far', '']);
    expect(said([{ day: null, carts: 2, partial: true }, day(8)])).toEqual(['so far', '']);
  });
});
