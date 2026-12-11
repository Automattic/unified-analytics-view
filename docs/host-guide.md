# Putting `<ua-view>` in a host

For someone drawing charts in an app that is not this repository. It says only what a host has been seen to need: Spacefast's Stats drawer is the one host so far, and what follows was proved there on December 3, 2026. What hosts round ten recreated FiveThirtyEight charts needed, on December 7, 2026, is here too.

## What a host hands a view

Three things, as properties: `spec`, `result` and `catalog`. A fourth, `rules`, is the container's say.

```js
defineUaView();
view.rules = { locale: 'en' };
view.catalog = catalog; view.spec = spec; view.result = result;
```

- **Take the result and the catalog from an adapter, not by hand.** `adapt(answer)` in `packages/spacefast` turns one answer of Spacefast's query API into a query, a result and a catalog, and refuses what it cannot say truthfully. A result built by hand is checked by nothing, and is where an upgrade breaks. Spacefast's Now view still builds its results by hand, and is the part that broke.
- **A spec is marks and encodings, and nothing else.** No size, no colour, no breakpoint. A histogram is one layer: `{ "mark": "bar", "encode": { "x": "<binned dimension>", "y": "<metric>" } }`.
- **Read the refusal.** A spec or an answer the view cannot draw is refused with a message that names the fix. `check()` in `packages/agent` gives the same message with no browser.
- **A breakdown over time is three kinds of answer.** Spacefast's API refuses a query that is bucketed by time and broken down at once. Ask for the series, the breakdown, and a series for each value with an `eq` filter, and hand them to `adaptOverTime(series, breakdown, each)`.
- **A range is a count of days, hours or minutes, or `"now"`:** `"28d"`, `"6h"`, `"1min"`. Any other form is refused.

## Mounting one

The element is a custom element with a shadow root, and three things about that are not obvious. Spacefast's wrapper (`packages/collab-sdk/src/analytics/views/chart.tsx`) is thirty lines that do these and nothing else.

1. **Set the inputs before the first paint.** A view with no spec is loading, and one whose spec is wrong says so in red. In React that is `useLayoutEffect`, not `useEffect`.
2. **Adopt `SURFACE_CSS` into the root the view stands in.** `.ua-stack` and `.ua-row` are the host's classes, so they are styled where the host's markup is: the document, or the shadow root of an overlay.
3. **Declare a web font on the document, never in a shadow root.** A `@font-face` inside a shadow root is not loaded. An overlay adds its faces to `document.adoptedStyleSheets`.

## Putting a board in

A board is several views and the part of the query they share (`board/0`). Hand it to `<ua-board>` and it draws every view, with nothing more from you than the function that answers a query.

```js
defineUaBoard();                                     // and <ua-view> with it
board.catalog = catalog;
board.run = (query, { key, spec }) => api.ask(query); // an answer, or a promise of one
board.board = { spec: 'board/0', title: 'Traffic', query: { range: '28d' }, views: [ /* view specs, each with a title */ ] };
```

