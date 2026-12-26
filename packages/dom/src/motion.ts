import { flatten, pathD, type PathNode } from '@unified-analytics/core';
import { FACES, token } from './tokens.ts';

/* Motion: what a data change animates. A resize animates nothing, because nothing here runs on one and a ratio
 * does not change with the room.
 *
 * Positions are registered custom properties, so an update is a CSS transition on them. An entering node starts
 * from `@starting-style` and a leaving one is kept, marked `data-exit`, until it has faded, or a slice of a circle
 * until it has closed. Both are the stylesheet's, timed by tokens, and both are scoped to `data-moving` on the figure:
 * the element sets it for a data change and settle() lifts it when the last transition is over, so a part a container
 * query brings back later does not fade in. A path's shape is the one thing CSS cannot move, so morph() redraws it
 * each frame, and takes each of its points where the marks of its row go (paired).
 *
 * What takes room in the flow (the number's lines, a row, a legend entry) leaves at once. So nothing kept for a
 * fade can change a size the measured pass reads. */

const TOKEN = (kind: string) => token('motion-duration-' + kind) + ' ' + token('motion-easing-' + kind);
const UPDATE = TOKEN('update'), EXIT = TOKEN('exit');
/** The ratios, and `--uav-p`, which a path's morph is timed by. */
const MOVED = ['--uav-x', '--uav-w', '--uav-v', '--uav-v0', '--uav-t', '--uav-p', '--uav-x2', '--uav-t2'], MOVES = MOVED.map((p) => p + ' ' + UPDATE).join(', ');

let registered = false;
/** Register them as numbers, which is what lets them animate. `@property` is ignored in a shadow root, so this is
 * on the document, which is why they carry a prefix. Where it fails, values still apply and nothing moves.
 * The faces are registered with them, as lengths that inherit: a face is then worked out where it is set, against
 * the view, and handed down as a size (view.ts). Where that fails each part works the token out for itself. */
export function register(): void {
  const add = (name: string, syntax: string, inherits: boolean, initialValue: string) => {
    try { CSS.registerProperty({ name, syntax, inherits, initialValue }); return true; }
    catch (e) { return (e as Error).name === 'InvalidModificationError'; }           // registered already
  };
  registered = MOVED.every((name) => add(name, '<number>', false, '0'));
  for (const face of FACES) add('--uav-font-' + face, '<length>', true, '0px');
  // The view's em, handed down as a size, for what is set in another face and must line up with the view (layout.ts).
  add('--uav-em', '<length>', true, '0px');
  // A node's own opacity, which Dimmed takes its share of (keys.ts). Not handed down: what is in a mark has its own.
  add('--uav-o', '<number>', false, '1');
  // How far a number in dots has run along its screen (dots.ts). A number, so that it moves and does not jump.
  add('--uav-s', '<number>', true, '0');
  add('--uav-e', '<number>', true, '0');
}

