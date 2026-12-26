import { LABEL_LEAST, cuttable, declutter, settle, stack, type Along, type LabelBox, type Says } from '@unified-analytics/core';
import { attr, prop } from '../dom.ts';
import { token } from '../tokens.ts';
import { IS } from '../rove.ts';
import { tip } from './tip.ts';

/* A plot label: words set in or about a plot at a point the scene gave them. An axis's ticks, the names at the line
 * ends, a reference line's words, a point's, a rim's, a Sankey node's and a treemap box's are all one atom: its words,
 * and the states every atom has (docs/component-states-plan.md). Everything else about it is its parent's, as an
 * override in the parent's own rule:
 *
 *   anchor     where it stands from its point along the line: from its start, its middle or its end, as the share of
 *              its own width it is moved back by. A parent that places by translate reads it here (ANCHOR).
 *   tone       the colour: the paint of its node, which the node sets in --uav-paint, and on the axes the axis
 *              label's colour, which the axes' rule sets over it (axes.ts).
 *   cut        how wide it may be before it is cut with an ellipsis: 14 characters at a line's end and a point, 45%
 *              of the part in a Sankey column (cut()).
 *   halo       `data-halo` on the label, from its node: a ring of the background round each letter, so it reads over
 *              marks (LABEL_CSS).
 *   inset      the padding between the label and its point, in the parent's rule.
 *
 * How it gives way where its room is short is no parent's: it is core's rules for every label (labels.ts), which the
 * measured pass reads by what the label says (`data-says`) and writes back as `data-label`:
 *
 *   moved      it stands off its own place, still over its point: --uav-shift is how far, along its line.
 *   cut        it is cut to --uav-cut with an ellipsis.
 *   mark       its least form, the marker: an ellipsis alone, in its face and its paint, where even its first three
 *              characters would not fit. It is the same atom, so it has every state the label has.
 *   gone       `data-thin`: given up, keeping its box, so the next measurement reads the same.
 *
 * A label cut or marked is said whole where the pointer is over it, on a tooltip chip (WHOLE), and wherever its datum
 * is named: the readout, the table. A list's row whose name is cut has a readout for it (keys.ts), which takes the
 * chip's place: under a mouse, at a touch's first press and from the keyboard.
 *
 * In Figma the atom is `Plot label`, Text and the shared states, and its parents hold these as overrides: the axes,
 * Line ends, Point labels, Rule and Link / Column. */
export const ANCHOR = { start: '0', middle: '-50%', end: '-100%' } as const;
export type Anchor = keyof typeof ANCHOR;
const ANCHORED: Record<string, number> = { start: 0, middle: 0.5, end: 1 };

/** A plot label's own declarations, for the rule of the parent that places it: on one line, in its paint. */
export const LABEL = 'white-space: nowrap; color: var(--uav-paint);';

/** A parent's cut of the labels it holds: no wider than `width`, and an ellipsis where the words run past it. */
export const cut = (width: string): string => `max-inline-size: ${width}; overflow: hidden; text-overflow: ellipsis;`;

/** How long a marker is, in em of its label's face: the ellipsis it is, with a little room either side. */
export const MARK = 1.1;
/** How much of a stack a marker takes, in em of its label's face: the dots of its ellipsis and a little more. Its box is
 * still a line tall, and empty but for them. */
export const MARK_BLOCK = 0.6;

/* Once for every view, whichever layout set the label. */
export const LABEL_CSS = `
/* A text stroke is centred on the letter's edge, and the fill is painted over its inner half: the halo is half of it. */
.uav [data-halo] { -webkit-text-stroke: calc(${token('stroke-width-halo')} * 2) ${token('color-background')}; paint-order: stroke fill; }
.uav [data-thin] { visibility: hidden; }
/* A label the measured pass cut, or marked: no longer than its room, and said whole where the pointer is over it. */
.uav [data-label="cut"] { max-inline-size: var(--uav-cut) !important; overflow: hidden; text-overflow: ellipsis; pointer-events: auto; }
.uav [data-label="mark"] { max-inline-size: none !important; inline-size: ${MARK}em !important; box-sizing: content-box; overflow: hidden; text-overflow: clip;
  -webkit-text-fill-color: transparent; -webkit-text-stroke-color: transparent; pointer-events: auto; }
/* Its dots stand where its words began, out of the flow, so that what the measured pass reads of its words is the same.
 * One of a stack is a short line between two whole ones, so its dots, which sit on the line's foot, are lifted to its middle. */
.uav [data-label="mark"]::before { content: "…"; position: absolute; inline-size: ${MARK}em; text-align: center; -webkit-text-fill-color: currentColor; }
.uav [data-label="mark"][data-down]::before { translate: 0 -0.25em; }
.uav [data-label="mark"][data-halo]::before { -webkit-text-stroke-color: ${token('color-background')}; }
/* Highlighted, a chosen series' name at its line's end, is underlined. */
.uav-labels span${IS.highlighted} { text-decoration: underline; }
.uav-whole { z-index: 1; }`;

