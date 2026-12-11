import { inProgressNote, type Catalog, type DimensionDef, type MetricDef, type Polarity, type Query, type Result, type Row, type Unit, type Where } from '@unified-analytics/core';

/* Spacefast's analytics query API, as its contract has it (spacefast/monorepo, packages/common/src/contracts/analytics-query.ts,
 * read at b1e28cc, and its query and catalog at bb8d0de9). One answer of `POST /v1/spaces/{spaceId}/analytics/query`
 * becomes what a view takes: a query, a result and the catalog for them. The answer repeats its columns' metadata, so
 * nothing else is asked of the API.
 *
 * A board is written before any answer comes: its views' queries from the API's queries (`query`), its catalog from
 * the API's (`catalogOf`), and its `run` asks the API what each view asks (`apiQuery`), with the board's range and
 * filter laid under it, and reads the answer as of that query (`resultFor`). */

type Cell = number | string | boolean | null | { amountMinor: number; currency: string }[];
type ApiRow = Record<string, Cell>;
export type ApiColumn =
  | { kind: 'time'; id: 'bucket'; label: string }
  | { kind: 'dimension'; id: string; label: string; valueType: string }
  | { kind: 'metric'; id: string; label: string; definition: string; unit: string; type: string; additive: boolean; bots: 'excluded' | 'only'; wholeDays: boolean; polarity: string };
interface ApiPeriod { since: string; until: string; rows: ApiRow[]; totals: ApiRow; truncated: boolean; other: ApiRow | null }
export interface ApiResult extends ApiPeriod { id: string; timezone: string; granularity: 'none' | 'hour' | 'day'; columns: ApiColumn[]; previous?: ApiPeriod | undefined }

/** A query as the API takes it: one of `POST /v1/spaces/{spaceId}/analytics/query`'s `queries`. */
export interface ApiQuery {
  id: string;
  metrics: string[];
  dimensions?: string[];
  granularity?: 'none' | 'hour' | 'day';
  window?: '48h' | '7d' | '30d' | '90d';
  since?: string;
  until?: string;
  filters?: ApiFilter[];
  limit?: number;
  order?: { metric: string; direction: 'desc' | 'asc' };
  compare?: 'previous';
}
export type ApiFilter =
  | { dimension: string; op: 'eq'; value: string | null }
  | { dimension: string; op: 'in' | 'not_in'; values: (string | null)[] }
  | { dimension: 'path'; op: 'prefix'; value: string };
type ApiMetric = Extract<ApiColumn, { kind: 'metric' }>;
/** What `GET /v1/analytics/catalog` answers: every metric and dimension a query may name. */
export interface ApiCatalog {
  timezone: string;
  metrics: (Omit<ApiMetric, 'kind'> & { dimensions: string[]; granularities: string[] })[];
  dimensions: { id: string; label: string; valueType: string }[];
}

export interface AdaptOptions {
  /** The metric the rows were ordered by, largest first, when it was not the first one. Its rank is the row's place. */
  rankedBy?: string;
}
export interface Adapted { query: Query; result: Result; catalog: Catalog }

const UNITS: Record<string, Unit> = { count: 'count', ms: 'ms', percent_points: 'percent' };
type Money = { amountMinor: number; currency: string }[];
const DAY = 86_400_000;
const POLARITY: Record<string, Polarity> = { up_is_good: 'up', down_is_good: 'down', neutral: 'none' };
// The digits of a currency's minor unit where they are not two, as ISO 4217 has them. The tracker's own table
// (LIVE_CURRENCY_DIGITS in spacefast's live-analytics-limits.ts), and not Intl's: Chrome gives 0 for seventeen codes that
// ISO gives 2 or 3, so an amount would mean one thing in Chrome and another in Safari.
const DIGITS: Record<string, number> = { bif: 0, clp: 0, djf: 0, gnf: 0, isk: 0, jpy: 0, kmf: 0, krw: 0, pyg: 0, rwf: 0, ugx: 0, uyi: 0, vnd: 0, vuv: 0, xaf: 0, xof: 0, xpf: 0,
  bhd: 3, iqd: 3, jod: 3, kwd: 3, lyd: 3, omr: 3, tnd: 3, clf: 4, uyw: 4 };
