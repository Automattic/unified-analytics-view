import { CONTAINER_RULES, SEATS_LEAST, arcD, ruleFor, type ArcNode, type CircleNode, type PathNode, type TextNode } from '@unified-analytics/core';
import { LEGEND_FIT, LEGEND_SWAP, hideCutLegends, legendBlock, paintLegend } from '../chrome/legend.ts';
import { attr, ensure, hits, keyed, svg, paintVar, prop, text } from '../dom.ts';
import { FROM_TOP, IN_BOX, NUMBER_ALONE, holdShape, type LayoutPainter } from '../layout.ts';
import { FOCUS, HOVER, token } from '../tokens.ts';
import { paintHatch } from '../chrome/pattern.ts';
import { paintUnitKey, unitDot } from '../chrome/unit.ts';
import { LABEL, settleFree } from '../chrome/label.ts';
import { thinLabels } from '../measure.ts';
import { IS } from '../rove.ts';
import { paintPaths } from './points.ts';

/* Arcs about one centre, and under them the legend a band has. The part holds its shape: it is as wide as the view up
 * to 12 em and its height follows from the scene's aspect, 1 for a circle and 2 for the top half of one. Its SVG has
 * a view box of that shape and the default preserveAspectRatio, so where a box leaves the part some other shape the
 * arcs sit in the middle of it and are not stretched. Paths are core's, drawn about the origin at a radius of 50.
 * The part is the `plot` container, which is what the `hole` rule asks about: the number sits over the hole of a
 * donut, and at the foot of a half circle. Sizes are core's (sizes.ts).
 *
 * A circle's points are one arc for each of its rows, in the SVG that carries `data-hits`. Arcs that are no point of
 * their own lie in a second SVG under it, \`.uav-under\`: the whole ring behind a ring's value, and the arcs of a second
 * ring. Each still says its row, so the pointer over it chooses that row, and one of a second ring says its own value
 * as its series, which the pointer and the up and down keys choose (keys.ts).
 *
 * Labels round the rim are HTML over the part, each set outside the point of the rim the scene gave it. The circle
 * gives up 1.05 em all round to them, a line's height, and those to either side run out of the part into the view's
 * width: the \`rim\` rule holds that wide enough, and gives the circle its margin back when it takes them away. */
