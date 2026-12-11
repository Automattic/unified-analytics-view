import { describe, expect, it } from 'vitest';
import { boardSelect, boardViews, buildScene, formatDimension, formatValue, resolve, tldrProse, type Board, type Spec } from '@unified-analytics/core';
import { adapt, adaptOverTime, apiQuery, catalogOf, query, resultFor, type ApiCatalog, type ApiQuery, type ApiResult } from '@unified-analytics/spacefast';
import trends from './fixtures/spacefast/trends.response.json';
import breakdowns from './fixtures/spacefast/breakdowns.response.json';
import trendsAsked from './fixtures/spacefast/trends.request.json';
import breakdownsAsked from './fixtures/spacefast/breakdowns.request.json';
import catalogAnswer from './fixtures/spacefast/catalog.response.json';

// The API's own examples (spacefast/monorepo, at b1e28cc), recorded from its store for a seeded site.
const answers = [...trends.data.results, ...breakdowns.data.results] as unknown as ApiResult[];
const answer = (id: string) => answers.find((a) => a.id === id)!;
// The queries those answers were asked by, and the API's catalog as analyticsCatalog() gives it (at bb8d0de9).
const requests = [...trendsAsked.queries, ...breakdownsAsked.queries] as ApiQuery[];
const request = (id: string) => requests.find((r) => r.id === id)!;
const apiCatalog = catalogAnswer.data as ApiCatalog;

