import type { CircleNode, PathNode, TextNode } from '@unified-analytics/core';
import { DRAWN, FOCUS, IN_BOX, IS, NO_VALUE, STATE, attr, ensure, heldBy, hits, hold, holdShape, keyed, lineOf, measurePoints, paintLabels, paintRamp, paintSize, prop, RAMP_STRIP, SIZE_MOST, registerPainter, svg as svgOf, text, token, type LayoutPainter } from '@unified-analytics/dom';
import { MAP, NOTE, eachGeoName } from './index.ts';

/* The `geo` mark's half for the DOM: the painter of its layout, for registerPainter().
 *
 * The part holds its shape: it is as wide as the view up to 36 em and its height follows from the scene's aspect. Its
 * SVG has a view box of that shape, so the regions are never stretched, and the symbols are HTML over it, placed by
 * ratios of the same box and sized in pixels, as a plot's dots are. Under it, the ramp a grid has and the key to
 * sizes a plot has, in their own styles (the element's chrome).
 *
 *   .uav-plot
 *     svg
 *       g.uav-regions        regions with a row: the list a reader steps through
 *       g.uav-land           regions the result has no row for, and every region where symbols stand on them
 *     .uav-points            a symbol for each region with a row, and then these are the list
 *   .uav-note                how many rows have no shape, where there are any
 *   .uav-ramp, .uav-size
 *
 * Never colour alone: each region in the list is named by its readout, which says its value (keys.ts), and the table
 * is the query's own. The list runs in the result's order, and every arrow steps along it: there is no moving about
 * the map by direction.
 * Below the room a map needs, the `marks` rule's `fallback` shows the same query as a ranked list in its place. That
 * is the element's doing (view.ts), and nothing here knows of it. */
const shape = holdShape(MAP + 'em', 'var(--uav-aspect, 2)');
/** Cut off at the box's edge, and as far past it as a line is thick. A browser that knows no such margin cuts at the edge. */
const CUT = `overflow: clip; overflow-clip-margin: ${token('stroke-width-rule')};`;
const css = `
.uav[data-layout="geo"] .uav-body { display: flex; flex-direction: column; }
.uav[data-layout="geo"] .uav-plot { ${shape.part} container-type: inline-size; }
.uav[data-layout="geo"] .uav-plot path { fill: var(--uav-paint); stroke: ${token('color-background')}; stroke-width: ${token('stroke-width-rule')}; vector-effect: non-scaling-stroke; stroke-linejoin: round; }
/* A region with no value is an outline, as its swatch is, and is drawn after every region that has one (paint). The
 * land that symbols stand on is a ground, and is filled. */
.uav[data-layout="geo"] .uav-plot path[data-none] { ${NO_VALUE.stroke} }
/* A region in the list is clicked to bring the map in to it, and clicked again, or the land about it, to take the map
 * back out. A border is one width at any size of map, in or out. What is outside the map's box is cut off, by the
 * part and not the SVG, and a line past the edge, so that the outline of a region that stands on the edge is whole. */
.uav[data-layout="geo"] .uav-plot { ${CUT} }
/* The edge of the region the keys chose, and of one that is selected, is drawn again over every region, since its
 * neighbours, drawn after it, lie on half of it. */
.uav[data-layout="geo"] .uav-plot .uav-over path { fill: none; pointer-events: none; }
.uav[data-layout="geo"] .uav-regions[data-hits] path { cursor: zoom-in; }
.uav[data-layout="geo"] svg[data-zoom] path { cursor: zoom-out; }
/* A region is a shape, so the outline of the one the keys chose is its edge. The pointer's wears none: the rest stand back (keys.ts). The list of regions is a group of the SVG, which
 * has no box of its own to outline, so the part wears the holder's for it. */
.uav[data-layout="geo"] .uav-plot path${IS.focus} { ${FOCUS.stroke} }
/* Nothing inside the SVG wears an outline of its own, the browser's ring among them: an outline there is drawn in
 * the SVG's units, which the map's box stretches, and comes out many times its width. */
.uav[data-layout="geo"] .uav-plot svg, .uav[data-layout="geo"] .uav-plot svg * { outline: none; }
.uav[data-layout="geo"] .uav-plot:has(.uav-regions:focus-visible) { ${FOCUS.inside} }
/* The symbols' holder lies over the regions, and only a symbol takes the pointer from them. */
/* What each place says, where a \`text\` layer lies over the map: the plot's own labels (core's OVER_MARKS), each in the
 * middle of its place. They are HTML over the picture, set by its whole box, so they stand down while the map is
 * brought in to one region. */
.uav[data-layout="geo"] .uav-point-labels span { translate: calc(-50% + var(--uav-nudge, 0px)) -50%; }
.uav[data-layout="geo"] .uav-plot:has(svg[data-zoom]) .uav-point-labels { visibility: hidden; }
.uav[data-layout="geo"] .uav-points { pointer-events: none; }
.uav[data-layout="geo"] .uav-points i { pointer-events: auto; }
.uav[data-layout="geo"] .uav-ramp:empty { display: none; }
.uav[data-layout="geo"] .uav-note { font-size: var(--uav-font-tick); block-size: calc(var(--uav-font-tick) * ${NOTE} / ${DRAWN.tick}); line-height: ${lineOf('tick', NOTE)}; overflow: hidden; white-space: nowrap; }
.uav[data-layout="geo"] .uav-note span { color: var(--uav-paint); }
.uav[data-layout="geo"] .uav-note:empty { display: none; }
/* In a box the part gives way to the height and its width follows, as a circle of arcs does. */
${IN_BOX} {
  .uav[data-layout="geo"] .uav-body { container-type: size; ${CUT} }
  .uav[data-layout="geo"] .uav-plot { ${shape.box} }
  .uav[data-layout="geo"] :is(.uav-note, .uav-ramp, .uav-size) { flex: none; }
}`;

