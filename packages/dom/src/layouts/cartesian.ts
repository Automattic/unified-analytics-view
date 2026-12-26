import { BARE_PAD, NUMBER_GAP, PLOT_TOP, POINT_INSET, X_AXIS_BLOCK, type LineNode, type PathNode, type RectNode, type SceneNode, type TextNode } from '@unified-analytics/core';
import { ensure, ensureSvg, keyed, prop, svg as svgEl, text } from '../dom.ts';
import { paintAxes, thinAxis } from '../chrome/axes.ts';
import { SPLIT_PLAIN, paintLegend } from '../chrome/legend.ts';
import { paintRamp } from '../chrome/ramp.ts';
import { SIZE_MOST, paintSize } from '../chrome/size.ts';
import { FILL, paintHatch } from '../chrome/pattern.ts';
import { RULE } from '../chrome/rule.ts';
import { token } from '../tokens.ts';
import { LABEL, cut, settleStack } from '../chrome/label.ts';
import { hitNodes } from '../keys.ts';
import { AXES_HEIGHT, BARE_HEIGHT, FROM_TOP, IN_BOX, NUMBER_ALONE, NUMBER_SMALL, type LayoutPainter } from '../layout.ts';
import { along, once, scaleOf, standing } from '../motion.ts';
import { ONE_SIZE, POINTS_CSS, POINTS_FIT, measurePoints, paintPoints, paintPaths } from './points.ts';
import { RANGES_CSS, paintRanges } from './ranges.ts';
import { paintUnitKey } from '../chrome/unit.ts';

/* A dimension on x, a metric on y. The y axis is a column sized by its labels, the x axis a row under the plot,
 * and the plot a size container, so rules about roles can ask how much room the marks have.
 * Bars are HTML, so corners stay true at any size. Lines and areas are a stretched SVG over them, and the paths of a
 * context layer a second one under them (`.uav-ground`), each with its patterns laid over it. Text is never in either.
 * A second unit's axis and the labels at the line ends are columns on the far side, each as wide as its content and
 * no wider than nothing when it is empty or hidden. The legend of a split plot is a row under it all.
 * The height stated is the plot's and not the body's (--uav-plot-block, not --uav-body-block), so a legend adds its own
 * lines to a view of natural height. What comes off it is the 0.75 em above the plot and the x axis,
 * which is 22 px where a tick is 11 px and follows the tick's face from there (--uav-x-axis-block, view.ts).
 * In a box the plot takes what is left, and the legend's lines come out of it. */