describe('one answer of the Spacefast query API, as a view takes it', () => {
  it('a daily series: the bucket is the time dimension, and a day the range only partly covers is partial, as is the one still filling', () => {
    const { query, result, catalog } = adapt(answer('traffic'));
    expect(query).toEqual({ metrics: ['page_views', 'visitors', 'bot_traffic'], range: '30d', by: ['bucket'] });
    expect(result.rows).toHaveLength(31);
    expect(result.rows[0]).toEqual({ bucket: '2026-09-07T00:00:00Z', partial: true, page_views: 108, visitors: 83, bot_traffic: 10 });
    expect(result.rows.filter((r) => r.partial).map((r) => r.bucket)).toEqual(['2026-09-07T00:00:00Z', '2026-10-07T00:00:00Z']);
    expect(formatDimension(result.rows[1]!.bucket, catalog.dimensions.bucket!)).toBe('Sep 8');
    expect(result.meta).toEqual({ range: '30d', compare: null, notes: ['Today is still in progress.'] });
  });
  it('totals are the API\'s own: a metric with no value over a range stays null, and nothing is summed', () => {
    const { result } = adapt(answer('traffic'));
    expect(result.totals).toEqual({ page_views: 13397, visitors: null, bot_traffic: 996 });
  });
  it('the catalog comes from the answer\'s columns: units, labels, and whether a rise is good', () => {
    const { catalog } = adapt(answer('pages'));
    expect(catalog.metrics).toEqual({
      page_views: { label: 'Page views', unit: 'count', polarity: 'up', definition: 'One page load or client-side route change.' },
      engaged_time: { label: 'Engaged time', unit: 'ms', polarity: 'up', definition: expect.stringContaining('Median') },
      scroll_depth: { label: 'Scroll depth', unit: 'percent', polarity: 'up', definition: expect.any(String) },
    });
    // The caveat travels with the number: consented visitors only, in the API's own words.
    expect(adapt(answer('headline')).catalog.metrics.unique_visitors_range!.definition).toMatch(/consented visitors only/);
    expect(formatValue(27632, catalog.metrics.engaged_time!)).toBe('27.6s');
    expect(formatValue(72.8, catalog.metrics.scroll_depth!)).toBe('73%');
    expect(adapt(answer('headline')).catalog.metrics.bot_traffic!.polarity).toBe('none');
    const col = answer('countries').columns, down = adapt({ ...answer('countries'), columns: [col[0]!, { ...col[1]!, polarity: 'down_is_good' } as ApiResult['columns'][number]] });
    expect(down.catalog.metrics.page_views!.polarity).toBe('down');
    expect(adapt(answer('headline')).catalog.metrics.visitor_days!.rangeTotal).toBe('sum of daily');
  });
  it('a list: rows keep the API\'s order and carry their place as a rank', () => {
    const { query, result } = adapt(answer('pages'));
    expect(query.by).toEqual(['path']);
    expect(result.rows.map((r) => r['page_views@rank'])).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(result.rows[0]).toEqual({ path: '/', page_views: 817, engaged_time: 27014, scroll_depth: 68, 'page_views@rank': 1 });
    expect(result.totals.page_views).toBe(3287);                               // the whole range, not the ten rows
  });
  it('a country is a code the catalog says is one, and an unknown country is null', () => {
    const { result, catalog } = adapt(answer('countries'));
    expect(catalog.dimensions.country).toEqual({ label: 'Country', type: 'categorical', values: 'country' });
    expect(result.rows.map((r) => formatDimension(r.country, catalog.dimensions.country!)).slice(0, 6)).toEqual(['United States', 'Canada', 'United Kingdom', 'Australia', 'Germany', '–']);
  });
  it('a comparison is laid beside each value', () => {
    const { query, result } = adapt(answer('headline'));
    expect(query.compare).toBe('previous');
    expect(result.totals.page_views).toBe(3287);
    expect(result.totals['page_views@previous']).toBe(3582);
    expect(result.totals['engaged_time@previous']).toBe(28104);
    expect(result.meta.compare).toBe('previous');
  });
  it('what a limit left out is the figure the API gives: in the result, and said after the sentence', () => {
    const pages = answer('pages'), cut: ApiResult = { ...pages, truncated: true, other: { page_views: 17, engaged_time: 33800, scroll_depth: 52.5 } };
    const { query, result, catalog } = adapt(cut);
    expect(result.other).toEqual({ page_views: 17, engaged_time: 33800, scroll_depth: 52.5 });
    expect(tldrProse(query, result, false, catalog)).toMatch(/ The others have 17\.$/);
    expect(adapt({ ...pages, other: null }).result.other).toBeUndefined();
  });
  it('a breakdown over time is laid from the series, the breakdown and a series for each value, with every total the answer gave', () => {
    const traffic = answer('traffic'), countries = answer('countries'), [first, second] = countries.rows.map((r) => String(r.country));
    // A series for each of two countries: the whole series' rows at a share, as a filtered answer would be.
    const of = (share: number): ApiResult => ({ ...traffic, rows: traffic.rows.map((r) => ({ ...r, page_views: Math.round((r.page_views as number) * share) })) });
    const { query, result, catalog } = adaptOverTime(traffic, countries, { [first!]: of(0.5), [second!]: of(0.2) });
    expect(query).toMatchObject({ metrics: ['page_views'], by: ['bucket', 'country'] });
    expect(result.rows).toHaveLength(traffic.rows.length * 2);
    expect(result.totals).toEqual({ page_views: adapt(traffic).result.totals.page_views });
    expect(result.totalsBy!.country!.map((r) => r.country)).toEqual([first, second]);
    expect(result.totalsBy!.country![0]!.page_views).toBe(countries.rows[0]!.page_views);
    expect(result.totalsBy!.bucket).toHaveLength(traffic.rows.length);
    // And a view draws it: a line for each country, under the total the API gave for everything.
    const spec = { spec: 'view/0', query, layers: [{ mark: 'line', encode: { x: 'bucket', y: 'page_views', color: 'country' } }] } as Spec;
    const plan = resolve(spec, result, catalog), scene = buildScene(plan, spec.query, result, catalog);
    expect(new Set(scene.nodes.filter((n) => n.part === 'plot' && n.kind === 'path').map((n) => n.series)).size).toBe(2);
    expect(plan.text).toBe('Page views: 13.4k in the last 30 days.');                // the series' own total, and not a sum of the two lines
    expect(() => adapt({ ...traffic, columns: [...traffic.columns, countries.columns[0]!] })).toThrow(/adaptOverTime\(\)/);
    expect(() => adaptOverTime(traffic, countries, {})).toThrow(/a series for none of the values/);
  });
  it('a list\'s comparison is matched by value, and is null for a value that was not there before', () => {
    const pages = answer('pages'), before = { ...pages, rows: [{ path: '/shop', page_views: 90, engaged_time: null, scroll_depth: null }, { path: '/gone', page_views: 5, engaged_time: null, scroll_depth: null }], totals: { page_views: 3000, engaged_time: null, scroll_depth: null } };
    const { result } = adapt({ ...pages, previous: before });
    expect(result.rows.find((r) => r.path === '/shop')!['page_views@previous']).toBe(90);
    expect(result.rows[0]!['page_views@previous']).toBeNull();
    expect(result.totals['page_views@previous']).toBe(3000);
  });
  it('a scroll bucket is a bin ten points wide', () => {
    const bins: ApiResult = { ...answer('countries'), columns: [{ kind: 'dimension', id: 'scroll_depth_bucket', label: 'Deepest scroll', valueType: 'scroll_bucket' }, answer('countries').columns[1]!], rows: [{ scroll_depth_bucket: '0', page_views: 40 }, { scroll_depth_bucket: '90', page_views: 12 }, { scroll_depth_bucket: null, page_views: 3 }] };
    const { result, catalog } = adapt(bins);
    expect(catalog.dimensions.scroll_depth_bucket!.type).toBe('number');
    // The bins nobody stopped in are said too, as a count of none, so a view's scale is the whole page. They run in
    // order, and what has no depth comes after them.
    expect(result.rows).toEqual([...[0, 10, 20, 30, 40, 50, 60, 70, 80, 90].map((from) => ({ scroll_depth_bucket: from, 'scroll_depth_bucket@end': from + 10, page_views: from === 0 ? 40 : from === 90 ? 12 : 0 })), { scroll_depth_bucket: null, 'scroll_depth_bucket@end': null, page_views: 3 }]);
    expect(result.totals.page_views).toBe(adapt(answer('countries')).result.totals.page_views);
    // A bin the period before had keeps its figure there, and what had no depth is no bin's, the first one's least.
    const now: ApiResult = { ...bins, rows: [{ scroll_depth_bucket: '90', page_views: 12 }] }, before = { ...now, rows: [{ scroll_depth_bucket: null, page_views: 7 }, { scroll_depth_bucket: '30', page_views: 9 }] };
    const compared = adapt({ ...now, previous: before }).result.rows;
    expect([0, 10, 30].map((from) => compared.find((r) => r.scroll_depth_bucket === from)!['page_views@previous'])).toEqual([0, 0, 9]);
  });
  it('scroll buckets draw as a strip: a cell layer with no x is one column, a row for each bin', () => {
    const bins: ApiResult = { ...answer('countries'), columns: [{ kind: 'dimension', id: 'scroll_depth_bucket', label: 'Deepest scroll', valueType: 'scroll_bucket' }, answer('countries').columns[1]!], rows: [{ scroll_depth_bucket: '0', page_views: 40 }, { scroll_depth_bucket: '90', page_views: 25 }, { scroll_depth_bucket: '10', page_views: 12 }] };
    const { query, result, catalog } = adapt(bins);
    const spec = { spec: 'view/0', query, layers: [{ mark: 'cell', encode: { y: 'scroll_depth_bucket', color: 'page_views' } }] } as Spec;
    const plan = resolve(spec, result, catalog), scene = buildScene(plan, spec.query, result, catalog);
    expect(plan.layout).toBe('matrix');
    const cells = scene.nodes.filter((n) => n.part === 'plot') as { x: number; w: number; pair: string[] }[];
    // Every bin has its cell, the ones nobody stopped in among them.
    expect(cells.map((c) => [c.x, c.w, c.pair])).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90].map((from) => [0, 1, ['', String(from)]]));
    expect(scene.nodes.filter((n) => n.part === 'y-axis').map((n) => (n as { text: string }).text)).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90].map((from) => from + '%–' + (from + 10) + '%'));
    expect(scene.nodes.some((n) => n.part === 'x-axis')).toBe(false);
  });
  it('scroll buckets draw as a histogram over the whole page, in percent, however few were read', () => {
    const bins: ApiResult = { ...answer('countries'), columns: [{ kind: 'dimension', id: 'scroll_depth_bucket', label: 'Deepest scroll', valueType: 'scroll_bucket' }, answer('countries').columns[1]!], rows: [{ scroll_depth_bucket: '60', page_views: 5 }] };
    const { query, result, catalog } = adapt(bins);
    expect(catalog.dimensions.scroll_depth_bucket).toMatchObject({ type: 'number', unit: 'percent' });
    const spec = { spec: 'view/0', query, layers: [{ mark: 'bar', encode: { x: 'scroll_depth_bucket', y: 'page_views' } }] } as Spec;
    const scene = buildScene(resolve(spec, result, catalog), spec.query, result, catalog);
    const ticks = scene.nodes.filter((n) => n.part === 'x-axis').map((n) => (n as { text: string }).text);
    expect([ticks[0], ticks.at(-1)]).toEqual(['0%', '100%']);
    // The one bin that was read is a tenth of the plot, where it stands on the page.
    const bar = scene.nodes.find((n) => n.part === 'plot' && n.row === '60') as { x: number; w: number };
    expect([bar.x, bar.w].map((n) => +n.toFixed(3))).toEqual([0.6, 0.1]);
  });
  it('a cell layer with no y is one row, and a binned row is labelled at its edges', () => {
    const catalog = { metrics: { arrivals: { label: 'Arrivals', unit: 'count' as const, polarity: 'none' as const } }, dimensions: { ago: { label: 'Seconds from now', type: 'number' as const } } };
    const query = { metrics: ['arrivals'], by: ['ago'] }, result = { rows: [{ ago: -30, 'ago@end': -20, arrivals: 0 }, { ago: -20, 'ago@end': -10, arrivals: 2 }, { ago: -10, 'ago@end': 0, arrivals: 1 }], totals: { arrivals: 3 }, meta: { range: 'now', compare: null, notes: [] } };
    const spec = { spec: 'view/0', query, layers: [{ mark: 'cell', encode: { x: 'ago', color: 'arrivals' } }] } as Spec;
    const plan = resolve(spec, result, catalog), scene = buildScene(plan, query, result, catalog);
    expect(plan.layout).toBe('matrix');
    expect((scene.nodes.filter((n) => n.part === 'plot') as { y: number; h: number; pair: string[] }[]).map((c) => [c.y, c.h, c.pair])).toEqual([[0, 1, ['-30', '']], [0, 1, ['-20', '']], [0, 1, ['-10', '']]]);
    expect((scene.nodes.filter((n) => n.part === 'x-axis') as { text: string; x: number }[]).map((n) => [n.text, n.x])).toEqual([['-30', 0], ['-20', 1 / 3], ['-10', 2 / 3], ['0', 1]]);
    expect(scene.nodes.some((n) => n.part === 'y-axis')).toBe(false);
  });
  it('money is a metric for each currency, in the currency\'s own units, and nothing is added across them', () => {
    const { query, result, catalog } = adapt(answer('goals'));
    expect(query.metrics).toEqual(['event_occurrences', 'revenue.eur', 'revenue.gbp', 'revenue.usd']);
    expect(catalog.metrics['revenue.eur']).toEqual({ label: 'Revenue (EUR)', unit: 'eur', polarity: 'up', rangeTotal: 'sum', definition: expect.any(String) });
    expect(result.rows[2]).toEqual({ event_label: 'purchase', event_occurrences: 203, 'revenue.eur': 418, 'revenue.gbp': 126, 'revenue.usd': 4333, 'event_occurrences@rank': 3 });
    expect(result.rows[0]!['revenue.usd']).toBeNull();                         // an event with no amount has none, not zero
    expect(result.totals).toEqual({ event_occurrences: 738, 'revenue.eur': 418, 'revenue.gbp': 126, 'revenue.usd': 4333 });
    expect(query.metrics.slice(1).map((m) => formatValue(result.totals[m], catalog.metrics[m]!))).toEqual(['€418', '£126', '$4,333']);
    expect(result.meta.notes).toEqual([]);
    expect(result.meta.range).toBe('31d');                                     // whole days, as the answer's own since and until say
  });
  it('minor units are ISO 4217\'s, by the tracker\'s table and not the browser\'s: yen whole, dinars in thousandths, forints in hundredths', () => {
    const goals = answer('goals'), sold = [{ amountMinor: 5000, currency: 'jpy' }, { amountMinor: 1234, currency: 'kwd' }, { amountMinor: 123456, currency: 'huf' }];
    const { result } = adapt({ ...goals, rows: [{ event_label: 'purchase', event_occurrences: 1, revenue: sold }], totals: { event_occurrences: 1, revenue: sold } });
    expect([result.totals['revenue.jpy'], result.totals['revenue.kwd'], result.totals['revenue.huf']]).toEqual([5000, 1.234, 1234.56]);
  });
  it('money with no amount anywhere is a note, as is a code that is no currency, and empty revenue may be null', () => {
    const goals = answer('goals'), typo = [{ amountMinor: 4999, currency: 'usx' }, { amountMinor: 4999, currency: 'usd' }];
    const odd = adapt({ ...goals, rows: [{ event_label: 'purchase', event_occurrences: 1, revenue: typo }, { event_label: 'newsletter', event_occurrences: 2, revenue: null }], totals: { event_occurrences: 3, revenue: typo } });
    expect(odd.query.metrics).toEqual(['event_occurrences', 'revenue.usd']);
    expect(odd.result.rows.map((r) => r['revenue.usd'])).toEqual([49.99, null]);
    expect(odd.result.meta.notes).toEqual(['Revenue in "usx" is left out: that is not a currency.']);
    const none = adapt({ ...goals, rows: goals.rows.slice(0, 2), totals: { event_occurrences: 535, revenue: [] } });
    expect(none.query.metrics).toEqual(['event_occurrences']);
    expect(none.result.meta.notes).toEqual(['Revenue has no amount in any currency over this range.']);
  });
  it('an answer with nothing in it is empty', () => {
    const none = { ...answer('traffic'), rows: answer('traffic').rows.map((r) => ({ ...r, page_views: 0, visitors: 0, bot_traffic: 0 })), totals: { page_views: 0, visitors: null, bot_traffic: 0 } };
    expect(adapt(none).result.meta.empty).toBe(true);
    expect(adapt(answer('traffic')).result.meta.empty).toBeUndefined();
  });
  it('what it cannot adapt is an error that names the fix', () => {
    expect(() => adapt({ id: 'x', problem: {} } as unknown as ApiResult)).toThrow(/A failed query has a `problem`/);
    expect(() => adapt({ ...answer('traffic'), columns: [...answer('traffic').columns, answer('countries').columns[0]!] })).toThrow(/hand them to adaptOverTime\(\)/);
    expect(() => adapt({ ...answer('goals'), columns: answer('goals').columns.filter((c) => c.kind !== 'metric') })).toThrow(/Ask for at least one metric/);
    expect(() => adapt({ ...answer('goals'), columns: answer('goals').columns.filter((c) => c.id !== 'event_occurrences'), rows: [], totals: { revenue: [] } })).toThrow(/"revenue" has no amount in any currency over this range\. Ask for a count beside it, or a longer range/);
    const odd = answer('countries');
    expect(() => adapt({ ...odd, columns: [odd.columns[0]!, { ...odd.columns[1]!, unit: 'furlongs' } as ApiResult['columns'][number]] })).toThrow(/Add it to UNITS/);
    expect(() => adapt({ ...odd, columns: [odd.columns[0]!, { ...odd.columns[1]!, polarity: 'sideways' } as ApiResult['columns'][number]] })).toThrow(/Add it to POLARITY/);
  });
});