/** The least circle of arcs, in em: the height core's `marks` rule for it needs. */
const ARCS_LEAST = ruleFor(CONTAINER_RULES.fit, 'radial', 'marks')!.needs.block!;
const shape = holdShape('var(--uav-radial-most, 12em)', 'var(--uav-aspect, 1)');
const css = `
.uav[data-layout="radial"] .uav-body { display: flex; flex-direction: column; }
.uav-radial { position: relative; box-sizing: border-box; padding: var(--uav-rim, 0px); ${shape.part} container: uav-plot / inline-size; }
/* A unit's seats are dots over the part's box, placed across and up it as a plot's are, from the left whichever way
 * the page reads. They are their own hit targets. A hundred of them are small, so the part is given 18 em. */
.uav-radial > .uav-dots { direction: ltr; }
.uav-radial > .uav-dots i { pointer-events: auto; }
/* The arcs run clockwise whichever way the page reads, and the keys step the way they run (keys.ts). */
.uav-radial svg { position: relative; display: block; inline-size: 100%; block-size: 100%; overflow: visible; direction: ltr; }
/* Two SVGs lie one on the other, so neither takes the pointer for its empty box: only an arc does. */
.uav-radial svg { pointer-events: none; }
.uav-radial svg path { pointer-events: auto; }
.uav-radial svg:is(.uav-under, .uav-round) { position: absolute; inset: var(--uav-rim, 0px); inline-size: auto; block-size: auto; }
/* The patterns over the arcs (chrome/pattern.ts) lie where the arcs are drawn: the SVG keeps its view box's shape in the
 * middle of the part's own box, which the rim's room all round leaves another shape where the circle is a half. */
.uav-radial > .uav-hatch { inset: var(--uav-rim, 0px); margin: auto; inline-size: min(100cqi, 100cqi + 2 * var(--uav-rim, 0px) * (1 - var(--uav-aspect, 1))); aspect-ratio: var(--uav-aspect, 1); }
/* What the plot draws about a centre (core's ROUND_MARKS): a line round the circle and the fill in from it, drawn by the
 * plot's painter over the arcs, and dots at their places in the part's box, as seats are. None takes the pointer: a
 * place round the circle is chosen by its slice, or by the share of the circle that stands in for one. */
.uav-radial .uav-round path { fill: none; stroke: var(--uav-paint); stroke-width: ${token('stroke-width-line')}; stroke-dasharray: var(--uav-pattern-dash, none); stroke-linejoin: round; stroke-linecap: round; pointer-events: none; }
.uav-radial .uav-round path[data-fill] { fill: var(--uav-paint); stroke: none; }
.uav-radial > .uav-dots { inset: var(--uav-rim, 0px); }
.uav-radial > .uav-dots i:not([data-unit]) { pointer-events: none; }
/* A place with no slice of its own is still a place to point at and step to: its share of the circle, with nothing painted but the outline of the one chosen. */
.uav-radial svg path[data-bare] { fill: transparent; stroke: none; }
/* An arc of a second ring that is chosen wears the outline, and its segment, chosen with it, gives its own up. Only
 * where a series is held (keys.ts): a row held whole brings out every arc under it, and the segment keeps the outline. */
.uav-body[data-held-series] .uav-radial .uav-under path${IS.highlighted}${IS.focus} { ${FOCUS.stroke} }
/* A place with no slice has no paint to bring out, so the pointer's is edged. */
.uav-radial svg path[data-bare]${IS.hover} { ${HOVER.stroke} }
.uav-body[data-held-series] .uav-radial:has(.uav-under ${IS.highlighted}) svg[data-hits] path${IS.focus} { stroke: ${token('color-background')}; stroke-width: calc(${token('stroke-width-rule')} * 2); }
/* Labels round the rim. Each is set from the point the scene gave it: to the right of one on the right, to the left of
 * one on the left, over one at the top and under one at the foot, and by degrees between. */
.uav[data-layout="radial"][data-parts~="rim"] .uav-radial { --uav-rim: 1.05em; }
.uav-rim { position: absolute; inset: calc(var(--uav-rim, 0px) - 0.225em); pointer-events: none; direction: ltr; }
.uav-rim span { position: absolute; left: calc(var(--uav-x) * 100%); top: ${FROM_TOP}; translate: calc((var(--uav-x) - 1) * 100% + var(--uav-shift, 0px)) calc(var(--uav-t) * -100%);
  line-height: 1; ${LABEL} }
.uav[data-layout="radial"]:not([data-parts~="rim"]) .uav-rim { display: none; }
/* A segment is parted from the next by a line of one width from the rim to the middle: its own edge, drawn in the
 * colour of what the view is on. Two edges lie one on the other, so the line is as wide as either. It is two rules
 * wide: a hairline at a slant is smoothed to a different weight at every angle, and reads as uneven. The corners
 * are round, because a mitred one at the middle is a spike into the segment across from it. */
.uav-radial path { fill: var(--uav-paint); stroke: ${token('color-background')}; stroke-width: calc(${token('stroke-width-rule')} * 2); vector-effect: non-scaling-stroke; stroke-linejoin: round; }
.uav-hole { position: absolute; inset: 0; display: none; place-items: center; overflow: hidden; pointer-events: none; color: var(--uav-paint); }
/* The small face of the number, and smaller with the circle: there is no measuring the hole from a stylesheet. */
.uav-hole.uav-f-display { font-size: clamp(1.05em, 18cqi, var(--uav-font-display-small)); line-height: 0.92; }
.uav-radial[data-half] .uav-hole { place-items: end center; }
.uav[data-layout="radial"][data-parts~="hole"] .uav-hole { display: grid; }
/* In a box the part gives way to the height, down to nothing, and its width follows; it is no taller than the body's
 * width allows its shape, which cqi is here, the part being a container itself. The legends swap as a band's do:
 * the full one needs the least circle of 4.8 em, 0.75 em and a line and its 0.3 em gap for each row, less the last gap. Under the one-line legend's
 * need the \`legend-top\` rule takes both away. */
${IN_BOX} {
  .uav[data-layout="radial"] .uav-body { container-type: size; overflow: hidden; --uav-legend-block: ${legendBlock(ARCS_LEAST)}; }
  .uav[data-layout="radial"] .uav-radial { ${shape.box} }
  .uav[data-layout="radial"] :is(.uav-legend, .uav-legend-top) { flex: none; }
  .uav[data-layout="radial"] .uav-legend { ${LEGEND_SWAP.full} }
  .uav[data-layout="radial"][data-parts~="legend"] .uav-legend-top { ${LEGEND_SWAP.top} }
  /* Seats keep 80 px of height under the full legend, the least they are built to, where arcs keep 64. */
  .uav[data-layout="radial"] .uav-body:has(.uav-dots > [data-unit]) { --uav-legend-block: ${legendBlock(SEATS_LEAST / 2)}; }
}`;

