# View grammar: the reference

For the author of a view, a person or an agent: what a spec may say, what becomes of it, and why. As of November 30, 2026.

`docs/vision.md` says what the project is for, and every Decided and Open item here is weighed against it. The same contract is data: the schemas in `packages/core/schema/`, and `describe()` in `packages/agent`. How each part came to be built is in `docs/focus-plan.md`, in `docs/archive/` and in git.

**Status labels.** A section or an item is one of:

- **Proven:** built and exercised across views, widths, heights and data states. A section with no label is Proven.
- **Proposed:** decided in design and not yet built. It is the plan: build it as written, and say so if building it shows it is wrong.
- **Open:** undecided. Do not settle one silently: raise it, with a recommendation.

Section 19 is the log of what is decided and what is open. Section numbers and item numbers are cited from the code, so they do not change.

---

## 1. Goal and principles

A small grammar of marks, a spec format, and renderers, for showing the answer to an analytics query. Collection, storage and the query engine are built elsewhere.

`docs/vision.md` says what it holds to, and Decided 1, 4, 7, 11 and 14 are the decisions that follow from it. Three principles the vision does not say:

- **Specs are mostly written by agents.** So: a small closed vocabulary, plain JSON, a published schema, and errors an agent can act on.
- **Polish is part of the system.** Accessibility, transitions and label collision are written once against the grammar, not once for each chart.
- **It works on any site.** A view cannot rely on its page's styles, and depends on no feature of one browser without a fallback.

---

## 2. Architecture

```
            catalog ──────────────┐
                                  ▼
spec ──► expand ──► plan ──► scene ──► fit ──► painter
 ▲        (presets)  ▲   (no size)   (a room)   (DOM first; any surface)
 │                   │
 └─ query ──► result ┘        container: its own size, and the rules a context hands it
```

| Step | Takes | Gives |
|---|---|---|
| **Catalog** | | What names mean: labels, units, polarity |
| **Query** | `spec.query` | `{ rows, totals, meta }`, from an engine. Fixtures stand in for one here |
| **Expand** | A spec with `use` | A spec with `layers` |
| **Plan** | The spec, the result, the catalog | Layout, layers with roles, guides, the tldr prose. It takes no size |
| **Scene** | The plan, the result | A flat list of shapes, in ratios of their part, with stable keys and paint tokens |
| **Fit** | The scene, a room, the fit rules | The parts that show there, what else is hidden, the switches set, and how many rows of a list stay (section 10) |
| **Painter** | The scene, the fit | Pixels. HTML and CSS today (`packages/dom`) |

Everything up to and including the fit is pure, and has no DOM and no framework. d3 is used for scales, path geometry and array helpers, and there is no chart library.

---

## 3. Vocabulary

| Term | Meaning here |
|---|---|
| **Mark** | The shape drawn for each row: `line`, `area`, `bar`, `rule`, `text`, `dot`, `tick`, `cell`, `arc`, `unit`. A mark is a shape and the constraints that shape implies |
| **Channel** | A visual property of a mark that carries data: `x`, `y`, `color`, `detail`, `text`, `angle`, `radius`, `size`, `x2`, `y2` |
| **Encoding** | A field on a channel |
| **Scale** | The function from data values to visual values |
| **Layer** | One mark with its encodings. A view is layers over shared scales |
| **Role** | What a layer is for: `primary`, `comparison`, `reference`, `context`. A container gives up layers by role |
| **Guide** | What is derived from a scale and never authored: an axis, the grid, a legend, a ramp, a key to sizes |
| **Tldr value** | The number: the primary metric's total from the engine, a delta, a note |
| **Tldr prose** | The sentence every view has, derived from the answer (section 16) |
| **Preset** | A named fragment of a spec that expands into layers |
| **Container** | Wherever a view renders. It owns its size and is handed the rules a view is fitted by |
| **Context** | The surface that holds containers: a panel, a dashboard, an agent. It hands its containers a rule set once, as it hands them tokens |
| **Plan** | What a spec asks to have drawn, with no size |
| **Scene** | A flat JSON list of shapes with stable keys and paint tokens |
| **Painter** | Code that draws a scene |
| **Companion** | A field the engine returns beside a metric or a dimension: `visitors@previous`, `response_time@p25`, `bin@end` |

---

## 4. The catalog contract

**Status: Proven against a stub. What the real API sends is Open (Open 11, and what Decided 75 asks of its owners in `docs/api-proposal.md`).**

The catalog is the slice of the semantic model a view needs: names, and the properties that drive presentation. It is an input. Core knows no metric's name.

```json
{
  "metrics": {
    "visitors":  { "label": "Visitors",    "unit": "count", "polarity": "up",   "rangeTotal": "sum of daily" },
    "pageviews": { "label": "Page views",  "unit": "count", "polarity": "up",   "rangeTotal": "sum" },
    "present":   { "label": "Present now", "unit": "count", "polarity": "none", "instant": true }
  },
  "dimensions": {
    "date.day": { "label": "Day",     "type": "time" },
    "page":     { "label": "Page",    "type": "categorical" },
    "channel":  { "label": "Channel", "type": "categorical" }
  }
}
```

Of a metric:

| Property | Says |
|---|---|
| `label` | The only name a view has for it. Every word a view says of a metric is made of its label: "Revenue: nothing yet" |
| `unit` | How a value is written, wherever it is written. See below |
| `polarity` | `up`, `down` or `none`: whether an increase is good. It colours a delta |
| `rangeTotal` | `sum`, or `sum of daily` where a range total adds up daily counts and must say so |
| `instant` | A metric with no range and no period before: people present now |
| `definition` | What the number counts, in a sentence or two. Shown when the number is pointed at |
| `domain`, `target`, `bands` | What it is read against: least and most, a goal, and where the range divides. A gauge needs `domain`. A colour ramp runs between the ends of `domain` where the catalog states it, and about zero, as far each way as the end farther from it, where they cross it (Decided 33). Where it states none the ramp runs between the least and the most of the values, so a stated `domain` keeps one value far from the rest from stretching the ramp. A key to sizes reaches the end farther from zero |
| `by` | The dimensions it can be answered by. A query that asks it by another, in `by` or in `where`, is refused before it is run. Left out, it is asked by any |

Of a dimension: `label`; `type`, which is `time`, `categorical` or `number` (one the engine has cut into bins, each row holding where its bin starts and, as `<dimension>@end`, where it ends); `unit`, for a `number`, which is what it is measured in, as a metric's is: its bins and the ticks along it are written in it ("90%–100%"), and plain numbers where it is left out; and `values: "country"` where its values are ISO 3166-1 alpha-2 codes, written as the country's name.

**Units.** `count` is a number, shortened where room is short ("13.4k"). `ratio` (0 to 1) and `percent` (0 to 100) are both written as a percentage. `ms` and `s` are a length of time ("3m 48s"). `bytes` is a size. A currency is its ISO 4217 code in lower case (`usd`), written with its symbol, and each is a unit of its own: two never share an axis and nothing adds them. `rank` is a place, "1st", on a scale that runs from 1 at the top. An unknown unit is an error.

**What a view relies on:**

- **A name is an opaque string,** defined once. `date.day`, `bucket` and `page_views` are all names, and a spec uses the names of the catalog it is drawn against. Only `@` is read: `<name>@<suffix>` is a companion of `<name>`.
- **Totals come from the engine.** A view never sums the rows it receives, since many metrics do not add up.
- **Unknown is null, not zero.** A null is written as a dash, compared with nothing, and nothing is a share of it.
- **A companion is in its metric's unit,** unless the catalog has an entry under the companion's whole name: `"pageviews@rank": { "label": "Rank", "unit": "rank", "polarity": "down" }`. Core reads no suffix to know a unit.
- **A time is said as the engine wrote it.** Its date and time of day are read from the string and no offset is applied, so `2026-09-08T00:00:00+02:00` is "Sep 8" on every machine and the viewer's zone is never asked. The forms are a day (`2026-09-08`), a day and time, a month (`2026-09`), a year (`2026`, which may come as the number 2026; Decided 93) and an ISO week (`2026-W36`). A year is said as the locale says a year: "2026", and "2026年" in Japanese. A month and a year are the Gregorian ones, so they are said in the locale's own calendar only where its months and years fall where those do (Thai's Buddhist era, Taiwan's), and in the Gregorian calendar otherwise: a Persian month runs over two of them. A day is said in the locale's own. Any other value of a time dimension is an error that names these. The grain is read from the value, and no zone is handed to a view (Decided 71).

---

## 5. Query and result

**Status: Proven with fixtures. The query layer is built elsewhere.**

```json
{ "metrics": ["visitors"], "by": ["date.day"], "range": "28d", "compare": "previous", "limit": 8,
  "where": { "channel": "Search" } }
```

| Field | Notes |
|---|---|
| `metrics` | Required. The first is the primary metric |
| `by` | Zero, one or two dimensions. With two, rows come back one for each pair, and the result carries `totalsBy`: the engine's totals for each value of each dimension |
| `range` | A count of days, hours or minutes (`"28d"`, `"6h"`, `"1min"`), or `"now"` for an instant. Any other form is refused by name |
| `compare` | `"previous"`, or absent |
| `limit` | The first N values of a categorical dimension |
| `where` | A filter, by dimension |

**A filter** (Decided 48). Each dimension is held to a value, to any of a list, or to a run. A dimension here need not be in `by`.

```json
{ "where": { "channel": ["Search", "Social"], "device": "Mobile" } }
{ "where": { "date.day": { "from": "2026-09-21", "to": "2026-09-27" } } }
```

- Dimensions are joined by "and". There is no "or" between two, no "not", and no threshold on a metric.
- A run, `{ "from", "to" }`, is for a time or a number, both ends included, and either may be left out.
- The engine applies the filter and carries it back as `meta.where`. Core filters no row and sums none.
- An answer that is not of its query's filter is refused, so a view never says one thing and shows another.
- The view says its filter after its sentence: "Filtered to channel Search or Social, and device Mobile."
- The filter comes before the ranking and the limit. One that holds for nothing is an empty answer that still says its filter.

**A result:**

```json
{
  "rows": [
    { "date.day": "2026-09-08", "visitors": 416, "visitors@previous": 370, "partial": false },
    { "date.day": "2026-10-05", "visitors": 175, "visitors@previous": 405, "partial": true }
  ],
  "totals": { "visitors": 10531, "visitors@previous": 9437 },
  "meta": { "range": "28d", "compare": "previous", "notes": ["Today is still in progress."] }
}
```

- **A comparison is a companion,** `metric@previous`, row by row and in the totals. It is null where there is no period before.
- **Statistics come the same way:** `metric@p25`, `metric@lower`, `metric@running`, `metric@rank`, and `dimension@end` for a bin. Core computes none. A query cannot yet ask for one by name.
- **A value is a finite number or null.** `NaN`, an infinity or a string is refused, by field and row.
- **A total may be null.** It is written as a dash, no change is said of it, and a share view says each value in place of its percentage.
- **`partial: true`** marks an unfinished bucket, and **`meta.empty: true`** a period with no data.
- **A spec may be drawn against an answer that already exists.** It names metrics that answer has, and its `by`, `range` and `compare` are the answer's.

The fixture engine (`packages/fixtures`) has three data states, `typical`, `no-prior` and `empty`. It answers `where` from the pairs it makes, within limits it names.

---

## 6. The view spec

**Version `view/0`.** The schema is `packages/core/schema/view.schema.json`. What a schema cannot check, a field against a result or a preset's name, `resolve()` does, and its error names the fix.

```json
{
  "spec": "view/0",
  "title": "Visitors",
  "use": "line",
  "query": { "metrics": ["visitors"], "by": ["date.day"], "range": "28d", "compare": "previous" }
}
```

| Field | Meaning |
|---|---|
| `spec` | The format's version |
| `title` | Shown by the container's frame, and not drawn in the view |
| `description` | What the view is for, in its author's words. Said before the tldr prose and drawn nowhere |
| `query` | Required. Section 5 |
| `use` | A preset's name, which expands into `layers` (section 9). Ignored where `layers` is present |
| `layers` | The layers, written out |
| `facet` | One of the query's dimensions: the spec is then a view for each of its values |
| `readout` | A list of companions the result returns with the query's metrics: each is read out, though no mark draws it |

A spec says what to show and nothing of how. It has no lever over what a container gives up (Decided 63).

**A layer:**

| Field | Meaning |
|---|---|
| `mark` | `line`, `area`, `bar`, `rule`, `text`, `dot`, `tick`, `cell`, `arc`, `unit`, or a custom mark's name |
| `encode` | Channel to field: `x`, `y`, `x2`, `y2`, `color`, `detail`, `size`, `text`, `angle`, `radius`. A field is a dimension, a metric, a companion the result returns, or a number. What each mark reads is in section 7 |
| `series` | `"previous"` draws the metric's comparison companion. `"delta"`, on a `text` layer in rows, is the row's change, painted by polarity |
| `role` | `primary`, `comparison`, `reference` or `context`. By default a `previous` series is `comparison`, a `rule` is `reference`, and anything else is `primary` |
| `stack` | `"zero"`, `"normalize"` for share of the whole, `"center"`, or `"diverge"`, on a layer split by `color`. A `bar` split with no `stack` sits beside its neighbours |
| `sweep` | `"half"`, for an `arc` divided by `color` or read against a range, and for a `unit`'s seats |
| `label` | The text of a rule, or of a dot that is `at` a value |
| `at` | On a `rule` or a `dot`: the value of x it stands at, or a list of them |
| `align` | `"end"` for a column of values. On a `tick`, `"start"` or `"end"` is the half of it to that side |
| `paint` | A paint token in place of the layer's own. `"delta"` is good or bad by the metric's change. `"direction"`, on a `bar` or an `area` with two ends, paints each by which way it runs |

