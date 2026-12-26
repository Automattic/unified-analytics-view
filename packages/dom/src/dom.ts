import type { SceneNode, TextNode } from '@unified-analytics/core';
import { dots } from './dots.ts';
import { leave } from './motion.ts';
import { named, namedText, token, TOKENS } from './tokens.ts';

/* How the painter touches the document. Everything goes through the object model, as a strict content
 * security policy asks: createElement, never innerHTML; style.setProperty, never a style attribute in markup. */
const SVG = 'http://www.w3.org/2000/svg';

/* A scene's paint tokens, as the public tokens they read (tokens.ts). */
const PAINT: Record<string, string> = {
  ink: 'label', 'ink.muted': 'label-secondary', grid: 'grid', axis: 'axis-x', rule: 'annotation', compare: 'comparison',
  'delta.good': 'delta-good', 'delta.bad': 'delta-bad', delta: 'trend-neutral', live: 'live',
  'band.1': 'band-1', 'band.2': 'band-2', 'band.3': 'band-3',
};
/* A spec can name its own paint, so the name is reduced to what a custom property may hold. */
const nameOf = (paint: string) => 'color-' + String(paint).replace(/[^\w-]/g, '-');
/** The custom property a paint token reads. A token the table does not know maps by name: `series.2` is
 * `--ua-charts-color-series-2`, and falls back to what the element has for it with no theme (`named` in tokens.ts). */
export function paintVar(paint: string): string {
  if (Object.hasOwn(PAINT, paint)) return token('color-' + PAINT[paint]);
  // A paint named after a token of the table has that token's own fallback: a treemap's label is `background`.
  // But not one that falls back to the paint itself (`label-axis`): a node's paint is set as `--uav-paint`, and a
  // property that reads itself, in a fallback too, is no value at all.
  const name = nameOf(paint);
  return Object.hasOwn(TOKENS, name) && !TOKENS[name]!.includes('--uav-paint') ? token(name) : token(name, named(name));
}

/** The child of `parent` with this class, made on first use. Children stay in the order they were first asked for. */
export function ensure<K extends keyof HTMLElementTagNameMap>(parent: Element, tag: K, cls: string): HTMLElementTagNameMap[K] {
  // Not `:scope >`: on a shadow root it matches nothing in Chromium, and every call would add another child.
  let el = Array.from(parent.children).find((c) => c.classList.contains(cls)) as HTMLElementTagNameMap[K] | undefined;
  if (!el) { el = document.createElement(tag); el.className = cls; parent.appendChild(el); }
  return el;
}
/** A new SVG element. */
export function svg<K extends keyof SVGElementTagNameMap>(tag: K): SVGElementTagNameMap[K] {
  return document.createElementNS(SVG, tag);
}
/** The one stretched SVG of a plot: paths are drawn in a 100 by 100 box. It is a picture, hidden from assistive
 * technology, unless hits() makes it the holder of the points. */
export function ensureSvg(parent: Element): SVGSVGElement {
  let el = parent.querySelector<SVGSVGElement>(':scope > svg:not(.uav-ground)');
  if (!el) {
    el = parent.appendChild(svg('svg'));
    el.setAttribute('viewBox', '0 0 100 100'); el.setAttribute('preserveAspectRatio', 'none');
    el.setAttribute('aria-hidden', 'true');
  }
  return el;
}

/** Reconcile the children of `parent` with scene nodes, by data-key: new keys enter, missing keys leave (motion.ts
 * says when), the rest update in place. Children end in scene order, which is reading order. A new element is put
 * in its place and a kept one is left where it is unless the kept ones changed order among themselves.
 * ponytail: every kept element found out of place is moved, not the fewest. Longest increasing run if it shows. */
