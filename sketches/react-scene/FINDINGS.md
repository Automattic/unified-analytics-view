# Spike: core's scene, painted by React

Dec 16, 2026. A first "test and play" on the shared-core path from the Charts P2 ("I made a thing!", a8cchartsp2, Dec 7): Lourens's version, where the shared core owns scales and geometry and hands v4 a scene to draw in React. LineChart and BarChart first, as he suggested.

`scene-chart.ts` is a React component, about 100 lines, no JSX, no visx and no d3 of its own. It makes one call into core (`viewAt`) and paints what comes back. `demo.ts` renders a line with a comparison, bars with a target rule, and the `bar` preset at five sizes, to `demo.html`. Run it with `node --experimental-strip-types demo.ts` after `npm install --no-save react@19 react-dom@19` in this folder.

## What held up

1. **The geometry moves over whole.** Every place, every path and every paint name comes from core. Paths come from core's `pathD`, so d3-shape lives in core and the painter needs none. For line and bar, "v4 can drop visx" holds.
2. **The responsive ladder comes with it, as data.** Which parts show at a size, the small number, the short delta and the hidden note are all switches core's fit rules set. The React painter reads them and decides none, and they match what `<ua-view>` compiles to container queries. That is Adam's "make all Charts degrade by default" without a second implementation.
3. **Tokens stay names.** A scene carries paint names (`series.1`, `ink.muted`, `grid`), never colours, and the painter maps them to `--ua-charts-*`. A v4 page aliases `--a8c-charts-*` or WPDS tokens across, which is retrofox's "DS tokens are the source of truth" point.
4. **The accessible sentence comes from core too** (`tldrProse`), so a React chart says the same thing a `<ua-view>` does.

## What the painter still decides, and so what a shared contract has to fix

- **The boxes of the parts**: the y-axis gutter, the x-axis height, how the number stacks and where it sits beside or over the plot. `<ua-view>` does this in its stylesheet. A React painter needs the same numbers as data, or the two drift on spacing, which is exactly Lourens's worry.
- **Text sizes.** Without a browser the painter guesses widths. Core already takes measured sizes (`Rooms.number`, `Rooms.rows`), so a React host that measures can hand them in.
- **Label settling, the readout, keyboard roving, hover and patterns** live in `packages/dom` today and assume a DOM. Those are the bulk of what v4's extension points (`renderTooltip`, glyph renderers, annotation popovers) cover, so this is where the "which extension points to keep" question lands.

## What this doesn't answer yet

- v4's own `LineChart` and `BarChart` drawing this scene in place of visx, inside the Jetpack charts package and its Storybook. That is the next step.
- Lourens's line-behaviour question (equal slots and joining across gaps, as ua-view does, against v4's real time and broken lines). The spike inherits ua-view's choice. Because it is core's, whichever is chosen is decided in one place.
- Leaderboard rows with images, links and drill-downs, rich tooltips, and the disputed-border map (Adam's blockers). None of them is touched here.