describe('the adapted answers draw', () => {
  const draw = (id: string, use: string, metric: string) => {
    const { query, result, catalog } = adapt(answer(id));
    const spec = { spec: 'view/0', title: id, use, query: { ...query, metrics: [metric] } } as Spec;
    const plan = resolve(spec, result, catalog);
    return { scene: buildScene(plan, spec.query, result, catalog), prose: tldrProse(spec.query, result, false, catalog) };
  };
  it('a trend of page views, dashed in from the day the range starts inside and out to the one still filling', () => {
    const { scene, prose } = draw('traffic', 'line', 'page_views');
    expect(scene.nodes.flatMap((n) => ('note' in n && n.note === 'incomplete bucket' ? [n.key] : []))).toEqual(['primary:line:partial:lead', 'primary:line:partial']);
    expect(prose).toContain('13.4k');
    expect(prose).toContain('last 30 days');
  });
  it('revenue in one currency, on an axis in that currency', () => {
    const { scene, prose } = draw('goals', 'bar-list', 'revenue.eur');
    const text = scene.nodes.flatMap((n) => ('text' in n && typeof n.text === 'string' ? [n.text] : []));
    expect(text).toContain('€418');
    expect(prose).toContain('€418');
  });
  it('a headline whose numbers are in the totals, with no rows', () => {
    const { query, result, catalog } = adapt({ ...answer('headline'), rows: [], previous: { ...answer('headline').previous!, rows: [] } });
    const spec = { query: { ...query, metrics: ['page_views'] } };
    expect(result.rows).toEqual([]);
    expect(result.meta.empty).toBeUndefined();
    expect(tldrProse(spec.query, result, false, catalog)).toBe('Page views: 3,287 in the last 7 days, down 8.2% on the previous period.');
  });
  it('the number carries its metric\'s definition, for a painter to show when it is pointed at', () => {
    const { query, result, catalog } = adapt(answer('headline'));
    const spec = { spec: 'view/0', title: 'Visitors', query: { ...query, metrics: ['unique_visitors_range'] }, layers: [] } as unknown as Spec;
    const scene = buildScene(resolve(spec, result, catalog), spec.query, result, catalog), value = scene.nodes.find((n) => n.key === 'value') as { text: string; note?: string };
    expect(value.text).toBe('134');
    expect(value.note).toMatch(/consented visitors only/);
  });
  it('a list of top pages', () => {
    const { scene } = draw('pages', 'bar-list', 'page_views');
    const text = scene.nodes.flatMap((n) => ('text' in n && typeof n.text === 'string' ? [n.text] : []));
    expect(text).toContain('/trails/easy-loops-under-5-miles');
    expect(text).toContain('817');
  });
});