export function keyed<N extends SceneNode>(parent: Element, nodes: N[], tag: (n: N) => string, each: (el: HTMLElement | SVGElement, n: N) => void): void {
  // One child per key. Keys are unique in a sound scene, but two rows of one dimension value, or a spec painted
  // against the result of the one before it, repeat one, and a second child under a key would never be met again.
  const old = new Map<string | null, HTMLElement | SVGElement>();
  for (const c of Array.from(parent.children) as (HTMLElement | SVGElement)[]) { const k = c.getAttribute('data-key'); if (old.has(k)) c.remove(); else old.set(k, c); }
  const svg = parent.namespaceURI === SVG;
  const els = nodes.map((n) => {
    const el = old.get(n.key);
    if (!el) return svg ? document.createElementNS(SVG, tag(n)) as SVGElement : document.createElement(tag(n));
    old.delete(n.key); el.removeAttribute('data-exit');                   // one that was leaving is back
    return el;
  });
  old.forEach(leave);
  let at = parent.firstElementChild;
  els.forEach((el, i) => {
    while (at?.hasAttribute('data-exit')) at = at.nextElementSibling;     // one that is leaving stays where it was
    if (el === at) at = el.nextElementSibling; else move(parent, el, at);
    mark(el, nodes[i]!);
    each(el, nodes[i]!);
  });
}
/* Moving an element with insertBefore cancels its transitions and those of everything in it. moveBefore keeps
 * them, where there is one. */
function move(parent: Element, el: Element, before: Element | null): void {
  const keep = (parent as { moveBefore?: (el: Element, before: Element | null) => void }).moveBefore;
  if (keep && el.parentNode === parent) try { keep.call(parent, el, before); return; } catch { /* not connected */ }
  parent.insertBefore(el, before);
}

/** Set, change or clear an attribute. An element that already says so is not touched. */
export function attr(el: Element, name: string, v: string | number | null | undefined): void {
  if (el.getAttribute(name) === (v == null ? null : String(v))) return;
  if (v == null) el.removeAttribute(name); else el.setAttribute(name, String(v));
}
/** Make an element the holder of a layout's points, its points running `way` ("x" across, "y" down), or, with none,
 * a picture that says again what the readout says, and so hidden from assistive technology. */
export function hits(el: Element, way: string | null): void {
  attr(el, 'data-hits', way); attr(el, 'aria-hidden', way ? null : 'true');
  // A holder that stands down drops what the keyboard set on it (Keys.paint and name()), or it stays a tab stop with nothing in it.
  if (!way) for (const name of ['role', 'tabindex', 'aria-label', 'aria-orientation', 'aria-activedescendant']) el.removeAttribute(name);
}
/** Hand a part the page's direction back, inside a body that is set from the left (cartesian.ts): a legend reads
 * the way the page does, under a plot that does not turn. The figure the body is in has the page's.
 * The way is the page's `dir`, read by `:dir()`: computed style would lay the page out again in the middle of every
 * paint, and on a page of many views that is most of the time they take. A page turned by CSS `direction` alone is not followed.
 * ponytail: read at each paint, so a page that turns with no new data keeps the old way until the next. */
export function pageWay(el: Element, body: HTMLElement): void {
  attr(el, 'dir', body.parentElement!.matches(':dir(rtl)') ? 'rtl' : null);
}
/** Set or clear one style property. Positions go in as the prefixed ratios: --uav-x, --uav-w, --uav-v, --uav-t. */
export function prop(el: HTMLElement | SVGElement, name: string, v: string | number | null | undefined): void {
  if (v == null) el.style.removeProperty(name); else el.style.setProperty(name, String(v));
}
/** How much of a tint's colour a tint lets show: what it lies on shows through the rest. A tint is the ground marks
 * stand on, and two tints, or a tint and a mark, often lie in one place: the bands of a fan, the areas of a split, a
 * band over bars, bars of several layers in a row. Seen through, each still shows its edge where another lies over
 * it, and none hides another. A mark at full paint is not seen through: where it lies over another, it is a figure
 * on its ground, a line on its area, a box on its whiskers, a bar on its range, and hides only what lies within it. */
export const WASH = 0.7;
const percent = (share: number) => +(Math.min(1, share) * 100).toFixed(2) + '%';
/** The colour a node is painted with. A tint is its paint's lighter colour where the tokens have one
 * (`--ua-charts-color-series-1-soft`), and the paint at the node's opacity where they do not, and either is seen
 * through (`WASH`): with no theme, the paint at the node's opacity is what it was, up to `WASH`, which is as much of
 * its colour as any tint shows. Text in a series colour
 * takes the step that holds contrast for text (`-text`), where the tokens have that, and the mark's colour where not.
 * With no token at all it is the element's own hue, set toward the text's colour (`namedText`). */
