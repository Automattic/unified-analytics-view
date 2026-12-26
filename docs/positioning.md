# Positioning: `<ua-view>` beside `@automattic/charts`

As of October 5, 2026. What is not there yet, and what this is, were brought up to date on December 4. A five-minute read.

**What this is.** Steering, not a plan. It was written to give the work something real to shoot for: what version 4 of `@automattic/charts` does, a view should do too, by its grammar and within the vision. Replacing version 4 is a different discussion. Whether the two converge, and how, is open with the Charts team, who have asked for an RFC on their P2, and is for them and David to settle.

**How much to trust this.** The facts about the two existing codebases are in `design-inputs/4-a8c-charts-and-jetpack-stats.md`, read from `Automattic/jetpack` trunk at `a737864` (`@automattic/charts` 4.7.0, `jetpack-premium-analytics` 0.11.0). The dependency between them, the token names and the size of the Stats wrapper layer were checked directly. The descriptions of what the wrappers do come from a delegated read. Nothing was run. That Stats drove particular changes in the charts package is an inference. `design-inputs/5-jetpack-stats-gap.md` reads both again at `56174bc` (charts 4.10.0) and lists the gap in full.

## The short version

This work does the job `@automattic/charts` does, redone with what we have learned since its first version.

The first version, begun at the end of 2024, answered "we need shared chart components". Since then three things have happened:

1. **Jetpack Stats was rebuilt on it,** and had to write a second layer on top to turn charts into analytics views.
2. **Spacefast needs analytics that run on any site,** inside a customer's own page, written as often by an agent as by a person, and held to a high visual bar.
3. **Unified Analytics needs one way of describing a view** that holds for Parse.ly, Jetpack Stats, Woo and whatever comes next, and that an agent can read and write.

None of those were requirements when the package was designed. All three point at the same change: a chart should be **described as data**, in the names of metrics and dimensions, and each place it appears should decide how to present it.

Moving to it would be a breaking change, and consumers would refactor. It keeps the parts of the package that were right.

## What Jetpack Stats taught us

Stats depends on `@automattic/charts` and wraps every chart it uses. Those wrappers come to about 250 KB of source, against about 680 KB for the charts package itself. Each thing the wrappers add is something the library should have done:

| What Stats had to build on top | What `<ua-view>` does instead |
|---|---|
| Comparison: fetch two periods, align them, mark one series as the comparison | Comparison is a role on a layer. The result carries the previous value beside the current one |
| A chart that becomes a sparkline when its widget is short; lists that fit rows to height | Every view degrades by itself: guides go, then secondary layers, then rows, then marks, down to the tldr value and the tldr prose |
| A metric tile: label, number, trend, sparkline | The tldr value is part of every view. A tile is a trend view in a small space |
| Deltas, with direction passed in by each widget | The metric declares whether up is good, once. Every delta follows |
| A summary number made by summing the buckets on screen | Totals come from the engine. A view never adds up its own rows |
| Mapping each API response onto chart props, by hand, in every widget | A spec names the metric and the dimension. The mapping is the library's |
| Loading, empty and error handling per widget | States belong to the view, including two Stats lacks: an unfinished day, and no prior period |
| Seven named breakpoints in a stylesheet | No sizes in a view. Each part knows the room it needs |

## What Spacefast and Unified Analytics add

- **It has to run anywhere.** The first surface is a panel inside a customer's page. Version 4 needs React 18 or 19 and brings visx, react-spring and Google Charts with it; Jetpack's own rules forbid importing it per widget because of the weight. `<ua-view>`'s core has no framework and no DOM, and it draws inside a custom element that neither inherits nor leaks styles.
- **Agents write the views.** Version 4's props include functions and React elements. A spec is plain JSON with a published schema, and an invalid one fails with a message that names the fix.
- **Not every container can draw.** An agent answering a question, a Slack message and a screen reader all need the same view as words. Every view carries a tldr prose derived from its query.
- **One description across products.** A view refers to `visitors`, never to a formula or an endpoint. What `visitors` means, and how it differs between products, is declared once, outside the view.
- **The look is designed, not inherited.** Structure and rendering are separated by a scene, so the appearance of every mark can be replaced without touching the grammar.

## What carries forward

The parts of `@automattic/charts` worth keeping are kept by name.

- **The tokens.** Its names, under our own prefix until the two interoperate: `--ua-charts-color-series-1`, `-grid`, `-label`, `-annotation` and the rest, for its `--a8c-charts-*`, with their mapping onto the WordPress Design System. A page themed for version 4 themes a view by aliasing each token across, name for name. Three tokens are new: a comparison colour, a live colour, and good and bad deltas, which default to the existing up and down colours.
- **The keyboard model.** One tab stop per chart, arrows step through points, Enter activates, Escape leaves.
- **The accessibility groundwork:** forced-colours support, reduced motion, colour-blind-safe palettes, labels that keep their contrast on a fill, and patterns as a second channel beside colour. Patterns are built here since December 1 (reference, Decided 76), as a first version for design to look at. They show under forced colours and where the reader asks for more contrast, and else only where a container's rules ask (`rules.patterns`). A dot holds none, so points and seats split by colour are still told by colour alone.
- **The time axis:** bucket inference, declared resolution, locale and time zone.
- **The interaction designs:** tooltips, legends that toggle series, drag to zoom, annotations. Re-implemented, not redesigned.
- **The chart names.** `LineChart` becomes the `line` preset, `BarListChart` the `bar-list` preset. A chart type stops being a component and becomes a saved combination of marks.
- **The stories and tests,** as the acceptance set a view has to pass.
- **The package, its home and its consumers,** should the two converge: whether they do is the RFC's question, and nothing here assumes it.