describe('a board written before its answers, in the API\'s own terms', () => {
  const drawn = ['traffic', 'headline', 'pages', 'countries'];
  it('the catalog is the API\'s, and says each metric as an answer\'s columns do; money is left to its answers', () => {
    const catalog = catalogOf(apiCatalog);
    for (const id of drawn) {
      const own = adapt(answer(id)).catalog;
      // The definitions are each one's own words when it was recorded, and the catalog's have been reworded since.
      for (const [m, def] of Object.entries(own.metrics)) expect(catalog.metrics[m], m).toEqual({ ...def, definition: expect.any(String) });
      for (const [d, def] of Object.entries(own.dimensions)) expect(catalog.dimensions[d], d).toEqual(def);
    }
    expect(catalog.metrics.revenue).toBeUndefined();
    expect(catalog.dimensions.scroll_depth_bucket).toEqual({ label: expect.any(String), type: 'number', unit: 'percent' });
  });
  it('a view\'s query is the one its answer would have said, with the limit it asked for; and apiQuery asks the API the same again', () => {
    for (const id of drawn) {
      const asked = request(id), q = query(asked, apiCatalog);
      const { limit, ...rest } = q;
      expect(rest, id).toEqual(adapt(answer(id)).query);
      expect(limit, id).toBe(asked.limit);
      expect(apiQuery(q, id), id).toEqual({ dimensions: undefined, filters: undefined, limit: undefined, compare: undefined, granularity: 'none', ...asked });
    }
  });
  it('a filter is the view\'s where, and the API\'s again', () => {
    const asked: ApiQuery = { id: 'mobile', metrics: ['page_views'], dimensions: ['path'], window: '7d', filters: [{ dimension: 'device', op: 'eq', value: 'mobile' }, { dimension: 'country', op: 'in', values: ['NZ', 'AU'] }, { dimension: 'scroll_depth_bucket', op: 'eq', value: '50' }] };
    const q = query(asked, apiCatalog);
    expect(q.where).toEqual({ device: 'mobile', country: ['NZ', 'AU'], scroll_depth_bucket: 50 });
    expect(apiQuery(q, 'mobile').filters).toEqual(asked.filters);
  });
  it('what a view cannot ask is refused, and says what to ask instead', () => {
    const asked = (more: Partial<ApiQuery>): ApiQuery => ({ id: 'q', metrics: ['page_views'], window: '7d', ...more });
    const refused = (more: Partial<ApiQuery>) => expect(() => query(asked(more), apiCatalog));
    refused({ metrics: ['revenue'] }).toThrow(/money.*adapt\(\)/);
    refused({ metrics: ['page_view'] }).toThrow(/no metric by.*Name one of visitors, page_views/);
    refused({ window: undefined, since: '2026-09-01T00:00:00Z', until: '2026-10-01T00:00:00Z' }).toThrow(/a fixed range.*Give `window`/);
    refused({ granularity: 'hour' }).toThrow(/by the hour over 48h.*Ask by the day, or over 48h/);
    refused({ granularity: 'day', window: '48h' }).toThrow(/Ask by the hour/);
    refused({ granularity: 'day', dimensions: ['path'] }).toThrow(/adaptOverTime\(\)/);
    refused({ dimensions: ['path', 'country'] }).toThrow(/one breakdown at a time/);
    refused({ dimensions: ['path'], order: { metric: 'page_views', direction: 'asc' } }).toThrow(/smallest first.*leave `order` out/);
    refused({ metrics: ['page_views', 'visitors'], order: { metric: 'visitors', direction: 'desc' } }).toThrow(/Put "visitors" first/);
    refused({ filters: [{ dimension: 'path', op: 'prefix', value: '/blog' }] }).toThrow(/`prefix`.*with `in`/);
    refused({ filters: [{ dimension: 'country', op: 'eq', value: null }] }).toThrow(/no value \(null\)/);
    expect(query(asked({ dimensions: ['path'], order: { metric: 'page_views', direction: 'desc' } }), apiCatalog).by).toEqual(['path']);
    expect(() => apiQuery({ metrics: ['page_views'], range: '28d' })).toThrow(/the API answers a window: 48h, 7d, 30d, 90d/);
  });
  it('a day picked on a board is the range of the views it filters, and a run of days dragged is too', () => {
    const q = query(request('pages'), apiCatalog);
    const day = apiQuery({ ...q, where: { bucket: '2026-10-01T00:00:00Z' } });
    expect(day).toMatchObject({ since: '2026-10-01T00:00:00.000Z', until: '2026-10-02T00:00:00.000Z' });
    expect(day.window).toBeUndefined();
    expect(apiQuery({ ...q, range: '48h', where: { bucket: { from: '2026-10-01T03:00:00Z', to: '2026-10-01T05:00:00Z' } } })).toMatchObject({ since: '2026-10-01T03:00:00.000Z', until: '2026-10-01T06:00:00.000Z' });
    expect(() => apiQuery({ ...q, where: { bucket: ['2026-10-01T00:00:00Z', '2026-10-03T00:00:00Z'] } })).toThrow(/one run of it/);
    expect(apiQuery({ metrics: ['event_occurrences', 'revenue.eur', 'revenue.usd'], by: ['event_label'], range: '30d' }).metrics).toEqual(['event_occurrences', 'revenue']);
  });
  it('a board of the API\'s queries draws from the answers to them, and a selection reaches the API as a filter', () => {
    const titles: Record<string, [string, string?]> = { traffic: ['Traffic', 'line'], headline: ['This week'], pages: ['Top pages', 'bar-list'], countries: ['Countries', 'bar-list'] };
    const board: Board = { spec: 'board/0', title: 'Written ahead', views: drawn.map((id) => ({ spec: 'view/0', title: titles[id]![0], ...(titles[id]![1] && { use: titles[id]![1] }), query: query(request(id), apiCatalog) }) as Spec) };
    const catalog = catalogOf(apiCatalog);
    // What run does: ask the API what the view asks, and read the answer as of that query. Here the answers are the recorded ones.
    const recorded = (asked: ApiQuery) => answers.find((a) => { const { id: _, ...was } = apiQuery(query(request(a.id), apiCatalog), a.id); const { id: __, ...now } = asked; return JSON.stringify(was) === JSON.stringify(now); });
    for (const v of boardViews(board, catalog)) {
      const asked = apiQuery(v.spec.query, v.key), got = recorded(asked)!;
      expect(got, v.key).toBeDefined();
      expect(() => resolve(v.spec, resultFor(v.spec.query, got), catalog), v.key).not.toThrow();
    }
    // A country picked filters the other views by it, and the API is asked so; its answer is said to be of that filter.
    const picked = boardSelect(board, { where: { country: 'NZ' } }, catalog);
    const pages = boardViews(picked, catalog).find((v) => v.key === 'Top pages')!;
    expect(apiQuery(pages.spec.query, pages.key).filters).toEqual([{ dimension: 'country', op: 'eq', value: 'NZ' }]);
    expect(resultFor(pages.spec.query, answer('pages')).meta.where).toEqual({ country: 'NZ' });
    expect(() => resolve(pages.spec, resultFor(pages.spec.query, answer('pages')), catalog)).not.toThrow();
  });
});