/** It joins the base sheet inside `@layer uav`. With reduced motion none of it applies, so nothing moves. */
export const MOTION_CSS = `
@media (prefers-reduced-motion: no-preference) {
  .uav[data-moving] [data-key] { transition: ${MOVES}, opacity ${TOKEN('entrance')}; }
  /* Inline values are the end state, so the start has to outrank them. A bar grows from where it starts, a segment from nothing. */
  @starting-style {
    .uav[data-moving] [data-key] { opacity: 0 !important; }
    .uav[data-moving] :is(.uav-bars, .uav-band, .uav-row) > i { --uav-v: var(--uav-v0, 0) !important; }
    /* A slice opens between its neighbours (radial.ts), so it is there from the first, as strong as it will be. Its clock
     * starts at nothing, as that of a line that comes does: it comes from where its rows were (paired). */
    .uav[data-moving] .uav-radial > svg > [data-row] { opacity: var(--uav-o, 1) !important; --uav-p: 0 !important; }
    .uav[data-moving] .uav-plot > svg > path { --uav-p: 0 !important; }
    /* A dot that comes along with its line, its label and a segment start where the point of their row does (along). */
    .uav[data-moving] .uav-plot [data-from] { --uav-x: var(--uav-from) !important; --uav-x2: var(--uav-from2) !important; }
  }
  /* Leaving. Only what is placed by a ratio is kept to fade: --uav-leaving says so, and settle() reads it. */
  .uav[data-moving] :is(.uav-plot, .uav-band, .uav-radial > .uav-dots) [data-exit],
  .uav[data-moving] .uav-radial > svg > [data-exit]:not([data-row]) { --uav-leaving: 1; opacity: 0 !important; pointer-events: none; transition: ${MOVES}, opacity ${EXIT}, --uav-v ${EXIT}; }
  /* A slice does not fade: it closes between its neighbours, as one that comes opens (radial.ts). */
  .uav[data-moving] .uav-radial > svg > [data-exit][data-row] { --uav-leaving: 1; pointer-events: none; }
  /* A line slides along with its rows, and what comes or goes does it past the sides of the plot (paired), but for a stroke's
   * width at each, or a dot's. Segments that lie under the bars are not cut, which would lift them over. What is out
   * there is no part of the plot's size: a page never scrolls for it. */
  .uav[data-moving][data-layout="cartesian"] .uav-plot { contain: layout; }
  .uav[data-moving][data-layout="cartesian"] .uav-plot > svg { clip-path: inset(-1em -0.15em); }
  .uav[data-moving][data-layout="cartesian"] .uav-plot > :is(.uav-dots, .uav-point-labels, .uav-ranges:not(:has(> [data-under]))) { clip-path: inset(-9em -1em); }
  .uav[data-moving] :is(.uav-bars, .uav-band) [data-exit] { --uav-v: var(--uav-v0, 0) !important; }
  /* An axis changes in order, so no two of its labels ever stand on each other: the ones that go leave at once, the
   * ones that stay move with the marks, and the new ones come in when that move is over. So do the names round a circle. */
  .uav[data-moving] :is(.uav-x-axis, .uav-y-axis, .uav-y-axis-2, .uav-rim) [data-key] { transition: ${MOVES}, opacity ${TOKEN('entrance')} ${token('motion-duration-update')}; }
  /* A change's arrow, every so often, goes the way it points: out of its box and in again from the other side, in
   * steps as the face's pixels are. Most of the time it stands still. */
  .uav-trend > b { animation: uav-beat-up 9s steps(6) var(--uav-beat, 0s) infinite; }
  .uav-trend[data-dir="down"] > b { animation-name: uav-beat-down; }
}
/* Half a space parts the arrow from its number: a whole one of a fixed-width face is a gap. It is half a figure's
 * width, which in such a face is half a space and in any other about a whole one, and the space that is written
 * after the arrow is in the box with it (dom.ts), at the end of its line, where it takes no room. */
.uav-trend { display: inline-block; overflow: hidden; block-size: 1lh; vertical-align: bottom; font-style: normal; margin-inline-end: 0.5ch; }
.uav-trend > b { display: block; font-weight: inherit; }
@keyframes uav-beat-up { 0%, 88% { translate: 0 0; } 94% { translate: 0 -100%; } 94.001% { translate: 0 100%; } 100% { translate: 0 0; } }
@keyframes uav-beat-down { 0%, 88% { translate: 0 0; } 94% { translate: 0 100%; } 94.001% { translate: 0 -100%; } 100% { translate: 0 0; } }`;

/** A point of a path: the row it is drawn from, where it is, for an area where it starts when that is not the bottom, and over bins how wide its step is. */
export interface XV { row?: string | undefined; x: number; y: number; y2?: number; w?: number }