const css = `
.uav[data-layout="cartesian"] { --uav-plot-block: calc(${AXES_HEIGHT} - ${PLOT_TOP}em - var(--uav-x-axis-block)); }
.uav[data-layout="cartesian"] .uav-body { display: grid; padding-block-start: ${PLOT_TOP}em;
  grid-template: "y plot y2 labels" var(--uav-plot-block) ". x . ." auto "legend legend legend legend" auto / auto minmax(0, 1fr) auto auto; }
/* On the body, where it outranks whatever a fit rule sets on the figure. */
${IN_BOX} { .uav[data-layout="cartesian"] .uav-body { --uav-plot-block: minmax(0, 1fr); } }
/* The axes are the chrome's (chrome/axes.ts). Where each stands about the plot is said here. */
.uav[data-layout="cartesian"] .uav-y-axis { grid-area: y; }
.uav[data-layout="cartesian"] .uav-y-axis-2 { grid-area: y2; }
.uav[data-layout="cartesian"] .uav-x-axis { grid-area: x; }
/* The label at a line's end, in its series' colour, set as an axis's labels are. The plan names the legend, so these wait for the rule that swaps them in.
 * --uav-shift is the measured pass's: how far a label is moved to stand a line from the next (chrome/label.ts). One with no room is a marker, and one with no room for that keeps its box. */
.uav-labels { white-space: nowrap; font-variant-numeric: tabular-nums; }
.uav-labels { grid-area: labels; display: none; }
.uav-labels span { grid-area: 1 / 1; align-self: start; justify-self: start; position: relative; inset-block-start: ${FROM_TOP}; translate: 0 calc(var(--uav-shift, 0px) - 50%);
  box-sizing: border-box; padding-inline-start: 0.75em; ${LABEL} ${cut('14ch')} }
/* The legend of a split plot is a swatch and a name per series, in a row that wraps (chrome/legend.ts). */
.uav[data-layout="cartesian"] .uav-legend { grid-area: legend; }
/* The ramp of a plot whose bars or dots a metric paints (chrome/ramp.ts): a line of its own under the plot, as the key to sizes is. */
.uav[data-layout="cartesian"] .uav-ramp { grid-column: 1 / -1; }
.uav[data-layout="cartesian"] .uav-ramp:empty { display: none; }
.uav-plot { grid-area: plot; position: relative; container: uav-plot / size; }
/* Time and x run from left to right whichever way the page reads, as the paths in the SVG do whatever it is told. So
 * the whole frame is set that way: the plot, the axes on every side of it and the labels at the line ends stand
 * where they do on a page that reads from the left, and every mark, hit target and label is placed from the left.
 * A plot is set so wherever it is, a map's among them. What says what the marks are follows the page: the chrome's
 * painters hand the legend and the keys the page's direction back (pageWay in dom.ts), and the number and the prose are
 * outside the body. A label's words still run their own way: an Arabic one is set from the right, in a box placed from the left
 * (an axis's labels say the same in chrome/axes.ts). */
.uav[data-layout="cartesian"] .uav-body, .uav-plot { direction: ltr; }
:is(.uav-labels, .uav-refs, .uav-point-labels) > span { unicode-bidi: plaintext; }
.uav-grid, .uav-bars, .uav-refs { position: absolute; inset: 0; }
.uav-line { position: absolute; inset-inline: 0; inset-block-start: ${FROM_TOP}; block-size: ${RULE}; background: var(--uav-paint); }
/* A bar runs from where it starts to its value, whichever is the higher: a stack's segment starts on the one under
 * it, and a value below zero hangs from the zero line. With no start it rises from the bottom. */
.uav-bars i { position: absolute; inset-inline-start: calc(var(--uav-x) * 100%); inline-size: calc(var(--uav-w) * 100% - var(--uav-gap-x, 0px));
  inset-block-end: calc(min(var(--uav-v0, 0), var(--uav-v)) * 100%); block-size: max(0px, calc(max(var(--uav-v) - var(--uav-v0, 0), var(--uav-v0, 0) - var(--uav-v)) * 100% - var(--uav-gap-y, 0px)));
  ${FILL} border-radius: ${token('border-radius-bar')}; }
/* Bars that share a row are parted by a line's width, as a pie's segments are: the ones side by side give it up at
 * their far edge, and the ones in a stack at their top. The scene sets them edge to edge, and the gap is px, so it is here. */
.uav-bars i[data-beside] { --uav-gap-x: ${token('stroke-width-rule')}; }
.uav-bars i[data-stacked] { --uav-gap-y: ${token('stroke-width-rule')}; }
.uav-plot svg { position: absolute; inset: 0; inline-size: 100%; block-size: 100%; overflow: visible; }
/* A point scale puts its first and last marks 2 px inside the plot. */
.uav-body[data-scale="point"] svg { inset-inline-start: ${POINT_INSET}em; inline-size: calc(100% - ${2 * POINT_INSET}em); }
.uav-body[data-scale="point"] .uav-x-axis { margin-inline: ${POINT_INSET}em; }
/* The patterns over the SVG's fills lie over its box (chrome/pattern.ts). */
.uav-body[data-scale="point"] .uav-hatch { inset-inline: ${POINT_INSET}em; }
/* A path is drawn so wherever the plot's painter draws one: in a plot, and down the rows of a list (rows.ts). A line
 * has its series' dash where patterns show (chrome/pattern.ts), under the one a scene gives it: a tail not yet whole. */
:is(.uav-plot, .uav-track) path { fill: none; stroke: var(--uav-paint); stroke-width: ${token('stroke-width-line')}; stroke-dasharray: var(--uav-pattern-dash, none); vector-effect: non-scaling-stroke; stroke-linejoin: round; stroke-linecap: round; }
:is(.uav-plot, .uav-track) path[data-fill] { fill: var(--uav-paint); stroke: none; }
/* When a plot first shows, its lines and the fills under them draw in from the start of x to its end, as the readout
 * sketch's curve does. Only then: paint() marks the SVG it has just made, and the mark comes off when the drawing is
 * done (motion.ts). A change of data moves the line that is there, and does not draw it again. */
@media (prefers-reduced-motion: no-preference) { .uav-plot > :is(svg, .uav-hatch)[data-draw] { animation: uav-draw ${token('motion-duration-draw')} linear both; } }
@keyframes uav-draw { from { clip-path: inset(-0.6em 100% -0.6em -0.6em); } to { clip-path: inset(-0.6em); } }
/* ponytail: a label in the plot is set above its line at the inline end, the one anchor a scene asks for today. It is
 * a name, so it is cut to the plot where it is longer, and said whole where the pointer is over it (chrome/label.ts). */
.uav-refs span { position: absolute; inset-inline-end: 0; inset-block-start: ${FROM_TOP}; translate: 0 -100%; padding-block-end: 0.25em; ${LABEL} ${cut('100%')} }`;

