import { inProgressNote, type Catalog, type MetricDef, type Polarity, type Query, type Result, type Row, type Unit } from '@unified-analytics/core';

/* Spacefast's analytics query API, as its contract has it (spacefast/monorepo, packages/common/src/contracts/analytics-query.ts,
 * read at b1e28cc). One answer of `POST /v1/spaces/{spaceId}/analytics/query` becomes what a view takes: a query, a
 * result and the catalog for them. The answer repeats its columns' metadata, so nothing else is asked of the API. */

type Cell = number | string | boolean | null | { amountMinor: number; currency: string }[];
type ApiRow = Record<string, Cell>;
export type ApiColumn =
  | { kind: 'time'; id: 'bucket'; label: string }
  | { kind: 'dimension'; id: string; label: string; valueType: string }
  | { kind: 'metric'; id: string; label: string; definition: string; unit: string; type: string; additive: boolean; bots: 'excluded' | 'only'; wholeDays: boolean; polarity: string };
interface ApiPeriod { since: string; until: string; rows: ApiRow[]; totals: ApiRow; truncated: boolean; other: ApiRow | null }
export interface ApiResult extends ApiPeriod { id: string; timezone: string; granularity: 'none' | 'hour' | 'day'; columns: ApiColumn[]; previous?: ApiPeriod | undefined }

export interface AdaptOptions {
  /** The metric the query's `order` named, largest first: its rank is the row's place. Left out, it is the one the API
   * orders by then, the first that is not money. */
  rankedBy?: string | undefined;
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
// The metric the API orders a breakdown's rows by where the query names none, as `order` in its contract says: the first
// that is not money, since an amount in each currency is no one order. Rows of money alone go by the breakdown's value.
const orderedBy = (api: ApiResult) => api.columns.find((c) => c.kind === 'metric' && c.type !== 'money')?.id;

/** One answer as a view's query, result and catalog.
 * - The bucket is the time dimension `bucket`, and a row is `partial` where its bucket is not `complete`: the last while it is
 *   still filling, and the first or last of a range that starts or ends inside one. A range is kept as it was asked.
 * - `previous` is laid beside each row as `<metric>@previous`: bucket for bucket in a series, and by the breakdown's value in
 *   a list, null where the value was not there before.
 * - Buckets are cut in UTC, as `timezone` says, and go to the view as they came. Any other zone is refused, since the instant would then name another day.
 * - Time with a breakdown is refused here, and is `adaptOverTime`'s: a view of two dimensions needs each one's totals over the other, which one answer does not hold.
 * - A list's rows carry their place as `<metric>@rank`, since the API says rank is row order. The metric is the one they
 *   are ordered by: `rankedBy`, or the first that is not money. A list of money alone is in no metric's order, and has no rank.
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
  for (const c of metrics) {
    const def: MetricDef = { label: c.label, unit: c.currency || UNITS[c.unit]!, polarity: POLARITY[c.polarity]!, ...(c.definition ? { definition: c.definition } : {}) };
    if (c.currency) def.rangeTotal = 'sum';
    // ponytail: the one metric name in the adapter. The API's column does not yet say how its values total over a range;
    // when it does, map that here as UNITS and POLARITY are mapped, and this line goes (issue #30).
    if (c.id === 'visitor_days') def.rangeTotal = 'sum of daily';
    catalog.metrics[c.id] = def;
  }
  if (time) catalog.dimensions.bucket = { label: api.granularity === 'hour' ? 'Hour' : 'Day', type: 'time' };
  const bins = dim?.valueType === 'scroll_bucket';
  if (dim) catalog.dimensions[dim.id] = { label: dim.label, type: bins ? 'number' : 'categorical', ...(bins ? { unit: 'percent' as const } : {}), ...(dim.valueType === 'country' ? { values: 'country' as const } : {}) };

  // A metric's value in a row: the number, or the amount in the metric's currency. Null where there is none.
  const value = (r: ApiRow | undefined, c: (typeof metrics)[number]): number | null => {
    if (!c.currency) return typeof r?.[c.id] === 'number' ? (r[c.id] as number) : null;
    const a = amounts(r, c.of).find((m) => m.currency === c.currency);
    return a ? major(a.amountMinor, c.currency) : null;
  };
  const before = api.previous, order = options.rankedBy ?? orderedBy(api), ranked = dim && !bins ? metrics.find((c) => c.id === order)?.id : undefined;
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
 * - The metrics are the breakdown's that the series has too. A value's rank is of the one the breakdown is ordered by, so
 *   there is none where the series lacks that metric.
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
  const s = adapt(cut(series), options), b = adapt(cut(breakdown), { ...options, rankedBy: options.rankedBy ?? orderedBy(breakdown) });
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
