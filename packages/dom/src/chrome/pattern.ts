import type { Scene, SceneNode } from '@unified-analytics/core';
import { attr, keyed, patternOf, svg } from '../dom.ts';
import { em } from '../layout.ts';
import { token } from '../tokens.ts';

/* Never colour alone (reference, section 14 and Decided 76): what tells one series from the next beside its paint.
 *
 * A pattern hangs on the paint a node names, so a series wears the same one wherever it is drawn and a spec says
 * nothing of it. The first series is plain. Each one after it has a pattern over its fills and a dash along its lines
 * (PATTERNS), and the legend's swatch wears what its marks do: the pattern, or for a series drawn by lines alone a
 * short line with the dash.
 *
 * A pattern is gaps in the fill: lines or dots in the colour of what the view is on, over the mark's own paint. So
 * it needs no colour of its own, holds in light and in dark, and a mark keeps its outline, which a mask would cut.
 *
 * Whether it shows is where the view lands: under forced colours and where the reader asks for more contrast, always,
 * and else where the container's rules say so (`rules.patterns`, which the element writes as `data-patterns`). Every
 * node says its pattern either way (`data-pattern`, dom.ts), and the stylesheet alone decides: nothing is painted
 * again when the switch moves.
 *
 * A mark takes it by how it is drawn:
 *   a fill that is HTML       FILL in place of its background: a bar, a segment of a band, a Sankey's node, a swatch
 *   a line                    `stroke-dasharray: var(--uav-pattern-dash, none)`
 *   a fill that an SVG draws  paintHatch(): an SVG's pattern would be stretched with its box, so the pattern is HTML
 *                             laid over the shape and cut to it, and is the one every other fill has
 * A dot is too small to hold one, and a tint marks nothing, so neither has any. A treemap's box says its name on
 * itself, which a pattern would lie under, so it takes none (packages/partition).
 * A pitch is in em, as every size is, and a line of a pattern is a rule's width. */
const GROUND = token('color-background'), HAIR = token('stroke-width-rule'), HALF = `calc(${HAIR} / 2)`;

/** Lines at a slant, `pitch` em from one to the next, as one layer of a background: a tile with a line from corner to
 * corner and, in its other two corners, the ends of its neighbours' lines, so they run on whole from tile to tile.
 * A tile and not a repeating gradient, which a browser draws unevenly over a wide box. */
function slant(way: 'up' | 'down', pitch: number): string {
  const side = +(pitch * Math.SQRT2).toFixed(4);
  return `linear-gradient(${way === 'up' ? 135 : 45}deg, ${GROUND} 0 ${HALF}, transparent 0 calc(50% - ${HALF}), ${GROUND} 0 calc(50% + ${HALF}), transparent 0 calc(100% - ${HALF}), ${GROUND} 0) 0 0 / ${side}em ${side}em`;
}
/** Lines across, the first half a pitch down, so none lies on the mark's own edge. */
const flat = (pitch: number): string => `linear-gradient(${GROUND} 0 ${HAIR}, transparent 0) 0 ${+(pitch / 2).toFixed(4)}em / 100% ${pitch}em`;
/** Dots of radius `r` em, one to a tile, set from the middle of the mark, so what its edges cut they cut alike. */
const dots = (pitch: number, r: number): string => `radial-gradient(circle, ${GROUND} 0 ${r}em, transparent calc(${r}em + 0.5px)) 50% 50% / ${pitch}em ${pitch}em`;

/** The gaps of a dash along a line that is HTML, as a background over its paint: the same lengths as the SVG's. */
function gaps(dash: number[]): string {
  let at = 0;
  return `repeating-linear-gradient(90deg, ${dash.map((d, i) => `${i % 2 ? GROUND : 'transparent'} 0 ${+(at += d).toFixed(4)}em`).join(', ')})`;
}

/** What each series after the first wears, by its number: `fill` the layers of a background, over a fill, and `dash`
 * the lengths along a line, in em, drawn and not by turns. The second and third are the ones most views have, so they
 * are the furthest apart: lines, then dots. No dash is dots alone: that is the tail of a line whose last bucket is not
 * whole (reference, section 13), which a scene writes on the line itself. A series past the last here is plain. */
export const PATTERNS: Record<string, { fill: string; dash: number[] }> = {
  2: { fill: slant('up', 0.45), dash: [0.6, 0.3] },
  3: { fill: dots(0.3, 0.07), dash: [0.6, 0.25, 0.1, 0.25] },
  4: { fill: slant('down', 0.45), dash: [1.2, 0.3] },
  5: { fill: flat(0.45), dash: [0.6, 0.25, 0.1, 0.25, 0.1, 0.25] },
  6: { fill: slant('up', 0.6) + ', ' + slant('down', 0.6), dash: [0.9, 0.2, 0.3, 0.2] },
};

