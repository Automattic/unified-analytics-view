import { DRAWN, FROM_TOP } from '../layout.ts';
import { X_AXIS_BLOCK, type Scene, type TextNode } from '@unified-analytics/core';
import { attr, ensure, keyed, prop, text } from '../dom.ts';
import { ANCHOR, LABEL, cut, settleLine } from './label.ts';

/* The axes about a plot: the labels down its near side, along its foot, and down its far side for a second unit. A
 * plot and a grid of cells have the same ones, from the same nodes (core's axisTick).
 *
 * An axis is a grid of one cell that every label shares, each moved by a percentage inset, so a column is still sized
 * by its widest label and a row by its tallest. The x axis is 22 px tall where a tick is 11 px, and follows the tick's
 * face from there (--uav-x-axis-block, view.ts). pixels.ts sets each label on a whole px, after this sheet.
 * A label's words run their own way, in a box placed from the left: the frame an axis stands in does not turn with
 * the page (cartesian.ts), which is the layout's to say, as is where each axis sits in its body. */
/** The space above the x axis's labels, in em of the view's type. Its height at the tick face's own size is core's gutter under a plot
 * (X_AXIS_BLOCK), and the view works its height out from the face (X_AXIS_FACE). */
export const X_AXIS_PAD = 0.375;
/** The x axis's height at the face the view has: the pad, and the line the labels take, scaled from the token's own size. */
export const X_AXIS_FACE = `calc(${X_AXIS_PAD}em + var(--uav-font-tick) * ${X_AXIS_BLOCK - X_AXIS_PAD} / ${DRAWN.tick})`;
export const AXES_CSS = `
.uav-y-axis, .uav-y-axis-2, .uav-x-axis { display: grid; white-space: nowrap; font-variant-numeric: tabular-nums; }
:is(.uav-y-axis, .uav-y-axis-2) span { grid-area: 1 / 1; align-self: start; justify-self: end; position: relative; inset-block-start: ${FROM_TOP}; translate: 0 calc(-50% + var(--uav-shift, 0px)); padding-inline-end: 0.75em; ${LABEL} box-sizing: border-box; ${cut('100%')} }
.uav-y-axis-2 span { justify-self: start; padding-inline: 0.75em 0; }
/* One column as wide as the axis, whatever its labels: a label is placed at a share of it, and a long one, given up or
 * not, would otherwise widen the column it is placed in. */
.uav-x-axis { box-sizing: border-box; block-size: var(--uav-x-axis-block); padding-block-start: ${X_AXIS_PAD}em; grid-template-columns: minmax(0, 1fr); }
.uav-x-axis span { grid-area: 1 / 1; justify-self: start; position: relative; inset-inline-start: calc(var(--uav-x) * 100%); translate: calc(${ANCHOR.middle} + var(--uav-shift, 0px)); ${LABEL} }
.uav-x-axis [data-anchor="start"] { translate: var(--uav-shift, 0px); }
.uav-x-axis [data-anchor="end"] { translate: calc(${ANCHOR.end} + var(--uav-shift, 0px)); }
:is(.uav-x-axis, .uav-y-axis, .uav-y-axis-2) > span { unicode-bidi: plaintext; }`;

/** The axes, and between them the plot they stand about, which is made here only so that it keeps that place among
 * the body's children and is handed back for the layout to fill. `far` makes the second y axis as well, for a layout
 * that has a column for it. The labels say again what each mark's name says whole, so they are hidden from assistive
 * technology. */
export function paintAxes(body: HTMLElement, scene: Scene, far = false): HTMLElement {
  const yAxis = ensure(body, 'div', 'uav-y-axis'), plot = ensure(body, 'div', 'uav-plot'), xAxis = ensure(body, 'div', 'uav-x-axis');
  // The muted ink every label has is, on an axis, the axis's own. A tick the scene paints otherwise keeps its paint.
  const texts = (part: string) => scene.nodes.filter((n): n is TextNode => n.part === part && n.kind === 'text').map((n) => (n.paint === 'ink.muted' ? { ...n, paint: 'label.axis' } : n));
  const tick = (el: HTMLElement | SVGElement, n: TextNode) => { text(el, n); prop(el, '--uav-t', n.y); };
  for (const el of [yAxis, xAxis]) el.setAttribute('aria-hidden', 'true');
  keyed(yAxis, texts('y-axis'), () => 'span', tick);
  if (far) { const yAxis2 = ensure(body, 'div', 'uav-y-axis-2'); yAxis2.setAttribute('aria-hidden', 'true'); keyed(yAxis2, texts('y-axis-2'), () => 'span', tick); }
  // A label under a column of a width of its own (a row's, on a linear x) is ranked by that width, for the measured pass
  // alone: the rule that gives up a middle date is not its, so it carries its rank under another name.
  keyed(xAxis, texts('x-axis'), () => 'span', (el, n) => {
    text(el, n); prop(el, '--uav-x', n.x); el.setAttribute('data-anchor', n.anchor);
    const own = scene.scale === 'linear' && n.row != null;
    attr(el, 'data-order', own ? n.rank ?? 0 : null); if (own) el.removeAttribute('data-rank');
  });
  return plot;
}

/** An axis's share of the measured pass: its labels settled by core's rules for every label (label.ts), by their real
 * sizes, no two standing closer than `gap` em. A tick is moved inside the view and thinned, the ranked first; a name is
 * moved, cut, marked, and given up last. The room is the view's, not the axis's: a label may stand under the axis
 * beside it, and never past the view's edge, where whatever holds the view may clip it. One a fit rule has hidden has no
 * box and is passed over, and so is one that is leaving. Each is placed from its ratio, not read where it stands: a
 * label may be on its way. */
export function thinAxis(body: HTMLElement, axis: 'x' | 'y', { gap = 0.45 } = {}): void {
  const box = body.querySelector<HTMLElement>(axis === 'x' ? '.uav-x-axis' : '.uav-y-axis');
  if (!box) return;
  const labels = Array.from(box.querySelectorAll<HTMLElement>(':scope > span:not([data-exit])')).filter((el) => el.getClientRects().length);
  // The gap two labels keep is in the view's em, which the axis is set in. What is measured is in px.
  const b = box.getBoundingClientRect(), v = body.getBoundingClientRect(), unit = parseFloat(getComputedStyle(box).fontSize);
  const num = (el: HTMLElement, name: string) => Number(el.style.getPropertyValue(name));
  if (axis === 'x') settleLine(labels, 'inline', (el) => num(el, '--uav-x') * b.width, [v.left - b.left, v.right - b.left], gap * unit);
  else settleLine(labels, 'block', (el) => (1 - num(el, '--uav-t')) * b.height, [v.top - b.top, v.bottom - b.top], gap * unit);
}