// An amount in its currency's own units, from its minor ones: cents to dollars, and yen as they are.
const major = (amount: number, currency: string) => amount / 10 ** (DIGITS[currency] ?? 2);
// The API takes any three letters as a currency, so a typo arrives as one. Core writes only the ones there are.
const WRITTEN = new Set(Intl.supportedValuesOf('currency').map((c) => c.toLowerCase()));

// What a metric is, read the same off an answer's column and off the API's catalog. Money is the currency's: a metric
// for each currency, `revenue.usd`, which only an answer can say.
function metricDef(c: Omit<ApiMetric, 'kind'>, currency = ''): MetricDef {
  if (!POLARITY[c.polarity]) throw new Error('The metric "' + c.id + '" has the polarity "' + c.polarity + '", and this adapter knows ' + Object.keys(POLARITY).join(', ') + '. Add it to POLARITY in packages/spacefast, with whether a rise is good.');
  if (!currency && !UNITS[c.unit]) throw new Error('The metric "' + c.id + '" is in "' + c.unit + '", a unit this adapter has no match for. Add it to UNITS in packages/spacefast, with the core unit its values are written in.');
  const def: MetricDef = { label: currency ? c.label + ' (' + currency.toUpperCase() + ')' : c.label, unit: currency || UNITS[c.unit]!, polarity: POLARITY[c.polarity]!, ...(c.definition ? { definition: c.definition } : {}) };
  if (currency) def.rangeTotal = 'sum';
  // ponytail: the one metric name in the adapter. The API's column does not yet say how its values total over a range;
  // when it does, map that here as UNITS and POLARITY are mapped, and this line goes (issue #30).
  if (c.id === 'visitor_days') def.rangeTotal = 'sum of daily';
  return def;
}
// A scroll bucket is a number in percent, ten points wide; a country is a code; anything else is a value as written.
function dimensionDef(d: { label: string; valueType: string }): DimensionDef {
  const bins = d.valueType === 'scroll_bucket';
  return { label: d.label, type: bins ? 'number' : 'categorical', ...(bins ? { unit: 'percent' as const } : {}), ...(d.valueType === 'country' ? { values: 'country' as const } : {}) };
}

/** One answer as a view's query, result and catalog.
 * - The bucket is the time dimension `bucket`, and a row is `partial` where its bucket is not `complete`: the last while it is
 *   still filling, and the first or last of a range that starts or ends inside one. A range is kept as it was asked.
 * - `previous` is laid beside each row as `<metric>@previous`: bucket for bucket in a series, and by the breakdown's value in
 *   a list, null where the value was not there before.
 * - Buckets are cut in UTC, as `timezone` says, and go to the view as they came. Any other zone is refused, since the instant would then name another day.
 * - Time with a breakdown is refused here, and is `adaptOverTime`'s: a view of two dimensions needs each one's totals over the other, which one answer does not hold.
 * - A list's rows carry their place as `<metric>@rank`, since the API says rank is row order.
 * - A scroll bucket is a `number` dimension in percent, ten points wide. All ten are in the result: one the API sent no row for is a count of 0.
 * - A rise is good, bad or neither as the answer's column says, and a metric's definition is the column's.
 * - Totals are the API's own, and so is `other`, what a limit left out: it goes to the result as it came. `truncated` says
 *   only that something was left out, which `other` says with its figure, and is left behind.
 * - Money is a metric for each currency, `revenue.usd` and `revenue.eur`: the API never adds currencies together, and a view
 *   has one unit a metric. Its unit is the currency, its values are in the currency's own units, and a row with no amount in a
 *   currency has null there. Currencies come in the order of the totals. A code that is no currency is left out, and a note says so.
 */
