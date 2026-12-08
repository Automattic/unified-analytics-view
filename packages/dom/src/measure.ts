import { FIT_RULES, fitTo, type FitRule, type NumberSizes, type Room } from '@unified-analytics/core';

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
  if (fit.parts.includes('prose')) return null;
  return [fit.set.number === 'small' ? 'small short' : fit.set.number, fit.set.delta && 'delta-short', fit.hidden.includes('number.note') && 'no-note'].filter(Boolean).join(' ');
}

/** A label's extent along its axis, and its rank: a ranked label is given up before an unranked one. Core's `thin` gives up the ones that would meet. */
export interface Span { lo: number; hi: number; rank?: number }
export { apart, thin } from '@unified-analytics/core';

/** What a label the measured pass may give up goes through, but the crosshair's chips (keys.ts) and a treemap's names, which keep loops of their own: the labels `selector` finds under `root` that have a
 * box (a fit rule may have hidden some), handed to `gone`, which says of each whether it goes, and may set where the
 * rest stand. Those that go take data-thin and keep their box (chrome/label.ts). */
export function thinLabels(root: ParentNode, selector: string, gone: (labels: HTMLElement[]) => boolean[]): void {
  const labels = Array.from(root.querySelectorAll<HTMLElement>(selector)).filter((el) => el.getClientRects().length);
  if (labels.length) gone(labels).forEach((g, i) => labels[i]!.toggleAttribute('data-thin', g));
}

/** Read the ruler: one painted number per entry of core's NUMBER_FITS. The value's extent is taken from where its line
 * starts: the left, or the right where the page reads from there. */
export function readNumber(ruler: HTMLElement[]): NumberSizes {
  const child = (el: Element, cls: string) => el.querySelector<HTMLElement>(':scope > .' + cls);
  const size = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return { inline: r.width, block: r.height }; };
  const first = ruler[0]!, delta = child(first, 'uav-f-value'), note = child(first, 'uav-f-tick'), rtl = getComputedStyle(first).direction === 'rtl';
  return {
    forms: ruler.flatMap((el) => {
      const value = child(el, 'uav-f-display'), sub = child(el, 'uav-f-tick'), box = el.getBoundingClientRect(), v = value?.getBoundingClientRect();
      return v ? [{ fit: el.dataset.fit || '', inline: v.width + 2 * (rtl ? box.right - v.right : v.left - box.left), block: box.height - (sub ? size(sub).block : 0) }] : [];
    }),
    delta: delta && child(delta, 'uav-short') ? size(delta).inline : null,
    // A number on a screen is padded by a cell (dots.ts), which is where the cell is read: the stylesheet rounds it, and this does not round it again.
    ...(first.querySelector('.uav-glyphs') && { screen: parseFloat(getComputedStyle(first).paddingBlockStart) }),
    note: note && size(note),
  };
}