type Arc = Pick<ArcNode, 'a0' | 'a1' | 'r0' | 'r1'>;
interface Turn { now: Arc; from: Arc; to: Arc & { d: string }; frame: number }
const turns = new WeakMap<Element, Turn>();
let tick = 0;

/* Set an arc's shape. One in a view that is not moving takes it at once, and so does a new one with nowhere to come
 * `from`. Any other goes there from wherever it is now, on the clock motion.ts gives a line: a new value of --uav-p,
 * whose transition is read each frame.
 * ponytail: morph() in motion.ts has the same clock for points. One clock for both if a third shape needs it. */
function turn(el: SVGElement, to: Turn['to'], from?: Arc): void {
  const m = turns.get(el), now = m?.now ?? from;
  if (!now || !el.closest('.uav[data-moving]')) {
    if (m) cancelAnimationFrame(m.frame);
    el.setAttribute('d', to.d);
    turns.set(el, { now: to, from: to, to, frame: 0 });
    return;
  }
  const next = { now, from: now, to, frame: 0 };
  if (m) cancelAnimationFrame(m.frame); else el.setAttribute('d', arcD(now));
  turns.set(el, next);
  el.style.setProperty('--uav-p', String(++tick));
  next.frame = requestAnimationFrame(() => step(el, next));
}
function step(el: SVGElement, m: Turn): void {
  const clock = el.getAnimations().find((t) => t instanceof CSSTransition && t.transitionProperty === '--uav-p');
  const p = clock?.effect?.getComputedTiming().progress ?? 1, at = (f: keyof Arc) => m.from[f] + (m.to[f] - m.from[f]) * p;
  m.now = { a0: at('a0'), a1: at('a1'), r0: at('r0'), r1: at('r1') };
  el.setAttribute('d', p < 1 ? arcD(m.now) : m.to.d);
  m.frame = p < 1 ? requestAnimationFrame(() => step(el, m)) : 0;
}

/** What each arc of a circle turns from and to, in the circle's order: `was` is what it is drawn as and `is` what it is
 * to be, and one that comes or goes has only the one. One that goes closes where its neighbours come to meet, and one
 * that comes opens where they part. So the circle is whole at every moment, with no hole where a slice was and none
 * seen through another. Slices meet at an angle, along the edge of whatever hole there is, and `rings`, which lie one
 * inside the next, at a radius. */
export function turned(arcs: { was?: Arc | undefined; is?: Arc | undefined }[], rings = false): [Arc, Arc][] {
  // The arc at `i` as the other shape of the circle has it, with nothing between its edges: where the arc before it there ends, or the one after starts.
  const shut = (i: number, here: 'was' | 'is', there: 'was' | 'is'): Arc => {
    const n = arcs[i]![here]!, before = arcs.slice(0, i).reverse().find((o) => o[there])?.[there], after = arcs.slice(i + 1).find((o) => o[there])?.[there];
    if (rings) { const edge = before?.r0 ?? after?.r1 ?? n.r0; return { ...n, r0: edge, r1: edge }; }
    const edge = before?.a1 ?? after?.a0 ?? n.a0; return { ...n, r0: (before ?? after ?? n).r0, a0: edge, a1: edge };
  };
  return arcs.map((o, i) => [o.was ?? shut(i, 'is', 'was'), o.is ?? shut(i, 'was', 'is')]);
}