export function adapt(api: ApiResult, options: AdaptOptions = {}): Adapted {
  if (!api || !Array.isArray(api.columns) || !Array.isArray(api.rows)) throw new Error('adapt() takes one answer of the analytics query API, with its `columns` and `rows`. A failed query has a `problem` and no rows: show that, or ask again.');
  const time = api.columns.some((c) => c.kind === 'time'), dim = api.columns.find((c) => c.kind === 'dimension');
  const all = api.columns.filter((c) => c.kind === 'metric'), periods = [api, ...(api.previous ? [api.previous] : [])];
  const amounts = (r: ApiRow | null | undefined, id: string) => (Array.isArray(r?.[id]) ? (r![id] as Money) : []);
  // Each column a view can draw: a metric as it is, and a money metric once for each currency any cell of it holds.
  let metrics = all.flatMap((c) => (c.type !== 'money' ? [{ ...c, of: c.id, name: c.label, currency: '' }]
    : [...new Set(periods.flatMap((p) => [p.totals, ...p.rows, p.other]).flatMap((r) => amounts(r, c.id).map((a) => a.currency)))]
      .map((currency) => ({ ...c, of: c.id, name: c.label, id: c.id + '.' + currency, label: c.label + ' (' + currency.toUpperCase() + ')', unit: currency, currency }))));
  const typos = metrics.filter((c) => c.currency && !WRITTEN.has(c.currency));
  metrics = metrics.filter((c) => !typos.includes(c));
  const bare = all.filter((c) => c.type === 'money' && !metrics.some((m) => m.of === c.id) && !typos.some((m) => m.of === c.id));
  // Buckets come as instants ("2026-09-08T00:00:00Z") and a view says a time as it is written, which is right only while they are cut in UTC.
  if (time && api.timezone !== 'UTC') throw new Error('This answer\'s buckets are cut in "' + api.timezone + '", and this adapter knows them cut in UTC, where the instant it is sent and the day it names are written the same. Write each bucket as the time on the clock in that zone before it goes to the view, here in adapt() in packages/spacefast.');
  if (time && dim) throw new Error('This answer is bucketed by time and broken down by "' + dim.id + '", which adapt() does not take: a view needs each one\'s totals over the other, and one answer does not hold them. Ask for the series, the breakdown, and a series for each value, and hand them to adaptOverTime().');
  const strange = metrics.find((c) => !c.currency && !UNITS[c.unit]), odd = metrics.find((c) => !POLARITY[c.polarity]);
  if (odd) throw new Error('The metric "' + odd.id + '" has the polarity "' + odd.polarity + '", and this adapter knows ' + Object.keys(POLARITY).join(', ') + '. Add it to POLARITY in packages/spacefast, with whether a rise is good.');
  if (strange) throw new Error('The metric "' + strange.id + '" is in "' + strange.unit + '", a unit this adapter has no match for. Add it to UNITS in packages/spacefast, with the core unit its values are written in.');
  if (!metrics.length) throw new Error('This answer has no metric a view can draw' + (bare.length ? ': "' + bare[0]!.id + '" has no amount in any currency over this range. Ask for a count beside it, or a longer range.' : typos.length ? ': "' + typos[0]!.currency + '" is not a currency. Ask for a count beside it, and correct the code where the event is tracked.' : '. Ask for at least one metric.'));

  const catalog: Catalog = { metrics: {}, dimensions: {} };
  for (const c of metrics) catalog.metrics[c.id] = metricDef({ ...c, label: c.name }, c.currency);
  if (time) catalog.dimensions.bucket = { label: api.granularity === 'hour' ? 'Hour' : 'Day', type: 'time' };
  const bins = dim?.valueType === 'scroll_bucket';
  if (dim) catalog.dimensions[dim.id] = dimensionDef(dim);

  // A metric's value in a row: the number, or the amount in the metric's currency. Null where there is none.
  const value = (r: ApiRow | undefined, c: (typeof metrics)[number]): number | null => {
    if (!c.currency) return typeof r?.[c.id] === 'number' ? (r[c.id] as number) : null;
    const a = amounts(r, c.of).find((m) => m.currency === c.currency);
    return a ? major(a.amountMinor, c.currency) : null;
  };
  const before = api.previous, ranked = dim && !bins ? options.rankedBy ?? metrics[0]!.id : null;
  const was = (r: ApiRow, i: number) => (!before ? undefined : dim ? before.rows.find((p) => p[dim.id] === r[dim.id]) : before.rows[i]);
  const rows = api.rows.map((r, i): Row => {
    const row: Row = {}, prev = was(r, i);
    if (time) { row.bucket = r.bucket as string; row.partial = r.complete === false; }
    if (dim) {
      const v = r[dim.id] as string | null;
      row[dim.id] = bins && v != null ? Number(v) : v;
      if (bins) row[dim.id + '@end'] = v == null ? null : Number(v) + 10;
    }
    for (const c of metrics) {
      row[c.id] = value(r, c);
      if (before) row[c.id + '@previous'] = value(prev, c);
    }
    if (ranked) row[ranked + '@rank'] = i + 1;
    return row;
  });
  // The API sends no row for a bin nobody stopped in, and there are ten of them, from 0 to 100: each one missing is
  // said here, a count as 0 and any other metric as no figure, and the period before as it had that bin. So a view's
  // scale is the whole page however little was read. The bins run in order, as a line, a table and the keys go, and
  // what has no depth comes after them.
  if (bins) {
    const filled = Array.from({ length: 10 }, (_, i): Row => {
      const from = i * 10, had = rows.find((r) => r[dim!.id] === from);
      if (had) return had;
      const row: Row = { [dim!.id]: from, [dim!.id + '@end']: from + 10 }, prev = before?.rows.find((p) => p[dim!.id] != null && Number(p[dim!.id]) === from);
      for (const c of metrics) { const none = !c.currency && UNITS[c.unit] === 'count' ? 0 : null; row[c.id] = none; if (before) row[c.id + '@previous'] = prev ? value(prev, c) : none; }
      return row;
    });
    rows.splice(0, rows.length, ...filled, ...rows.filter((r) => !filled.includes(r)));
  }
  // What a limit left out, as the API figures it. A list has it; bins and a series have nothing left out.
  let other: Row | undefined;
  if (dim && !bins && api.other) { other = {}; for (const c of metrics) { other[c.id] = value(api.other, c); if (before) other[c.id + '@previous'] = value(before.other ?? undefined, c); } }
  const totals: Result['totals'] = {};
  for (const c of metrics) {
    totals[c.id] = value(api.totals, c);
    if (before) totals[c.id + '@previous'] = value(before.totals, c);
  }

  // The range is the answer's own span: in days, and in hours or minutes where it is shorter than a day.
  const span = Date.parse(api.until) - Date.parse(api.since);
  const range = span >= DAY ? Math.round(span / DAY) + 'd' : span >= DAY / 24 ? Math.round(span / (DAY / 24)) + 'h' : Math.max(1, Math.round(span / 60_000)) + 'min';
  const empty = [...api.rows, api.totals].every((r) => metrics.every((c) => !value(r, c)));
  const notes = [...bare.map((c) => c.label + ' has no amount in any currency over this range.'), ...typos.map((c) => c.name + ' in "' + c.currency + '" is left out: that is not a currency.')];
  if (time && api.rows.at(-1)?.complete === false) notes.push(inProgressNote(api.granularity));
  const query: Query = { metrics: metrics.map((c) => c.id), range };
  const by = [...(time ? ['bucket'] : []), ...(dim ? [dim.id] : [])];
  if (by.length) query.by = by;
  if (before) query.compare = 'previous';
  return { query, catalog, result: { rows, totals, ...(other ? { other } : {}), meta: { range, compare: before ? 'previous' : null, notes, ...(empty ? { empty } : {}) } } };
}