- **`run` is the only way in for data.** The board fetches nothing. It calls `run` for each view with the query to ask, the board's `range`, `compare` and filter already laid under the view's own, and draws the answer when it comes. An answer to a query the view no longer asks is dropped. A host that already has the answers, as a server that ran them all does, looks each up by the view's `key`, which is its title. A promise that is refused puts its message in the view's card: say there what the reader can do about it.
- **A board has one catalog.** Every view reads its metrics and dimensions from it, so a metric has one name and one label across the board. A figure that differs by view is a metric of its own: an average a day over a range is not the day's count, and goes in the catalog under its own name.
- **A view with nothing to show is answered, not refused.** Return a result with no rows, and the view says it has none in its own quiet line. A refused promise is a failure, and its card says so in the colour of an error.
- **Set `rules` on the board, not on its views.** It hands them to every view. So is `table`: set it on the board and every view shows its table.
- **It keeps the selection.** A view's `ua-select` goes no further than the board, which folds it in with `boardSelect` and asks again the views it filters. It says the board it came to as `ua-change`: `detail.board`, to keep wherever you keep state, with `detail.proposal` and `detail.view`. To decide for yourself what a proposal does, call `preventDefault()` and set the board you make of it: the bench's "several at once" switch turns every plain pick into a toggle so.
- **Wait on the board, not its views.** It says `state="drawn"` and sends one `ua-drawn` when every view has its answer and is drawn, or its card says why not; `loading` while `board`, `catalog` or `run` is still to come; and `refused`, with what is wrong and a `ua-refused`, for a board no surface could draw. `ua-activate` from a view goes on out as it is.
- **The layout is the board's until you say otherwise.** Its views stand side by side while each has 18 em of the board's type, wrap where one would have less, and share each line; a view along time takes a line to itself. To lay them out yourself, style its parts from outside: `ua-board::part(cards)` is the flex container, `::part(card)` each card, which says `data-wide` and `data-key`, `::part(head)` the line the title is on, and `::part(title)` the title. `boardRooms` in core gives the default's widths for a surface with no CSS.
- **The cards take three tokens:** `--ua-charts-color-card` for the fill, `--ua-charts-color-card-border` for the hairline round it, and `--ua-charts-border-radius-card`. With no theme a card is the page it stands on, with a hairline.
- **A control of your own goes in its view's card.** A switch, a menu or a lock for one view is a child of `<ua-board>` with that view's key as its `slot` (a view's key is its title). It stands at the end of the card's title line, under the title where the line is too short for both, and the card is positioned, so an element there with `position: absolute; inset: 0` lies over the whole card. It is your markup and your styling, the board reads nothing from it, and no view is asked again for it: where it changes a view's query, set the board again with that view changed, and only that view is asked again. The bench's Board page has one, a switch between five and ten pages in Top pages.

```html
<ua-board>
  <span slot="Top pages" role="group" aria-label="Pages to show"><button>5</button><button>10</button></span>
</ua-board>
```
- **Hand focus back with `focusView(key)`.** Where you took the reader somewhere else and bring them back, when a filter they set from one view is let go, say, `board.focusView(key)` puts focus in that view where Tab would: on its list, its marks or its cells, with nothing chosen. A view with no such stop, its number alone, has its figure take focus, named by its title and saying its sentence, until focus leaves it. It says whether the board has a view by that key. A view on its own does the same with `view.focus()`.
- **The cards are in the board's shadow root.** A host's own reading of the page, `innerText` among it, does not reach the titles or the views. A test reads them through `board.shadowRoot`, or `[part="title"]` there.
- **On Spacefast, write the board in the API's terms.** `@unified-analytics/spacefast` makes a view's query of one of the analytics query API's (`query(apiQuery, apiCatalog)`), and the board's catalog of the API's catalog (`catalogOf`), so a saved board or an agent's needs no answer to be written. `run` asks the API by `apiQuery(query, key)`, which lays a picked day or a dragged run of days in as the range and every other filter as the API's, and hands back `resultFor(query, answer)`. What a view's query cannot say (money, a fixed range, an order other than largest first, `not_in` and `prefix`) is refused with what to ask instead. The bench's Spacefast board page is one, on the API's recorded answers.
- **From markup:** the board, the catalog and the rules may be `<script type="application/json" data-for="board">` children, as a view's inputs are. `run` is a function, and only a property can hold one.

## Drawing a map

A map is a custom mark, and a custom mark comes in two halves that a host registers once, at startup, before the first view is drawn. Core's half takes the shapes and names the mark. The element's half paints it.

```js
import { registerGeo } from '@unified-analytics/geo';
import { registerGeoPainters } from '@unified-analytics/geo/dom';
import countries from '@unified-analytics/geo/countries-110m.json';

registerGeo(countries);     // the mark `geo`, and the preset `choropleth`
registerGeoPainters();      // a painter for every name registerGeo has been given, and for each one after
```

- **The shapes are yours to hand over.** They are a GeoJSON FeatureCollection with a feature for each region, whose `id` is the value the region's dimension has for it, matched as it is written ("US" is not "us"), and whose `properties.name` is what it is called. `countries-110m.json` is the world, by ISO 3166-1 alpha-2 codes in capitals: give that dimension `values: "country"` in the catalog and its codes are said as the countries' names.
- **Other shapes are the mark again, under a name of their own:** `registerGeo(states, { name: 'geo-states', presets: { color: 'states' } })`. A spec says that name in `mark`, or the preset in `use`, so no field of a spec chooses the shapes. `projection` takes one of `d3-geo`'s, where Equal Earth, the default for shapes of the world, is wrong for yours. Shapes that say `planar` are tiles on a flat sheet, drawn as they are.
- **A row whose value is no shape's id is left off the map,** and a note under it says how many were.

The Sankey and the treemap register the same way, with nothing handed to them: `registerLink()` and `registerLinkPainter()` from `@unified-analytics/flow` and `@unified-analytics/flow/dom`, and `registerPartition()` and `registerPartitionPainter()` from `@unified-analytics/partition` and its `/dom`.

## What stands round a view is the host's

A view draws its marks, its keys, its number and its sentence. It draws no title, subtitle, source line or notes: those are the host's markup, beside the view, and every recreation host set them with ease in both themes, at 720, 480 and 320 px.

- **`spec.title` is not drawn.** It is the view's name to assistive technology, on its figure, and its table's caption. So a heading the host shows over the view says the same thing again: write it in the same words as the title, so that what is seen and what is heard agree.
- **A note that points at a datum is the spec's, not the host's.** A host cannot place anything on a mark. A `rule` or a `dot` at a value of x, with its `label` (reference, section 6), stays on its point at every width, gives way when the room does, and is said in the readout and the table. A host's own note stands beside the view as text. Where x is a metric, as in a scatter, a dot at a value is refused: such a note has no place yet (reference, Open 27).
- **A list's text is inset.** A row's name and its values are padded 0.6 em of the view's type on each side, so a list's names start 0.6 em in from the view's edge. A host title that is to line up with them is indented by that much, in the view's type and not its own.

## What the container decides

A view is sized, themed and worded by where it lands. A host sets these once: the size and the tokens on the element round the view, and the rest on the view as `view.rules`, where any rule left out keeps its default.

| To set | How |
|---|---|
| The size of everything | `font-size` on the container. A view's type is its container's, and every gap and height in it is in em of that. Nothing follows the page's root |
| The room | A `.ua-stack` round a view that takes its natural height, or a `.ua-row` with a height, in em, round one that is handed a box. Adopt `SURFACE_CSS` where the view stands |
| Whether the number stands over a plot | `rules.tldrValue`. By default (`{ above: 'trend' }`) the primary metric's total stands over a plot along time, whatever its marks, and over an instant metric. `{ above: 'instant' }` keeps it only over an instant metric, so a plot along time is drawn alone; `{ above: 'always' }` puts it over the marks of every view. Where the plot has no room for its axes the number stands beside it whatever this says |
| Patterns beside colour | `rules.patterns: true` gives each series after the first a pattern over its fills and a dash along its lines, and its legend swatch wears the same. Left out, colour tells series apart, except where the reader's settings ask for more (forced colours, more contrast), when the patterns show whatever this says |
| The language of its numbers, dates and units | `rules.locale`. Left out, a view takes the page's `lang`, which is wrong for an overlay on someone else's page |
| Its own words, translated | `rules.words`: a table from an entry's name to your template, such as `{ "noData": "Keine Daten" }`. The entries and their English are `WORDS` in `packages/core/src/words.ts`. Any you leave out is said in English, and a name a view does not say is refused. No translation ships: the table is yours to write, from whatever your app translates with |
| Colours, faces, strokes | The `--ua-charts-*` tokens (`packages/dom/src/tokens.ts`), on any ancestor. Each has a fallback, so a page that sets none still has a view whose series are told apart, in the six colours `@automattic/charts` has by default, light or dark by the page's `color-scheme`. Those colours are fixed: a page that sets a ground of its own (`color-background`, `color-label`) sets the series too. With no tokens the view's text follows `color-scheme` too, so a page that switches its own theme with an attribute keeps `color-scheme` in step with it, or sets `color-label` and `color-background`: else, where the system is dark, its light page gets white text |
| The face of the values | The repository's theme (`packages/tokens/generated/tokens.css`) sets ticks and values in Ans Mono, and names the face without loading it. `packages/tokens/fonts/ans-mono.css` declares it, with the font in the file: add it to the document beside the tokens. Without it the theme's pixel sizes (8 and 12 px, Ans Mono's grid) fall to the page's monospace. `ans-mono-scroll.css` is only for numbers that roll as they change, and needs `ans-mono.css` too |
| One view's colour | Set the token on that view's own container. Spacefast's scroll histogram takes the tint with `--ua-charts-color-series-1: var(--ua-charts-color-series-1-soft)` on its card |
| Whether a reader can select | `rules.select: false` where your app keeps no selection. The view then proposes nothing on a click, a key or a drag, draws no frame while a mouse is dragged, and tells assistive technology of nothing selected. Pointing, focus and the readout stay. Left out, a view offers selection and the host keeps it (reference, section 13) |
| The mark on a column header that has a definition | `rules.definitions: false` takes the dotted underline off. The header still says its definition when pointed at |
| What a reader sees when a view is refused | The view says what is wrong, in red. To say it your own way, hide `ua-view[state="refused"]` and read `detail.message` off `ua-refused` |

### Paints, tints and a key of your own

A scene names paints, and the element reads each as a token. To draw a key of its own that matches the view, a host reads the same tokens.

| A scene's paint | The token it reads |
|---|---|
| `series.1` to `series.6` | `--ua-charts-color-series-1` and on. Text in a series' paint reads `-text` after it where the theme has one |
| `compare`, the period before | `--ua-charts-color-comparison` |
| `ink`, `ink.muted` | `--ua-charts-color-label`, `--ua-charts-color-label-secondary` |
| `rule`, a reference line | `--ua-charts-color-annotation` |
| `grid`, `axis` | `--ua-charts-color-grid`, `--ua-charts-color-axis-x` |
| `delta.good`, `delta.bad`, `delta` | `--ua-charts-color-delta-good`, `--ua-charts-color-delta-bad`, `--ua-charts-color-trend-neutral` |
| `seq.1` to `seq.10`, `seq.none`, `div.1` to `div.9` | `--ua-charts-color-seq-1` and on, `--ua-charts-color-seq-none`, `--ua-charts-color-div-1` and on |
| `band.1` to `band.3` | `--ua-charts-color-band-1` and on |

Some marks are drawn in a tint of their paint, and not in the paint itself:

- an area that is not stacked, whether to zero or between two ends: 14%;
- the cells of a grid of a hundred that a value has not reached, and the ring or the sweep behind a value about a centre: 14%;
- a list's bar from zero, behind the row's name: 20%;
- a Sankey's links: 35%;
- the box of a treemap's parent, where it has two levels: 14%.

A series and a sequential step have a tint token, `-soft` after the name (`--ua-charts-color-series-1-soft`). Where the theme sets it, the tint is that colour seen through, at 70% whatever the share, so that what lies under it shows (reference, Decided 96). Where it does not, the tint is the paint at that share over what is behind it. So a key that matches an area is `color-mix(in srgb, var(--ua-charts-color-series-1-soft, color-mix(in srgb, var(--ua-charts-color-series-1) 20%, transparent)) 70%, transparent)`.

**A `-soft` colour stays a tint.** A list's names stand on it, so it keeps text contrast with `--ua-charts-color-label`, 4.5 to 1. Set to the full colour, it puts the names on saturated bars: one recreation's host did, and its names fell under that contrast in light and in dark.

Two cautions:

- **Do not give `--ua-charts-font-size-label` in em**, other than `1em`: it applies twice. Size a view by its container's `font-size`.
- **A pixel face needs whole pixels.** Ans Mono is eight to the em, so Spacefast sets its two sizes in em on a whole step of its grid: `round(0.615em, 4px)`.

## The room a view gives way at

A view gives way part by part as its room shrinks, and the needs are in em of the view's type: its own `font-size`, which is `--ua-charts-font-size-label` where a theme sets it and its container's where none does. They are core's `FIT_RULES`. These are the ones a host's own furniture most often has to follow:

| A view | Keeps | While the view has across, and in a box tall |
|---|---|---|
| A plot | Its axes, and a legend of bars or a ramp | 21 em and 9 em |
| A plot of dots sized by a metric | Its key to sizes whole, where under that it keeps its largest step | 24 em and 12 em |
| A plot of lines or areas told apart by colour | Its legend, where under that its lines are labelled at their ends | 24 em and 13.5 em |
| A plot | A label on each point | 25.5 em and 13.5 em |
| A plot | The date in the middle of its x axis | 28.5 em |
| A plot | Its marks, bare beside the number, where it has lost its axes | 11.4 em and 3.45 em |
| A list | One row: its label across, and a row tall | 6.75 em and 2.1 em |
| A facet | Its views side by side, before they wrap | 15 em a view |

Under the least of these the view is its number alone, or its sentence where the number has no room. A plot of points, a scatter, has no bare form: under its axes' room it is its number. `explain()` in core, and `check()` in `packages/agent`, say which rule holds at a room, with what it needs and what the room has.

So a host's axis title, or a key of its own, can go when the view's axes do: a container query in em, on an element as wide as the view and with the view's type size, asks what the view's rule asks. The repository's theme sizes the view's type by its container's width, so where the two have to agree to the pixel, read the size off the view. The view says nothing when it changes form, and its classes inside the shadow root are its own.

- **In a `.ua-stack`, a view takes its natural height.** Only the widths above count, a plot is as tall as it is built, and a list shows every row the result has. A long table goes in a stack, inside a box of the host's own that scrolls.
- **In a `.ua-row`, a view is handed a box.** It shows the whole rows that fit in it and leaves the rest out: a list does not scroll. Give a row a height. One with none hands its view no height: the view still says it is drawn, and its sentence spills over what comes after.

## Selecting, and zooming

A view keeps no selection and filters no row. It proposes, and the host decides.

```js
view.addEventListener('ua-select', (e) => {
  let next = select(view.selected, e.detail, catalog);       // core's select: the proposal folded into what is kept
  const run = next?.[x];                                     // x: the dimension the view is by, "date.day"
  if (run && typeof run === 'object' && !Array.isArray(run)) {
    const { [x]: _, ...rest } = next;                        // a host that zooms: the run goes into the query,
    next = Object.keys(rest).length ? rest : null;
    query = { ...query, where: { ...query.where, [x]: run } };
    fetchAnswer(query).then((answer) => { view.inputs = { spec: { ...spec, query }, result: answer }; });
  }
  view.selected = next;                                      // and what is left is marked
});
```

- **A click, or Enter, proposes a datum,** and `select` says what that does to the filter kept: picked alone, joined with Cmd or Ctrl, or a run reached to with Shift.
- **A drag along a plot of days, hours or bins proposes a run:** `detail.where` is `{ "date.day": { "from", "to" } }`. Only a mouse drags, and only where x is a time or a number.
- **To zoom, look at what the selection comes to hold, not at the gesture.** A run arrives whole from a drag and is reached with Shift from the keyboard. A host that moves any run on the view's dimension into its query's `where` zooms for both.
- **The way back is the host's.** A zoomed view says its filter after its sentence ("Filtered to day from Sep 21 to Sep 27") and draws no reset button. Take the run out of `where` and ask again.
- **A host that only marks** sets `view.selected = select(...)` and nothing else. The run is then framed, and the view is of every row it was.

This is tried on the bench's playground alone, which does both with a box to choose between them (`apps/bench/src/playground.ts`). No host has zoomed yet.

## Waiting for a view

A view paints a few frames after it is handed its inputs. It says where it stands in its `state` attribute:

- `drawn`: painted and fitted.
- `refused`: saying what is wrong, in place of the view.
- `loading`: an input is still to come.

It is absent from the moment an input changes until the view has caught up. `ua-drawn` and `ua-refused` are the same as events, and both bubble.

A test waits on `ua-view[state="drawn"]`. It does not wait on, or read, the classes inside the view's shadow root: those are the view's own and change.

## Taking a new version

Until the packages are published, a host keeps a copy of their source. `scripts/copy-to-host.sh <host>/packages` writes it, byte for byte, with the commit it copied. Keep no patch in the copy: a change the host needs is made here first.

The copy imports with `.ts` extensions, so every tsconfig in the host whose program reaches it must allow them: `allowImportingTsExtensions` where nothing is emitted, `rewriteRelativeImportExtensions` where something is. Set it once, in the tsconfig the host's packages extend. Spacefast found its consumers one failed build at a time: a package reaches the copy through any package it compiles the source of. This repository typechecks the copied packages under a host's stricter flags (`tsconfig.strict.json`).

## Knowing what will show, before a browser

`check({ spec, result, catalog, rooms })` in `packages/agent` says which parts of a view show at a room. Give it the room the view will really have, and the size of its type: `{ inline: 356, em: 13 }` for a stack 356 px wide in 13 px type, with `block` too for a box that is handed a height. Left at its defaults it answers for other rooms and 13.33 px type, and will mislead.

At the ten charts of Spacefast's drawer, asked at their real rooms, it agreed with the browser on every part (December 3, 2026).

What it does not say is how a view looks: nothing here lays text out. A number with its change and its note is three lines and needs about 5.5em of height, or it gives way to its sentence. Look at a view at the size it will have before trusting it.

## What it costs

In Spacefast's bundle the four packages are about 257 KB before minifying, where the copy of October was about 161 KB. Every built-in layout is in it whichever a host draws. The map is apart: it loads with `packages/geo`.