/* Zoom. The map is one picture in a box 100 wide, and what shows of it is the SVG's viewBox: the whole of it, or the
 * box about one region. A click on a listed region goes in to it, and a click on it again, on anything else, or Escape
 * comes back out. Only a map whose regions are its list: on a map of symbols they are HTML over the picture, set by
 * its whole box, and would not follow.
 * ponytail: the pointer's and Escape's alone. A reader at the keys has the list, which says every region whole. */
interface Zoom { home: number[]; at: SVGGraphicsElement | null; frame: number }
const zooms = new WeakMap<SVGSVGElement, Zoom>();
const MOVE = 300;     // ms the map takes to go in or out
const LEAST = 14;     // the least of the picture's 100 a zoomed map is across, so a small country is not a blot

/** The box a map shows when it is brought in to a region: about the region's own box `b`, with room around it, in the
 * map's own shape and inside the map. */
export function zoomBox(b: { x: number; y: number; width: number; height: number }, [, , W, H]: number[]): number[] {
  const w = Math.min(W!, Math.max(LEAST, b.width * 1.5, b.height * 1.5 * (W! / H!))), h = w * H! / W!;
  const x = Math.max(0, Math.min(b.x + b.width / 2 - w / 2, W! - w)), y = Math.max(0, Math.min(b.y + b.height / 2 - h / 2, H! - h));
  return [x, y, w, h];
}
/** Take the map to a region, or back out, over a moment: at once with reduced motion, or when `now`. */
function zoomTo(svg: SVGSVGElement, at: SVGGraphicsElement | null, now = false): void {
  const z = zooms.get(svg);
  if (!z) return;
  z.at = at;
  cancelAnimationFrame(z.frame);
  if (at) svg.setAttribute('data-zoom', ''); else svg.removeAttribute('data-zoom');
  const v = svg.viewBox.baseVal, from = [v.x, v.y, v.width, v.height], to = at ? zoomBox(at.getBBox(), z.home) : z.home, began = performance.now();
  const still = now || !from[2] || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const step = () => {
    const t = still ? 1 : Math.min(1, (performance.now() - began) / MOVE), e = 1 - (1 - t) ** 3;
    svg.setAttribute('viewBox', from.map((f, i) => +(f + (to[i]! - f) * e).toFixed(3)).join(' '));
    z.frame = t < 1 ? requestAnimationFrame(step) : 0;
  };
  step();
}
/** Listen on a map's SVG, once: the SVG outlives every paint. */
function zoomable(svg: SVGSVGElement): Zoom {
  let z = zooms.get(svg);
  if (z) return z;
  zooms.set(svg, z = { home: [0, 0, 100, 50], at: null, frame: 0 });
  svg.addEventListener('click', (e) => {
    const region = (e.target as Element).closest<SVGGraphicsElement>('.uav-regions[data-hits] > path');
    zoomTo(svg, region && region !== z!.at ? region : null);
  });
  svg.addEventListener('keydown', (e) => { if (e.key === 'Escape' && z!.at) zoomTo(svg, null); });
  return z;
}

/** Keep the shape of each region that the keys chose or that is selected in the group that is drawn last, in the states
 * the region is in, so it wears there the edge the region wears: the chosen one last, over the rest. What the pointer
 * is over wears none, and a copy of it would only cover its neighbours' outlines. An SVG has no order but its
 * children's, and the regions keep theirs. Bound once: the SVG outlives every paint. */