/**
 * A breakdown over time, from the answers the API gives for one today. It answers no query that is bucketed by time and
 * broken down at once, and says to ask for the series, the breakdown, and one series for each value with an `eq`
 * filter. This lays those side by side as a view of two dimensions takes them:
 *
 * - `series` is the time series of everything, and `breakdown` the list of values, each with no filter.
 * - `each` is a series for a value, under the value as the breakdown's row has it. A value with none is left out.
 * - The metrics are the breakdown's that the series has too.
 * - Every total is the API's own: the view's from `series`, each bucket's from its rows, each value's from `breakdown`.
 *   Nothing here adds a row to another.
 */
export function adaptOverTime(series: ApiResult, breakdown: ApiResult, each: Record<string, ApiResult>, options: AdaptOptions = {}): Adapted {
  const dim = breakdown?.columns?.find((c) => c.kind === 'dimension');
  if (!dim || breakdown.columns.some((c) => c.kind === 'time')) throw new Error('adaptOverTime() takes the breakdown second: an answer with a dimension and no granularity. Ask for the breakdown with granularity "none".');
  if (!series?.columns?.some((c) => c.kind === 'time') || series.columns.some((c) => c.kind === 'dimension')) throw new Error('adaptOverTime() takes the series first: an answer with a granularity and no breakdown, of everything. Ask for it with no dimensions and no filter on "' + dim.id + '".');
  const has = (a: ApiResult, id: string) => a.columns.some((c) => c.kind === 'metric' && c.id === id);
  const keep = breakdown.columns.filter((c) => c.kind === 'metric' && has(series, c.id)).map((c) => c.id);
  if (!keep.length) throw new Error('The series and the breakdown by "' + dim.id + '" share no metric, so there is nothing to draw of both. Ask for the same metrics in each.');
  const cut = (a: ApiResult): ApiResult => ({ ...a, columns: a.columns.filter((c) => c.kind !== 'metric' || keep.includes(c.id)) });
  const s = adapt(cut(series), options), b = adapt(cut(breakdown), options);
  const values = b.result.rows.filter((r) => Object.hasOwn(each, String(r[dim.id])));
  if (!values.length) throw new Error('adaptOverTime() was given a series for none of the values of "' + dim.id + '" in the breakdown (' + b.result.rows.map((r) => JSON.stringify(r[dim.id])).join(', ') + '). Key each series by its value as the breakdown writes it.');
  const rows = values.flatMap((v) => {
    const one = each[String(v[dim.id])]!, lacks = keep.find((id) => !has(one, id));
    if (lacks) throw new Error('The series for ' + JSON.stringify(v[dim.id]) + ' has no "' + lacks + '", which the breakdown has. Ask for each series with the breakdown\'s metrics.');
    return adapt(cut(one), options).result.rows.map((r): Row => ({ ...r, [dim.id]: v[dim.id] }));
  });
  return {
    query: { ...s.query, by: ['bucket', dim.id] },
    catalog: { metrics: s.catalog.metrics, dimensions: { ...s.catalog.dimensions, ...b.catalog.dimensions } },
    result: { rows, totals: s.result.totals, totalsBy: { bucket: s.result.rows, [dim.id]: values }, meta: s.result.meta },
  };
}

