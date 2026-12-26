import { POINT_INSET, type LineNode, type Scene } from '@unified-analytics/core';
import { ensure, keyed, prop } from '../dom.ts';
import { token } from '../tokens.ts';
import { RULE } from '../chrome/rule.ts';
import { IS } from '../rove.ts';

/* What a plot gains with a second end and with `tick`: a segment for each row. A rule from one of the row's values
 * to another stands at its x, and a tick lies across its band. It is the cartesian layout's, kept in a file of its
 * own as points.ts is: cartesian.ts adds RANGES_CSS to its own and calls paintRanges.
 *
 * A bar with two ends is a bar like any other, to `y` from `y2`, and an area with two is a path. Neither is here.
 *
 *   .uav-plot
 *     .uav-ranges            a segment per row, placed by custom properties as bars are
 *
 * A segment is HTML, so its stroke stays true at any size. It runs from (x, y) to (x2, y2), is never thinner than
 * its stroke, and is centred on its line. */
const span = (a: string, b: string) => `calc(max(var(${a}) - var(${b}), var(${b}) - var(${a})) * 100%)`;
export const RANGES_CSS = `
.uav-ranges { position: absolute; inset: 0; pointer-events: none; }
.uav-body[data-scale="point"] .uav-ranges { inset-inline: ${POINT_INSET}em; }
.uav-ranges i { position: absolute; background: var(--uav-paint);
  inset-inline-start: calc(min(var(--uav-x), var(--uav-x2)) * 100%); inline-size: max(${RULE}, ${span('--uav-x2', '--uav-x')});
  inset-block-end: calc(min(var(--uav-t), var(--uav-t2)) * 100%); block-size: max(${RULE}, ${span('--uav-t2', '--uav-t')}); }
/* Set back by half its stroke in its place and not by a translate: a box is drawn from a whole px of the screen to a
 * whole px, and one that is translated is drawn where it falls, so a line of one px was two of half its paint. */
.uav-ranges i[data-upright] { inset-inline-start: calc(var(--uav-x) * 100% - ${RULE} / 2); }
.uav-ranges i:not([data-upright]) { inset-block-end: calc(var(--uav-t) * 100% - ${RULE} / 2); }
/* A stroke of a rug is drawn light, so that many together read darker. The one whose point is chosen is Highlighted, and drawn whole. */
.uav-ranges i${IS.highlighted} { opacity: 1 !important; }
/* One the scene sets before the bars lies under them, as it does where the scene is painted in order: a whisker
 * behind its box. The plot is a container, so this is under its bars and no further. */
.uav-ranges i[data-under] { z-index: -1; }`;

/** Paint them, after the plot's own parts. `plot` is the cartesian layout's `.uav-plot`. */
export function paintRanges(plot: HTMLElement, scene: Scene): void {
  const nodes = scene.nodes, bar = nodes.findIndex((n) => n.part === 'plot' && n.kind === 'rect');
  keyed(ensure(plot, 'div', 'uav-ranges'), nodes.filter((n): n is LineNode => n.part === 'plot' && n.kind === 'line' && n.row != null), () => 'i', (el, n) => {
    prop(el, '--uav-x', n.x); prop(el, '--uav-x2', n.x2); prop(el, '--uav-t', n.y); prop(el, '--uav-t2', n.y2 ?? n.y); prop(el, '--uav-stroke', n.width && n.width + 'px');
    el.toggleAttribute('data-upright', n.x === n.x2); el.toggleAttribute('data-under', nodes.indexOf(n) < bar);
  });
}