/* The arcs of a circle, in `holder`. An arc of no row divides nothing: it comes and goes in its place, by a fade (motion.ts). */
function paintArcs(holder: SVGElement, nodes: ArcNode[], each?: (el: Element, n: ArcNode) => void): void {
  const was = new Map<Element, Arc>(), is = new Map<Element, ArcNode>(), had: Arc[] = [];
  let rings = false;
  // One still on its way out is part of the circle until it has closed, and goes with the rest. Where it does not close at an angle it is a ring.
  for (const el of Array.from(holder.querySelectorAll('[data-row]'))) {
    const t = turns.get(el);
    if (!t) continue;
    was.set(el, t.now); had.push(t.to);
    rings ||= el.hasAttribute('data-exit') && t.to.a0 !== t.to.a1;
  }
  keyed(holder, nodes, () => 'path', (el, n) => { each?.(el, n); if (n.row == null) turn(el as SVGElement, n); else is.set(el, n); });
  const all = (Array.from(holder.children) as SVGElement[]).filter((el) => is.has(el) || was.has(el));
  // Slices start at one radius between them all, and each ring at its own. Where the arcs were last to be says which, and
  // where they are to be now, and not where they are on their way between the two: a hole may be opening.
  rings ||= [had, [...is.values()]].some((arcs) => new Set(arcs.map((n) => n.r0)).size > 1);
  turned(all.map((el) => ({ was: was.get(el), is: is.get(el) })), rings).forEach(([from, to], i) => turn(all[i]!, { ...to, d: is.get(all[i]!)?.d ?? arcD(to) }, from));
}