const inPlot = (n: SceneNode) => n.part === 'plot';

export const cartesian: LayoutPainter = {
  layout: 'cartesian',
  css: css + POINTS_CSS + RANGES_CSS,
  fit: {
    // Without its axes the plot is a sparkline beside the number, which takes its short forms and gives up its note.
    // A number the measured pass has set carries data-fit and is left to it: that is the number alone, under `marks`.
    axes: {
      // A view with a key to sizes states its body's height, for the key's line. Bare, it has no key, and is as tall as its plot.
      '': `--uav-plot-block: calc(${BARE_HEIGHT} - ${2 * BARE_PAD}em); --uav-body-block: initial; grid-template: "number body" minmax(0, 1fr) / auto minmax(0, 1fr); column-gap: 0.9em;`,
      '.uav-body': `grid-template: "plot" var(--uav-plot-block) / minmax(0, 1fr); padding-block: ${BARE_PAD}em;`,
      '.uav-number': 'align-self: center; margin: 0;',
      // With no key to say what a size is, every dot is one size.
      '.uav-dots i': ONE_SIZE,
      '.uav-number:not([data-fit]) .uav-f-display': NUMBER_SMALL,
      '.uav-number:not([data-fit]) :is(.uav-full, [data-rank])': 'display: none;',
      '.uav-number:not([data-fit]) .uav-short': 'display: inline;',
    },
    // Where the bare plot would have less than its share of the view beside the number, it stands under it, the whole
    // width, as a plot with axes does. The number is then set by its own rules, which the measured pass writes.
    beside: {
      '': 'grid-template: "number" auto "body" minmax(0, 1fr) / minmax(0, 1fr);',
      '.uav-number': `align-self: auto; margin: 0; margin-block-end: ${NUMBER_GAP}em;`,
    },
    // And in a box with no room for the two, the number alone.
    under: NUMBER_ALONE,
    // `show` compiles to a block, and the labels are a grid, as the axes are.
    legend: { '.uav-labels': 'display: grid;' }, 'legend-area': { '.uav-labels': 'display: grid;' },
    // With the axes go the legend and the labels, and with those the colours they were the key to.
    labels: SPLIT_PLAIN,
    // The key to sizes as its largest step alone.
    size: SIZE_MOST,
    'y-ticks': { '.uav-y-axis-2 [data-rank]': 'display: none;' },
    // The number alone. The body goes whole, so kept axes do not stand with no plot between them.
    marks: NUMBER_ALONE,
    ...POINTS_FIT,
  },

  // X labels that would collide, by their real widths (chrome/axes.ts).
  // ponytail: a label at a line's end is set from where it is going, at once, while its line morphs there.
  measure(body) {
    thinAxis(body, 'x');
    measurePoints(body);
    // Labels at the line ends, set a line apart, as a stack of names is (chrome/label.ts): where there is no room for a
    // line, a marker. They are moved by a translate, which changes no size that is read.
    const holder = body.querySelector<HTMLElement>('.uav-labels'), block = holder?.getBoundingClientRect().height ?? 0;
    if (holder) settleStack(Array.from(holder.querySelectorAll<HTMLElement>(':scope > span')).filter((el) => el.getClientRects().length), (el) => (1 - Number(el.style.getPropertyValue('--uav-t'))) * block, block);
  },

  paint(body, scene) {
    body.dataset.scale = scene.scale;
    // Series in one paint, by detail: the stylesheet draws the chosen one whole, out of the mass (keys.ts).
    body.toggleAttribute('data-mass', !!scene.detail);
    const plot = paintAxes(body, scene, true), labels = ensure(body, 'div', 'uav-labels'), had = new Set(plot.querySelectorAll('[data-key]'));
    paintLegend(body, scene);
    // Paint order is fixed, whatever the layer order: grid, the paths of context layers and their patterns, bars, the
    // other paths and theirs, then rules and labels. A context path is supporting ink (a band, the area under a line),
    // so it stands behind the bars. A context bar or rule keeps its place among its own kind.
    const nodes = scene.nodes, paths = nodes.filter((n): n is PathNode => (inPlot(n) || n.part === 'points') && n.kind === 'path');
    const ground = paths.filter((n) => n.role === 'context'), marks = paths.filter((n) => n.role !== 'context');
    const loads = !plot.querySelector(':scope > svg:not(.uav-ground)');
    // The plot's own hatch is the one that is not the ground's, which stands before it.
    const own = (cls: string) => Array.from(plot.children).find((c): c is HTMLElement => c.classList.contains(cls) && !c.classList.contains('uav-ground'));
    const grid = ensure(plot, 'div', 'uav-grid'), bars = ensure(plot, 'div', 'uav-bars'), svg = ensureSvg(plot);
    const hatch = own('uav-hatch') ?? plot.appendChild(Object.assign(document.createElement('div'), { className: 'uav-hatch' })), refs = ensure(plot, 'div', 'uav-refs');
    // The SVG under the bars, and its patterns, are made when a context path is first drawn, and kept from then on.
    let under = plot.querySelector<SVGSVGElement>(':scope > svg.uav-ground'), underHatch = plot.querySelector<HTMLElement>(':scope > .uav-hatch.uav-ground');
    if (!under && ground.length) {
      under = plot.insertBefore(svgEl('svg'), bars); under.setAttribute('class', 'uav-ground');
      under.setAttribute('viewBox', '0 0 100 100'); under.setAttribute('preserveAspectRatio', 'none'); under.setAttribute('aria-hidden', 'true');
      underHatch = plot.insertBefore(Object.assign(document.createElement('div'), { className: 'uav-hatch uav-ground' }), bars);
    }
    if (loads) for (const el of [under, underHatch, svg, hatch]) if (el) { el.setAttribute('data-draw', ''); once(el, ['data-draw']); }
    labels.setAttribute('aria-hidden', 'true');
    const texts = (part: string) => nodes.filter((n): n is TextNode => n.part === part && n.kind === 'text');
    const line = (el: HTMLElement | SVGElement, n: LineNode) => {
      const [on, off] = (n.dash || '').split(' ');
      el.classList.add('uav-line'); el.toggleAttribute('data-dash', !!n.dash);
      prop(el, '--uav-t', n.y); prop(el, '--uav-stroke', n.width && n.width + 'px'); prop(el, '--uav-dash', on && on + 'px'); prop(el, '--uav-gap', on && (off || on) + 'px');
    };

    keyed(labels, texts('labels'), () => 'span', (el, n) => { text(el, n); prop(el, '--uav-t', n.y); });
    keyed(grid, nodes.filter((n): n is LineNode => inPlot(n) && n.kind === 'line' && n.layer === 'guide'), () => 'i', line);
    // Which rows hold bars side by side, and which hold a stack: more than one bar, at different places along x or at one.
    const rects = nodes.filter((n): n is RectNode => inPlot(n) && n.kind === 'rect'), places = new Map<string, Set<number>>(), counts = new Map<string, number>();
    for (const n of rects) { const row = n.row ?? ''; places.set(row, (places.get(row) ?? new Set()).add(n.x ?? 0)); counts.set(row, (counts.get(row) ?? 0) + 1); }
    keyed(bars, rects, () => 'i', (el, n) => {
      prop(el, '--uav-x', n.x); prop(el, '--uav-w', n.w); prop(el, '--uav-v', n.y); prop(el, '--uav-v0', n.y2);
      const here = places.get(n.row ?? '')!.size, all = counts.get(n.row ?? '')!;
      // Columns of widths of their own stand edge to edge, each a series' on a linear x, and are parted as bars side by side are.
      el.toggleAttribute('data-beside', here > 1 || (scene.scale === 'linear' && n.series != null)); el.toggleAttribute('data-stacked', all > here);
    });
    // A path that joins the points of two metrics is in their part, `points`, and is drawn in the same SVG, under the dots.
    // Every line of the plot slides along the one scale, and so does the shading under the bars.
    const scale = scaleOf([under, svg].flatMap((el) => (el ? standing(el) : [])), paths);
    if (under && underHatch) { paintPaths(under, ground, scale); paintHatch(underHatch, [under], ground.filter((n) => n.fill), 'scale(.01)'); }
    paintPaths(svg, marks, scale);
    paintHatch(hatch, [svg], marks.filter((n) => n.fill), 'scale(.01)');
    keyed(refs, nodes.filter((n): n is LineNode | TextNode => inPlot(n) && ((n.kind === 'line' && n.layer === 'data' && n.row == null) || n.kind === 'text')), (n) => (n.kind === 'line' ? 'i' : 'span'), (el, n) => {
      if (n.kind === 'line') return line(el, n);
      text(el, n); prop(el, '--uav-t', n.y); el.toggleAttribute('data-halo', !!n.halo);
    });
    // A line is one path, so the points to hover and step through are a layer of their own, above the marks.
    const hits = ensure(plot, 'div', 'uav-hits');
    hits.setAttribute('data-hits', 'x');
    keyed(hits, hitNodes(scene), () => 'i', (el, n) => { prop(el, '--uav-x', n.x); prop(el, '--uav-w', n.w); prop(el, '--uav-c', n.c); });
    paintPoints(plot, scene);
    paintRamp(body, scene);
    paintSize(body, scene);
    paintRanges(plot, scene);
    along(plot, had);
    paintUnitKey(body, scene);
  },
};
