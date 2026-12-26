import { BAND_BAR, GRID_LEAST, type RectNode } from '@unified-analytics/core';
import { LEGEND_FIT, LEGEND_SWAP, hideCutLegends, legendBlock, paintLegend } from '../chrome/legend.ts';
import { attr, ensure, hits, keyed, prop } from '../dom.ts';
import { FILL } from '../chrome/pattern.ts';
import { token } from '../tokens.ts';
import { IN_BOX, NUMBER_ALONE, holdShape, type LayoutPainter } from '../layout.ts';
import { paintUnitKey } from '../chrome/unit.ts';

/* One band, split by colour, and its legend. Segments are flex items that grow by their share, so the band needs no
 * width. The scene holds both legends: the full one is a grid of swatch, label and share, the one-line one a line of
 * text (chrome/legend.ts). The stylesheet here shows one of them. Sizes are core's (sizes.ts): a 1.8 em bar and 1.8 em
 * to a legend row, of which 1.5 are the line's where a label is 0.975 em. */
const shape = holdShape('12em', 1);
const css = `
.uav-band { display: flex; gap: 0.15em; block-size: ${BAND_BAR}em; }
.uav-band i { flex: var(--uav-v) 1 0px; min-inline-size: 0; ${FILL} border-radius: ${token('border-radius-bar')}; }
/* With no share to draw the band is one segment of no row's, from end to end: those of no length take no gap before it. */
.uav-band:has(> [data-key="seg#rest"]) { gap: 0; }
/* In a box the body is a size container, so cqb is the room the band and its legend have. The full legend needs the
 * bar, 0.75 em and a line and its 0.3 em gap for each row, less the last gap: a height that depends on the data, which a container query cannot
 * hold, so paint() states the row count and a clamp does the swap. The legend that goes gives up its gap as well, or
 * the one-line legend would stand 0.75 em low and be cut. A box too short for either clips. */
/* A unit's grid in the band's place: a hundred cells, ten to a line, set in the order they come, which is reading
 * order, so nothing here places one. The part holds its shape, as a circle of arcs does: a square as wide as the view
 * up to 12 em, in the middle of the width, with a hairline between cells. */
.uav-band[data-unit] { display: grid; grid-template: repeat(10, minmax(0, 1fr)) / repeat(10, minmax(0, 1fr)); gap: 1px; block-size: auto; ${shape.part} margin-inline: auto; }
.uav-band[data-unit] i { border-radius: ${token('border-radius-cell')}; }
${IN_BOX} {
  .uav[data-layout="band"] .uav-body { container-type: size; overflow: hidden; --uav-legend-block: ${legendBlock(BAND_BAR)}; }
  .uav[data-layout="band"] .uav-legend { ${LEGEND_SWAP.full} }
  .uav[data-layout="band"] .uav-legend-top { ${LEGEND_SWAP.top} }
  /* In a box the grid gives way to the height, down to nothing, and its width follows, as a circle of arcs does. The
   * full legend stays while the grid has 7.5 em under it, which is the least it is built to. */
  .uav[data-layout="band"] .uav-body:has(> .uav-band[data-unit]) { display: flex; flex-direction: column; --uav-legend-block: ${legendBlock(GRID_LEAST)}; }
  .uav-band[data-unit] { ${shape.box} margin-inline: 0; }
  .uav[data-layout="band"] .uav-body:has(> .uav-band[data-unit]) > :is(.uav-legend, .uav-legend-top) { flex: none; }
}`;

export const band: LayoutPainter = {
  layout: 'band',
  css,
  fit: {
    // The legend's ladder: the one line stands under its rule, whatever the box's height says of the swap.
    ...LEGEND_FIT,
    // The number alone. The body goes whole, the one-line legend with it, and so does its grid row.
    marks: NUMBER_ALONE,
  },

  paint(body, scene) {
    const rows = scene.rows ?? [], nodes = (part: string) => scene.nodes.filter((n) => n.part === part);
    const segs = ensure(body, 'div', 'uav-band');
    // Each segment is its own hit target, and a unit's cells are their group's (keys.ts). A grid that reads one value
    // against a range has no row to step to.
    hits(segs, rows.length ? 'x' : null);
    attr(segs, 'data-unit', scene.aspect ? '' : null);
    prop(body, '--uav-rows', rows.length);
    keyed(segs, nodes('band').filter((n): n is RectNode => n.kind === 'rect'), () => 'i', (el, n) => prop(el, '--uav-v', n.w));
    paintUnitKey(body, scene);
    paintLegend(body, scene);
  },
  measure: hideCutLegends,
};