/** `from`, read at each x of `to`: on the straight line between its points, and past its ends as they stand. */
export function resample(from: XV[], to: XV[]): XV[] {
  const based = from.some((p) => p.y2 != null);
  let i = 0;
  return to.map(({ x }) => {
    if (i && from[i - 1]!.x >= x) i = 0;                                 // the places run in order but for a line that does not
    while (i < from.length && from[i]!.x < x) i++;
    const a = from[i - 1], b = from[i] ?? a, at = (of: (p: XV) => number) => (!b ? 0 : !a || b.x <= x ? of(b) : of(a) + (of(b) - of(a)) * (x - a.x) / (b.x - a.x));
    return { x, y: at((p) => p.y), ...(based && { y2: at((p) => p.y2 || 0) }) };
  });
}
/** The points `p` of the way from one set to the other, point for point: where each is, how wide its step is, and where
 * it starts where either has a start, since a stacked area's floor is the series under it, which is on its way as well.
 * About a centre (`round`) a point goes straight to its place and not round to it, as the dot and the name beside it do. */
export function mix(from: XV[], to: XV[], p: number, round = false): XV[] {
  const way = (a: number, b: number) => a + (b - a) * p, turn = 2 * Math.PI;
  return to.map((t, i) => {
    const f = from[i]!, f0 = f.y2 || 0, t0 = t.y2 || 0;
    let x = way(f.x, t.x), y = way(f.y, t.y);
    if (round) {
      const across = way(f.y * Math.sin(f.x * turn), t.y * Math.sin(t.x * turn)), up = way(f.y * Math.cos(f.x * turn), t.y * Math.cos(t.x * turn));
      x = Math.atan2(across, up) / turn; y = Math.hypot(across, up);
    }
    return { row: t.row, x, y, ...((f0 || t0) && { y2: way(f0, t0) }), ...(t.w != null && { w: way(f.w ?? t.w, t.w) }) };
  });
}

/** Both ends of a morph from `was` to `n`, point for point. A line goes where its rows go: a row that both shapes have
 * goes from its old place to its new one, as its dot, its bar and its label do, so they never part on the way. A row
 * that only one of them has needs a place on the other:
 *
 *   in a plot     the place its x would have there, by where the rows about it went: the rows of every line in the plot
 *                 (`scale`), or this line's own. Past the side of the plot it keeps its own value, so a longer or a shorter
 *                 range slides every line along whole, one that is new and one that goes among them (their other shape is
 *                 then of no points), and what comes or goes does it where the stylesheet cuts it off. Inside the plot it is
 *                 on the other line, or at the end of it where that stops short.
 *   down a list   none: a row takes its place at once, and its bar with it, so the line does too and only values move.
 *   elsewhere     (about a centre, between two metrics, or where one row is all they share) the place of the row beside
 *                 it: one that comes opens out of the row before it, and one that goes closes onto the row after.
 *
 * With no row in common there is nothing to follow. The old shape is then read at the new places, or, where a line runs
 * in no order along x, point for point as they come. What lies between two rows goes with them (between): `was` has a
 * row at every `k`th point.
 * ponytail: over bars a row's place is the middle of its band, and its line stops there. While rows slide in or out the
 * line runs on through the last half band to the plot's side, so that half band comes with the first frame or goes with
 * the last. A clip at the line's own end, if that is ever seen. */