export function nodePaint(n: Pick<SceneNode, 'paint' | 'kind' | 'tone' | 'opacity'>): string {
  const base = paintVar(n.paint), name = base.slice(4, base.indexOf(','));
  if (n.tone === 'soft') return 'color-mix(in srgb, var(' + name + '-soft, color-mix(in srgb, ' + base + ' ' + percent((n.opacity ?? 1) / WASH) + ', transparent)) ' + percent(WASH) + ', transparent)';
  return n.kind === 'text' && n.paint.startsWith('series.') ? 'var(' + name + '-text, ' + token(nameOf(n.paint), namedText(nameOf(n.paint))) + ')' : base;
}
/** The series whose pattern a node wears beside its paint (chrome/pattern.ts): the number of its paint, where that is
 * a series after the first. The first is plain, and so is a tint, which marks nothing. */
export function patternOf(n: Pick<SceneNode, 'paint' | 'tone'>): string | undefined {
  const series = n.tone === 'soft' ? null : /^series\.(\d+)$/.exec(n.paint);
  return series && series[1] !== '1' ? series[1] : undefined;
}
/** What every painted node carries: its key, what the fit rules select on, the row and series it came from, its paint, and the pattern that goes with the paint. */
function mark(el: HTMLElement | SVGElement, n: SceneNode): void {
  attr(el, 'data-key', n.key); attr(el, 'data-role', n.role); attr(el, 'data-rank', n.rank); attr(el, 'data-row', n.row); attr(el, 'data-series', n.series); attr(el, 'data-axis', n.axis); attr(el, 'data-legend', n.legend ? '' : null); attr(el, 'data-tone', n.tone);
  attr(el, 'data-pattern', patternOf(n));
  prop(el, '--uav-paint', nodePaint(n));
  prop(el, 'opacity', n.tone === 'soft' ? null : n.opacity);
  // Said again as a number of its own, for Dimmed to take its share of (keys.ts): a rule that sets opacity cannot read the one it replaces.
  prop(el, '--uav-o', n.tone === 'soft' ? null : n.opacity);
}

/** Give an element its words, where it has others. A list handed new figures has a name in every row that says what it
 * did, and a text put in again is laid out again. New words go in the text that is there: nothing then joins or leaves
 * the element, and no rule that asks what something holds (`:has()`) is asked again. */
function write(el: Element, words: string): void {
  const held = words && el.childNodes.length === 1 && el.firstChild!.nodeType === 3 ? el.firstChild as Text : null;
  if (!held) el.textContent = words; else if (held.data !== words) held.data = words;
}
/** A text node's words. One with a shorter form holds both, and the stylesheet picks. The number's face is the dot
 * matrix (dots.ts), wherever a scene sets text in it: above the marks, beside them, alone, and in a donut's hole. */
export function text(el: Element, n: TextNode): void {
  const face = 'uav-f-' + n.font;
  // What a label says is how it gives way where its room is short (chrome/label.ts).
  attr(el, 'data-says', n.says);
  // A kept key can change its face, and would otherwise carry both.
  if (!el.classList.contains(face)) { for (const c of Array.from(el.classList)) if (c.startsWith('uav-f-')) el.classList.remove(c); el.classList.add(face); }
  // A change's triangle is written as an arrow: every face has one, a pixel face among them, and few have the triangle.
  const set = n.font === 'display' ? dots : (to: Element, s: string) => {
    const said = s.replace('▲', '↑').replace('▼', '↓'), dir = said[0] === '↑' ? 'up' : said[0] === '↓' ? 'down' : null;
    if (!dir) { write(to, said); return; }
    // A change's arrow is an element of its own, in a box it can leave by and come back into (motion.ts): now and
    // then it runs the way it points. Each starts its wait somewhere else, so a page of them does not beat as one.
    if (to.textContent === said && to.firstElementChild?.getAttribute('data-dir') === dir) return;
    const box = document.createElement('i'), arrow = box.appendChild(document.createElement('b'));
    box.className = 'uav-trend'; box.setAttribute('data-dir', dir); box.style.setProperty('--uav-beat', (-9 * Math.random()).toFixed(1) + 's');
    // The space written after the arrow goes in the box with it: the stylesheet parts the two, by the same in any face.
    const head = said[1] === ' ' ? 2 : 1;
    arrow.textContent = said.slice(0, head);
    to.replaceChildren(box, said.slice(head));
  };
  if (n.short == null) { set(el, n.text); return; }
  if (!el.querySelector(':scope > .uav-full')) { el.removeAttribute('data-dots'); el.textContent = ''; }
  set(ensure(el, 'span', 'uav-full'), n.text);
  set(ensure(el, 'span', 'uav-short'), n.short);
}