/** What a label says, from its node, for the measured pass. */
const saysOf = (el: HTMLElement): Says => (el.dataset.says as Says | undefined) ?? 'name';
const px = (el: HTMLElement, name: string) => parseFloat(getComputedStyle(el).getPropertyValue(name)) || 0;

/** Write what core settled of a label. `step` is its step, `shift` how far it was moved off its own place along its
 * line, and `size` its length there where it is cut. Nothing written here changes what the pass reads of it. */
function write(el: HTMLElement, step: string, shift: number, size?: number, down = false): void {
  el.toggleAttribute('data-thin', step === 'gone');
  el.toggleAttribute('data-down', down && step === 'marked');
  attr(el, 'data-label', step === 'whole' || step === 'gone' ? null : step === 'marked' ? 'mark' : step);
  prop(el, '--uav-shift', step === 'gone' || Math.abs(shift) < 0.5 ? null : shift.toFixed(2) + 'px');
  prop(el, '--uav-cut', step === 'cut' && size != null ? size.toFixed(2) + 'px' : null);
}

/** One label as core reads it on its line: its whole length, which the pass reads the same however it was written
 * (its words' scroll length across, whatever its cut; a line's height down), its least cut, and its marker's length.
 * Down the page a label is a line tall whatever it says, so it has no cut. */
function along(el: HTMLElement, at: number, way: 'inline' | 'block'): Along {
  const says = saysOf(el), em = px(el, 'font-size'), words = el.textContent ?? '';
  const size = way === 'inline' ? el.scrollWidth : el.getBoundingClientRect().height, pad = way === 'inline' ? px(el, 'padding-inline-start') + px(el, 'padding-inline-end') : 0;
  const each = (size - pad) / Math.max(1, [...words].length);
  const least = way === 'inline' && says === 'name' && cuttable(words) && [...words].length > LABEL_LEAST ? Math.min(size, pad + each * LABEL_LEAST + em) : undefined;
  return { at, size, anchor: way === 'block' ? 0.5 : ANCHORED[el.dataset.anchor ?? ''] ?? 0.5, says, ...(least != null && { least }),
    ...(says === 'name' && { mark: way === 'inline' ? pad + MARK * em : MARK_BLOCK * em }), rank: Number(el.dataset.rank ?? el.dataset.order) || 0 };
}

/** Settle labels that stand on one line, by core's rules: each at `at(el)` px along it, inside `room` from the same
 * origin, no two closer than `gap`. `way` is the line's: `inline` across the page, an x axis, or `block` down it, an
 * axis beside a grid. A label is moved by --uav-shift, which its parent's rule adds to its translate along that line,
 * and cut or marked by LABEL_CSS. */
export function settleLine(labels: HTMLElement[], way: 'inline' | 'block', at: (el: HTMLElement) => number, room: [number, number], gap: number): void {
  if (!labels.length) return;
  const read = labels.map((el) => along(el, at(el), way)), out = settle(read, room, gap);
  out.forEach((s, i) => {
    const l = read[i]!, size = s.step === 'marked' ? (way === 'inline' ? l.mark! : l.size) : s.size, own = l.at - l.anchor * size;
    write(labels[i]!, s.step, s.step === 'marked' && way === 'block' ? s.lo + s.size / 2 - l.at : s.lo - own, s.size, way === 'block');
  });
}

/** Settle labels that stand one over another, a line each, by core's rules: whole where there is room, a marker where
 * there is not, and given up where a marker has none either. Each is at `y(el)` px down the stack, its middle, and the
 * stack is `room` px tall. Where it stands is written as `--uav-shift`, from its own place. A label is not cut across
 * its line, so a stack has no cut. */
export function settleStack(labels: HTMLElement[], y: (el: HTMLElement) => number, room: number): void {
  if (!labels.length) return;
  const ys = labels.map(y), sizes = labels.map((el) => el.getBoundingClientRect().height);
  const marks = labels.map((el) => (saysOf(el) === 'name' ? MARK_BLOCK * px(el, 'font-size') : undefined));
  stack(ys, sizes, marks, room).forEach((s, i) => {
    const el = labels[i]!;
    write(el, s.at == null ? 'gone' : s.marked ? 'marked' : Math.abs(s.at - ys[i]!) > 0.5 ? 'moved' : 'whole', s.at == null ? 0 : s.at - ys[i]!, undefined, true);
  });
}