/** A background for a mark that fills with its paint, or with `paint`: the pattern its series has over it, where patterns show. */
export const fill = (paint = 'var(--uav-paint)'): string => `background: var(--uav-pattern-fill, none) ${paint};`;
export const FILL = fill();
/** No pattern, over what a node says of itself: for a rule that draws every series in one paint (SPLIT_PLAIN in legend.ts). */
export const PATTERN_PLAIN = '--uav-pattern-fill: none !important; --uav-pattern-dash: none !important;';

/** A line in a key, in em of the view's type: long enough to hold the longest dash once and the shortest twice. */
const LINE_SWATCH = 1.8;
/* The patterns of a view under `fig`. A key's line is twice a plot's, or its dash would not be read at that length. */
const under = (fig: string): string => `${Object.entries(PATTERNS).map(([n, p]) =>
  `${fig} [data-pattern="${n}"] { --uav-pattern-fill: ${p.fill}; --uav-pattern-dash: ${p.dash.map((d) => d + 'em').join(' ')}; --uav-pattern-gaps: ${gaps(p.dash)}; }`).join('\n')}
${fig} [data-swatch~="line"] { --uav-swatch-i: ${em(LINE_SWATCH)}; --uav-swatch-b: calc(${token('stroke-width-line')} * 2); --uav-swatch-r: 0px; --uav-pattern-fill: var(--uav-pattern-gaps, none); }
${fig} .uav-legend [data-swatch~="line"]::before { inset-block-start: -0.3em; }`;

export const PATTERN_CSS = `
/* The patterns over the fills an SVG draws (paintHatch): a box over the SVG's own, and in it one for each fill, cut to its shape. */
.uav-hatch { position: absolute; inset: 0; pointer-events: none; }
.uav-hatch > i { position: absolute; inset: 0; background: var(--uav-pattern-fill, none); }
.uav .uav-hatch > i > svg { position: absolute; inset: auto; inline-size: 0; block-size: 0; }
${under('.uav[data-patterns]')}
@media (forced-colors: active), (prefers-contrast: more) {
${under('.uav')}
}`;

/** How a scene draws each paint, for its key to wear the same: `fill` where a mark fills with it, and `line` where it is
 * the stroke of a path and nothing fills with it. A paint that only dots have, or a tint, is neither: they wear no
 * pattern, and a key that wore one would promise what its marks do not show. */
export function wears(scene: Scene): Map<string, 'fill' | 'line'> {
  const by = new Map<string, 'fill' | 'line'>();
  for (const n of scene.nodes) {
    if (n.layer !== 'data' || n.part === 'legend' || n.tone === 'soft') continue;
    if (n.kind === 'path' && !n.fill) { if (!by.has(n.paint)) by.set(n.paint, 'line'); }
    else if (n.kind === 'path' || n.kind === 'rect' || n.kind === 'arc') by.set(n.paint, 'fill');
  }
  return by;
}

let ids = 0;
/** The clip of one pattern, made once: a clip path in the box's own terms, a box of one by one, holding a copy of the shape. */
function clipOf(el: HTMLElement): SVGPathElement {
  const clip = el.appendChild(svg('svg')).appendChild(svg('clipPath'));
  clip.id = 'uav-clip-' + ++ids; clip.setAttribute('clipPathUnits', 'objectBoundingBox');
  el.style.setProperty('clip-path', 'url(#' + clip.id + ')');
  return clip.appendChild(svg('path'));
}
/* A shape moves when its data changes, a frame at a time (motion.ts, radial.ts), and its copy goes with it. The copy is
 * written here and not drawn by reference: a reference is by id, and a shape's id is the keyboard's (keys.ts). */
const copies = new WeakMap<Node, Element>();
const moved = typeof MutationObserver === 'function' ? new MutationObserver((changes) => {
  for (const c of changes) copies.get(c.target)?.setAttribute('d', (c.target as Element).getAttribute('d') ?? '');
}) : null;
/** A pattern over each fill that an SVG draws, in `holder`, which lies over the SVG's box: for the nodes that have
 * one, an element cut to the shape `shapes` drew for the node, by key. `unit` is the transform from the SVG's view box
 * to a box of one by one. Each carries what its node does, so a rule that hides or plains the fill does the same to it.
 * ponytail: a line drawn in the same SVG over a patterned fill is under the pattern. An SVG of its own for what lies over, if a view draws one. */
export function paintHatch(holder: HTMLElement, shapes: Element[], nodes: SceneNode[], unit: string): void {
  const drawn = new Map(shapes.flatMap((s) => Array.from(s.children, (c) => [c.getAttribute('data-key'), c] as const)));
  holder.setAttribute('aria-hidden', 'true');
  for (const s of shapes) moved?.observe(s, { attributes: true, attributeFilter: ['d'], subtree: true });
  keyed(holder, nodes.filter((n) => patternOf(n) != null && drawn.has(n.key)), () => 'i', (el, n) => {
    const shape = drawn.get(n.key)!, copy = el.querySelector('path') ?? clipOf(el as HTMLElement);
    copies.set(shape, copy);
    attr(copy, 'd', shape.getAttribute('d')); attr(copy, 'transform', unit);
  });
}
