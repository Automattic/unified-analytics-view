import { AXES_HEIGHT, FROM_TOP, em } from '../layout.ts';
import { PLOT_TOP, POINT_INSET, RAMP_BLOCK, SIZE_KEY_BLOCK, dotRadius, type CircleNode, type PathNode, type Scene, type SceneNode, type TextNode } from '@unified-analytics/core';
import { attr, ensure, keyed, prop, text } from '../dom.ts';
import { token } from '../tokens.ts';
import { RULE } from '../chrome/rule.ts';
import { thinLabels } from '../measure.ts';
import { away, morph, scaleOf, standing } from '../motion.ts';
import { ANCHOR, LABEL, cut, settleFree } from '../chrome/label.ts';
import { DOT } from '../chrome/swatch.ts';
import { centred } from '../chrome/tip.ts';
import { unitDot } from '../chrome/unit.ts';
import { ARROWS } from '../rove.ts';

/* What a plot gains with `dot`, with `text` on its points, and with a metric on x: dots, the labels on them, the key
 * to their sizes (the chrome's), and a rule that stands at a value on x. It is the cartesian layout's, kept in a file of its own:
 * cartesian.ts adds POINTS_CSS and POINTS_FIT to its own and calls paintPoints, the key's painter and measurePoints.
 *
 * Dots are HTML placed by custom properties, as bars are. A dot's size is a step in the scene. How big a step is, in
 * pixels, is core's (dotRadius), which DOT reads back: 0.675 em across at the first and 0.375 more with each, and 0.45 for a dot with no size.
 *
 *   .uav-plot
 *     .uav-dots              dots on a time or category axis. The plot's own hit targets step through them
 *     .uav-points            dots at two metrics. They are their own targets, in two dimensions: data-hits="xy".
 *                            Where a line joins them they are stepped through in its order: data-hits="path"
 *     .uav-point-labels      a label on each point. The measured pass hides the ones that collide
 *   .uav-size                the key to sizes, under the plot (chrome/size.ts) */
/** How far a point's label stands clear of its dot, in em of the view's type. */
const CLEAR = 0.15;
/** A note: the label of a dot `at` a value, an author's words, which the scene sets in the label face. A value on a
 * point is in the tick face and is short. A note may be a phrase, so it has more room before it is cut, and never more
 * than a share of the plot, so a narrow plot cuts it sooner. Cut, it is still said whole wherever its row is named.
 * Figma: the `Point note` set, Place = Over | Under. */