/* A board written before its answers. */

const WINDOWS = ['48h', '7d', '30d', '90d'] as const;
const HOUR = DAY / 24;

/**
 * The API's catalog as a board's: every metric and dimension a view may name, before any answer. A series is by
 * `bucket`, the time, as `adapt` names it. Money is left out: it is a metric for each currency (`revenue.usd`), and
 * only an answer says which currencies there are.
 */
export function catalogOf(api: ApiCatalog): Catalog {
  if (!api || !Array.isArray(api.metrics) || !Array.isArray(api.dimensions)) throw new Error('catalogOf() takes what GET /v1/analytics/catalog answers, with its `metrics` and `dimensions` (the `data` of its envelope).');
  const catalog: Catalog = { metrics: {}, dimensions: { bucket: { label: 'Day', type: 'time' } } };
  for (const m of api.metrics) if (m.type !== 'money') catalog.metrics[m.id] = metricDef(m);
  for (const d of api.dimensions) catalog.dimensions[d.id] = dimensionDef(d);
  return catalog;
}

/**
 * A view's query from one of the API's, with no answer: what an agent or a saved board writes in the API's own terms,
 * as a board's view asks it. `apiQuery` is its inverse, and a board's `run` asks the API by it.
 *
 * - The range is a window, `48h`, `7d`, `30d` or `90d`, and moves with today. A fixed `since` and `until` is a range no
 *   view's query can say, and is refused.
 * - A series is by `bucket`: by the hour over 48 hours, and by the day over any longer window, so that `apiQuery` asks
 *   the API the same. Time with a breakdown, and two breakdowns, are refused, as the API refuses them.
 * - A filter is the query's `where`: `eq` is one value and `in` a list. `not_in` and `prefix` have no `where` to say
 *   them, and a null value is no value a view can hold; each is refused.
 * - Rows come largest first by the first metric, as the API orders them by default. Another order is refused: put the
 *   metric to order by first.
 * - Money is refused, since only an answer says its currencies: draw it from its answer with `adapt`.
 * - `limit` is kept where the query says one. The API's `id` is not the view's: a board's view is keyed by its title.
 */