**The channels that split.** A dimension on `color` splits a layer into a series for each value, each in a series colour, six at most, with a legend. A dimension on `detail` splits it the same way and paints none apart: every series is in the layer's own paint, with no legend and no limit. A layer is split once. The query's second dimension goes to `color`, to `detail`, to `facet` or to the other axis.

A split `bar` keeps a slot in each band for every series, so where each band has a row of one series alone, its bar is narrow and off its centre. Stacked (`"stack": "zero"`), each takes the whole band. That is how one value is picked out today: the engine returns a field that says which row it is, the layer is split by it on `color` and stacked, and the legend says what the colour means. A colour the catalog gives one value of a dimension is Open 11.

**Paint tokens an author may name:** `series.1` to `series.6`, `compare`, `rule`, `ink`, `ink.muted`, `delta`, `delta.good` and `delta.bad`. A layer with no `paint` takes `series.1`, or `compare` for a `previous` series. The ramps (`seq.1` to `seq.10`, `div.1` to `div.9`) are the colour scale's: a metric on `color` is quantized to one, diverging where its values cross zero (Decided 33).

**A description** (Decided 62). A view's sentence is derived, since its data is live. What its author can say that the data cannot is what the view is for: "How many people came, day by day." It says nothing the data would make false: no number, no date, no "up". A facet says it once.

**What is read out and not drawn** (Decided 70). A view says a row in words in three places: the readout at a point, that point's name to assistive technology, and the table. Every metric of the query is said there, whether or not a layer draws it. So a series that belongs in the readout alone is one more metric in `query.metrics`, labelled and written from the catalog. A companion is said where a mark draws it, or where the spec names it:

```json
{ "readout": ["response_time@min", "response_time@max"] }
```

The list holds companions of the query's metrics and nothing else. A metric there is refused, since it is said already, and so is the period before, which `compare` asks for. There is no hook, format or markup for a tooltip: what is said is a field, so a spec stays data. In a plot of lines a point is read by a crosshair, which says each line's value on its axis and no more. Where the row says more than its lines do, the readout stands with the crosshair. Not said yet: a companion at a point of several series before one is chosen, a companion in a table by two dimensions, and a companion of a dimension, which the list refuses.

**A rule at a value** (Decided 46). A reference line at a number stands on a scale: `{ "mark": "rule", "encode": { "y": 1000 } }`. On an axis that is a list, a time or a category, a string on a channel would be a field, so the place is said as a value:

```json
{ "query": { "metrics": ["visitors"], "by": ["date.day"], "range": "28d" },
  "layers": [
    { "mark": "line", "encode": { "x": "date.day", "y": "visitors" } },
    { "mark": "rule", "at": "2026-09-21", "label": "Launch" }
  ] }
```

A value is matched as the engine writes it. One the axis does not have is not drawn and is no error, so a view does not break when its range moves past a date.

**A dot at a value** (Proposed; Open 27). A point annotation is a `dot` that says which value of x it is at, as a rule does. It is the plot's own dot, of the rows that have the value and of no other, so it stands on its line at the row's own y. Its `label` is what the author says of that point:

```json
{ "query": { "metrics": ["visitors"], "by": ["date.day"], "range": "28d" },
  "layers": [
    { "mark": "line", "encode": { "x": "date.day", "y": "visitors" } },
    { "mark": "dot", "encode": { "x": "date.day", "y": "visitors" }, "at": "2026-09-16", "label": "Newsletter" }
  ] }
```

- **The label is a label on a point,** set in the view's own type: the label face, which `--ua-charts-font-size-label` sizes, where a `text` layer's values are in the tick face. It is in the part a `text` layer's labels are in, so the same fit rule gives it up before the marks, and the measured pass hides one that would collide with another. The dot stays as long as the plot does, bare beside the number too.
- **A label with little room gives way in a set order.** It is one line. A long one is cut with an ellipsis at 24 characters, or at 45% of the plot's width where that is less, so a narrow plot cuts it sooner. One at the first or last value is moved along until it is inside the plot. One with no room over its point, at the top of the plot, stands under it. Where two would still collide, the one written first is kept and the other is hidden, with its dot left standing. Below the room the point labels' fit rule asks for, every label goes and the dots stay. A label that is cut or hidden is still said whole wherever its row is named. The sample `notes` shows each.
- **A list of values is a dot at each.** What an author said of one point is kept before the labels a `text` layer gives every point, and the first value's before the next. A value the axis does not have is not drawn, and is no error.
- **On a layer split into series** there is a dot on each series at the value, and one label, on the highest.
- **A label without `at` is refused:** a dot for each row has no one place for one label, and each row's own words are a `text` layer's.
- **What is said of a value is never drawn only.** The label of a rule or a dot at a value of x is said after the row's name wherever a surface names the row, whether or not that row has a mark to draw it on: in its readout, in the name its point has for assistive technology, under a rule's crosshair and in the table ("Sep 16, Newsletter: Visitors 437"). Core gives it as `notesOf(layers, catalog, row)`.

Not built: a second line of words, a label that is moved clear of the line it stands on or of another label (Open 5), and a note that comes with the data, which would be a companion of the dimension on a `text` layer.

**Colour by a metric in a plot** (Decided 47). A `bar` or a `dot` takes a metric on `color`, as a `cell` does. Each mark is a step of the ramp, and the ramp stands under the plot as its key. One metric paints a plot, and not beside colours that tell series or metrics apart. A `line` and an `area` take none: one path has one paint.

```json
{ "query": { "metrics": ["visitors", "page_conversion"], "by": ["page"] },
  "layers": [{ "mark": "bar", "encode": { "x": "page", "y": "visitors", "color": "page_conversion" } }] }
```

**Several metrics on one plot.** Each is a layer, and they are told apart as the series of a split are: a series colour for each metric, an entry in the legend, a label where each line ends. Where the plot is narrow the legend gives way to those labels only if every entry has a line end: with bars or dots among them it stays until they are drawn in one paint. Bars of several layers sit side by side in a plot, each in a slot of its band. A bar with two ends (`y2`) takes no slot: it floats across its whole band, over what else is there, as a box stands over its whiskers. So floating bars of several layers lie over one another, and do not sit side by side. In a list bars of several layers do not yet sit side by side: each bar layer that runs from zero is drawn in its row's one track, in layer order, so a later one covers an earlier one wherever it is as long. Nothing refuses it, and `explain` and the agent's check say so, with the rows where the earlier bar is hidden; how such layers should stand is open. Metrics of one unit share the y axis, metrics of two units get an axis each, and three units is an error.

**A facet** (Decided 26 and 45). `facet` names a dimension in the query's `by`, and the spec is a view for each of its values, in the engine's order. With the facet as the only dimension each view is a number: an instrument panel.

```json
{ "use": "line", "facet": "channel",
  "query": { "metrics": ["visitors"], "by": ["date.day", "channel"], "range": "28d", "compare": "previous" } }
```

- **Scales are shared.** Every scale takes the widest domain any view would take alone, so a small value is drawn small. A whole is its own: the shares of a pie are of their own view.
- **Totals are the engine's:** a view's are its value's row of `totalsBy`.
- **A spec says no columns.** The element holds the views in a grid that wraps where one would have under 15 em, which is 200 px at the default type. `facetColumns` is the same sum for a surface with no CSS.
- `resolve` refuses a spec with a `facet`, which has no one plan. `facets(spec, result, catalog)` gives each view's `key`, `label`, `spec` and `result`.

Not built: a y axis on the first view of a row only, and a facet down the rows.

**A board** (Decided 49). A board is views and the part of the query they share. It is a document of its own, `board/0` (`board.schema.json`):

```json
{ "spec": "board/0", "title": "Traffic",
  "query": { "range": "28d", "compare": "previous" },
  "views": [
    { "spec": "view/0", "title": "Visitors by day", "use": "line", "query": { "metrics": ["visitors"], "by": ["date.day"] } },
    { "spec": "view/0", "title": "Channels", "use": "bar-list", "query": { "metrics": ["visitors"], "by": ["channel"] } }
  ] }
```

- **Its `query` is its params:** `range`, `compare` and `where`, and nothing else. There is no variable, reference or expression. A view that states its own keeps it.
- **One rule combines the views, and no field changes it.** A view is filtered by every dimension of the board's `where` but the ones it draws. On one it draws it keeps every value and marks the ones held (`selected`).
- **A board's spec has no layout and no state apart from itself.** A surface that changes a param holds a new board. Where its views stand is the surface's, which has a default to stand on (Decided 99).
- **Core gives the views and fetches nothing:** `boardViews(board, catalog)` returns each view's key, its spec, what it marks and whether it is `wide`, and `boardSelect` the board after a selection (section 13). Each view needs a `title`, which is its key.
- **`<ua-board>` draws a board whole** (Decided 99). It is handed the board, the catalog and `run`, the function that answers a view's query, and needs nothing else: it runs each view's query, draws each view in a card with its title over it, and keeps the board as its views propose selections. A host's own control for one view is a child of the board with the view's key as its `slot`, and stands in that view's card after the title. `<ua-view>` draws no board. The bench's Board page is a `<ua-board>`.
- **Its default layout is the room it lands in.** The views stand side by side while each has 18 em, and wrap where one would have less; the views of a line share it evenly. A view drawn along time, or a facet, takes a line of its own (`boardWide`). `boardRooms` in core is the same sum for a surface with no CSS. A host that wants another layout styles the element's parts (`docs/host-guide.md`), and the spec says nothing of it.

**Rules:**

- A spec with no dimension and no layers is the tldr value alone.
- A spec with a dimension and neither `layers` nor `use` is an error. There is no silent default.
- A layer that encodes a field the query does not return is an error that lists what it does return.
- A layer that says what its mark does not read is an error that lists what the mark reads (section 7).
- A field that a spec, its query or a layer does not take is an error that lists the ones it does. So a size written in a spec is refused, and not read past.

---

## 7. Marks, transforms and layouts

### Marks

A mark carries only its shape and what that shape implies. How marks relate, stacked, overlaid or side by side, is a transform or layering, and never part of the mark.

| Mark | What comes with it |
|---|---|
| `line` | Joins neighbouring rows, so x is ordered. Over a binned number it is drawn as steps. With a metric on x and on y it joins the points in the engine's order. With a `rank` on y, first place is at the top |
| `area` | Fills to zero, or between two ends (`y2`). Unless it is stacked it is a tint of its paint, so split on `color` with no `stack` the areas lie over one another (the sample `overlap`). With `paint: "direction"` it is cut where its ends cross, and each piece is a gain or a loss. Stacked about the middle it has no value axis |
| `bar` | Has a baseline, so its scale holds zero. With two ends it floats. In rows, stacked, it is divided by the query's second dimension, and with nothing on `x` it is the metric's `domain` behind the row's marks. With a metric on `size`, in a plot of shares, its column is as wide as its share |
| `rule` | A reference line at a number, or at a value of x (`at`). With `x2` or `y2`, a segment for each row. With all four, a line across a plot of points: a reference the author knows before the data, as a Q-Q plot's line of equality. A trend through the points is the data's, so it is the engine's, a companion on each row that a `line` joins (the sample `fitted`) |
| `text` | A row's label, a column of values, or a label on a point, on a grid's pair or on a map's region |
| `dot` | A point, sized by the painter or by a metric on `size`. With a dimension on both axes it stands in a grid. `at` a value of x, in a plot, it is the dot of that row alone, with a `label` on it: a point annotation |
| `tick` | A short stroke across its band at a value. In a plot of points, with a metric on x and nothing on y, a stroke at the foot for each row: a rug |
| `cell` | Both positions are lists, and its colour is a step of a ramp. With one axis it is a strip |
| `arc` | A shape about a centre. `angle` and `radius` take a metric and a dimension between them, and which holds what is the form |
| `unit` | A value as counted glyphs, one for so many. What a glyph is worth comes from the data |

**An `arc` has four forms,** and no field names one:

- **A metric on `angle`, a dimension on `color`:** a segment for each row, its share of the engine's total. A number on `radius` is the inner radius, which makes a donut. A second dimension on `detail` is a ring outside.
- **A dimension on `angle`, a metric on `radius`:** an equal slice for each row, reaching out to its value, so its area carries the value. A rose.
- **A dimension on `radius`, a metric on `angle`:** a ring for each row, six at most, swept against the catalog `domain`.
- **A metric on `angle` alone:** read against its catalog `domain`. A gauge.

**A `unit` has five forms,** chosen by its channels:

| On its channels | Layout | Draws | A glyph is worth |
|---|---|---|---|
| A dimension on x, a metric on y | `cartesian` | A stack of dots up from the axis for each value | The least of 1, 2 and 5 times a power of ten at which the largest value is ten glyphs or fewer |
| A dimension on y, a metric on x | `rows` | A run of dots along each row's track | The same |
| A metric on x, a dimension on `color` | `band` | A grid of a hundred cells, a run of them for each value | A hundredth of the engine's total, shared out by largest remainder |
| A metric on x, and no dimension | `band` | The same grid, lit up to the metric's place in its `domain` | A hundredth of the domain |
| A metric on `angle`, a dimension on `color`, `sweep: "half"` | `radial` | Seats round a half circle | One, up to a hundred seats, and beyond that a round number |

Glyphs are counted, so they are never drawn smaller than can be told apart: short of the room they need, a form becomes the plainer preset of the same query (section 9). That room is one, whatever the form: 21 em wide and 12 tall, which is ten glyphs with an axis and the line under them (section 10.1 and Decided 78). The line says what a glyph is worth, "Each is 500".

### A custom mark is a candidate

**Decided 59.** A custom mark, registered in code (`registerMark`) and written in a spec by its name, is where a form the grammar cannot say enters the system. It is not a way round it: an author who wants a chart this system does not draw has other libraries. So a custom mark is held to what a core mark is held to from the day it is registered, in `test/admission.test.ts`:

- it says the channels it reads (`reads`) and the layer fields (`fields`);
- a sample in the bench draws it;
- every scene it builds is valid against `scene/0`: paint tokens, unique keys, and no field of its own;
- at every room it shows something, and in the least it is its number, or the view it gave way to is.

There are three: `geo`, a map (`packages/geo`); `link`, a Sankey of one step (`packages/flow`); and `partition`, a treemap (`packages/partition`). A custom mark gives core a scene in ratios and its fit rules, and gives a surface a painter. It takes one layer, alone in its view, with the plot's `text` over it where it offers its places.

**What moves a mark into core (Proposed).** It is drawn in the views of more than one product. It takes the plot's marks over it. It needs no dependency core does not have. Its fit rules are ladders of parts core already has. What moves a core mark out is the reverse, and `unit` is the one to watch.

### What each mark reads

What a mark reads depends on the layout it is drawn in. This table is the whole of it, and it is data: `READS`, `NEEDS` and `FIELDS` in `packages/core/src/reads.ts`, which `test/reads.test.ts` holds this table to. `resolve()` refuses what a layer says that is not here, by name: a mark its layout does not draw, a channel the mark does not read there, a channel holding what the mark takes no account of, a layer field the mark has no use for, and a mark with nothing on a channel it needs. The error says what the mark does read.

| Layout | Mark | Channels, the ones it needs in bold | Fields |
|---|---|---|---|
| `cartesian` | `line` | `x` dimension, metric; **`y`** metric; `color` dimension; `detail` dimension | `paint`, `series`, `stack` |
| `cartesian` | `area` | `x` dimension; **`y`** metric; `y2` metric, number; `color` dimension; `detail` dimension | `paint`, `series`, `stack` |
| `cartesian` | `bar` | `x` dimension; **`y`** metric, number; `y2` metric, number; `color` dimension, metric; `detail` dimension; `size` metric | `paint`, `series`, `stack` |
| `cartesian` | `rule` | `x` dimension, metric, number; `y` metric, number; `x2` metric, number; `y2` metric, number; `detail` dimension | `label`, `at`, `paint`, `series` |
| `cartesian` | `dot` | `x` dimension, metric; **`y`** metric; `color` dimension, metric; `detail` dimension; `size` metric | `label`, `at`, `paint`, `series` |
| `cartesian` | `tick` | `x` dimension, metric; `y` metric; `detail` dimension | `align`, `paint` |
| `cartesian` | `text` | `x` dimension, metric; **`y`** metric; **`text`** dimension, metric, companion; `detail` dimension |  |
| `cartesian` | `unit` | `x` dimension; **`y`** metric | `paint` |
| `rows` | `bar` | `y` dimension; `x` metric, number; `x2` metric, number; `color` dimension, companion | `paint`, `series`, `stack` |
| `rows` | `rule` | `y` dimension; **`x`** metric, number; `x2` metric, number | `paint`, `series` |
| `rows` | `tick` | `y` dimension; **`x`** metric, number; `detail` dimension | `align`, `paint` |
| `rows` | `dot` | `y` dimension; **`x`** metric, number; `color` dimension, companion; `detail` dimension | `paint`, `series` |
| `rows` | `unit` | `y` dimension; **`x`** metric; `color` dimension, companion | `paint` |
| `rows` | `text` | `y` dimension; **`text`** dimension, metric, companion | `align`, `series` |
| `rows` | `line` | `y` dimension; **`x`** metric | `paint`, `series` |
| `rows` | `area` | `y` dimension; **`x`** metric | `paint`, `series` |
| `band` | `bar` | **`x`** metric; **`color`** dimension | `stack` |
| `band` | `unit` | **`x`** metric; `color` dimension | `paint`, `stack` |
| `radial` | `arc` | `angle` dimension, metric, number; `radius` dimension, metric, number; `color` dimension; `detail` dimension | `sweep`, `paint`, `series` |
| `radial` | `unit` | **`angle`** metric; **`color`** dimension | `sweep` |
| `radial` | `line` | **`angle`** dimension; **`radius`** metric | `paint`, `series` |
| `radial` | `area` | **`angle`** dimension; **`radius`** metric | `paint`, `series` |
| `radial` | `dot` | **`angle`** dimension; **`radius`** metric | `paint`, `series` |
| `matrix` | `cell` | `x` dimension; `y` dimension; **`color`** metric |  |
| `matrix` | `dot` | **`x`** dimension; **`y`** dimension; `color` metric; **`size`** metric | `paint` |
| `matrix` | `text` | `x` dimension; `y` dimension; **`text`** dimension, metric, companion |  |
| `geo` | `geo` | `x` dimension; `color` metric; `size` metric | `paint` |
| `link` | `link` | `x` dimension; `y` dimension; `size` metric |  |
| `geo-tiles` | `geo-tiles` | `x` dimension; `color` metric; `size` metric | `paint` |
| `geo-hexes` | `geo-hexes` | `x` dimension; `color` metric; `size` metric | `paint` |
| `partition` | `partition` | `x` dimension; `detail` dimension; `size` metric; `color` metric |  |

A `metric` is one of the catalog's, or a companion the engine returns with one. A `companion` is one returned with a dimension (`source@kind`). A `number` is a constant.

The table says what one channel may hold. What a mark asks of several together is refused where the mark is drawn: a second end that needs a first, a `label` on a rule for each row, and a `paint`, or a `role` but `reference`, on a rule at numbers or at values of x, which is drawn as a reference line whatever it says. Two forms are refused by the plan: a `paint` beside a dimension on `color`, since a mark has one paint, and `series: "previous"` on a layer that encodes no metric. A layer of the period before, where the answer has none, is left out and reported (`plan.dropped`).

### Limits, and why each holds

A limit is backpressure: it says where the grammar ends, and a refusal that names the next step is a signal an author can act on. Each holds for a reason, and none is changed without that reason being answered.

| The limit | Why it holds | In its place |
|---|---|---|
| Six series colours, six rings round a centre, six sources in a Sankey | What an eye can tell apart | `limit` on the query; `detail`, for a series each in one paint; a list |
| Two units on one plot, and no third | What an eye can read against an axis | A view for each, on a board |
| No sum of rows, no share worked out of them, no quantile, bin or running total | What keeps a number true: many metrics do not add up | The engine's totals and `totalsBy`; a companion field |
| An answer that is not of its query, or of its filter, is refused | What keeps a number true | What the query returned, set with its spec in one step |
| No expression, function, variable or reference in a spec; a string on a channel is a field | What keeps a spec data: a page can take one from an author it does not trust | `at`, for a value; a companion, for what is computed; a custom mark, for what is drawn another way |
| No size, breakpoint or presentation switch in a spec | The vision: what a view looks like belongs to where it lands | The container's rules, and a context's own set of them |
| One layer in a band; one custom mark to a view, with the plot's `text` over it | A layout is an arrangement of parts, and these have one place for marks | A plot or a list; `places` |
| A query is by two dimensions at most; `where` joins dimensions by "and"; a range is a count of days, hours or minutes, or now | The engine's contract, which is Open with the API's owners | Another query; another tool |

### Transforms

`stack` is the only one: `"zero"`, `"normalize"`, `"center"` and `"diverge"`. `"diverge"` sets the first half of the series below zero and the second half above it, and the middle one of an odd count half on each side. Binning, quantiles, density and running totals are not transforms: the engine returns them (Decided 25).

### Layouts

A layout is an arrangement of parts, chosen from what is on x, y and `color`. It says what stands round the marks, and not which marks may be drawn (Decided 44): a mark is one function of its space, drawn in each layout by the function it has. That is built for the grid, the list, the circle and the map. The share bar as a list of one row, and a slice as a bar, bent, are left.

| Layout | Chosen by | Draws |
|---|---|---|
| `cartesian` | A dimension on x | A plot over a category or a time axis: line, area, bar, rule, and a `unit`'s stacks |
| `cartesian` | A metric on x and on y | Points: `dot`, `text`, rules on either axis, and a `line` that joins them |
| `rows` | A dimension on y | A list: a label, a track that bars, dots, rules and ticks draw in, and columns of values |
| `band` | A dimension on `color` only | One bar divided by share, with a legend, or a `unit`'s grid of a hundred |
| `matrix` | A dimension on x and on y | A grid of `cell`s with a ramp, of `dot`s with a key to sizes, or both, and a `text` over them |
| `radial` | Anything on `angle` | `arc`s about one centre, a `unit`'s seats, and the plot's `line`, `area` and `dot` bent about it |
| a custom mark's name | A layer with that mark | What the mark draws, and the plot's `text` at its places |

**A table is rows of `text` layers.** Each `text` with a metric on `text` is a column of values, and one with the dimension is the row's label. With more than one column the columns get headers, from the metrics' labels. A bar is optional. Where a row has no room for every column, the first column of values stays and the rest are given up from the last, in the order the layers are written: the column that matters most is written first. A layer's `role` does not rank a column.

```json
"layers": [
  { "mark": "bar",  "encode": { "y": "page", "x": "pageviews" } },
  { "mark": "text", "encode": { "y": "page", "text": "page" } },
  { "mark": "text", "encode": { "y": "page", "text": "pageviews" }, "align": "end" },
  { "mark": "text", "encode": { "y": "page", "text": "engaged_time" }, "align": "end" }
]
```

**A row divided by the query's second dimension.** A `bar` with `stack` in rows takes that dimension on `color`. A row's text reads the engine's total for the row. With `stack: "zero"` each row's bar is divided along it from zero (the sample `divided`). With `stack: "diverge"` and two series it is a population pyramid, and with five a Likert chart.

```json
{ "query": { "metrics": ["visitors"], "by": ["age", "sex"] },
  "layers": [
    { "mark": "bar",  "encode": { "y": "age", "x": "visitors", "color": "sex" }, "stack": "diverge" },
    { "mark": "text", "encode": { "y": "age", "text": "age" } }
  ] }
```

**More in a row.** A `dot` or a `tick` with the second dimension on `detail` has one mark for each pair, at half strength: a strip plot. A `bar` with nothing on `x` is the catalog `domain` behind the row's marks, divided at its `bands`: a bullet graph. A `line` or an `area` with a metric on `x` runs down the list from row to row:

```json
{ "query": { "metrics": ["pageviews"], "by": ["page"], "compare": "previous" },
  "layers": [
    { "mark": "bar",  "encode": { "y": "page", "x": "pageviews" } },
    { "mark": "line", "encode": { "y": "page", "x": "pageviews" }, "series": "previous" },
    { "mark": "text", "encode": { "y": "page", "text": "page" } }
  ] }
```

**A grid with its values.** A `text` on a grid's x and y says what is on `text` in the middle of each pair, over a `cell` or a `dot`. A surface shows the values in every pair or in none, by whether each fits.

```json
{ "query": { "metrics": ["correlation"], "by": ["factor", "other_factor"] },
  "layers": [
    { "mark": "cell", "encode": { "y": "factor", "x": "other_factor", "color": "correlation" } },
    { "mark": "text", "encode": { "y": "factor", "x": "other_factor", "text": "correlation" } }
  ] }
```

**The plot's marks about a centre.** With a dimension on `angle` and a metric on `radius`, a `line` runs round and closes, an `area` fills in to the middle, and a `dot` stands at each place: a radar. `series: "previous"` is the period before.

```json
{ "query": { "metrics": ["visitors"], "by": ["weekday"], "compare": "previous" },
  "layers": [
    { "mark": "area", "encode": { "angle": "weekday", "radius": "visitors" }, "role": "context" },
    { "mark": "line", "encode": { "angle": "weekday", "radius": "visitors" }, "series": "previous" },
    { "mark": "line", "encode": { "angle": "weekday", "radius": "visitors" } }
  ] }
```

**A map (`geo`).** `x` is the dimension whose values are region keys, `color` a metric to fill each region by, and `size` a metric for a symbol on each. The shapes and the projection are handed over in code. A `text` on the same `x` is a label in the middle of each region. Below the room a map needs it is the ranked list of the same query.

```json
{ "query": { "metrics": ["visitors"], "by": ["country"] },
  "layers": [
    { "mark": "geo",  "encode": { "x": "country", "color": "visitors" } },
    { "mark": "text", "encode": { "x": "country", "text": "visitors" } }
  ] }
```

A tile map is the same mark with other shapes. A spec may not say which shapes to draw, since that would be a presentation switch, so a page registers the mark once for each set, under a name each, and a painter for that name: `registerGeo(shapes, { name: "geo-tiles" })` and `registerPainter(geoPainterAs("geo-tiles"))`.

**A Sankey of one step (`link`).** A query by two dimensions: `x` is the source, `y` the target and `size` the metric. A node is as tall as the engine's total for it, so the result needs `totalsBy`. Short of the room its names need it becomes the `heatmap` of the same query.

```json
{ "query": { "metrics": ["visitors"], "by": ["channel", "landing"] },
  "layers": [{ "mark": "link", "encode": { "x": "channel", "y": "landing", "size": "visitors" } }] }
```

**A treemap (`partition`).** `x` is the dimension the box is divided by and `size` the metric each area is its share of. A second dimension on `detail` divides each part again, and a metric on `color` paints every box off the ramp. Every area is a share of a total the engine gives. Below the room it needs it becomes a list.

```json
{ "query": { "metrics": ["pageviews"], "by": ["section", "page"] },
  "layers": [{ "mark": "partition", "encode": { "x": "section", "detail": "page", "size": "pageviews" } }] }
```

---

## 8. Roles, guides and the tldr value

**Roles** let a container reason about a view without knowing what chart it is. `primary` is the thing itself, `comparison` the same metric for another period, `reference` a target or a threshold, and `context` supporting ink, such as the area under a line.

**Guides are read off scales, and never authored.** A spec cannot switch one on or off. Which encoding each comes from is one table, `GUIDES` in `packages/core/src/guides.ts`:

| Guide | Read off |
|---|---|
| An axis, and the grid | A plot's positions, and a grid's |
| A legend | A dimension on `color`, or the several metrics a plot's layers measure |
| A ramp | A metric on `color` |
| A key to sizes | A metric on `size` |
| The names round a rim | A dimension on `angle` |

**A guide is a key or a frame** (Decided 40 to 42). A key says what an encoding means: the legend, the ramp, the key to sizes, what a glyph is worth, the second y axis, a column's header. The marks it keys cannot be read without it. An axis and a grid frame marks that still read by their shape, which is why a plot may give them up and stand bare beside the number. So no fit rule takes a key while its marks are drawn, unless it puts a shorter form in its place or has the marks drawn without the encoding. `test/guides.test.ts` holds every rule to it.

| Key | When room is short |
|---|---|
| A plot's legend | A label at each line's end, where there is a line. Bars and dots keep theirs as long as the axes |
| A legend with nothing to stand in for it: a divided list's, a band's, a circle's | One line that names the largest, a part of its own (`legend-top`). Then it goes and takes the colours with it: its marks are drawn in one paint (`split: plain`). One ladder for the three (Decided 66), and a band's bar goes with its line |
| The ramp | A thin strip of every step, its two ends still numbered (`ramp: strip`) |
| The key to sizes | Its largest step (`size-key: most`). In a bare plot the dots are one size |
| The names round a rim | Thinned to about four |
| The second y axis | Stays as long as the first. In a bare plot what is drawn on it goes too |
| What a glyph is worth | Stays as long as the glyphs, which give way to their plainer preset |
| A row's column headers | Stay as long as two columns do |

**The tldr value** is the primary metric's total from the engine, a delta where the query compares, and a note: the range total's caveat ("Sum of daily counts") over a time dimension, the leader ("Top: /pricing") over a categorical one, its share where the view is of shares ("Search 41%"), and "right now" for an instant metric. Where two values tie for the most there is no leader, and the note and the sentence name none.

Where it appears is the container's decision:

- It is the whole view where there are no layers, and what remains when the marks go.
- It stands beside the plot when the axes go.
- It sits above the marks by the rule `tldrValue.above`. By default, `trend`, that is over a plot along time, whatever its marks, and for an instant metric (Decided 80). A context can pass `instant`, for an instant metric alone, or `always`.

A delta is up or down with a percentage, "No change" (under 0.5%), "New" (the period before was zero), or "No prior period" (it is null). Its colour follows the metric's polarity.

---

## 9. Presets

A preset is a saved fragment of a spec with slots filled from the query: `$metric` and `$by`, `$split` for a second dimension, `$metric2` for a second metric, and a suffix for a companion (`$metric@p50`). It expands before the grammar runs, and nothing downstream knows its name.

```json
{
  "line": { "layers": [
    { "mark": "area", "encode": { "x": "$by", "y": "$metric" }, "role": "context" },
    { "mark": "line", "encode": { "x": "$by", "y": "$metric" }, "series": "previous", "role": "comparison" },
    { "mark": "line", "encode": { "x": "$by", "y": "$metric" }, "role": "primary" }
  ] },
  "bar-list": { "layers": [
    { "mark": "bar",  "encode": { "y": "$by", "x": "$metric" } },
    { "mark": "text", "encode": { "y": "$by", "text": "$by" } },
    { "mark": "text", "encode": { "y": "$by", "text": "$metric" }, "align": "end" }
  ] }
}
```

**The library ships the common charts and no more** (Decided 54), each named after the `@automattic/charts` component that draws the same chart, where one exists. A form that is less common is written as its layers: the bench has a sample of each, a box plot and a waterfall, a bump chart and a waffle.

| Preset | The query needs | Draws |
|---|---|---|
| `line` | One dimension, time or ordered | A line over its filled area, and the period before as a second line when the query compares |
| `bar-list` | One categorical dimension | Ranked rows: a bar, the label and the value |
| `share-bar` | One categorical dimension | One bar divided by share, with a legend |
| `bar` | One dimension | A bar for each value, up from the axis |
| `grouped-bar` | Two dimensions: the axis, then the split | Bars side by side, a colour for each value of the split |
| `stacked-bar` | Two dimensions: the axis, then the split | Bars stacked |
| `stacked-area` | Two dimensions: the axis, then the split | Areas stacked |
| `pie` | One categorical dimension of six values or fewer (`limit`) | A circle divided by share |
| `donut` | The same | A ring divided by share, with the total in the middle |
| `pie-semi-circle` | The same | Half a ring |
| `gauge` | No dimension, and a metric with a catalog `domain` | The metric against its range, with its `target` marked and its `bands` behind |
| `heatmap` | Two dimensions: down the side, then across | A grid of cells coloured by the metric |
| `funnel` | Two metrics, a count then a rate, by a dimension in the engine's order | Rows with a bar, the count and the rate |

**A custom mark's package registers its own,** with `registerPreset(name, { layers })`, since core cannot name a custom mark. A spec uses a registered name as it uses any other, and a fit rule's `fallback` may name one.

| Preset | The query needs | Draws |
|---|---|---|
| `choropleth` | One dimension whose values are region keys | A map, each region filled by the metric on the sequential ramp |
| `sankey` | Two dimensions, the source and then the target, and `totalsBy` in the result | A Sankey of one step: a node for each value, and a ribbon for each pair |
| `treemap` | Two categorical dimensions, a parent and its children, and `totalsBy` in the result | A box divided by area among the first dimension's values, and each part divided again among the second's (`packages/partition`) |
| `pair-list` | Two categorical dimensions | Rows, one for each pair, named by both. What a treemap of two dimensions becomes below the room it needs |

- A code base that wants a name for a form registers it, or hands `resolve()` a library of its own.
- A `previous` layer is left out on expansion where the query has no `compare`.
- A preset that needs companions works only against a result that has them, since a query cannot yet ask for one.
- An unknown preset is an error that lists the library and the registry.
- **The health check for the approach:** if presets come to need hand-tuned forms for a size, this has become a chart-type library with extra steps (Open 3).

---

## 10. Fitting the container

**Who decides what.** The spec is the seed: an author writes it and decides where it renders. A container fits the view by a rule set. The defaults ship with the design system and have to be good at any size. A context that wants its containers to behave otherwise hands them its own set once, as it hands them tokens (`rules`, whose `fit` list is the room each part needs).

**The language is where the view lands** (Decided 67). A container says it with its rules: `rules.locale`, a BCP 47 tag such as `de` or `pt-BR`. A tag the machine has no data for is refused. Every number, date and country's name a view says is then in that locale: in its sentence, its scene, its readout and its table. In a browser, where its rules name none, the element speaks the page's own language: the nearest `lang` at or above it, its own among them, through any shadow root (Decided 69). With neither, or a page in a language the machine has no data for, a view is in English. The machine's own language is never asked. A spec never says a locale, as it never says a size. What the engine sent as a value (a page's path, a bin's ends) and what an author wrote (a layer's `label`) are said as they came, and a time is said as it was written, with no zone asked, in any locale.

**Its own words are one table** (Decided 68): 51 short templates, `WORDS` in `packages/core/src/words.ts`, for what a view says that is neither the catalog's, the engine's nor the author's: "No data", "last {count} days", "Top: {name}", the clauses of the sentence. A container hands its own with its rules, as `rules.words`: any of them, and English is said for the rest.

```json
{ "locale": "de", "words": { "noData": "Keine Daten", "lastDays": { "one": "letzten Tag", "other": "letzten {count} Tagen" } } }
```

**So is a pattern beside a series' colour** (Decided 76, section 14). A container says it with its rules: `rules.patterns`, true or false, and colour alone where it says nothing. A spec never says it. Whatever the rules say, a browser shows the patterns where the reader's own settings ask for them: forced colours, or more contrast.

A `{name}` is filled with what the view has for it, already in the locale. An entry that depends on a count gives a form for each plural category the language has, with `other` for the rest. A word that is not in the table is refused by name, and so is a form that is named for no plural category (`One` for `one`), which would never be said. The letters of a unit are not in the table, since they are symbols: English has its own ("340ms", "2m 05s", "1.2 MB"), and any other language has the ones its locale writes ("2 Min. 05 Sek.", "1,2 Mo"). One thing is English still: the order of the sentence's clauses, each of which is its own template.

**Intrinsic by default.** A container does not know or care where it is. It fills the room it is handed and renders itself for that room.

- With nothing said, a container fills the width and takes its natural height.
- A layout that hands out a box, a toolbar row or a dashboard tile, opts its children into filling the height too. That is the layout's CSS, and never the view's.

### 10.1 What a view gives up, and in what order

Each part has a rule that says the room it needs, and gives way on its own when its container is short of it. For a plot the effect is a ladder:

1. Labels on points go, and a legend becomes a label at each line's end.
2. The axes and the grid go. The number stands beside the bare plot in their place: over a plot along time it stood above the plot until then.
3. The bare plot keeps half the view. Where the number beside it would leave it less, it stands under the number, the whole width of the view (Decided 92).
4. The layers that are not `primary` go, by the plot's own box.
5. The marks go. The number stays.
6. The number takes its shorter forms, and then the tldr prose is all that is left. These are rules too, whose need is the number's own text (section 10.2).

Every need is one of thirty-six picked numbers or a sum of them, in em of the view's type, said once in `LEAST` in `packages/core/src/fit.ts` (Decided 58, and 78 for the four that went). One more that is picked is no size: the share of the view a bare plot keeps beside the number, a half (Decided 92). `explain` and the agent's `check` say the need that holds at a room (section 10.4).

**Known to be weak:** a bar list keeps every row and then jumps to the number, with no step between (Open 6). The thresholds are still picked by eye.

### 10.2 How a view is fitted

**In a browser, by CSS, part by part.** The element plans once for each change of data and paints the scene in ratios. Positions are custom properties that CSS turns into pixels, lines and areas are a stretched SVG, and each fit rule is a container query. Nothing runs on resize.

**A measured pass, for what CSS cannot see:** ticks and labels thinned where they would meet, and any threshold that depends on the content. Of the number it only reads: which form the number takes is its fit rules' to say (below), and the pass hands them what it read and writes what they say.

**Anywhere else, by the reader.** `fitTo(scene, room, rules)` reads the same rules at a room and says the parts that show, what else is hidden and the switches set, the number's form among them, and how many rows of a list stay. `viewAt(spec, result, catalog, room)` gives the plan and the scene with it, and follows a rule's `fallback` to the view the spec gives way to. An agent, a canvas painter and a native shell read a view's fit this way. It measures nothing.

**One source of truth.** The rules are data (`FIT_RULES`): one for each part, naming a container (the view or its plot), the room the part needs, and what is hidden, shown or switched otherwise. A rule is of one layout, and may be for a view that holds one mark (`mark`) or for one kind of view (`has`). It may name a `fallback`: a preset the view becomes. A rule for a mark may be of no layout: it is then the mark's, in whatever layout draws it, and its `fallback` names a preset for each layout by the layout's name, and of several the first the query can fill. The default rules have one such, the glyphs' (Decided 78), which is also the one that names a preset: `fitTo` says which the view becomes there (`becomes`). A rule names every part it takes, since a reader with no browser has no nesting to go by. `test/fit.test.ts` holds every sample at every room to what the rules promise: a view always shows something, it is its number alone wherever a rule takes its marks, or its sentence where the number has no room, and no key goes while its marks stay. The bench's `check` holds each captured frame to the same reading.

**A need that is the content's own (Decided 79).** Two things ask for room that no count of em says, because it is the size of what the view holds. They are rules all the same: data in `FIT_RULES`, read by `fitTo`.

- **The number's forms** are five rules, each asking the view for the size of a text of the number's own (`of`). They are the number's whatever the layout, and are asked wherever it shows alone or over its marks, in this order, each of the number as the ones before have set it. Beside a bare plot the number is set by the rule that put it there.

  | Rule | Needs | Otherwise |
  |---|---|---|
  | `value` | The value whole, across | The value takes its short form (`number: short`) |
  | `short` | That short form in the number's face, across | It takes the smaller face (`number: small`). On a screen of dots it is the same cells, cut to the room |
  | `delta` | The change with what it is a change on, across | The change alone (`delta: short`) |
  | `note` | The note's own width, and its line under the number | The note goes (`number.note`) |
  | `number` | The least the number is set at, and its height without its note | The view is its sentence (`prose`), in place of everything it showed |

- **Whole rows** is one rule, `whole-rows`: the first row needs a row's height and each one after it a gap and a row more (`each`), of the room the rows have, which is a third container beside the view and its plot. It takes no part: `fitTo` says how many rows stay (`rows`). A list's stylesheet is the same sum.

- **The number with its marks** is two rules, of the plot's layout, which take parts and set switches as a layout's rule does (Decided 92). `beside` is asked where the axes' rule has set the number beside the bare plot: it needs the number's width as it is set there, the gap, and room enough over the two that the plot keeps its `share` of the view, a half. Otherwise the plot stands under the number (`arrange: over`), and the number is set by its own rules again, as it is over a plot with axes. `under` is asked then, in a box: it needs the number's height as those rules have set it, the gap under it and the least a bare plot is drawn in, and otherwise the view is its number alone. The note under the number is asked for the plot's room with its own, so it goes before the plot does. The element compiles the two to answer to a word and not to a query: its measured pass hands `fitTo` what the ruler read and names on the figure the ones that hold (`data-held`).

No container query can ask for the size of the content, so such a need is said one of two ways, and one function reads it either way.