export function paired(was: XV[], n: Shape & { part: PathNode['part'] }, scale?: Scale, k = 1): [XV[], XV[]] {
  const from = was.filter((_, i) => i % k === 0), to: XV[] = n.points, line = fine(n, k), pairs: [XV, XV][] = [];
  // A point that is no row's is the end of an area's piece, where two lines cross (core's cut), and is known as the first
  // or the last. Points that share a row, as the two ends of a rule may, are known by their order.
  const name = (p: XV, i: number) => p.row ?? Math.sign(i), named = [from, to].every((ps) => new Set(ps.map(name)).size === ps.length);
  const known = (ps: XV[]) => new Map<string | number, XV>(ps.map((p, i) => [named ? name(p, i) : i, p]));
  const had = known(from), has = known(to), kept = [...has.keys()].filter((key) => had.has(key)), a = kept.map((key) => had.get(key)!), b = kept.map((key) => has.get(key)!);
  const own = [a, b].map((ps) => ps.filter((p) => p.row != null)) as [XV[], XV[]], along = n.part !== 'plot' ? null : scale ?? (slides(own) ? own : null);
  // Down a list, the line as it was, with its rows where they are now.
  const list = n.part === 'track', old = list && kept.length ? fine({ ...n, points: a.map((p, i) => ({ ...p, x: b[i]!.x })) }, k) : was;
  if (list || (!kept.length && !along)) {
    const at = list || n.part === 'plot' ? resample(old, to) : from;
    to.forEach((t, i) => pairs.push([at[i] ?? at[at.length - 1] ?? t, t]));
  } else if (along) {
    const [a, b] = along;
    // An x of the one shape as the other has it: between the two rows about it, or on past the two at that end.
    const across = (x: number, a: XV[], b: XV[]) => {
      const at = a.findIndex((p) => p.x >= x), i = at < 0 ? a.length - 1 : Math.max(1, at), p = a[i - 1]!, q = b[i - 1]!;
      return q.x + (b[i]!.x - q.x) * (x - p.x) / (a[i]!.x - p.x);
    };
    const onto = (p: XV, a: XV[], b: XV[], line: XV[]): XV => {
      const x = across(p.x, a, b), near = Math.min(Math.max(x, line[0]?.x ?? x), line[line.length - 1]?.x ?? x);
      const on = line.length && (near === x || (x >= 0 && x <= 1));
      return { ...(on ? resample(line, [{ x: near, y: 0 }])[0]! : { ...p, x }), row: p.row, ...(p.w != null && { w: across(p.x + p.w / 2, a, b) - across(p.x - p.w / 2, a, b) }) };
    };
    had.forEach((p, key) => pairs.push([p, has.get(key) ?? onto(p, a, b, line)]));
    has.forEach((t, key) => { if (!had.has(key)) pairs.push([onto(t, b, a, was), t]); });
    pairs.sort((m, n) => m[0].x - n[0].x || m[1].x - n[1].x);
  } else {
    // The rows that go, by the kept row each came after. Between two kept rows, the ones that come are before the ones that go.
    const gone = new Map<string | number | undefined, XV[]>();
    let last: string | number | undefined, before = a[0]!;
    had.forEach((p, key) => { if (has.has(key)) last = key; else gone.set(last, (gone.get(last) ?? []).concat(p)); });
    last = undefined;
    const close = (onto: XV) => gone.get(last)?.forEach((p) => pairs.push([p, { ...onto, row: p.row }]));
    has.forEach((t, key) => { const p = had.get(key); if (p) { close(t); before = p; last = key; } pairs.push([before, t]); });
    close(b[b.length - 1]!);
  }
  return between(pairs, [old, line], k);
}
/** Both ends of a morph with what lies between their rows, in `k` stretches from each to the next. There a line bends (fine),
 * and each end has the bend of its own line, or past the end of that, the bend the other has there. So a stretch
 * slides whole, and joins on to the end of the line wherever that goes. */
function between(rows: [XV, XV][], lines: [XV[], XV[]], k: number): [XV[], XV[]] {
  const ends = ([0, 1] as const).map((end) => {
    const line = lines[end], straight = rows.flatMap((row, i): XV[] => {
      const q = row[end], p = rows[i - 1]?.[end], way = (a: number, b: number, j: number) => a + (b - a) * j / k;
      return p ? Array.from({ length: k }, (_, j) => (j + 1 < k ? { x: way(p.x, q.x, j + 1), y: way(p.y, q.y, j + 1), y2: way(p.y2 || 0, q.y2 || 0, j + 1) } : q)) : [q];
    });
    return { straight, bend: resample(line, straight).map((on, i) => { const p = straight[i]!; return line.length && p.x >= line[0]!.x && p.x <= line[line.length - 1]!.x ? { y: on.y - p.y, y2: (on.y2 || 0) - (p.y2 || 0) } : null; }) };
  });
  const [from, to] = ends.map(({ straight, bend }, end) => straight.map((p, i) => { const by = i % k ? bend[i] ?? ends[1 - end]!.bend[i] : null; return by ? { x: p.x, y: p.y + by.y, y2: (p.y2 || 0) + by.y2 } : p; }));
  return [from!, to!];
}

