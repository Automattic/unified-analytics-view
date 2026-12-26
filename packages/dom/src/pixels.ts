import { FROM_TOP } from './layout.ts';
import { ANCHOR } from './chrome/label.ts';
/* Guides on whole px. A view's small type is a pixel face where a page gives it one, and a face like that is sharp
 * only where it sits on the screen's own px, as a hairline is. So a grid line, the axis and a rule sit on a whole px
 * and a grid line is 1 px, and a tick's label is moved by whole px. The marks are vector, and are left as they are.
 *
 * That is the stylesheet's. What it cannot do is put the plot itself on a whole px: whatever is above and beside a
 * view leaves its plot at a fraction of one, and then nothing in it is sharp however whole its own places are. The
 * element reads where the plot is, after each paint, when its room changes and when anything it stands in changes
 * size, which is how a view learns that what is above it has moved it, and moves it by what is left over.
 * ponytail: a view moved with no change of size in anything it stands in is not told, and keeps the move it had: a
 * sibling that grows straight inside a box of fixed height, or a scroll that stops on a fraction of a px. An
 * IntersectionObserver framed on the view would say, if that is ever seen. */
const whole = (length: string) => `round(${length}, 1px)`;

/** What is moved together: the plot, its axes, and the names at its lines' ends. */
const TOGETHER = ['plot', 'y-axis', 'y-axis-2', 'x-axis', 'labels'].map((part) => '.uav-' + part).join(', ');

/** It joins the base sheet inside `@layer uav`. `--uav-mx` and `--uav-my` are what each of those is moved by. They are
 * set on each and handed down to nothing (motion.ts registers them): set on the figure, they had every mark of the view
 * styled a second time as it was drawn, a third of the time a plot of 730 bars took. */
export const PIXELS_CSS = `
.uav-line { inset-block-start: ${whole(FROM_TOP)}; }
.uav-grid .uav-line { block-size: 1px; }
/* A label is moved by what the measured pass settled (--uav-shift, chrome/label.ts), on a whole px with the rest. */
:is(.uav-y-axis, .uav-y-axis-2) span { inset-block-start: ${whole(FROM_TOP)}; translate: 0 ${whole(`calc(${ANCHOR.middle} + var(--uav-shift, 0px))`)}; }
.uav-x-axis span { inset-inline-start: ${whole('calc(var(--uav-x) * 100%)')}; translate: ${whole(`calc(${ANCHOR.middle} + var(--uav-shift, 0px))`)}; }
.uav-x-axis [data-anchor="start"] { translate: ${whole('var(--uav-shift, 0px)')}; }
.uav-x-axis [data-anchor="end"] { translate: ${whole(`calc(${ANCHOR.end} + var(--uav-shift, 0px))`)}; }
:is(${TOGETHER}) { translate: var(--uav-mx, 0px) var(--uav-my, 0px); }`;

/** Set a view's plot on whole device px of the screen: the plot and its axes are moved together, which changes no
 * size. Where the plot would be unmoved is where it is, less the move. */
export function pixels(fig: HTMLElement): void {
  const plot = fig.querySelector<HTMLElement>('.uav-plot');
  if (!plot) return;
  const box = plot.getBoundingClientRect(), dpr = fig.ownerDocument.defaultView?.devicePixelRatio || 1, moved = fig.querySelectorAll<HTMLElement>(TOGETHER);
  for (const [name, now] of [['--uav-mx', box.left], ['--uav-my', box.top]] as const) {
    const had = plot.style.getPropertyValue(name), was = parseFloat(had) || 0, at = now - was;
    // To the nearest device px, and one that lies half way between two goes to the one before it, nearer the top and
    // the start. Half way is a place a box often
    // stands at, a quarter of a px on a screen of two to one, and what is read back of a box that was moved is a hair
    // off, so plain rounding sent the same plot up on one load and down on the next. The line is drawn just past the
    // half, where no box stands: a box is on sixty-fourths of a px.
    const move = Math.floor(at * dpr + 0.49) / dpr - at, to = Math.abs(move - was) > 0.005 ? move.toFixed(3) + 'px' : had;
    // An axis that has come since the last pass is moved as the plot already was.
    for (const el of moved) if (el.style.getPropertyValue(name) !== to) el.style.setProperty(name, to);
  }
}
