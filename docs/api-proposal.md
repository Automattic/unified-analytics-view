# What the views ask of the query API

As of December 3, 2026. **A proposal to the owners of the analytics query API. Nothing here is agreed.**

`<ua-view>` draws an answer and computes nothing: every number it shows or says is the engine's. So what a view can say truthfully is bounded by what the catalog and the answer tell it. This lists what is asked of each, why, and where it stands on this side.

- **Built** means a view already reads it where an answer or a catalog has it. Agreeing it costs this side nothing more.
- **Not built** means nothing here reads it yet. The shape given is a suggestion, and yours to change.

An adapter between your API and these shapes is cheap (`packages/spacefast` is one), so the names matter less than the facts being there.

## 1. What an answer already is

A view needs `{ rows, totals, meta }`, and holds an answer to this:

- **Totals are the engine's.** A view never adds up the rows it is given, since many metrics do not add up.
- **Unknown is null,** never zero. A null total is written as a dash and compared with nothing.
- **The period before is a field beside this one:** `visitors@previous`, row by row and in the totals. Other statistics come the same way: `response_time@p25`.
- **An unfinished bucket says so:** `partial: true` on its row.

## 2. Of the catalog

| Asked | Suggested shape | What a view does with it | Here |
|---|---|---|---|
| Which dimensions a metric can be answered by | `"by": ["channel", "page"]` on the metric | Refuses a query that asks it by another, in `by` or in `where`, before the query is run, and says which it can be asked by | Built |
| Whether a metric adds up over a dimension | `"adds": ["channel", "page"]` on the metric, or `false` | A surface that filters by a selection knows what it may sum and what it must ask for again | Not built |
| How a metric adds up over a range | `"rangeTotal"` on every metric: `"sum"`; `"sum of daily"` where it adds up each day's count of people, and one who came on three days counts three times; or `"none"` where the total is no sum, but an average or each person counted once | Says of a sum of daily counts that it is one, under the number and in the sentence: "This is a sum of daily counts, not a unique count." Today the API's column has only `additive`, which is `false` for visitor-days, for unique visitors and for an average alike. So `packages/spacefast` goes by the name `visitor_days`, and a second metric like it would be shown with nothing said | Built |
| The grains a time dimension may be asked at | `"grains": ["hour", "day", "week", "month", "year"]` on the dimension | Refuses a grain the engine does not have. Today the grain is read off each value's form | Not built |
| A range a metric is read against | `"domain": [0, 100]`, `"target": 80`, `"bands": [50, 75]` on the metric | A gauge and a bullet graph: the range, the mark at the target, the bands behind | Built |
| A quantity the engine cuts into bins | A dimension of type `"number"`, with each row's `<dimension>@end` | A histogram: bars with no gap, labelled by their bins | Built |
| What a binned quantity is measured in | `"unit": "percent"` on a dimension of type `"number"` | A histogram's axis reads "0%" to "100%", and a bin "90%–100%" | Built |
| Every bin of a binned quantity, with a count of none where none fell | A row for each bin, `0` where it is empty | A histogram's scale is the whole quantity however little was counted. Today `packages/spacefast` fills the ten scroll bins itself | Built on this side, in the adapter |
| A colour for a value of a dimension | `"colors": { "Search": 1, "Direct": 2 }` on the dimension, a place in the series order | "Search" is one colour in every view. Today a value's colour is its place in the answer | Not built |

## 3. Of the query

| Asked | Suggested shape | What a view does with it | Here |
|---|---|---|---|
| A filter by dimension | `"where": { "channel": "Search" }`: a value, a list of values, or `{ "from", "to" }` for a time or a number. Dimensions are joined by "and" | A board filters every view by a selection. A view says what it is filtered to | Built |
| A breakdown over time, in one answer | Rows by bucket and by value, with `totalsBy` for each | A line for each source over the days. Today the API refuses it, and `adaptOverTime` in `packages/spacefast` lays one from the series, the breakdown and a series for each value: one query a line | Built on this side, from several answers |
| A statistic by name | `"with": ["p25", "p75"]` beside `metrics` | A box plot or a fan can ask for what it draws. Today such a view works only against an answer that happens to have the fields | Not built |
| A range that is not a count of days | A named period, or `{ "from", "to" }` | A view can say "this month". Today a range is a count of days, hours or minutes, or `"now"`, and any other form is refused | Not built |
| A range under a day | `"range": "6h"` or `"1min"` (`min`, since `m` reads as a month) | The last minute's arrivals say "in the last minute" | Built |
| What is true now, as an answer of this API | The same `columns`, `rows` and `totals` as any answer, for the live frame: who is here, by page, source and country, with the metric marked `"instant": true` | `adapt` takes it as it takes any answer. Today Spacefast's Now view builds a result by hand from the live frame, which nothing checks, and that is where an upgrade of the component broke | Not built |

## 4. Of the answer

| Asked | Suggested shape | What a view does with it | Here |
|---|---|---|---|
| The filter that was applied | `meta.where`, as the query wrote it | Refuses an answer that is not of its query's filter, so a view never says one thing and shows another | Built |
| Totals for each value of a dimension, where a query is by two | `totalsBy: { "channel": [{ "channel": "Search", "visitors": 4318 }] }` | A share of a row, a stacked bar and a treemap divide by the engine's total, and not by a sum of pairs | Built |
| How fresh it is | `meta.asOf`: the instant the data is complete to. `meta.stale: true` where the engine knows it is behind | Says so, by the engine's word. A view has no clock of its own, so it cannot tell | Not built |
| What was left out of it | `meta.excluded: ["bots", "no-consent"]` | Says that the number is of less than everything, and of what | Not built |
| That a metric is not available here | `meta.unavailable: { "revenue": "No store is connected" }`, with a null total | Shows the reason where it would show a dash | Not built |
| A total for every metric of the query | `totals` with each metric, `null` where it has none | Every metric is said in the sentence. One with no total reads "no figure" | Built |
| A typical value of a binned quantity | `<metric>@median` in `totals`, or a metric of its own | A histogram of scroll depth can say "half of readers reach 60%". Today it can say only how many page views it counts | Not built |
| Which buckets a total covers | `meta.totals: "to-date"` where `totals`, and each `@previous` beside them, count the unfinished bucket, and `"whole"` where they stop before it | Says "so far" of a total that counts an unfinished bucket, and can trust that the period before was cut at the same point. A view never sums its rows, so it cannot tell which it was given | Not built |
| The zone its buckets were cut in | Each bucket named by the clock where it was cut: `2026-09-08` for a day in the site's zone | Writes "Sep 8" on every machine and never asks the viewer's zone. An instant in another zone would be written a day off | Built for bare dates; a site's time zone is yours to add |

## 5. What follows an agreement

1. `by` on a metric is in the catalog's schema already. A catalog that states it gets the refusal.
2. The three states of an answer in section 4 each need a place on the view, which is a design question on this side. The shape comes first.
3. Nothing here reads `adds`, `grains` or `colors` yet. Each has its reader waiting: a surface that filters a board, the time axis, and the colour scale.
4. `rangeTotal` is in the catalog's schema already too, where a metric with none leaves it out. `packages/spacefast` would then read it off the API's column, as it reads a unit and a polarity, refuse a value it does not know, and go by no metric's name.