/** Rows as a plot had them and as it has them, in its order: what it slides along by. */
export type Scale = readonly [XV[], XV[]];
/** Whether two sets of the same rows are a scale to slide along: two rows or more, in one order across. */
const slides = (scale: Scale): boolean => scale.every((ps) => ps.length > 1 && ps.every((p, i) => !i || p.x > ps[i - 1]!.x));
/** The scale a plot's lines slide along together: every row that one of the lines there `was` is drawn through and one of
 * `paths` will be. None where there is nothing to slide along: a view at rest, or two answers with no two rows in common. */
export function scaleOf(was: { to: PathNode; now: XV[] }[], paths: PathNode[]): Scale | undefined {
  const rows = (lines: typeof was) => new Map(lines.filter((n) => n.to.part === 'plot' && n.to.curve).flatMap((n) => n.now.filter((p) => p.row != null).map((p) => [p.row, p])));
  const had = rows(was), has = rows(paths.map((to) => ({ to, now: to.points })));
  const kept = [...has.keys()].filter((k) => had.has(k)).sort((a, b) => had.get(a)!.x - had.get(b)!.x), scale = [kept.map((k) => had.get(k)!), kept.map((k) => has.get(k)!)] as const;
  return slides(scale) ? scale : undefined;
}

let turn = 0;

/** Before a paint. Only a data change within the same layout moves: not the first paint, not a change of layout. */
export function begin(fig: HTMLElement, moving: boolean): void {
  if (moving && registered) fig.dataset.moving = String(++turn); else delete fig.dataset.moving;
}

/** A node whose key has gone. Where nothing moves it goes now. Otherwise it is marked, and settle() says when. */
export function leave(el: Element): void {
  if (el.closest('.uav[data-moving]')) el.setAttribute('data-exit', ''); else el.remove();
}

const transitions = (el: Element, subtree = false) => el.getAnimations({ subtree }).filter((a) => a instanceof CSSTransition);
const over = (a: Animation[]) => Promise.allSettled(a.map((t) => t.finished));

/** After a paint and before the measured pass. A leaving node the stylesheet does not fade goes here, so the pass
 * never reads one. The rest go when their fade ends or is cancelled, and `data-moving` when nothing moves. */
export function settle(fig: HTMLElement): void {
  const run = fig.dataset.moving;
  if (!run) return;
  // Every leaving node is read before any is removed, and the transitions are asked for once: a removal between two
  // reads lays the page out again for each node, and a node's own getAnimations() slows with every transition running.
  const fades = new Map<Element, Animation[]>();
  for (const t of transitions(fig, true)) { const e = t.effect as KeyframeEffect | null; if (e?.target && !e.pseudoElement) fades.set(e.target, (fades.get(e.target) ?? []).concat(t)); }
  const leaving = Array.from(fig.querySelectorAll('[data-exit]'), (el) => [el, getComputedStyle(el).getPropertyValue('--uav-leaving') ? fades.get(el) ?? [] : []] as const);
  for (const [el, fading] of leaving) {
    // A key that comes back takes its element back, and the mark with it. One that a later change sent somewhere else, as
    // it does a slice still closing, is that change's to remove: the clock this one waited on ended there.
    if (fading.length) over(fading).then(() => { if (el.hasAttribute('data-exit') && (fig.dataset.moving ?? run) === run) el.remove(); }); else el.remove();
  }
  // Again when they end: the measured pass can bring a part in after this.
  const rest = (): void => {
    if (fig.dataset.moving !== run) return;
    const moving = transitions(fig, true);
    if (moving.length) over(moving).then(rest); else delete fig.dataset.moving;
  };
  rest();
}

/** For an animation that plays once: a line drawing in when its plot loads, a character of the number rolling to
 * the next. The element carries attributes the stylesheet animates by, and they come off when what they started is
 * over, or at once where nothing started: a part a fit rule has hidden, reduced motion, no frames. So a part that
 * a resize brings back later stands as it is and does not play again. */