/** Settle labels that stand free over the marks, each read by `read` as the box where it would stand whole, by core's rules: of two that
 * would meet the ranked one gives way (core's declutter). A name that gives way is marked where its marker, standing
 * at the middle of its box, meets nothing kept; a tick or a value, and a name whose marker has no room, is given up,
 * and then no name of them is marked: a set of names is marked all or none, as a line of them is.
 * Says of each whether it is given up, for thinLabels, and marks the rest. */
export function settleFree(labels: HTMLElement[], read: (el: HTMLElement) => LabelBox, gap: number): boolean[] {
  // Each is read as it stands whole: a marker's box is its dots', so what the last pass marked is unmarked first.
  for (const el of labels) el.removeAttribute('data-label');
  const boxes = labels.map(read), first = declutter(boxes, gap);
  const marks = boxes.map((b, i): LabelBox | null => {
    if (!first[i] || saysOf(labels[i]!) !== 'name') return null;
    const w = MARK * px(labels[i]!, 'font-size');
    return { x: b.x + b.w / 2 - w / 2, y: b.y, w, h: b.h, rank: (b.rank ?? 0) + boxes.length };
  });
  // Every label kept stands as it was, and the markers are placed after them, in the order of their labels' ranks.
  const second = declutter(boxes.map((b, i) => marks[i] ?? (first[i] ? { ...b, w: 0, h: 0, x: -1e9 } : { ...b, rank: 0 })), gap);
  // As on a line, the names are marked all or none: where a marker would be given up, none is, and those given up stay so.
  const all = marks.every((m, i) => m == null || !second[i]);
  return labels.map((el, i) => {
    const marked = all && marks[i] != null;
    attr(el, 'data-label', marked ? 'mark' : null);
    return first[i]! && !marked;
  });
}

/** How far words may run past their box and be whole all the same, in px: what a browser rounds a length by, and a little over. */
const HAIR = 0.05;
/** Whether a label is cut short, its words running past its box: by the measured pass, or by its parent's own cut. The
 * two widths a browser gives for that are in whole px, and a name cut by less than one wears its ellipsis all the same,
 * so where they say nothing the words are measured as they run. A label with no words has none to cut. */
export function isCut(el: HTMLElement): boolean {
  if (el.dataset.label === 'cut' || el.dataset.label === 'mark') return true;
  if (getComputedStyle(el).textOverflow !== 'ellipsis') return false;
  if (el.scrollWidth > el.clientWidth + 1) return true;
  const words = document.createRange(); words.selectNodeContents(el);
  const w = words.getBoundingClientRect(), box = el.getBoundingClientRect();
  return w.width > 0 && (w.left < box.left - HAIR || w.right > box.right + HAIR);
}

const bound = new WeakSet<Element>();
/** Say a label cut short whole where the pointer is over it, on a tooltip chip over it, inside the view: any label in
 * the body, whichever cut it, but one that its row's readout has just said. Bound once, on the body, which outlives
 * every paint, and after the points are (keys.ts), so that the readout is up before this looks for it. */
export function bindWhole(body: HTMLElement): void {
  if (bound.has(body)) return;
  bound.add(body);
  let chip: HTMLElement | null = null;
  const off = () => { chip?.remove(); chip = null; };
  // A row's readout stands beside the row, as the chip would. A label on an axis stands apart from its point's readout.
  const read = (el: HTMLElement) => !!el.closest('.uav-row') && !!body.closest('.uav')?.querySelector('.uav-readout:not([hidden])')?.textContent?.includes(el.textContent ?? '');
  body.addEventListener('pointerover', (e) => {
    const el = (e.target as Element | null)?.closest?.('span, b, text');
    if (!(el instanceof HTMLElement) || !body.contains(el) || el.closest('.uav-tip') || !isCut(el) || read(el)) { off(); return; }
    chip ??= tip(document.createElement('span'), 'axis');
    chip.classList.add('uav-whole'); chip.setAttribute('aria-hidden', 'true'); chip.textContent = el.textContent;
    body.append(chip);
    // Placed in the page's px and written from the box it is set against (the tip is absolute), inside the view.
    const r = el.getBoundingClientRect(), view = body.getBoundingClientRect(), w = chip.offsetWidth, h = chip.offsetHeight;
    const o = (chip.offsetParent ?? body).getBoundingClientRect();
    chip.style.left = Math.max(view.left, Math.min(r.left + r.width / 2 - w / 2, view.right - w)) - o.left + 'px';
    chip.style.top = (r.top - h - 2 >= view.top ? r.top - h - 2 : r.bottom + 2) - o.top + 'px';
  });
  body.addEventListener('pointerout', (e) => { if (!body.contains(e.relatedTarget as Node | null)) off(); });
  body.addEventListener('pointerleave', off);
}