const NOTE = '.uav-point-labels span.uav-f-label', NOTE_CUT = 'min(24ch, 45%)';
export const POINTS_CSS = `
.uav-dots, .uav-points, .uav-point-labels { position: absolute; inset: 0; }
.uav-body[data-scale="point"] :is(.uav-dots, .uav-point-labels) { inset-inline: ${POINT_INSET}em; }
/* The holder of points lies over the plot's own hit targets, so only its dots take the pointer. */
.uav-dots, .uav-points, .uav-point-labels { pointer-events: none; }
.uav-points i { pointer-events: auto; }
/* A plot with no points has the holder and nothing in it, and a holder of nothing takes no box: the rule that takes
 * the points is for a plot that has them (core's \`points\` rule, \`has\`), and is not asked of this one. The same of the
 * labels' holder, which a grid has too. */
:is(.uav-points, .uav-point-labels):empty { display: none; }
/* A point of a line that has no dot drawn on it: there to be pointed at and stepped to, and it wears only the outline. */
.uav-points i[data-bare] { background: none; }
:is(.uav-dots, .uav-points) i { position: absolute; inset-inline-start: calc(var(--uav-x) * 100%); inset-block-start: ${FROM_TOP}; translate: -50% -50%;
  inline-size: ${DOT}; block-size: ${DOT}; border-radius: 50%; background: var(--uav-paint); }
/* A label sits above its point, clear of the dot. --uav-nudge is the measured pass's: what keeps it inside the plot. */
.uav-point-labels span { position: absolute; inset-inline-start: calc(var(--uav-x) * 100%); inset-block-start: ${FROM_TOP};
  translate: calc(${ANCHOR.middle} + var(--uav-nudge, 0px)) calc(-100% - ${em(CLEAR)} - ${DOT} / 2); ${LABEL} ${cut('14ch')} }
${NOTE} { max-inline-size: ${NOTE_CUT}; }
/* A note with no room over its point, at the top of the plot, stands under it: the measured pass says which (data-under). */
.uav-point-labels span[data-under] { translate: calc(${ANCHOR.middle} + var(--uav-nudge, 0px)) calc(${em(CLEAR)} + ${DOT} / 2); }
/* A rule at a value on x stands the height of the plot, and its label sits beside it at the top. */
.uav-line[data-upright] { inset-block: 0; inset-inline: calc(var(--uav-x) * 100%) auto; inline-size: ${RULE}; block-size: auto; translate: -50%; --uav-rule-way: 0deg; }
.uav-refs span[data-upright] { inset-inline: calc(var(--uav-x) * 100%) auto; translate: 0.5em 0; padding: 0; max-inline-size: calc((1 - var(--uav-x)) * 100% - 0.5em); }
.uav-refs span[data-upright][data-anchor="end"] { translate: calc(${ANCHOR.end} - 0.5em) 0; max-inline-size: calc(var(--uav-x) * 100% - 0.5em); }
/* The key to sizes takes a row of its own under whatever else the body holds, and the view is that much taller for it. */
.uav[data-layout="cartesian"][data-parts~="size"] { --uav-body-block: calc(${AXES_HEIGHT} + ${SIZE_KEY_BLOCK}em); }
/* And by the ramp's line as well, where dots are painted by one metric and sized by another. */
.uav[data-layout="cartesian"][data-parts~="size"][data-parts~="ramp"] { --uav-body-block: calc(${AXES_HEIGHT} + ${+(SIZE_KEY_BLOCK + RAMP_BLOCK).toFixed(4)}em); }
.uav[data-layout="cartesian"] .uav-size { grid-column: 1 / -1; }`;

/* A plot of points has no sparkline form. Under its `points` rule the body goes whole, and the number that the rule
 * shows stands alone, as it does under `marks`. Both ask for dots in `.uav-points`, so no other plot is touched. */
/** Dots of one size, where a rule takes the key to their sizes with the axes (`dots: one`): each is the dot that has no
 * size, whole, as the scene draws one. Declarations for the plot's dots, over what each wrote on itself. */
export const ONE_SIZE = '--uav-size: initial !important; opacity: 1 !important;';
export const POINTS_FIT: Record<string, Record<string, string>> = {
  points: { '.uav-body:has(.uav-points > i)': 'display: none;', '.uav-number:has(~ .uav-body .uav-points > i)': 'margin: 0;' },
};

/** Where an arrow key moves to among points in two dimensions, from `at` (-1 when none is chosen): the nearest point
 * on the side the arrow points to, where a point off to one side counts as twice as far. It stops where there is
 * none, as a step along one axis stops at its end. From nothing, any arrow takes the first point. Null when the key
 * is not an arrow. `y` runs down the page.
 * A proposal. Version 4 of @automattic/charts has no keyboard model for points in two dimensions, and this one is
 * not confirmed (chart-coverage-plan, section 6, still open). */
export function nearest(key: string, at: number, points: { x: number; y: number }[]): number | null {
  const d = ARROWS[key];
  if (!d || !points.length) return null;
  const from = points[at];
  if (!from) return 0;
  let best = at, least = Infinity;
  points.forEach((p, i) => {
    const dx = p.x - from.x, dy = p.y - from.y, across = Math.abs(dx * d[1] + dy * d[0]);
    // Points in one place are told apart by their order, so each can still be reached.
    const along = dx || dy ? dx * d[0] + dy * d[1] : (i - at) * (d[0] + d[1]) * Number.EPSILON;
    if (along > 0 && along + 2 * across < least) { least = along + 2 * across; best = i; }
  });
  return best;
}