- **A surface that has read the content says its size with the room,** as it says its plot's box: `number`, what the number takes in each of its forms, and `rows`, the room the rows have. The element does. Its ruler reads the number, its measured pass hands that to `fitTo` and writes what it says, and it decides nothing of the number itself. Its grid says the rows' room, which `explain` is asked at.
- **Where none says, core reckons it from the scene.** A number's value is counted in its own face, the dots: six cells a character, four for a point or a comma, less the last column, with a cell clear on each side, and a cell is 0.3 em on a whole px. That is to the px what the element sets where a page has the face. Its change and its note are in the page's faces, which core cannot know: they are so many characters at a rough advance. The rows' room is the view's height less what stands with the rows, where each of those has a height that can be said: the headers, the legend's one line, the key to a unit's glyphs, and the number over the list as its own rules have set it.

On the bench, with nothing measured, the number's form is the one the page set in every frame its rules were asked of, 896 of 2,720. The value is reckoned to the px. The note is reckoned 3% under what the theme's face sets and the change 25% under, 185 px for 248. No width the bench captures fell between the two until a bare plot stood under its number (Decided 92): at 250 px four samples now show the change in its short form where the reckoning says the long one fits, 16 frames, which the check names. Whole rows are reckoned as the page shows them but for 16 frames of 162, where the headers have gone by the width of their columns, which is not a rule yet.

**Sizes are relative (Decided 64 and 65).** Nothing in a view is a number of px but a stroke. A view's unit is its em: the size of its type, which is its label face.

- **A need is in em.** The element sets itself in its label face, and its plot inherits that, so a fit rule's query asks in `em` on either and nothing is measured. A view set in larger type gives way sooner.
- **So is every size in the element:** a row, a gutter, a gap, a swatch, a dot. Each is in em of the view's type, or of the face it stands by: the padding beside a tick follows the tick. Where two faces must line up, a header over a column of values, both take the view's em (`--uav-em`).
- **A surface with no browser gives its room in px and says the size of an em with it:** `em` on the rooms `fitTo`, `viewAt`, `explain` and the agent's `check` take. Left out, an em is `EM`: 13.33 px, the label on a page of 16 px type.
- **A view with no theme is sized by its container's type:** the label falls back to `1em`, the size of the text where the view lands, and the other faces to so much of the label. Nothing falls back to rem, so a page's root does not size a view inside a container that has set its own type. A theme may still say a face in rem, as the token package's fluid scale does: that is the theme's.
- **A view inside another takes that one's em:** the view a fit rule falls back to, and a facet's views.

What is still in px: a stroke, a hairline between two marks, a shadow; the half px a need is read under; and what the measured pass reads off the page. The cell of a number set in dots is so much of the view's em, 0.3 of it, which the stylesheet sets on a whole px (`round()`), and never under one: a grid of pixels that still grows with the type. Where an engine cannot round, it is its px at the default type (`dots.ts`).

**One size stands for the view's type** in a need. A theme that changes its ticks alone moves no threshold, though the tick's own padding follows it.

**What the rules do not say yet (Open 19).** The element settles these in its stylesheet or its measured pass, and a surface with no browser has to see to them itself:

- a ranked column given up by the width of its values, and the headers that go with it;
- the number beside a bare plot: its layout's stylesheet sets it small and short, and `fitTo` does not say so. The pass still looks that it has not outgrown the room. Whether the plot keeps its share of the view there is a rule (Decided 92), which reads the number as the ruler's last form, small and short: a change under it that is wider than the value is not counted;
- a number wider than the hole of its donut;
- labels thinned where they would meet;
- a legend that wraps out of its room, and anything else that depends on how tall the content is. Where one stands with a list's rows, `whole-rows` is not asked unless the surface says the rows' room.

And a rule whose need is the content's own is read only as well as that need is known. The width of the number's change and of its note, and of its value where a page has not the number's own face, are the page's type: a surface reads them, and core's reckoning of them is rough. A number's lines are reckoned as its own face sets them, in cells. In a page's own type they are that type's.

The two rules on the plot (`secondary` and `hole`) ask for the plot's own box, in em as every need is, which only a surface that has laid the view out knows. `fitTo` passes over them where the room gives no plot.

**Not built:** what changes the data. The first N and "other", a coarser grain and downsampling need a new query, not new styles.

### 10.3 Constraints

- A height query needs a container with a definite height. One sized by its content can be asked only its width.
- Style queries are still partial. Do not depend on them.

### 10.4 Why a view looks as it does

A spec that does not come out as its author expected is fixed in the spec, so a view says what it decided in the spec's own words. `explain(spec, result, catalog, room)` returns:

- the layout, and why the layers asked for it;
- every part the plan has, and the place in the spec it comes from: `layers[0].encode.color`, `query.metrics[0]`, or `use "donut": layers[0]` for a preset's;
- at a room, each fit rule that holds: what it hides or shows, what it needs and what the room has, and the lever that would change it. For a fit rule the lever is the room, which is the surface's to give;
- a filter, straight after the layout.

`UaView.explain()` asks it at the element's own size, with what it read there of the number and of the room a list's rows have, and adds what the measured pass alone decided: labels moved, cut short, marked or given up (section 10.5). The agent's `check()` is the same reading with no browser, at the rooms it is handed.

### 10.5 How a label gives way

**Decided 94.** Built December 8, 2026, and decided as built. What building it found, and what is left, is in `docs/archive/label-rules-plan.md`.

A label is not given up for being long or for standing near an edge. Every label in or about the marks gives way by one set of rules, `packages/core/src/labels.ts`, whatever its layout and whatever it labels, and goes down its steps no further than its room makes it:

1. **Whole,** at its own place.
2. **Moved,** inward from the view's edge or aside from a neighbour, and never off its point. Its room is the view, not its part.
3. **Cut,** along its line, with an ellipsis, never under its first three characters. Where two names meet, each has at least half the room between their points and whatever the other does not need.
4. **Marked:** an ellipsis alone, in its face and paint, where not even three characters fit. It is the same atom, with every state the label has.
5. **Given up,** only where its marker has no room either.

A crowded line keeps as many names read as it can: a marker stands in only where it costs no other name. Where an even sample of a line's names, whole, would keep more of them read than marking does, or a marker would be given up, the sample stands, so a line is never marked in some places and empty in others. Names that stand free and a stack are marked all or none the same way.

What a label says decides how far it may go, and every label's node says it (`says`):

| `says` | What it is | Its steps |
|---|---|---|
| `tick` | One of a sample along an ordered axis: a time's or a quantity's values, a scale's round numbers | Whole, moved, given up |
| `name` | The one place something is named: a category, a series at its line's end, a place, a node, a box, a note, a reference line's words | Whole, moved, cut, marked, given up |
| `value` | A figure on its mark, which stands in for it | Whole, moved, given up |

A figure is never cut, since a cut figure reads as another: a name with no letter in it is whole, moved or marked. Where labels stand one over another a label is a line tall, so it is whole, moved or marked. A label cut or marked is said whole on a tooltip where the pointer is over it, and wherever its datum is named. The number, a list's columns and a legend keep the rules they have (sections 8 and 10.2).

---

## 11. The scene

A scene is what is drawn, as data: `{ layout, parts, nodes }`. Nodes are flat and drawn in order. It has no size: every node says where it is in ratios of the box it is in, its part's, or in a list its row's track. Its schema is `packages/core/schema/scene.schema.json` (`scene/0`, a draft), and every scene a sample builds is held to it.

**A node says where it is in one vocabulary** (Decided 51), whatever its kind and whatever the layout:

| Field | What it says |
|---|---|
| `x`, `y` | Where it is. For a mark that runs along an axis, a bar or the fill under a line, where it reaches |
| `x2`, `y2` | Its other end, where it has one that is not the start of the axis |
| `w`, `h` | An extent: from `x` and `y` for a rect, about them for a glyph's room |

`x` runs across from the start and `y` up from the bottom, for every node. So a bar in a plot is `x` and `w` across, and up to `y` from `y2`. A line is from (`x`, `y`) to (`x2`, `y2`), and a dot and a label are at (`x`, `y`). An arc keeps its own fields: `a0`, `a1`, `r0` and `r1`. The number, a legend and a list's rows carry no position: a surface sets them in order.

Every node also has:

- **`key`:** stable across renders and unique, such as `primary:line` or `primary:bar:2026-09-08`. Transitions and keyboard navigation hang on keys. A result that says a dimension's value twice still gets a key for each row (`Google#2`).
- **`paint`:** a token, never a colour. The tokens are `ink`, `ink.muted`, `background`, `grid`, `axis`, `rule`, `compare`, `live`, `delta.good`, `delta.bad`, `series.1` to `series.6`, `band.1` to `band.3`, and the steps of the two ramps: `seq.1` to `seq.10`, `seq.none`, and `div.1` to `div.9`. A series' paint is also what its pattern hangs on (section 14), so a scene says nothing more for one.
- **`part`:** the part it is drawn in, which is what a fit rule hides or shows.

A scene is the same on every machine, to the digit. Its y scale always rounds to four ticks, and a rule thins them on a short plot (Decided 21).

**Core places nothing** (Decided 43). A surface with no CSS gets the scene and what the fit rules make of it at a room, and places the parts itself. One generic placer is Open 20.

---

## 12. Painters

**Status: the HTML and CSS painter is Proven (`packages/dom`, the `<ua-view>` element). No other is built.**