export const radial: LayoutPainter = {
  layout: 'radial',
  css,
  fit: {
    // The legend's ladder, as a band has it. With no legend left, the segments are in one paint, parted by their gaps.
    ...LEGEND_FIT,
    // The number alone. The body goes whole, and so does its grid row.
    marks: NUMBER_ALONE,
  },

  paint(body, scene) {
    const part = ensure(body, 'div', 'uav-radial'), aspect = scene.aspect ?? 1, rows = scene.rows ?? [];
    const arcs = scene.nodes.filter((n): n is ArcNode => n.kind === 'arc'), box = '-50 -50 100 ' + 100 / aspect;
    // What lies under the points: an arc of a row that is not the row's own mark.
    const under = arcs.filter((n) => n.row != null && (n.series != null || n.role !== 'primary'));
    let own = part.querySelector<SVGSVGElement>(':scope > svg:not(.uav-under)');
    if (!own) own = part.appendChild(svg('svg'));
    own.setAttribute('viewBox', box);
    const hatch = ensure(part, 'div', 'uav-hatch');
    let below = part.querySelector<SVGSVGElement>(':scope > svg.uav-under');
    if (!below && under.length) { below = part.insertBefore(svg('svg'), own); below.setAttribute('class', 'uav-under'); below.setAttribute('aria-hidden', 'true'); }
    if (below) { below.setAttribute('viewBox', box); paintArcs(below, under); }
    const circles = scene.nodes.filter((n): n is CircleNode => n.part === 'radial' && n.kind === 'circle'), seats = circles.filter((n) => n.w != null);
    // What the plot draws about the centre: its paths, in an SVG of their own over the arcs.
    const lines = scene.nodes.filter((n): n is PathNode => n.part === 'radial' && n.kind === 'path');
    let over = part.querySelector<SVGSVGElement>(':scope > svg.uav-round');
    if (!over && lines.length) { over = part.appendChild(svg('svg')); over.setAttribute('class', 'uav-round'); over.setAttribute('aria-hidden', 'true'); }
    if (over) { over.setAttribute('viewBox', box); paintPaths(over, lines); }
    // Where no arc is a row's own, each row's share of the circle stands in for one: there is still a place to point at and step to.
    const points = arcs.filter((n) => !under.includes(n)), bare: ArcNode[] = points.some((n) => n.row != null) || seats.length ? [] : rows.map((k, j) => {
      const a = { a0: j / rows.length, a1: (j + 1) / rows.length, r0: 0, r1: 1 };
      return { key: 'at:' + k, part: 'radial', kind: 'arc', ...a, d: arcD(a), row: k, paint: 'ink', layer: 'guide' };
    });
    // Each segment is its own hit target. Arcs that read one value against a range have no row to step to, and
    // where a unit's seats stand there are no arcs: the seats are the targets, a group of them to a row (keys.ts).
    hits(own, rows.length && !seats.length ? 'x' : null);
    part.toggleAttribute('data-half', aspect !== 1);
    prop(part, '--uav-aspect', aspect); prop(body, '--uav-rows', rows.length); prop(part, '--uav-radial-most', seats.length ? '18em' : null);
    paintArcs(own, points.concat(bare), (el, n) => el.toggleAttribute('data-bare', bare.includes(n)));
    // An arc is drawn about the origin at a radius of 50, in a view box 100 across and 100 / aspect down.
    paintHatch(hatch, below ? [own, below] : [own], arcs, `translate(.5 ${0.5 * aspect}) scale(.01 ${0.01 * aspect})`);
    const dots = ensure(part, 'div', 'uav-dots');
    attr(dots, 'data-hits', seats.length ? 'x' : null);
    keyed(dots, circles, () => 'i', (el, n) => { prop(el, '--uav-x', n.x); prop(el, '--uav-t', n.y); unitDot(el, n); });
    const hole = ensure(part, 'b', 'uav-hole'), number = scene.nodes.find((n) => n.part === 'hole');
    if (number?.kind === 'text') { text(hole, number); prop(hole, '--uav-paint', paintVar(number.paint)); } else hole.textContent = '';
    const rim = ensure(part, 'div', 'uav-rim');
    rim.setAttribute('aria-hidden', 'true');                                 // each slice is named by its readout, which says this and its value
    keyed(rim, scene.nodes.filter((n): n is TextNode => n.part === 'rim' && n.kind === 'text'), () => 'span', (el, n) => { text(el, n); prop(el, '--uav-x', n.x); prop(el, '--uav-t', n.y); });
    paintUnitKey(body, scene);
    paintLegend(body, scene);
  },

  // Names round the rim, settled as every label is (chrome/label.ts): one that would run past the view is moved in
  // along its line, and of two that would meet the one of higher rank is marked, or given up where its marker would
  // meet one too. Read where they stand, less the move the last pass gave them: a label moves only when the slices change,
  // and the pass runs again when they have.
  measure(body) {
    const view = body.getBoundingClientRect();
    thinLabels(body, '.uav-rim > span:not([data-exit])', (labels) => {
      // The gap two names keep is in the view's em, which the body is set in.
      const read = new Map<HTMLElement, { own: number; left: number; width: number }>();
      const out = settleFree(labels, (el) => {
        const r = el.getBoundingClientRect(), own = r.left - (parseFloat(el.style.getPropertyValue('--uav-shift')) || 0);
        const left = Math.max(view.left, Math.min(own, view.right - r.width));
        read.set(el, { own, left, width: r.width });
        return { x: left, y: r.top, w: r.width, h: r.height, rank: Number(el.dataset.rank) || 0 };
      }, 0.15 * parseFloat(getComputedStyle(body).fontSize));
      labels.forEach((el, i) => {
        const { own, left, width } = read.get(el)!;
        let d = left - own;
        // A marker is checked at the middle of its name's box, and a span stands by so much of its own width as
        // --uav-x says: so a marker, of another width (read as it now stands), is moved to stand at that middle.
        if (el.dataset.label === 'mark') {
          const x = Number(el.style.getPropertyValue('--uav-x')), w = el.getBoundingClientRect().width;
          d = left + width / 2 - w / 2 - (own - (x - 1) * width) - (x - 1) * w;
        }
        prop(el, '--uav-shift', out[i] || Math.abs(d) < 0.5 ? null : d.toFixed(2) + 'px');
        if (!out[i] && !el.dataset.label && Math.abs(d) >= 0.5) el.setAttribute('data-label', 'moved');
      });
      return out;
    });
    hideCutLegends(body);
  },
};