export function query(api: ApiQuery, catalog: ApiCatalog): Query {
  const metric = (id: string) => catalog.metrics.find((m) => m.id === id);
  const said = 'The query "' + api?.id + '"';
  if (!api || !Array.isArray(api.metrics) || !api.metrics.length) throw new Error('query() takes one of the API\'s queries, with its `metrics`: ' + JSON.stringify(api) + '. Name at least one metric of the catalog.');
  for (const id of api.metrics) {
    const m = metric(id);
    if (!m) throw new Error(said + ' asks for "' + id + '", which the catalog has no metric by. Name one of ' + catalog.metrics.map((c) => c.id).join(', ') + '.');
    if (m.type === 'money') throw new Error(said + ' asks for "' + id + '", which is money: a metric for each currency, and only its answer says which currencies there are. Ask for it apart and draw it from its answer with adapt().');
  }
  const dims = api.dimensions ?? [], time = (api.granularity ?? 'none') !== 'none';
  if (dims.length > 1) throw new Error(said + ' breaks down by ' + dims.join(' and ') + ', and the API answers one breakdown at a time. Ask for one.');
  if (time && dims.length) throw new Error(said + ' is by ' + api.granularity + ' and by "' + dims[0] + '", which the API does not answer in one query. Ask for the series and the breakdown apart, and draw a breakdown over time from their answers with adaptOverTime().');
  for (const d of dims) if (!catalog.dimensions.some((c) => c.id === d)) throw new Error(said + ' breaks down by "' + d + '", which the catalog has no dimension by. Name one of ' + catalog.dimensions.map((c) => c.id).join(', ') + '.');
  if (api.since != null || api.until != null || !api.window) throw new Error(said + ' covers ' + (api.window ? 'a window and a fixed range' : api.since != null || api.until != null ? 'a fixed range, from ' + api.since + ' to ' + api.until : 'no range') + ', and a view\'s range is a window that moves with today. Give `window`: ' + WINDOWS.join(', ') + '.');
  if (!WINDOWS.includes(api.window)) throw new Error(said + ' covers "' + api.window + '", which is no window of the API\'s. Give one of ' + WINDOWS.join(', ') + '.');
  if (time && (api.granularity === 'hour') !== (api.window === '48h')) throw new Error(said + ' is by the ' + api.granularity + ' over ' + api.window + ', and a view\'s series is by the hour over 48h and by the day over any longer window, which is how its query is asked again. Ask by the ' + (api.window === '48h' ? 'hour' : 'day') + ', or over ' + (api.granularity === 'hour' ? '48h' : 'a longer window') + '.');
  if (api.order && (api.order.metric !== api.metrics[0] || api.order.direction !== 'desc')) throw new Error(said + ' orders its rows by "' + api.order.metric + '", ' + (api.order.direction === 'asc' ? 'smallest first' : 'largest first') + ', and a view\'s rows come largest first by its first metric. Put "' + api.order.metric + '" first in `metrics`, largest first, and leave `order` out.');
  const where: Where = {};
  for (const f of api.filters ?? []) {
    const d = catalog.dimensions.find((c) => c.id === f.dimension);
    if (!d) throw new Error(said + ' filters by "' + f.dimension + '", which the catalog has no dimension by. Name one of ' + catalog.dimensions.map((c) => c.id).join(', ') + '.');
    if (Object.hasOwn(where, f.dimension)) throw new Error(said + ' filters "' + f.dimension + '" twice, and a view holds a dimension to one thing. Say it in one filter, with `in`.');
    if (f.op === 'not_in' || f.op === 'prefix') throw new Error(said + ' filters "' + f.dimension + '" by `' + f.op + '`, which a view\'s `where` cannot say: it holds a dimension to a value or to a list of them. Name the values with `in`.');
    const values = f.op === 'eq' ? [f.value] : f.values;
    if (values.some((v) => v == null)) throw new Error(said + ' filters "' + f.dimension + '" to no value (null), which a view\'s `where` cannot hold. Name the values it is to hold.');
    const held = (values as string[]).map((v) => (d.valueType === 'scroll_bucket' ? Number(v) : v));
    where[f.dimension] = f.op === 'eq' ? held[0]! : held;
  }
  const q: Query = { metrics: [...api.metrics], range: api.window };
  const by = [...(time ? ['bucket'] : []), ...dims];
  if (by.length) q.by = by;
  if (api.compare === 'previous') q.compare = 'previous';
  if (api.limit != null) q.limit = api.limit;
  if (Object.keys(where).length) q.where = where;
  return q;
}

