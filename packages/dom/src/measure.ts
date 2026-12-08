import { FIT_RULES, arranged, fitTo, type Fit, type FitRule, type NumberSizes, type Room, type Rooms } from '@unified-analytics/core';

/* The measured pass: what a container query cannot ask, because the need is the size of the content itself.
 * It reads sizes and writes attributes, and the stylesheet does the hiding. It never rebuilds the scene.
 *
 * It converges because nothing it reads depends on what it writes. The room is a probe that takes the view's
 * width, and its height only when the view was handed a box. The number is measured in a ruler, set once in each
 * way it can be set, outside the figure. A label given up keeps its box. So a state is a function of the sizes
 * alone, the same whichever way they were reached, and a second run writes nothing.
 *
 * Of the number it only reads. Which form the number takes at a room is the fit rules' to say (core's `fitTo`, the
 * rules with `of`), as it is for a surface with no browser: this hands them what the ruler read, and writes what they say. */

/** The number's `data-fit` for this room, as the fit rules read it at the sizes the ruler gave: the form its value
 * takes, the change's short form, and no note. Null where the rules have the view fall to its prose. A number on a
 * screen is not given up for its width while the room holds a screen at all: its last form stands, cut to the room,
 * and the pointer runs the rest of it past. */
export function fitNumber(room: Room, sizes: NumberSizes, rules: FitRule[] = FIT_RULES): string | null {
  const fit = fitTo({ layout: 'none', parts: ['number'], nodes: [] }, { view: room, number: sizes }, rules);
  return fit.parts.includes('prose') ? null : formOf(fit);
}
/** The number's `data-fit`, as the rules have set it. */
const formOf = (fit: Fit): string => [fit.set.number === 'small' ? 'small short' : fit.set.number, fit.set.delta && 'delta-short', fit.hidden.includes('number.note') && 'no-note'].filter(Boolean).join(' ');

/** What the rules make of a number that the stylesheet has set beside its marks, at the sizes the ruler read: the
 * rules of the number with its marks that hold there (core's `arranged`), by their ids, and the number's `data-fit` as
 * its own rules then set it, which is null where the view falls to its prose. Null where none holds: the number stays
 * beside its marks, as its layout sets it. The scene and the marks are the view's own, so each rule is asked only of
 * the view it is for. */
export function fitBeside(scene: Parameters<typeof fitTo>[0], marks: string[], room: Rooms & { number: NumberSizes }, rules: FitRule[] = FIT_RULES): { held: string[]; number: string | null } | null {
  const fit = fitTo(scene, room, rules, { marks }), held = fit.held.filter((h) => arranged(h.rule)).map((h) => h.rule.id);
  return held.length ? { held, number: fit.parts.includes('prose') ? null : formOf(fit) } : null;
}

/** A label's extent along its axis, and its rank: a ranked label is given up before an unranked one. */
export interface Span { lo: number; hi: number; rank?: number }

/** Which labels to give up so that no two stand closer than `gap`. Unranked labels are placed first, and among
 * equals the two ends, then the rest in order. One that would meet a label already placed goes. */
export function thin(spans: Span[], gap = 6): boolean[] {
  const last = spans.length - 1, kept: Span[] = [];
  const order = spans.map((_, i) => i).sort((a, b) => (spans[a]!.rank || 0) - (spans[b]!.rank || 0) || Number(a % last !== 0) - Number(b % last !== 0) || a - b);
  const gone = spans.map(() => false);
  for (const i of order) {
    const s = spans[i]!;
    if (kept.some((k) => s.lo < k.hi + gap && k.lo < s.hi + gap)) gone[i] = true; else kept.push(s);
  }
  return gone;
}

/** What a label the measured pass may give up goes through, but the crosshair's chips (keys.ts) and a treemap's names, which keep loops of their own: the labels `selector` finds under `root` that have a
 * box (a fit rule may have hidden some), handed to `gone`, which says of each whether it goes, and may set where the
 * rest stand. Those that go take data-thin and keep their box (chrome/label.ts). */
export function thinLabels(root: ParentNode, selector: string, gone: (labels: HTMLElement[]) => boolean[]): void {
  const labels = Array.from(root.querySelectorAll<HTMLElement>(selector)).filter((el) => el.getClientRects().length);
  if (labels.length) gone(labels).forEach((g, i) => labels[i]!.toggleAttribute('data-thin', g));
}

/** Where to set labels so that each stands at least `line` from the next: every one as near its own place as that
 * allows, pushed down from the highest and then back up from the bottom of the room. Null for
 * one there is no room for; the lowest go first. */
export function apart(ys: number[], line: number, room: number): (number | null)[] {
  const order = ys.map((_, i) => i).sort((a, b) => ys[a]! - ys[b]!).slice(0, Math.max(0, Math.floor(room / line) + 1));
  const at: (number | null)[] = ys.map(() => null);
  order.reduce((least, i) => { at[i] = Math.max(ys[i]!, least); return at[i]! + line; }, -Infinity);
  order.reverse().reduce((most, i) => { at[i] = Math.min(at[i]!, most); return at[i]! - line; }, room);
  return at;
}

/** Read the ruler: one painted number per entry of core's NUMBER_FITS. The value's extent is taken from where its line
 * starts: the left, or the right where the page reads from there. */
export function readNumber(ruler: HTMLElement[]): NumberSizes {
  const child = (el: Element, cls: string) => el.querySelector<HTMLElement>(':scope > .' + cls);
  const size = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return { inline: r.width, block: r.height }; };
  const inset = (el: HTMLElement, line: HTMLElement) => { const box = el.getBoundingClientRect(), l = line.getBoundingClientRect(); return rtl ? box.right - l.right : l.left - box.left; };
  const first = ruler[0]!, rtl = getComputedStyle(first).direction === 'rtl', delta = child(first, 'uav-f-value'), note = child(first, 'uav-f-tick');
  return {
    forms: ruler.flatMap((el) => {
      const value = child(el, 'uav-f-display'), sub = child(el, 'uav-f-tick'), box = el.getBoundingClientRect(), v = value?.getBoundingClientRect();
      return v ? [{ fit: el.dataset.fit || '', inline: v.width + 2 * inset(el, value!), block: box.height - (sub ? size(sub).block : 0) }] : [];
    }),
    // The change's line has the room the value's has: the number's own, less what stands clear on each side of it.
    delta: delta && child(delta, 'uav-short') ? size(delta).inline + 2 * inset(first, delta) : null,
    // A number on a screen is padded by a cell (dots.ts), which is where the cell is read: the stylesheet rounds it, and this does not round it again.
    ...(first.querySelector('.uav-glyphs') && { screen: parseFloat(getComputedStyle(first).paddingBlockStart) }),
    note: note && size(note),
  };
}
