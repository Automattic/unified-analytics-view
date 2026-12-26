import { pathD, type PathNode } from '@unified-analytics/core';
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
const MOVED = ['--uav-x', '--uav-w', '--uav-v', '--uav-v0', '--uav-t', '--uav-p', '--uav-x2', '--uav-t2'];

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
  .uav[data-moving] [data-key] { transition: ${MOVED.map((p) => p + ' ' + UPDATE).join(', ')}, opacity ${TOKEN('entrance')}; }
  /* Inline values are the end state, so the start has to outrank them. A bar grows from where it starts, a segment from nothing. */
  @starting-style {
    .uav[data-moving] [data-key] { opacity: 0 !important; }
    .uav[data-moving] :is(.uav-bars, .uav-band, .uav-row) > i { --uav-v: var(--uav-v0, 0) !important; }
    /* A slice opens between its neighbours (radial.ts), so it is there from the first, as strong as it will be. Its clock starts at nothing. */
    .uav[data-moving] .uav-radial > svg > [data-row] { opacity: var(--uav-o, 1) !important; --uav-p: 0 !important; }
  }
  /* Leaving. Only what is placed by a ratio is kept to fade: --uav-leaving says so, and settle() reads it. */
  .uav[data-moving] :is(.uav-plot, .uav-band, .uav-radial > .uav-dots) [data-exit],
  .uav[data-moving] .uav-radial > svg > [data-exit]:not([data-row]) { --uav-leaving: 1; opacity: 0 !important; pointer-events: none; transition: opacity ${EXIT}, --uav-v ${EXIT}; }
  /* A slice does not fade: it closes between its neighbours, as one that comes opens (radial.ts). */
  .uav[data-moving] .uav-radial > svg > [data-exit][data-row] { --uav-leaving: 1; pointer-events: none; }
  /* A line slides along with its rows, and what comes or goes does it past the sides of the plot (paired), but for a stroke's width at each. */
  .uav[data-moving][data-layout="cartesian"] .uav-plot > svg { clip-path: inset(-1em -0.15em); }
  .uav[data-moving] :is(.uav-bars, .uav-band) [data-exit] { --uav-v: var(--uav-v0, 0) !important; }
  /* An axis changes in order, so no two of its labels ever stand on each other: the ones that go leave at once, the
   * ones that stay move with the marks, and the new ones come in when that move is over. So do the names round a circle. */
  .uav[data-moving] :is(.uav-x-axis, .uav-y-axis, .uav-y-axis-2, .uav-rim) [data-key] { transition: ${MOVED.map((p) => p + ' ' + UPDATE).join(', ')}, opacity ${TOKEN('entrance')} ${token('motion-duration-update')}; }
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
  return to.map(({ x }) => {
    const i = from.findIndex((p) => p.x >= x), a = from[i - 1], b = from[i] ?? from[from.length - 1];
    const at = (of: (p: XV) => number) => (!b ? 0 : !a || b.x <= x ? of(b) : of(a) + (of(b) - of(a)) * (x - a.x) / (b.x - a.x));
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

/** Both ends of a morph from `from` to `n`, point for point. A line goes where its rows go: a row that both shapes have
 * goes from its old place to its new one, as its dot, its bar and its label do, so they never part on the way. A row
 * that only one of them has needs a place on the other:
 *
 *   in a plot     the place its x would have there, by where the rows about it went. That is on the other line, or past
 *                 its end, at its own value. So a longer or a shorter range slides the line along whole, and what comes
 *                 or goes does it past the side of the plot, where the stylesheet cuts it off.
 *   down a list   none: a row takes its place at once, and its bar with it, so the line does too and only values move.
 *   elsewhere     (about a centre, between two metrics, or where one row is all they share) the place of the row beside
 *                 it: one that comes opens out of the row before it, and one that goes closes onto the row after.
 *
 * With no row in common there is nothing to follow. The old shape is then read at the new places, or, where a line runs
 * in no order along x, point for point as they come.
 * ponytail: over bars a row's place is the middle of its band, and its line stops there. While rows slide in or out the
 * line runs on through the last half band to the plot's side, so that half band comes with the first frame or goes with
 * the last. A clip at the line's own end, if that is ever seen. */
export function paired(from: XV[], n: Pick<PathNode, 'points' | 'part'>): [XV[], XV[]] {
  const to: XV[] = n.points, ordered = n.part === 'plot' || n.part === 'track';
  // A point that is no row's is the end of an area's piece, where two lines cross (core's cut), and is known as the first
  // or the last. Points that share a row, as the two ends of a rule may, are known by their order.
  const known = (ps: XV[]) => { const by = new Map<string | number, XV>(ps.map((p, i) => [p.row ?? Math.sign(i), p])); return by.size === ps.length ? by : new Map(ps.map((p, i) => [i, p])); };
  const was = known(from), is = known(to), kept = [...is.keys()].filter((k) => was.has(k)), a = kept.map((k) => was.get(k)!), b = kept.map((k) => is.get(k)!);
  if (!kept.length) return [ordered ? resample(from, to) : to.map((t, i) => from[i] ?? from[from.length - 1] ?? t), to];
  if (n.part === 'track') return [resample(a.map((p, i) => ({ ...p, x: b[i]!.x })), to), to];
  const pairs: [XV, XV][] = [];
  if (n.part === 'plot' && kept.length > 1 && [a, b].every((ps) => ps.every((p, i) => !i || p.x > ps[i - 1]!.x))) {
    // An x of the one shape as the other has it: between the two rows about it, or on past the two at that end.
    const across = (x: number, a: XV[], b: XV[]) => {
      const at = a.findIndex((p) => p.x >= x), i = at < 0 ? a.length - 1 : Math.max(1, at), p = a[i - 1]!, q = b[i - 1]!;
      return q.x + (b[i]!.x - q.x) * (x - p.x) / (a[i]!.x - p.x);
    };
    const onto = (p: XV, a: XV[], b: XV[], line: XV[]): XV => {
      const x = across(p.x, a, b), on = x >= line[0]!.x && x <= line[line.length - 1]!.x;
      return { ...(on ? resample(line, [{ x, y: 0 }])[0]! : { ...p, x }), row: p.row, ...(p.w != null && { w: across(p.x + p.w / 2, a, b) - across(p.x - p.w / 2, a, b) }) };
    };
    was.forEach((p, k) => pairs.push([p, is.get(k) ?? onto(p, a, b, to)]));
    is.forEach((t, k) => { if (!was.has(k)) pairs.push([onto(t, b, a, from), t]); });
    pairs.sort((m, n) => m[0].x - n[0].x);
  } else {
    // The rows that go, by the kept row each came after. Between two kept rows, the ones that come are before the ones that go.
    const gone = new Map<string | number | undefined, XV[]>();
    let last: string | number | undefined, before = a[0]!;
    was.forEach((p, k) => { if (is.has(k)) last = k; else gone.set(last, (gone.get(last) ?? []).concat(p)); });
    last = undefined;
    const close = (onto: XV) => gone.get(last)?.forEach((p) => pairs.push([p, { ...onto, row: p.row }]));
    is.forEach((t, k) => { const p = was.get(k); if (p) { close(t); before = p; last = k; } pairs.push([before, t]); });
    close(b[b.length - 1]!);
  }
  return [pairs.map((m) => m[0]), pairs.map((m) => m[1])];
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

interface Morph { now: XV[]; from: XV[]; goal: XV[]; to: PathNode; frame: number; clock?: Animation | null | undefined }
const morphs = new WeakMap<Element, Morph>();

/** Set a path's shape. A new path, or one in a view that is not moving, takes it at once. A kept one goes there
 * from wherever it is now: `--uav-p` is given a new value, the stylesheet's transition on it is the clock, and each
 * frame draws the points that far along. With no transition (reduced motion, no registered property, a path a
 * rule has hidden) the first frame is the last. At rest `d` is core's own string. */
export function morph(el: SVGElement, n: PathNode): void {
  const m = morphs.get(el);
  if (!m || !el.closest('.uav[data-moving]')) {
    if (m?.frame) cancelAnimationFrame(m.frame);
    el.setAttribute('d', n.d ?? '');
    morphs.set(el, { now: n.points, from: n.points, goal: n.points, to: n, frame: 0 });
    return;
  }
  if (!m.frame && n.d === m.to.d) { m.to = n; return; }                  // at rest on this shape already: the same data again
  [m.from, m.goal] = paired(m.now, n); m.to = n; m.clock = undefined;
  el.style.setProperty('--uav-p', String(++turn));
  m.frame ||= requestAnimationFrame(() => step(el, m));
}
function step(el: SVGElement, m: Morph): void {
  // The clock is found once for a morph. Asking each frame flushes style after the path before has been redrawn.
  if (m.clock === undefined) m.clock = transitions(el).find((t) => (t as CSSTransition).transitionProperty === '--uav-p') ?? null;
  const p = m.clock?.effect?.getComputedTiming().progress ?? 1;
  m.now = p < 1 ? mix(m.from, m.goal, p, m.to.curve === 'radial') : m.to.points;
  el.setAttribute('d', (p < 1 ? pathD(m.now, m.to.curve, m.to.fill) : m.to.d) ?? '');
  m.frame = p < 1 ? requestAnimationFrame(() => step(el, m)) : 0;
}