const num = (el: HTMLElement, name: string) => Number(el.style.getPropertyValue(name));

/** Its share of the measured pass: each label is kept inside the plot, a note under its point where it has no room
 * over it, and where two would collide the one of lower rank gives way, as every label does (chrome/label.ts): a name
 * to its marker, and a value, whose dot stands in for it, given up. Each is placed from its ratios, not read where it stands: a label may be on its way.
 * ponytail: a label avoids other labels only, and never moves up or down to make room. A first cut, and not the
 * answer to label collision (reference, Open 5). */
export function measurePoints(body: HTMLElement): void {
  const holder = body.querySelector<HTMLElement>('.uav-point-labels');
  if (!holder) return;
  thinLabels(holder, ':scope > span:not([data-exit])', (labels) => {
    // The holder is set in the view's face, so its font size is the view's em: what a dot and the gap over it are in.
    const room = holder.getBoundingClientRect(), unit = parseFloat(getComputedStyle(holder).fontSize);
    const gone = settleFree(labels, (el) => {
      const r = el.getBoundingClientRect(), c = num(el, '--uav-x') * room.width, mid = c - r.width / 2, x = centred(c, r.width, 0, room.width);
      prop(el, '--uav-nudge', x - mid + 'px');
      // Over its point, clear of the dot. A note that would stand out of the room over the plot there (PLOT_TOP) stands under its point, where the plot has the room under it.
      const at = (1 - num(el, '--uav-t')) * room.height, clear = (CLEAR + dotRadius(num(el, '--uav-size') || undefined)) * unit, under = el.classList.contains('uav-f-label') && at - clear - r.height < -PLOT_TOP * unit && at + clear + r.height <= room.height;
      el.toggleAttribute('data-under', under);
      return { x, y: under ? at + clear : at - clear - r.height, w: r.width, h: r.height, rank: Number(el.dataset.rank) || 0 };
    }, CLEAR * unit);
    // One kept whole that was nudged in off its own place is moved, as the rules say it, for explain().
    labels.forEach((el, i) => { if (!gone[i] && !el.dataset.label && Math.abs(num(el, '--uav-nudge')) >= 0.5) el.setAttribute('data-label', 'moved'); });
    return gone;
  });
}

/** A target for each row a joining line passes through, once, where it has a row: what stands in for dots that no layer drew. */
export function pathTargets(paths: PathNode[]): CircleNode[] {
  const at = new Map<string, CircleNode>();
  for (const n of paths) for (const p of n.points) if (p.row != null && !at.has(p.row)) at.set(p.row, { key: 'at:' + p.row, part: 'points', kind: 'circle', pulse: false, x: p.x, y: p.y, row: p.row, ...(n.series != null && { series: n.series }), paint: n.paint, layer: 'guide' });
  return [...at.values()];
}

// A line of one point is a dot, the round end of a stroke of no length. It takes no dash, its series' pattern among
// them (chrome/pattern.ts): a dash has nothing to run along there, and would leave the point undrawn.
const lone = (n: PathNode) => !n.fill && n.points.length === 1;
/** A path for each line and area of `paths`, under `holder`, which is an SVG of a 100 by 100 box or a group in one: the
 * one painter of a path, for a plot's lines and for the ones a list has down its rows. */
export function paintPaths(holder: Element, paths: PathNode[]): void {
  const scale = scaleOf(standing(holder), paths);
  keyed(holder, paths, () => 'path', (el, n) => {
    morph(el as SVGElement, n, scale); el.toggleAttribute('data-fill', !!n.fill);
    // A scene's width is a weight, against the 2 it gives a line of the data: the line token is that line's width here,
    // and a comparison's or a rule's is the same share of it.
    prop(el, 'stroke-width', n.fill || !n.width ? null : `calc(${token('stroke-width-line')} * ${n.width / 2})`); prop(el, 'stroke-dasharray', n.dash ?? (lone(n) ? 'none' : null));
  });
  if (scale) for (const el of Array.from(holder.children)) if (el.hasAttribute('data-exit')) away(el as SVGElement, scale);
}