export function once(el: Element, attrs: string[]): void {
  const done = () => { for (const a of attrs) el.removeAttribute(a); };
  if (typeof requestAnimationFrame !== 'function') { done(); return; }
  if (!onces.length) requestAnimationFrame(playOnce);
  onces.push([el, done]);
}
/** End now what once() was asked to play inside `root`, before a frame has started it: for a view painted where no one
 * sees it. A page of views coming in had a line drawing and a number rolling in every one, and each frame redrew them all. */
export function still(root: Node): void {
  for (let i = onces.length - 1; i >= 0; i--) if (root.contains(onces[i]![0])) onces.splice(i, 1)[0]![1]();
}
// Every element asked about in a frame is read before any is written: a removal between two reads lays the page out
// again for each, and on a page of many views that is a layout of the whole page for every number and every line.
const onces: [Element, () => void][] = [];
// And the animations are asked for once for each view's root, not once for each element: each asking goes through every
// animation on the page, and while a page of views comes in, each has a line drawing and a number rolling.
function playOnce(): void {
  const batch = onces.splice(0), roots = new Map<Node, CSSAnimation[]>();
  const playing = batch.map(([el]) => {
    const root = el.getRootNode();
    let all = roots.get(root);
    if (!all) roots.set(root, all = (root instanceof ShadowRoot || root instanceof Document ? root.getAnimations() : []).filter((a): a is CSSAnimation => a instanceof CSSAnimation));
    return all.filter((a) => { const t = (a.effect as KeyframeEffect | null)?.target; return !!t && el.contains(t); });
  });
  batch.forEach(([, done], i) => { if (playing[i]!.length) over(playing[i]!).then(done); else done(); });
}

/** A path's morph: where it was `last` to be, and from where to where it goes `now`. */
interface Morph { last: XV[]; now: XV[]; from: XV[]; goal: XV[]; to: PathNode; k: number; frame: number; clock?: Animation | null | undefined }
const morphs = new WeakMap<Element, Morph>();
/** The paths that stand under `holder` before it is painted, where the view is moving: not the ones already on their way out. */
export const standing = (holder: Element): Morph[] => (holder.closest('.uav[data-moving]') ? Array.from(holder.children).flatMap((el) => (el.hasAttribute('data-exit') ? [] : morphs.get(el) ?? [])) : []);

type Shape = { points: XV[]; curve?: PathNode['curve'] | undefined };
/** A shape's points for a morph to start or to end on, with a row at every `k`th. A smoothed line is taken as straight
 * stretches along its own curve, `k` from each row to the next (core's `flatten`): a curve bends at its end by where it
 * ends, so with the rows that come or go past the plot's side it is another curve, and the line would jump in its first
 * frame or its last. */
export const fine = ({ points: ps, curve }: Shape, k: number): XV[] => (k < 2 || curve !== 'monotone' || ps.length < 2 ? ps : flatten(ps, k).map((p, i) => (i % k ? p : ps[i / k]!)));
/** How many stretches: more where there are fewer rows, so that none is over a third of a px off its curve on a plot 800 px wide. */
const stretches = (rows: number): number => Math.ceil(Math.sqrt(2000 / Math.max(1, rows - 1)));

/** Set a path's shape. In a view that is not moving it takes it at once, and so does a new path with no scale to slide
 * in along (`scaleOf`). Any other goes there from wherever it is now, and a new one from where its rows were:
 * `--uav-p` is given a new value, the stylesheet's transition on it is the clock, and each frame draws the points that
 * far along. With no transition (reduced motion, no registered property, a path a rule has hidden) the first frame is
 * the last. At rest `d` is core's own string. */
