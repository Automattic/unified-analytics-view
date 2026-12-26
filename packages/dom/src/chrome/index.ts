import { AXES_CSS } from './axes.ts';
import { LABEL_CSS } from './label.ts';
import { LEGEND_CSS } from './legend.ts';
import { PATTERN_CSS } from './pattern.ts';
import { RAMP_CSS } from './ramp.ts';
import { SIZE_CSS } from './size.ts';
import { SWATCH_CSS } from './swatch.ts';
import { TIP_CSS } from './tip.ts';
import { RULE_CSS } from './rule.ts';
import { UNIT_CSS } from './unit.ts';

/* The furniture around the marks: what a view has beside them that is the same whichever layout drew it. One module
 * for each, exporting its stylesheet and the one function that paints it into a layout's body from the scene. The
 * sheets join the base sheet here, once, for every view (view.ts), so a custom mark's layout has them as the
 * element's own layouts do. The key to a unit's glyphs is one of them, and unit.ts holds it beside how a glyph takes its size.
 * The tooltip chip is the readout's and the crosshair's, which keys.ts places. */
export const CHROME_CSS = LABEL_CSS + SWATCH_CSS + AXES_CSS + LEGEND_CSS + RAMP_CSS + SIZE_CSS + TIP_CSS + RULE_CSS + '\n' + UNIT_CSS + PATTERN_CSS + `
/* What says what the marks are reads the way the page does, in a body that is set from the left and does not turn (cartesian.ts).
 * The way is the page's \`dir\`, which \`:dir()\` goes by and follows as it turns, or the figure's where the page says it in CSS alone (view.ts). */
:is(.uav-legend, .uav-legend-top, .uav-ramp, .uav-size, .uav-unit-key):dir(rtl) { direction: rtl; }`;

export { paintAxes, thinAxis } from './axes.ts';
export { ANCHOR, LABEL, MARK, cut, settleFree, settleLine, settleStack, type Anchor } from './label.ts';
export { paintLegend } from './legend.ts';
export { FILL, paintHatch } from './pattern.ts';
export { RAMP_STRIP, paintRamp } from './ramp.ts';
export { SPLIT_PLAIN } from './legend.ts';
export { SIZE_MOST, paintSize } from './size.ts';
export { swatch } from './swatch.ts';
export { paintUnitKey } from './unit.ts';
export { centred, say, tip } from './tip.ts';