const outlined = new WeakSet<SVGSVGElement>();
function outline(svg: SVGSVGElement, over: SVGElement): void {
  if (outlined.has(svg)) return;
  outlined.add(svg);
  const follow = () => {
    const on = Array.from(svg.querySelectorAll(`:scope > :not(.uav-over) > path:is(${IS.selected}, ${IS.focus})`)).sort((a, b) => +a.matches(IS.focus) - +b.matches(IS.focus));
    while (over.childElementCount > on.length) over.lastElementChild!.remove();
    on.forEach((el, i) => {
      const copy = over.children[i] ?? over.appendChild(svgOf('path'));
      attr(copy, 'd', el.getAttribute('d'));
      if (heldBy(copy) !== heldBy(el)) hold(copy, heldBy(el));
      copy.toggleAttribute(STATE.selected, el.hasAttribute(STATE.selected));
    });
  };
  new MutationObserver(follow).observe(svg, { subtree: true, attributes: true, attributeFilter: [STATE.interaction, STATE.focus, STATE.selected, 'd'] });
  follow();
}

/** The group of the map's SVG with this class, made on first use. */
function group(svg: Element, cls: string): SVGElement {
  let g = svg.querySelector<SVGElement>(':scope > .' + cls);
  if (!g) { g = svg.appendChild(svgOf('g')); g.setAttribute('class', cls); }
  return g;
}
export const geoPainter: LayoutPainter = {
  layout: 'geo',
  css,
  // The two keys in their shorter forms, under the mark's `guides` rule: they stay as long as the map does.
  fit: { guides: { ...RAMP_STRIP, ...SIZE_MOST } },

  // Labels over the map that would meet: the one that says less goes, as on a plot's points.
  measure(body) { measurePoints(body); },

  paint(body, scene) {
    const part = ensure(body, 'div', 'uav-plot'), aspect = scene.aspect ?? 2;
    let svg = part.querySelector<SVGSVGElement>(':scope > svg');
    if (!svg) svg = part.appendChild(svgOf('svg'));
    const zoom = zoomable(svg);
    zoom.home = [0, 0, 100, 100 / aspect];
    prop(part, '--uav-aspect', aspect);
    const shapes = scene.nodes.filter((n): n is PathNode => n.part === 'plot' && n.kind === 'path');
    const symbols = scene.nodes.filter((n): n is CircleNode => n.part === 'points' && n.kind === 'circle');
    // A region is in the list when the result has a row for it, unless a symbol stands on it and is.
    const listed = (n: PathNode) => n.row != null && !symbols.length;
    const regions = group(svg, 'uav-regions'), land = group(svg, 'uav-land'), over = group(svg, 'uav-over'), points = ensure(part, 'div', 'uav-points');
    land.setAttribute('aria-hidden', 'true'); over.setAttribute('aria-hidden', 'true');
    outline(svg, over);
    const shape = (el: HTMLElement | SVGElement, n: PathNode) => el.setAttribute('d', n.d ?? '');
    // A region's edge is in the ground's colour and lies on half of its neighbour's, so an outline is whole only where it
    // is drawn after the regions that are filled: last in the list, whose keys step by the rows, and in the land after it.
    const empty = (n: PathNode) => +(n.paint === 'seq.none');
    keyed(regions, shapes.filter(listed).sort((a, b) => empty(a) - empty(b)), () => 'path', shape);
    keyed(land, shapes.filter((n) => !listed(n)), () => 'path', shape);
    keyed(points, symbols, () => 'i', (el, n) => { prop(el, '--uav-x', n.x); prop(el, '--uav-t', n.y); prop(el, '--uav-size', n.size); });
    hits(regions, shapes.some(listed) ? 'y' : null); hits(points, symbols.length ? 'y' : null);
    paintLabels(part, scene);
    // The map stays where it was brought in to while its region is still in the list, and is whole otherwise.
    zoomTo(svg, zoom.at?.isConnected && zoom.at.closest('.uav-regions[data-hits]') ? zoom.at : null, true);

    // The note is read: it says what the map does not. It is made whether or not there is one, so it stays above the keys.
    keyed(ensure(body, 'div', 'uav-note'), scene.nodes.filter((n): n is TextNode => n.part === 'note' && n.kind === 'text'), () => 'span', text);
    paintRamp(body, scene); paintSize(body, scene);
  },
};

/** The painter of the mark registered under another name (`registerGeo(shapes, { name })`): the same painter, as the
 * layout of that name. Its fit rules are the mark's, which the element compiles itself.
 * ponytail: the stylesheet is written out again for each name. One sheet with a list of names if a page has many. */
export const geoPainterAs = (name: string): LayoutPainter => ({ ...geoPainter, layout: name, css: css.replaceAll('[data-layout="geo"]', '[data-layout="' + name + '"]') });

/** Register a painter for every name the mark is registered under (`registerGeo`): those so far, and each one after. */
export function registerGeoPainters(): void {
  eachGeoName((name) => registerPainter(name === 'geo' ? geoPainter : geoPainterAs(name)));
}