/** A label for each place the scene has one at, in a holder over the marks: for any layout whose marks stand at a
 * place in a box, a plot's points and a grid's pairs. `sizes` are the dots' own, by row, for a label that keeps clear of one. */
export function paintLabels(plot: HTMLElement, scene: Scene, sizes?: Map<string | undefined, number | undefined>): void {
  const labels = ensure(plot, 'div', 'uav-point-labels');
  labels.setAttribute('aria-hidden', 'true');
  keyed(labels, scene.nodes.filter((n): n is TextNode => n.part === 'point-labels' && n.kind === 'text'), () => 'span', (el, n) => {
    text(el, n); prop(el, '--uav-x', n.x); prop(el, '--uav-t', n.y); prop(el, '--uav-size', sizes?.get(n.row)); el.toggleAttribute('data-halo', !!n.halo);
  });
}

/** Paint them, after the plot's own parts. `plot` is the cartesian layout's `.uav-plot`. */
export function paintPoints(plot: HTMLElement, scene: Scene): void {
  const nodes = scene.nodes, dots = (part: string) => nodes.filter((n): n is CircleNode => n.part === part && n.kind === 'circle');
  const dot = (el: HTMLElement | SVGElement, n: CircleNode) => { prop(el, '--uav-x', n.x); prop(el, '--uav-t', n.y); prop(el, '--uav-size', n.size); unitDot(el, n); };
  const drawn = dots('points'), sizes = new Map(drawn.concat(dots('plot')).map((n) => [n.row, n.size]));
  // Dots of every row say so, and wear Selected for their points (keys.ts, EVERY_DOT). Where only some rows have one, a dot `at`
  // a value among them, a selected point keeps its share's frame. A unit's glyphs are counted, and a row may have none.
  const own = dots('plot'), every = own.some((n) => n.w != null) || new Set(own.map((n) => n.row)).size >= (scene.rows?.length ?? 0), all = ensure(plot, 'div', 'uav-dots');
  keyed(all, own, () => 'i', dot); all.toggleAttribute('data-every', every);
  // A line that joins the points of two metrics (core puts its path in their part). Where no layer draws a dot on them,
  // each point of the line is a target all the same, with nothing painted: there is still a point to step to and read.
  const joined = nodes.filter((n): n is PathNode => n.part === 'points' && n.kind === 'path'), bare = drawn.length ? [] : pathTargets(joined);
  const points = drawn.concat(bare);
  // Points at two metrics are their own hit targets. The plot's layer of them, which tiles it along x, stands down.
  // Joined by a line they are stepped through in the line's order, which is the rows'. Loose, by which is nearest (keys.ts).
  const holder = ensure(plot, 'div', 'uav-points');
  keyed(holder, points, () => 'i', (el, n) => { dot(el, n); el.toggleAttribute('data-bare', bare.includes(n)); });
  attr(holder, 'data-hits', points.length ? (joined.length ? 'path' : 'xy') : null);
  if (points.length) plot.querySelector(':scope > .uav-hits')?.removeAttribute('data-hits');

  paintLabels(plot, scene, sizes);

  // The layout painted every rule as a line across the plot. One at a value on x is stood up, and its label with it.
  const upright = new Map(nodes.filter((n: SceneNode) => n.part === 'plot' && (n.kind === 'line' || n.kind === 'text') && n.x != null).map((n) => [n.key, n as TextNode]));
  for (const el of plot.querySelectorAll<HTMLElement>('.uav-refs > [data-key]')) {
    const n = upright.get(el.dataset.key!);
    el.toggleAttribute('data-upright', n != null); prop(el, '--uav-x', n?.x); attr(el, 'data-anchor', n?.kind === 'text' ? n.anchor : null);
  }
}