- **Tokens, not colours.** A painter maps paint tokens to CSS custom properties, in the token structure of `@automattic/charts` under our own prefix: `series.1` is `--ua-charts-color-series-1`. `packages/dom/src/tokens.ts` lists the public tokens with the value each falls back to, so a page that loads none still gets a legible view. Light and dark are token sets. With no token, the six series are the colours `@automattic/charts` paints with where a page sets it none (`HUES`): its one blue, and the five it makes from that blue, as a set for a light page and a set for a dark one. Which set follows the page's `color-scheme`, and a browser that cannot choose by it has the light set. Each holds 3 to 1 against its page, and text in one is set toward the text's colour to 4.5 to 1. A sequential ramp is ten weights of the first and a diverging one the first and the fourth about a middle with none. A token a page sets is still the one read, and a pattern is still the second cue (section 14). The colours are fixed, so a page that sets a ground of its own sets the series with it (Open 26).
- **A pattern goes with a paint** (Decided 76). Each of `series.2` to `series.6` has a pattern for a fill and a dash for a line, in one table (`PATTERNS` in `packages/dom/src/chrome/pattern.ts`), so a series wears the same wherever it is drawn. A pattern is gaps in the fill: lines or dots in the colour the view is on, so it needs no colour of its own. A fill that is HTML takes it as its background, a line as its dash, and a fill that an SVG draws has it laid over in HTML and cut to its shape, since an SVG's own pattern would stretch with the plot. Its pitch is in em. Every node says its pattern, and the stylesheet alone decides whether it shows.
- **A tint is seen through, and a mark at full paint is not** (Decided 96). A tint (a node with `tone: soft`: an area, a ribbon, a row's bar behind its name, a track) is the ground marks stand on, and grounds lie over one another: the two bands of a fan, the areas of a split that is not stacked, a band over bars, bars of several layers in one row. So a tint shows 70% of its colour (`WASH` in `packages/dom/src/dom.ts`) and what it lies on shows through the rest, whatever colour a theme gives its `-soft` token: an opaque one would hide the band, the bars or the edge beneath. With no theme, a tint is still the paint at the node's own opacity, and no tint shows more than 70%. A mark at full paint is a figure on its ground, a line on its area, a dot on its line, a box on its whiskers, a bar on its range, and is not seen through: it hides only what lies within it. Where one hides another's end, the order of its layers is the author's to change. Nothing in a spec says either, and no state changes it: Dimmed takes its share of a tint as of any mark.
- **Text stays in the DOM,** so it stays crisp, takes tokens and is reachable by keyboard.
- **Isolation.** A view must not inherit or leak styles on a page it does not own: it is a custom element with shadow DOM.
- **Direction.** A plot's frame runs left to right whichever way the page reads, and a circle runs clockwise. What mirrors with the page is the legend, the keys, the number's block, the prose, a band and a list of rows.
- **A custom mark's painter** joins through `registerPainter`.
- **A surface with no CSS** has core's `place(node, box)` for where a node is in px, `pathD` with `pathBox(box)` for a path and `arcD` with a radius for an arc, and `fitTo` for which parts show at its room (Decided 81). No painter uses them yet.

**Proposed, and not built:** a renderer chosen by how many marks there are (HTML and SVG up to a few thousand, canvas beyond), and a dot-grid painter that redraws the same scene on a fixed grid of cells, with series told apart by dither pattern. Either is a painter over the same scene, and never a chart type.

---

## 13. States

| State | What a view does | Status |
|---|---|---|
| Empty period | A notice in place of the marks, "Page views: nothing in this period yet", and a zero where it is the number alone | Proven |
| No prior period | The comparison layer is left out and reported, and the delta reads "No prior period" | Proven |
| Partial bucket | A dot of its own past the end of a line, which stops at the last whole bucket (Decided 95). A faded bar, left out of the area | Proven |
| Instant metric | The number, with "right now" | Proven |
| Loading | A placeholder, which fades in after 150 ms so that a view that paints at once never shows it. A view already drawn stays drawn while new inputs are awaited | Proven |
| Error | The last valid view stays drawn, with the message under it | Proven |
| An answer of another query | Refused: a row or the totals lack a field the query names | Proven |
| Stale or late data | | Asked of the API (Decided 75) |
| Filtered (bots, consent) | | Asked of the API (Decided 75) |
| Metric unavailable here | | Asked of the API (Decided 75) |

**Inputs.** `<ua-view>` takes `spec`, `result`, `catalog` and `rules` as properties or as JSON in child scripts. A spec and its result belong together, and a host that changes both sets them in one step, or the new spec meets the old result and is refused:

```js
view.inputs = { spec, result };          // an input left out keeps what it had
```

### Selection

A selection is a filter, as a query's `where` is one (Decided 49): what is picked is said by its values, never by pixels or row ids. The view does not keep it, and decides nothing of what an activation does to it (Decided 50). When a datum is activated the view sends `ua-select`, whose `detail` is a proposal: `where`, the filter that datum is; `how`, how it was activated; and `key`. The host folds the proposal into the filter it keeps, with core's `select`, and sets the result back:

```js
view.addEventListener('ua-select', (e) => { view.selected = select(view.selected, e.detail, catalog); });
```

On a board the fold is `boardSelect`, and each view is set what `boardViews` says it is to mark. `<ua-board>` does both itself: a view's `ua-select` goes no further than the board, and the board says what it came to as `ua-change` (`detail.board`, `detail.proposal` and `detail.view`, the key of the view that proposed it). The event can be cancelled, and a host that cancels it keeps the board itself and sets the one it makes (Decided 99).

A host that keeps no selection says so in its rules, with `select: false` (Decided 91). The view then proposes nothing, by a click, a key or a drag along a plot, draws no frame while a mouse is dragged, and says of no atom whether it is selected. Pointing, focus, the readout and `ua-activate` are as they were.

| `how` | Click or tap | Keys | What `select` makes of it |
|---|---|---|---|
| `pick` | plain | Enter, Space | Each dimension is held to the datum's value alone. Where it already was, the datum is let go |
| `toggle` | Cmd or Ctrl | Cmd or Ctrl with Enter | The value joins those the dimension is held to, or leaves them |
| `extend` | Shift | Shift with Enter or Space | On a time or a number, a run from what is held to the value. On a categorical dimension it is a toggle |

- **What a datum is.** A point of a plot or a row of a list is its value of the dimension along it. Where a series is chosen at a point it is both dimensions, as a grid's cell is.
- **A series' key is a datum too** (Decided 88). Where a plot or a list is split into series painted apart, each entry of its legend can be chosen, and so can the name at a line's end that stands in for the legend. The pointer over an entry, or the keys on it, brings the whole series out: every mark of it is Highlighted and every other mark is Dimmed, as for any held datum (Decided 89). Activated, it proposes the series alone, its value of the dimension it is split by, with `how` as for a point, and `key` is that value. So a host that folds every proposal with `select` has a legend that picks a series, adds one with Cmd or Ctrl, and lets it go when picked again. The proposal is of its own dimension alone, so where a point is held already the fold is both, which is one mark, as `select` folds any two dimensions. The holder of the entries is a tab stop of its own, after the points', in the same keyboard model: nothing chosen on focus, the arrows step and stop at the ends, Enter or Space activates, Escape lets go. It sends no `ua-activate`, since a series is no row. An entry for a metric, where the layers of a plot measure several, is not chosen: a filter holds dimensions to values, and a metric is neither. Nothing is hidden by it (Open 25).
- **What is marked.** `selected` takes any filter, and the view marks every atom whose rows all hold it (`data-selected`, and `aria-selected` for assistive technology). A dimension the view does not draw marks nothing.
- **How it looks.** What is selected is framed: a line in the label's colour, at a width of its own (`stroke-width-selected`, 2 px). Nothing else changes, and nothing is set back for not being selected: `dimmed` is relayed onto an atom and never inferred (`docs/component-states-plan.md`). It is a first version, for design to judge (Decided 77). `SELECTED` in `packages/dom/src/tokens.ts` says it once, and the stylesheet of `keys.ts` applies it by what a thing is, in any layout:

  | What is selected | Where its frame is |
  |---|---|
  | A bar of a plot, a dot | Round it, outside its edge, so a small one keeps its paint |
  | A cell, a segment of a band, a legend's swatch | Inside its own edge, so two that touch do not run together |
  | A point of a line | A line where its value stands along x, which is where the pointer's rule and the crosshair stand: one value is one line, and no box about the room it has to be pointed at. A run of points is one frame, from the first one's line to the last one's. Where a bar or a dot is there to wear the frame, neither is drawn (David, 2026-12-07) |
  | A row of a list, a box of a treemap | Inside its edge, over what it holds. A box selected with everything in it is framed once |
  | An arc, a region of a map, a ribbon | Its own edge. A region's is drawn again over its neighbours |

  A name, a value and a label that are marked look as they did, and so do a series' line and an area: a series is told by the swatch of its legend entry.
- **What is held is told by the rest standing back** (Decided 89). While the pointer or the keys hold a datum, every mark of it is Highlighted and every mark of another row or another series is Dimmed, to the share `opacity-dim` says of the opacity it had: the bars at a point, a segment, an arc, a cell, a region, a ribbon, a treemap's box, and a whole series from its key. It is the same from a mark and from its entry in a legend, in every layout and every custom mark, and nothing is drawn round the pointer's mark. A mark the datum says nothing of is left as it is: a line runs through every point, so at a point of a plot of lines nothing stands back and the rule stands there. A row of a list keeps its tint behind it as well, being a line of text, and a place with no paint of its own to bring out, a point of a line with no dot or a place of a circle with no slice, is ringed. The change takes a moment (`motion-duration-exit`), but for a reader who asks for less motion and while a change of data is moving the marks.
- **Under the keys** an atom wears the focus outline as well, at full strength, and with the frame of Selected where it has that. Round a bar or a dot, the focus outline stands a pixel clear of the frame. A cell's frame and a segment's are inside its edge and focus outside. A row's frame, and a treemap box's, steps in and leaves focus the edge. A shape has one edge to draw both on, so there the edge is as wide as the two, in focus's colour.
- **A set of cells is a set on each dimension.** A proposal of two dimensions is folded one at a time, so two cells toggled are their columns and their rows.
- **It filters nothing.** What a view is of is its query's `where`, which is the host's to ask for.
- **It stays.** A selection outlives a new result where its data do, and Escape does not let it go.
- **A touch has no modifier,** so a tap is a pick. A surface that wants several picked by touch passes `toggle` for a plain activation.
- **A drag is a run.** On a plot whose x is a time or a number, a mouse pressed on one point and let go on another proposes the run between them, both ends included, whichever end it began at:

  ```json
  { "key": null, "where": { "date.day": { "from": "2026-09-21", "to": "2026-09-27" } }, "how": "pick" }
  ```

  `how` is by the modifier held as it is let go. `select` holds the dimension to a run that is picked and lets go the run it already holds; with Cmd or Ctrl it does the same, since a run has no list to join; and with Shift what is held grows to take the run in. While it is dragged the run it has crossed is framed with the pointer's hairline, from the rule that stood at the point it began on to the rule at the point it has reached, which is where the frame of the run stands if the host marks it. Along bars, which have a width, it is from the first bar's edge to the last one's. Nothing is selected until the host says so. The drag goes on past the plot's edge and stops at its last point. Back at the point it began on it is no run, Escape gives it up, and a press that never leaves its point, or moves less than half an em, is a click on the point it pressed: on a plot of many days a point is a pixel wide. A touch that moves is a scroll and proposes none, and neither does a drag along a categorical dimension, whose order on the page is no order of its values. The keys reach the same run with what they had: Enter at one end, and Shift with Enter at the other. A first version, to judge (Open 9).
- **A zoom is the host's.** Version 4 zooms to a dragged range by drawing fewer of the rows it holds. A view filters no row (Decided 48), so a host that zooms moves a run its selection comes to hold into the query's `where`, asks the engine again, and hands the view the new answer. The view then says the filter after its sentence, and the way back out is the host's control (`docs/host-guide.md`).

Not built: a way back from a zoom in the view itself, which version 4 has as a reset button (Open 9).

---

## 14. Accessibility

Written once against the scene and the plan, not for each preset.

- Every view exposes its **tldr prose** as its accessible description, after its `description` where a spec has one, and says it again, politely, when new data changes it.
- Every view offers the **same query as a table.** Chart and table read one result. A table wider or taller than the box its view has scrolls there, and is a tab stop for as long as it does, so the keys can scroll it: the element reads that off the page. A stop the keyboard is on stays until focus leaves it, though the table has come to fit.
- **Keyboard navigation** over data marks, by their keys and the row each came from, in the keyboard model of `@automattic/charts`. A legend whose entries are series is a second tab stop, in the same model (section 13). A mark announces its dimension's value, each of the query's metrics in its catalog format, the comparison where there is one, and the companions its marks draw or its spec reads out (section 6).
- **What is selected is said,** not only shown (section 13). A point of several series is selected only when all of it is, so where some of its series are selected and not all, its name ends with theirs. While a series is chosen in the point, the name is that series' own, and ends with it where it is selected.
- **Never colour alone** (Decided 76). A series is also told by a pattern that hangs on its paint: over a fill, lines or dots; along a line, a dash; and in the legend's swatch whichever its marks wear, a line for a series drawn by lines alone. The first series is plain. Patterns show under forced colours and where the reader asks for more contrast, and else where the container's rules say so (`rules.patterns`). A legend that gives way to a label at each line's end, and a slice named at its rim, are told by the label. Not built: a shape for a dot, which is too small to hold a pattern, so points and seats split by colour are still told by colour alone, and their key stays plain with them. A tint has none, and a treemap's box, which says its name on itself, takes none.
- Visible focus, sufficient contrast in both themes, and `prefers-reduced-motion` respected.

Owed: a pass with a screen reader. What to do and what should be heard is written out, for whoever listens: `docs/screen-reader-pass.md`.

Audited against WCAG 2.1 at level AA on December 4, 2026, without a screen reader: what holds, what was fixed and what is left for a decision is in `docs/accessibility-audit.md`.

---

## 15. Transitions

- **Stable keys give enter, update and exit** for any view, including when a container gives up a part.
- Positions are registered custom properties, so the **design system's motion tokens** animate them in plain CSS.
- **What needs script:** a line's shape when its data changes, and a switch between layouts.
- Nothing animates while a container is being resized. A change of data or of spec does.

---

## 16. The tldr prose

The number block in words, and then the filter (Decided 53). Every view's sentence is of this one shape. No chart type and no layout is consulted, so a custom mark needs no sentence of its own.

| Part | Says | As in |
|---|---|---|
| Each metric the query asks for, the first with the range | Its total from the engine; its change, where the query compares; its share of its target, where the catalog gives one; and that it is a sum of daily counts, where it is | "Visitors: 10.5k in the last 28 days, up 12% on the previous period. This is a sum of daily counts, not a unique count." |
| The leader, where the query's first dimension is categorical | The value the number's note names, with its share where the view is of shares | "The top channel is Search, at 41%." |
| The filter, after everything else | What the answer is filtered to, read off its `meta.where` | "Filtered to channel Search." |

Three answers have a sentence of their own:

| The answer | Tldr prose |
|---|---|
| An instant metric | "Present now: 7 right now." |
| Empty | "Visitors: nothing recorded in the last 28 days." |
| A total the engine does not give | "Correlation: no figure in the last 28 days." |

It says no more than the number because what a view shows beyond it, who rose in a ranking, the busiest cell of a grid, is for whoever reads the result to say, a person or an agent. What an author can say is what the view is for (`description`, section 6).

Every word is the catalog's or the query's. The words that are not, such as "right now" and "no figure", are entries of the view's own table (`WORDS`, section 10), which a container may replace.

The tldr prose is the last rung of every view, its accessible description, and what an agent gets where it can render nothing.

---

## 17. Acceptance set

Removed: the first six samples are `samples` in `packages/fixtures`, and the fixture facts they are held to are in `test/core.test.ts` ("fixture facts"). The number is kept so later sections keep theirs.

---

## 18. Stack and repository shape

Removed: what was built is in `README.md` and `CLAUDE.md`. The number is kept so later sections keep theirs.

---

## 19. Decisions and open questions

Each entry is the decision, in a sentence or two, with the section that says the rule. What led to it, and what building it found, is not written here: it is in `docs/focus-plan.md`, in `docs/archive/` for the plans built before it, and in git, which has each entry's date. An entry that no longer holds stays, as a stub with its number.

### Decided

1. Chart types are presets, not primitives.
2. No `intent` in the spec.
3. Comparison is a role on a layer (`series: "previous"`), not a second metric.
4. Sizes and thresholds belong to the container and the design system. The spec has none.
5. Totals come from the engine, never from summing rows.
6. `arc` is its own mark, with a closed set of forms, and there is no general polar coordinate system. Narrowed by 44: the plot's line, area and dot are drawn about a centre too.
7. The scene is the seam between structure and rendering. Paint tokens, never colours.
8. Text stays in the DOM. Data marks may go to any renderer.
9. Every view has a derived tldr prose.
10. The front end needs only a catalog. Computation and table mapping are server-side.
11. A valid spec always draws something. An invalid one fails with a message naming the fix.
12. Guardrails are the authoring agent's job plus validation, not a restricted component API.
13. In a browser a view gives way part by part, with container queries, and not by one global switch.
14. The spec is the seed for everything: nobody writes a spec for a container.
15. Presentation is intrinsic. A container fits a view by default rules, and a context may hand its containers a rule set of its own.
16. `headline` and `guides` are out of the spec. The rules decide what they used to.
17. Removed by 63.
18. Names: tldr value (was headline), tldr prose (was sentence), container (was host).
19. A container fills the width and takes its natural height. A layout that hands out a box opts its children into filling it.
20. One scene, in ratios, with a `part` on every node. Pixel painters were to go through `place()`: amended by 43.
21. Y ticks always round to four, thinned by a rule on short plots.
22. In the DOM, bars are HTML and lines and areas are a stretched SVG.
23. Layouts stay, as arrangements of parts that fit rules and painters hang on. Narrowed by 44.
24. A query is by two dimensions at most. The second goes to `color`, to `detail`, to `facet` or to the other axis.
25. Statistics come from the engine as companion fields. Core gains no transform for them.
26. A facet is a small board: a plan for each value with one shared domain, laid out by the container.
27. A layer may carry a shape parameter from a closed set, starting with `sweep: "half"`. Count them: chart types must not come back as parameters.
28. A delta for each row is `series: "delta"` on a `text` layer. Its other half, a bar painted by its direction unasked, was replaced by 36.
29. A fit rule may name a `fallback`: a preset the view becomes below the rule's need.
30. `d3-geo` is allowed in `packages/geo`. Core keeps its three dependencies.
31. `detail` splits a layer into series without painting them apart: no legend, and no limit of six.
32. `unit` draws a value as counted glyphs, and what a glyph is worth comes from the data. Its form is what is on its channels. Under the room its glyphs need, a form becomes another preset of the same query.
33. A colour scale whose values cross zero is diverging about zero, read from the values or from the catalog's `domain`. Nothing in a spec says so. Its arms say below and above, never bad and good.
34. A `line` or an `area` over a binned number is drawn as steps, and there is no layer field for it.
35. `rank` is a unit. A companion is in its metric's unit unless the catalog has an entry under its whole name.
36. `paint: "direction"` paints a `bar` or an `area` with two ends by which way it runs and the metric's polarity. Nothing is painted by direction unless a layer says so.
37. A stack may diverge (`stack: "diverge"`). `"center"` stays, as the silhouette a streamgraph uses.
38. A row may be divided by the query's second dimension: a `bar` with `stack` takes it on `color`, and a `dot` or a `tick` on `detail`.
39. Layers of a plot that measure several metrics are told apart as the series of a split are: a colour, a legend entry and a label at its line's end for each. Nothing in a spec asks for it.
40. A guide is read off a scale. A guide is a key or a frame, and a key leaves no sooner than the marks it keys (section 8).
41. A key with no shorter form stays as long as its marks, or its marks give way with it: the second y axis, what a glyph is worth, a row's column headers, a Sankey's node names (section 8).
42. Where a key cannot stay whole it is cut down, or its marks give up what it was the key to (section 8).
43. A plan takes no size, and core places nothing. How a view gives way is the fit rules, as data, and one function reads them at a room with no browser (sections 10.2 and 11).
44. One space for the marks. A view's space is two axes, each a list of values, a quantity or nothing, flat or bent about a centre, and a mark is one function of that space. A layout says what stands round the marks, and no longer which marks may be drawn (section 7).
45. A board holds views and what they share, and no layout. A facet is a view for each value of one of the query's dimensions, on shared scales (section 6).
46. A mark's place may be said as a value: `at`, for a `rule` on an axis that is a list. A value the axis does not have is not drawn (section 6).
47. A metric on `color` paints a plot's bars and dots off the ramp, and the ramp is its key. One metric paints a plot (section 6).
48. A filter is part of the query, as `where` (section 5). The engine applies it and carries it back, and `resolve` refuses an answer that is not of its query's filter. Core filters no row.
49. A board is views and what they share, and a selection is a filter. A board's `query` is its params, with no variable or expression. Views are combined by one rule with no field (sections 6 and 13).
50. A view says what was activated and how (`pick`, `toggle`, `extend`), and core's `select` decides what that does to the selection. The view keeps none (section 13).
51. One vocabulary for where a node is: `x` and `y`, `x2` and `y2`, `w` and `h`, whatever its kind and its layout, with `y` counting up everywhere (section 11). A row's marks are the plot's, turned.
52. The prototype is gone, and nothing is held to it.
53. The tldr prose is the number block in words, and then the filter: one shape for every view. It stays derived. What a view shows beyond its number is for whoever reads the result to say.
54. The library ships the common charts and no more: thirteen presets. A form that is less common is written as its layers and kept as a sample.
55. Nothing a layer says is dropped without a word. `paint`, `series` and `stack` are in the table of what each mark reads, a band is one layer, and bars of several layers sit side by side. Corrected (David, 2026-12-08): side by side holds for bars with one end. A bar with two ends takes no slot and floats across its band, so floating bars of several layers lie over one another, as section 6 says. The code always did so, and this sentence led a recreation away from floating bars.
56. The scene has a schema, `scene/0`, a draft.
57. The agent surface is `packages/agent`, which wraps core and adds no rule: `describe()`, `check()`, and an MCP server over stdio that also draws a spec. A spec, a query and a layer refuse a field they do not take.
58. What the fit rules pick is said once: forty numbers, in `LEAST`.
59. A custom mark is a candidate for the system, and not a way round it. It is held to what a core mark is held to (`test/admission.test.ts`), and the count of them is a queue of candidates.
60. A catalog may say which dimensions a metric is answered by (`by`), and a query that asks it by another is refused before it is run.
61. A view says its sentence in a live region when new data changes it. A draft of the alias sheet for the WordPress Design System is `packages/tokens/wpds.css`.
62. A spec may say what its view is for: `description`, the one authored sentence it has.
63. `keep` is gone. A spec has no lever over what a container gives up: where a default is wrong for a view, the answer is a better rule, or a rule set a context hands its containers.
64. A need follows the type: a need of the view grows and shrinks with the view's label face. The element asks it in `em`, and a surface with no browser says the size with the room (section 10.2).
65. Sizes are relative. A need is written in em, and so is every size in the element, in em of the view's type or of the face it stands by. px is for a stroke, a hairline, a radius and what is measured. A room is still given in px, with the size of an em (section 10.2).
66. A legend has one ladder, in a divided list, a band and a circle, written once (`legend` in `fit.ts`): whole, then its one line, then neither, with its marks in one paint (section 8). The least of a layout's marks is what differs between the three. A band's bar still goes at the height its line would, so a band is not drawn in one paint: a band in one paint is a filled bar, and says nothing.
67. A view speaks the language of where it lands. Its container says which, as `rules.locale`, and every number, date and country's name the view says is then in it. Nothing asks the machine its own language, and a tag the machine has no data for is refused. English where none is said (section 10).
68. The words a view says of its own are one table, `WORDS`. A container hands its own with its rules (`rules.words`), any of them, and English is said for the rest (section 10).
69. In a browser the element speaks the page's language where its container names none: the nearest `lang` at or above it, through any shadow root. `rules.locale` is over it, and a language the machine has no data for is English (section 10).
70. What is read out and not drawn is data. Every metric of the query is read out, whether or not a mark draws it. A spec names a companion in `readout`, and the readout, the point's name and the table say each after its metric, as they say one a mark draws. The list takes nothing that is said without it, and no function, format or markup. Where a plot's crosshair says less than the row does, the readout is shown with it (section 6). It settles Open 22.
71. A view is handed no time zone. A time is said as the engine wrote it, and the zone stays the engine's (section 4). What is asked of the API is that a bucket is written as its own clock reads (`docs/api-proposal.md`). It settles Open 17.
72. Which buckets a total covers is the engine's to say. A view never sums its rows, so whether a change against the period before counts the unfinished day is not the view's to settle: it marks that day as it is told (`partial`), and the API's owners are asked which they send (sections 4 and 5). It settles Open 8.
73. At the smallest size the number outlasts the marks. A view is its number alone wherever a rule takes its marks, for every sample (sections 10.1 and 10.2). A sparkline in a table's cell, which would want the line alone, is not served by this, and would be a container's rule if one is asked for. It settles Open 14.
74. The name stands: the element is `<ua-view>` and its packages are `@unified-analytics/*`. It settles Open 13.
75. What a catalog and an answer do not yet say is asked of the API's owners, and not built here before they accept it: the grains a time dimension may be asked at, whether a metric adds up, how fresh an answer is, what was left out of it, and that a metric is not available (`docs/api-proposal.md`). It settles Open 23.
76. Patterns beside colour hang on the paint. A series after the first has a pattern over its fills and a dash along its lines, the same wherever it is drawn, and the legend's swatch wears what its marks do. Nothing is added to a spec or to a scene: a painter reads the pattern off the paint a node already names. Whether they show is where the view lands: always under forced colours and where the reader asks for more contrast, and else by the container's rules (`rules.patterns`), which say nothing by default. A pattern is gaps in the fill, in the colour the view is on, so it has no colour and no token of its own. A tint has none, a dot is too small for one, and a treemap's boxes say their names on themselves. No dash is dots alone, which is the tail of a line whose last bucket is not whole. The table is the DOM painter's and not core's, until a second painter wants it. A first version, for design to look at.
77. What is selected is framed, and nothing is set back for it. The frame is a line in the label's colour at a width of its own (`stroke-width-selected`), on the atom's own edge: round a bar or a dot, inside a cell, a segment, a row, a treemap's box and a point's share of a plot, and as the edge of an arc or a region. A point of a line has since become a line where its value stands, and a run of them a frame from line to line, since a box about a point's share lined up with nothing and read as a bar (David, 2026-12-07; section 13). It is drawn with nothing that focus or the pointer is drawn with, so an atom wears it with either, and it is said once, by what a thing is and never by its layout. A first version, for design to judge.
78. Counted glyphs have one fit rule, `glyphs`, and need one room whatever their form: 21 em wide and 12 tall, a stack's, which is ten glyphs with an axis and the line under them. There were five rules, one for each form, each with a height of its own. Two of those heights counted a whole legend under the glyphs, which has a ladder of its own (66) and is its one line in a box before the glyphs go. A rule for a mark may be of no layout: it is the mark's wherever it is drawn, and its `fallback` names the preset each layout's form becomes. Five rules are left for one kind of view where there were nine, and this is the one default rule that names a preset. In a box a grid and seats keep their glyphs for longer than they did and a run for less, and a grid under the number is drawn smaller than it was before it goes. Built for a look, on the branch `glyph-rule`: whether a form wants a need of its own again is David's to say.
79. A need that is the content's own is still a rule. The number's forms and a list's whole rows are fit rules that `fitTo` reads, where the element's measured pass and a list's stylesheet decided them alone. The number's need is the size of its own text (`of`), and a row's is a row and a gap, of the room the rows have (`each`). A surface that has read the content says its size with the room, as it says its plot's box, and core reckons it from the scene where none does: a number's value to the px, counted in cells of its own face, and its words roughly, by their characters. The element reads and no longer decides, and no frame of the bench's 2,720 moved. It is the first two of Open 19, and answers Open 15 in part.
80. A trend carries its number. A plot along time, whatever its marks, has the primary metric's total above it by default: the rule `tldrValue.above` is `trend` where it was `instant`. The line says how a metric moved and the number how much there was in all, and he chose to have both, against the recommendation to leave the default as it was. No fit rule changed: the number stood beside the bare plot already, and alone after it. A container that wants the plot alone says `instant`. It settles Open 7, and makes Open 1 matter more, since a rule on the view still cannot say the plot's room under a number.
81. A surface with no CSS places a node with one function, `place(node, box)` in core: a node's ratios and its part's box in px give its place in px, in the names it had, with `y` counted down from the top as a surface draws. `pathBox(box)` is the same box for `pathD`. It knows no layout and no kind of node, and is written before any painter wants it, on his word. Which box a part has is the surface's to say. It settles Open 20.
82. An unthemed view is sized by its container's type, not the page's root (David, 2026-12-03). The label's fallback is `1em` and the other faces' are ratios of the label, where they were sizes in rem: a view in an overlay on someone else's page takes the overlay's type. Beside text of 16 px the label was 13.33 px and is now 16 px, a fifth larger: a container that wants it smaller sets its own font-size (section 10.2).
83. A number dimension has a unit (David, 2026-12-03). The catalog says what a binned quantity is measured in, as it says a metric's: a histogram of scroll depth reads "0%" to "100%" along its foot and "90%–100%" where a bar is pointed at, where it read 0 and 100. Left out, the values are plain numbers, as before (section 4).
84. The element says where it stands (David, 2026-12-03). `<ua-view>` has a `state` attribute for a host or a test to wait on: `drawn`, painted and fitted; `refused`, saying what is wrong; `loading`, an input still to come. It is absent from the moment an input changes until the view has caught up, and `ua-drawn` and `ua-refused` say the first two as they happen. A host waits on these and not on the element's own classes, which are not its to read. A facet is drawn once its views are made, and each of those says its own.
85. What is true now, and what is under a day (David, 2026-12-03). A range is also a count of hours or minutes, `"6h"` and `"1min"`, said "in the last 6 hours" and "in the last minute": `min` and not `m`, which reads as a month. A range of `"now"` is said "right now" of any metric, where one not marked `instant` read "in the right now". And an instant metric's total that the engine sends as `null` is one it does not know: it is said "no figure" and shown as a dash, where it read "0", which is a count of none. Named periods and a range between two dates are still open.
86. What a limit left out is the engine's figure (David, 2026-12-03). A result may carry `other`, a field for each metric: what the values past the `limit` come to, as the engine counts it. A view says it after its sentence ("The others have 17.") and lists it in the table over the total, and works nothing out from `totals`. No mark draws it yet: whether a list closes with a row of it is open, since a row that is no value of the dimension is not one a reader can select or a scale can hold (issue 51).
87. A header's definition is marked unless the container says not (David, 2026-12-03; Open 24). A column's header carries its metric's `definition` and says it when pointed at, and wears a dotted underline, as an abbreviation does. `rules.definitions: false` takes the mark off and leaves the saying: a container where every column has a definition, as Spacefast's has, may find the marks too many. And a refusal carries what is wrong on `ua-refused`, as `detail.message`, so a host may say it in its own way.
88. A series' legend entry is a thing to choose (David, 2026-12-04, who asked for the legends version 4 has; the form is a first one, for him to judge). In a plot or a list split into series painted apart, an entry of the legend, or the name at a line's end that stands in for it, is held by the pointer or the keys, and its series is then Highlighted wherever it is drawn, with the rest of the plot Dimmed. Activated, it proposes the filter the series is on `ua-select`, and the host keeps it (section 13). It adds nothing to a spec, a scene or the tokens: the states are the ones every atom has, and the looks are the ones they had. It is not version 4's legend, which hides a series: that is Open 25. An entry for a metric is not chosen.
89. What is held looks one way everywhere (David, 2026-12-07, on PR 54). The pointer over a mark, the keys on it, and either on its entry in a legend all bring the datum out by setting the rest back: its marks are Highlighted and every other mark is Dimmed, in every layout and custom mark, with a short transition. The hairline round the pointer's mark is gone: he found the shift of opacity the better look, and the two had been drawn apart, an outline where a row was held and a dimming where a series was. Focus keeps its outline, which a keyboard needs, and wears the dimming with it. Left as they were, for him to judge: a list's row keeps its tint, and a place with no paint of its own is still ringed (section 13).
90. A token keeps its meaning, and a radius is relative (David, 2026-12-07, reviewing the Figma sync). Three rules for `packages/tokens`, and they amend Decided 65, which left a radius in px. A semantic token is in one ramp in light and in dark: the step may differ and the ramp may not, so `color.success-text` is `green.700` and `green.900`, where it had been the first series' chartreuse in light. An alias never borrows a token of another meaning: a text's token is no surface's, a surface's no text's, and a ring's neither, so where no token of the right meaning exists the alias is a primitive. The readout's words (`label-inverse`) and its two surfaces are neutral steps, the ones `color.background`, `color.foreground` and `color.muted-foreground` resolve to, and `color.ring` likewise: none of them moved a pixel. A radius is in rem in the tokens, on a rem of 16px, which is what Figma's px assume; `radius.full` is the one left in px, being no length but "as round as it goes". The element may name no rem (Decided 82), so what a radius falls back to with no theme is so much of the view's em. `test/tokens-generate.test.ts` holds the first two rules, with the pairs that were already Spacefast's own listed there by name.
91. A host may keep no selection (David, 2026-12-08, for Spacefast's Stats drawer, whose views cannot yet ask with one filter). `rules.select: false` says the container keeps none: the view then offers none, so a click, Enter or Space proposes nothing on `ua-select`, a drag along a plot of time or bins draws no frame and proposes no run, an atom carries no `aria-selected`, a `selected` the host sets all the same marks nothing, and a legend entry wears no hand cursor. Pointing, focus, the readout and `ua-activate` are as they were. It is a container's rule and never a spec's, as `patterns` and `definitions` are. Left out, or true, a view offers selection as section 13 says. `test/dom-smoke.test.ts` and `test/dom-a11y.test.ts` hold it.
92. A bare plot keeps half the view (David, 2026-12-07). Beside the number a plot with no axes had what the number left it, and a long number left a plot too small to read: 42 px of a view 170 px wide. He asked for a rule that holds the plot to a share of its container, and named a half to start with. It is a fit rule and nothing on a spec: `beside`, of the plot's layout, whose need is the content's own, as the number's rules' are (Decided 79). What becomes of the plot where it would have less is a first version, for his eye: it stands under the number, the whole width, and the number takes its own forms again, as over a plot with axes; in a box too short for the two the view is its number alone (`under`), the note having gone first. The other ways are the same rule with other data, which a container can say today: the plot given up at once, which leaves a number of five characters under two em of widths between its axes and its number alone, or another share. A third, the number set smaller beside the plot, wants a face the number has not got. It takes one line of what Open 19 lists: the number beside a bare plot is still its stylesheet's to set, but its room is a rule's.
93. A year is a time (David, 2026-12-09, choosing it over a unit on a number dimension, having asked on 2026-12-08 for a year form so that numbers are said with no gaps). A time dimension's value may be a year, `2026`, as a string or as a number, and it is said as the locale says a year: "2026", "2026年" (section 4). Its grain is read off the value, as every grain is until the API says one (Decided 75), so a four-digit value of a time dimension is a year where it was refused. A month and a year are the Gregorian ones, so each is said in the locale's own calendar only where its months and years fall where those do (Thai's Buddhist era, Taiwan's), and in the Gregorian calendar otherwise; a day is said in the locale's own. A year held as a `number` dimension, which places a row by its value and may be cut into bins, is a plain number. The other course was a unit, `year`, on a `number` dimension, which reads as a length ("34 years") and is a catalog unit the API's owners are asked for.
94. Labels give way by one set of rules (David, 2026-12-09, reviewing PR 72; 92 is PR 66's and 93 PR 70's). A label is not given up for being long or for standing near an edge. Every label in or about the marks goes down the steps of section 10.5 no further than its room makes it: whole, moved inward and never off its point, cut with an ellipsis to no fewer than three characters, marked by an ellipsis alone, and given up last. What a label says (`says` on its node: `tick`, `name` or `value`) decides how far it may go: only a name is cut or marked, a figure is never cut, and a label in a stack is not cut across its line. A crowded line keeps as many names read as it can, so a marker stands in only where it costs no other name, and a line, a free set and a stack are marked all or none; where marking and an even sample keep as many read, marking stands. A label cut or marked is said whole on a tooltip where the pointer is over it. Each look was decided as built: the marker is "…" in the label's own face and paint, a category's names under narrow bars are cut and marked before they are thinned, and the names round a rim that its fit rule leaves out are marked. The rules are `packages/core/src/labels.ts`, held by `test/labels.test.ts` and `test/dom-labels.test.ts`. A cut or marked form of the Figma `Plot label` set is owed, as is a way to a label's whole words from the keyboard where it names no datum.
95. A line stops at the last whole bucket (David, 2026-12-07, who asked that an unfinished day not look as if it were falling to nothing). In a plot, a line's unfinished bucket is a dot at its own value, joined to nothing: the dashed stroke from the last whole bucket to it was read as the line falling, when the day was only not full yet. The dot is the line's own path, of one point, so it is the series' to a reader, a legend and the keys, and it takes no dash and no pattern, since a dash has nothing to run along there. Its value is the engine's and is still said "so far". Nothing is projected: where the day will end is a figure, and a figure is the engine's. An engine that comes to send one, as a companion on the unfinished row, is a later step and is asked of no API yet. A line down a list or about a centre, and one that joins the points of two metrics, keep the dashed stroke, and a stacked area keeps its faded piece.
96. Marks may not hide one another where they lie in one place (David, 2026-12-09, on PR 71; it settles Open 28). A tint is seen through in every theme, at 70% of its `-soft` colour (`WASH`), and a mark at full paint is not: a mark lies over another only as a figure on its ground, a line on its area, a dot on its line, a box on its whiskers, a bar on its range, and hides only what lies within it. Nothing in a spec says either. He found the behaviour better, where the layers can be seen through, and the tint itself not ideal: what colour a tint is, standing alone, is the colour system's to solve, and not this rule's.
99. A board is drawn whole by `<ua-board>`, which lays its views out by default from where it lands, and its spec still says no layout (David, 2026-12-10; 97 is PR 84's and 98 PR 86's). It refines Decided 45 and 49, which stand: a board is views and what they share, and its spec carries no layout and no state. What changes is that a board needs no host to draw it. Two helpers that every host wires by hand, `boardViews` and `boardSelect`, were a point of failure he wanted gone, and section 20 had left a board element to the shell. `<ua-board>` (`packages/dom/src/board.ts`) is handed the board, the catalog, the container's `rules` and `run`, one function that answers a view's query with its answer or a promise of one; it fetches nothing itself, and a host with the answers already looks them up by the view's key. It draws each view in a card, titled, and keeps the board: a view's proposal is folded in with `boardSelect`, the views whose query that changes are asked again, an answer to a query no longer asked is dropped, and the board it came to is said as `ua-change`, which a host may cancel to keep the board itself. Its layout is intrinsic, as a view's look is, and is no field of the spec: the views wrap where one would have under 18 em, the views of a line share it, and a view along time or a facet takes a line to itself (`boardWide`; `boardRooms` for a surface with no CSS). A host lays the views out otherwise with CSS on the element's parts. A host's own control for one view, such as a switch between campaigns or a lock over a view its plan does not include, stands in that view's card in a slot named for the view's key, after the title, and the card is positioned so a lock may lie over the whole of it (David, 2026-12-11): it is the host's markup, says nothing to the spec, and asks no view again. A host hands focus back to one view with `focusView(key)`, which puts it where Tab would in that view (`<ua-view>`'s own `focus()`), or on its figure where the view has no stop. As built, for his eye: the default layout, the card's look and its three tokens (`color-card`, `color-card-border`, `border-radius-card`), the event `ua-change`, the name `run`, that the board's own title labels its views and is not painted, and the names `focusView` and the figure taking focus in a view with no stop.

### Open

1. A rule on the view cannot say the plot's room where the number sits above the plot, which is why the `y-ticks` rule carries a note. The rule format itself is built (Decided 43).
2. Settled: Decided 20.
3. How a preset pins a hand-tuned form for a size.
4. Settled: Decided 23.
5. Label collision: build or source. Built as a first form to judge (section 10.5, December 8, 2026): one set of rules for every label, in core, which a surface hands what it measured. Recommendation: build, by those rules. Still his: the marker's look, whether a category's names under narrow bars are cut and marked before they are thinned, and which way a tie between marking and a sample goes (`docs/archive/label-rules-plan.md`, section 4). Settled by Decided 94: build, by those rules, with each look as built.
6. A bar list when narrow, and what a collapsed ranking should show.
7. Settled: Decided 80.
8. Settled: Decided 72.
9. Params and selections, settled in part (Decided 48 to 50). Still open: a drag for a run, which waited for a look (Decided 77) and has a first version to judge (section 13; December 4, 2026). It proposes its run on `ua-select`, as any datum is proposed, and with it are open whether a dragged run should be told from one reached with Shift, by an event or a `how` of its own, and whether the view should offer the way back from a zoom, as version 4's reset button does, where it is now the host's. Also open: whether a touch should pick several in the element itself; how a screen reader reads what is selected; and whether Spacefast's API takes a filter in this form.
10. Settled: Decided 24.
11. Catalog properties beyond the stub. Among them what a metric counts, one and many ("person", "people"), without which an instant metric reads "Present now: 7 right now", and a colour for a value of a dimension. `domain`, `target`, `bands`, a `number` dimension and `totalsBy` are built here, and whether the API sends them is open (`docs/api-proposal.md`).
12. Settled: Decided 45 and 49.
13. Settled: Decided 74.
14. Settled: Decided 73.
15. Whether the prose rung can be anything but measured. Answered in part (Decided 79): it is a rule, `number`, and its need is still the width of the number itself. In the number's own face that width is counted from its text and nothing is measured, and on a screen of dots the rung is a constant, eleven cells. In a page's own face it is the face's, and a surface reads it. Recommendation: leave it there. The fit is intrinsic where the number is in its own face, and nothing can say the width of type it has not seen.
16. What building the chart coverage left to decide: `docs/archive/chart-coverage-plan.md`, section 9.
17. Settled: Decided 71.
18. Settled: Decided 41 and 42.
19. What the fit rules do not say (section 10.2). The number's forms and whole rows are rules (Decided 79). Left: a ranked column given up by the width of its values, with the headers that go with it; the number beside a bare plot, which its layout sets and `fitTo` does not say; a number wider than the hole of its donut; and a legend that wraps. Recommendation: the ranked column next, written as the number's rules are. Core reckons a column's room in characters already (`columnRooms`) and the element reads it again at its faces, and it is the one thing the reckoning of whole rows gets wrong on the bench. Label collision stays the surface's (Open 5).
20. Settled: Decided 81.
21. Settled: Decided 44.
22. Settled: Decided 70.
23. Settled: Decided 75.
24. Settled: Decided 87.
25. Hiding a series from its legend, which is what version 4's interactive legend does. A view cannot do it alone: its number, its sentence, a stack's tops and a point's total are the engine's figures for every series, so marks dropped by the view would stand under figures that still count them, and what is hidden would be state the view keeps, against Decided 50. And an entry that is turned off needs the Disabled state, which the states plan left out until something could be turned off. Recommendation: hiding is the host's filter, as every filter is. The legend's proposal is there already (Decided 88), and a host that folds it into its query's `where` asks the engine for the series that are left, so every figure stays the engine's. What is missing is small: the answer has to say which values of the split's dimension the filter left out, beside `meta.where`, so that the legend can still name them, drawn Disabled, and offer them back. That is a field on a result and one state, and nothing on a spec. The other way, a list of hidden values handed to the view, is simpler for a host with no engine to ask again, and leaves the figures wrong.
26. What an unthemed view's series are painted with. Built for a look (2026-12-04), and the colours taken from `@automattic/charts` at David's word (2026-12-07): its default blue and the five its generator makes from it, on white and on a dark ground (`HUES` in `packages/dom/src/tokens.ts`), with the ramps as weights of them. Still his to say: the first and the third are both blues, told apart by lightness, as version 4 has them; on Safari's dark canvas the first is at 2.97 to 1, a hair under 3; version 4 reads the WordPress admin's colour before its blue, and a view does not; and a host with a ground between white and black gets no promise of contrast. The other course was no hue at all: every series a weight of the text's colour.
27. A point annotation: whether a `dot` reads `at` and `label`, as a `rule` does (section 6, "A dot at a value"). It is built so, as a first form to judge, and adds no field: Decided 46 already says a mark's place may be said as a value. Recommendation: keep it. The alternative is a mark or a spec field of its own for annotations, which would say again what `dot`, `at` and `label` say, and would be one more thing no other mark composes with. Also his: where a long label is cut (24 characters, or 45% of the plot), and which of two labels that collide is kept (the one written first, as built); whether the words stand in the point labels' face and place, as built, or as a rule's label does; and what a point wears where only some rows have a dot. As built, a held point with a dot has the outline and the readout, as any dot has, and a selected one has the outline and keeps its share of a run's frame, where a plot with a dot on every row has the outline alone.
28. Settled: Decided 96.

---

## 20. Out of scope for now

- **A query coordinator:** the layer that collects each view's request, merges duplicates, caches and routes to an engine.
- **A local engine,** slicing server results in the browser.
- **Canvas and WebGPU renderers** for dense data.
- **A semantic compiler.** Turning catalog names into SQL is server-side.
- **A bridge to each agent harness.** Returning a view into a harness's own frame is not built. The agent surface is (Decided 57).
- **What a product needs round a view:** scope and filter chips, a date and compare control, a detail table.