/**
 * The API's query for a view's: what a board's `run` asks, `id` its own name for it. The inverse of `query`, and of
 * the query `adapt` reads off an answer.
 *
 * - `bucket` in `by` is the series: by the hour where the range is in hours, by the day otherwise.
 * - A filter on `bucket` is the range itself, a day or an hour or a run of them, as a view proposes it when a day is
 *   picked or a run of days dragged: it is the query's `since` and `until`, in place of its window.
 * - A metric for a currency (`revenue.usd`) is its money metric (`revenue`), which the API answers in every currency.
 */
export function apiQuery(q: Query, id = 'view'): ApiQuery {
  const said = 'The view\'s query ' + JSON.stringify(q);
  if (!q || !Array.isArray(q.metrics) || !q.metrics.length) throw new Error('apiQuery() takes a view\'s query, with its `metrics`: ' + JSON.stringify(q) + '. Name at least one.');
  if (!q.range || !(WINDOWS as readonly string[]).includes(q.range)) throw new Error(said + ' covers ' + (q.range ? '"' + q.range + '"' : 'no range') + ', and the API answers a window: ' + WINDOWS.join(', ') + '. Give the view, or its board, one of those as its `range`.');
  const by = q.by ?? [], time = by.includes('bucket'), dims = by.filter((d) => d !== 'bucket');
  if (dims.length > 1 || (time && dims.length)) throw new Error(said + ' is by ' + by.join(' and ') + ', and the API answers one breakdown, or a series, at a time. Ask for the series, the breakdown and a series for each value apart, and draw them with adaptOverTime().');
  const hourly = q.range.endsWith('h'), step = hourly ? HOUR : DAY;
  const api: ApiQuery = { id: id.replace(/[^A-Za-z0-9_-]+/g, '-').slice(0, 64) || 'view', metrics: [...new Set(q.metrics.map((m) => m.replace(/\.[a-z]{3}$/, '')))] };
  if (dims.length) api.dimensions = dims;
  api.granularity = time ? (hourly ? 'hour' : 'day') : 'none';
  api.window = q.range as NonNullable<ApiQuery['window']>;
  const filters: ApiFilter[] = [];
  for (const [dimension, held] of Object.entries(q.where ?? {})) {
    if (dimension === 'bucket') {
      const run = typeof held === 'object' && !Array.isArray(held) ? held : typeof held === 'string' ? { from: held, to: held } : null;
      if (!run || run.from == null || run.to == null || Number.isNaN(Date.parse(String(run.from))) || Number.isNaN(Date.parse(String(run.to)))) throw new Error(said + ' filters the time by ' + JSON.stringify(held) + ', and the API answers one run of it, as its `since` and `until`. Hold `bucket` to one time, or to a run `{ from, to }` of them.');
      delete api.window;
      api.since = new Date(Date.parse(String(run.from))).toISOString();
      api.until = new Date(Date.parse(String(run.to)) + step).toISOString();
      continue;
    }
    if (typeof held === 'object' && !Array.isArray(held)) throw new Error(said + ' holds "' + dimension + '" to a run, ' + JSON.stringify(held) + ', and the API filters a dimension by its values. Name them.');
    const value = (v: unknown) => (v == null ? null : String(v));   // a row with no value (no country known) is held as the API's null
    filters.push(Array.isArray(held) ? { dimension, op: 'in', values: held.map(value) } : { dimension, op: 'eq', value: value(held) });
  }
  if (filters.length) api.filters = filters;
  if (q.limit != null) api.limit = q.limit;
  if (q.compare === 'previous') api.compare = 'previous';
  return api;
}

/** An answer as a view's result, for the query it was asked by (`apiQuery`): `adapt`'s, said to be of the query's
 * filter, which the API applied. What a board's `run` returns. */
export function resultFor(q: Query, answer: ApiResult, options: AdaptOptions = {}): Result {
  const { result } = adapt(answer, options);
  if (q.where && Object.keys(q.where).length) result.meta.where = q.where;
  return result;
}