export function morph(el: SVGElement, n: PathNode, scale?: Scale): void {
  const m = morphs.get(el);
  if (!el.closest('.uav[data-moving]') || !(m || scale)) {
    if (m?.frame) cancelAnimationFrame(m.frame);
    el.setAttribute('d', n.d ?? '');
    morphs.set(el, { last: n.points, now: n.points, from: n.points, goal: n.points, to: n, k: 0, frame: 0 });
    return;
  }
  if (m && !m.frame && n.d === m.to.d) { m.to = n; return; }             // at rest on this shape already: the same data again
  go(el, m, n, n.points, scale);
}
/** Slide a line of a plot that is leaving along with the rest, while it fades: to where its rows would be. */
export function away(el: SVGElement, scale: Scale): void {
  const m = morphs.get(el);
  if (m?.to.part === 'plot') go(el, m, m.to, [], scale);
}
/** Send what comes or goes in a plot along with its lines, once they are painted: a dot, its label or a segment moves
 * across by as much as the point of its row does, so the two never part. One that goes does it while it fades, and one
 * that comes starts out there, by the stylesheet (`data-from`). `had` is what the plot held before it was painted. Up
 * and down each keeps its own value. */
export function along(plot: Element, had: ReadonlySet<Element>): void {
  const goes = new Map<string | undefined, number>(), comes = new Map<string | undefined, number>();
  for (const el of Array.from(plot.querySelectorAll(':scope > svg > path'))) {
    const m = morphs.get(el);
    if (!m?.frame || m.to.part !== 'plot') continue;
    const last = new Map(m.last.map((p) => [p.row, p.x]));
    m.goal.forEach((p, i) => { if (p.row == null) return; comes.set(p.row, m.from[i]!.x - p.x); if (last.has(p.row)) goes.set(p.row, p.x - last.get(p.row)!); });
  }
  for (const el of Array.from(plot.querySelectorAll<HTMLElement>(':scope > :is(.uav-dots, .uav-ranges, .uav-point-labels) > [data-row]'))) {
    const out = el.hasAttribute('data-exit'), by = out ? goes.get(el.dataset.row) : had.has(el) ? undefined : comes.get(el.dataset.row);
    el.toggleAttribute('data-from', by != null && !out);
    if (by == null) continue;
    for (const [end, from] of [['--uav-x', '--uav-from'], ['--uav-x2', '--uav-from2']] as const) {
      const x = el.style.getPropertyValue(end);
      if (x) el.style.setProperty(out ? end : from, String(Number(x) + by));
    }
  }
}
/* One on its way keeps the stretches it has, so its rows are found again. A row it passed on the way stays with it
 * until it is at rest. ponytail: so rows gather for as long as changes come faster than a move is over. */
function go(el: SVGElement, was: Morph | undefined, n: PathNode, points: PathNode['points'], scale?: Scale): void {
  const k = was?.frame ? was.k : n.curve === 'monotone' ? stretches(Math.min(n.points.length, was?.to.points.length || Infinity)) : 1;
  const [from, goal] = paired(!was ? [] : was.frame ? was.now : fine(was.to, k), { ...n, points }, scale, k);
  const m = was ?? { last: [], now: from, from, goal: [], to: n, k, frame: 0 };
  if (!was) { morphs.set(el, m); el.setAttribute('d', drawn(from, n)); }
  // Where a line that goes ends up is its rows and their curve, as any shape at rest is: it may be asked back while it fades.
  Object.assign(m, { last: m.goal, now: from, from, goal, to: points.length ? n : { ...n, points: goal.filter((_, i) => i % k === 0), d: drawn(goal, n) }, k, clock: undefined });
  el.style.setProperty('--uav-p', String(++turn));
  m.frame ||= requestAnimationFrame(() => step(el, m));
}
const drawn = (points: XV[], { curve, fill }: PathNode): string => pathD(points, curve === 'monotone' ? undefined : curve, fill) ?? '';
function step(el: SVGElement, m: Morph): void {
  // The clock is found once for a morph. Asking each frame flushes style after the path before has been redrawn.
  if (m.clock === undefined) m.clock = transitions(el).find((t) => (t as CSSTransition).transitionProperty === '--uav-p') ?? null;
  const p = m.clock?.effect?.getComputedTiming().progress ?? 1;
  m.now = p < 1 ? mix(m.from, m.goal, p, m.to.curve === 'radial') : m.to.points;
  el.setAttribute('d', p < 1 ? drawn(m.now, m.to) : m.to.d ?? '');
  m.frame = p < 1 ? requestAnimationFrame(() => step(el, m)) : 0;
}