## What changes

| Version 4 | `<ua-view>` |
|---|---|
| A React component per chart type | A small grammar of marks. Chart types are presets over it |
| Props, some of them functions | A JSON spec |
| Values shaped by the caller per chart | A result, plus declarations of what each field means |
| Measures its parent, redraws in pixels after a pause | Lays out with CSS; each part gives way when it runs out of room |
| visx and react-spring | `d3-scale`, `d3-shape`, `d3-array` and our own painters |
| React required | A custom element, with thin React and Preact bindings |
| One global stylesheet | Shadow DOM, themed through custom properties |
| Map and funnel always bundled | Custom marks, loaded when used |

A consumer with no semantic layer still works. It declares its fields inline (label, unit, whether up is good) and passes rows and totals.

## What a refactor looks like for Jetpack Stats

Today a widget fetches, reshapes the response for one chart component, computes shares and deltas, and picks a skeleton. After, it fetches, hands the result to a view, and names the metric and dimension. The comparison, the fallback, the tile, the delta and the states stop being the widget's concern, and most of the wrapper layer can go.

Stats' own rule for widgets is "the host owns all chrome; the widget renders body only". A view makes the same split, so it drops into a widget body as it is.

## What is not there yet

This is an honest list. Version 4 does each of these today. Tooltips, keyboard navigation over points, pie, semi-circle, heatmap, map, funnel, and split, grouped and stacked bars, which this list named on October 5, are built, and so are patterns beside colour (December 1).

- **Rows that carry links, media and drill-downs.** Every Stats leaderboard puts a link, an avatar or a drill button in its rows; the view has none.
- **Translations, and a time zone.** A view speaks its container's locale, or the page's own `lang`: numbers, dates and the names of countries (November 25). Its own words are one table a host can hand in, and it ships English alone. A time is said as the engine wrote it, and no zone is applied.
- **Packaging and a React binding.** Nothing is built for release. Two copies on one page are now said: the second warns that it defines nothing, and names the fix. There is no version on the element to compare, since the packages have none.
- **A legend that hides a series, and annotations anchored to a point.** A series' legend entry can be pointed at and chosen (December 4): it brings its series out, and proposes it as a selection for the host to keep (reference, Decided 88). Hiding a series, which is what version 4's legend does, is not built: it wants a filter the engine applies and a Disabled state (reference, Open 25). A drag along a plot of time or of bins proposes its run to the host, which zooms by asking the engine for that run (December 4). The view has no reset button of its own, as version 4 has.
- **A tooltip written by the host.** Version 4 takes a function, `renderTooltip`. A view takes fields: every metric of its query is read out, whether or not a mark draws it, and a spec names the companions to say with them (`readout`, November 25). An icon on a line of the readout and a note for one bucket have no path.
- **A WordPress token alias sheet that has been looked at,** and accessibility checked against version 4's. A draft is there, `packages/tokens/wpds.css` (November 24): the view's tokens that name a role the WordPress Design System has, each as that role's token. Nobody has seen it on a WordPress page.
- **A pass with a screen reader.** The keyboard's readout is each point's accessible name, so a screen reader has it to say as focus moves, and a view says its sentence in a live region when new data changes it (November 24). None of it has been listened to through a screen reader, and nothing is said where a point's name changes under the focus.
- **Maps below country level.** Facets are built (November 23).
- **A size it is held to.** The vision says light, and nothing measures it. Measured November 24, as one minified bundle with core and d3 inlined: `<ua-view>` is 92.5 kB gzip (319 kB minified), and 112.7 kB with the map, the Sankey and the treemap, before any map's shapes. Core alone, with no element, is 51.3 kB. The Stats team's review measured `master` at 90 kB and 97 kB, against 70 kB of version 4's own code. Measured again December 26, the same three are 105 kB gzip (315 kB minified), 124 kB and 58 kB. The tool that says so gives the code of November 24 as 86, 105 and 49 kB, so they have grown by about a fifth. Nothing has been done to make it smaller, and no build fails when it grows.

None of these is in the Spacefast MVP. All of them are needed before Jetpack Stats could move to it. `design-inputs/5-jetpack-stats-gap.md` gives the order they block in.

## The path

1. **The week of October 5:** built in its own repository against the Spacefast MVP, so it can move at the week's pace. It already uses version 4's token names, keyboard model and chart names.
2. **Friday, October 9:** the MVP is the demonstration. It shows the approach holding on a real product, at sidebar width, on a site that is not WordPress.
3. **After:** take it to the charts and Stats owners, as the RFC on the Charts P2 that they asked for, which is not yet posted. Whether it becomes the next major, stands beside version 4 or lends it parts is for them and David to settle. Nothing here assumes which.

Step 3 is a conversation with the people who own the package and the people rebuilding Stats on it. Their dates have already slipped once, and when anything breaking lands is theirs to weigh.
