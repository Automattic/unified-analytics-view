import { token } from '../tokens.ts';

/* Never colour alone (reference, section 14 and Decided 76): what tells one series from the next beside its paint.
 *
 * A pattern hangs on the paint a node names, so a series wears the same one wherever it is drawn and a spec says
 * nothing of it. The first series is plain. Each one after it has a pattern over its fills and a dash along its lines
 * (PATTERNS).
 *
 * A pattern is gaps in the fill: lines or dots in the colour of what the view is on, over the mark's own paint. So
 * it needs no colour of its own, holds in light and in dark, and a mark keeps its outline, which a mask would cut.
 *
 * Whether it shows is where the view lands: under forced colours and where the reader asks for more contrast, always,
 * and else where the container's rules say so (`rules.patterns`, which the element writes as `data-patterns`). Every
 * node says its pattern either way (`data-pattern`, dom.ts), and the stylesheet alone decides: nothing is painted
 * again when the switch moves.
 *
 * A mark takes it by how it is drawn:
 *   a fill that is HTML       FILL in place of its background: a bar, a segment of a band, a Sankey's node, a swatch
 *   a line                    `stroke-dasharray: var(--uav-pattern-dash, none)`
 * A dot is too small to hold one, and a tint marks nothing, so neither has any. A treemap's box says its name on
 * itself, which a pattern would lie under, so it takes none (packages/partition).
 * A pitch is in em, as every size is, and a line of a pattern is a rule's width. */
const GROUND = token('color-background'), HAIR = token('stroke-width-rule'), HALF = `calc(${HAIR} / 2)`;

/** Lines at a slant, `pitch` em from one to the next, as one layer of a background: a tile with a line from corner to
 * corner and, in its other two corners, the ends of its neighbours' lines, so they run on whole from tile to tile.
 * A tile and not a repeating gradient, which a browser draws unevenly over a wide box. */
function slant(way: 'up' | 'down', pitch: number): string {
  const side = +(pitch * Math.SQRT2).toFixed(4);
  return `linear-gradient(${way === 'up' ? 135 : 45}deg, ${GROUND} 0 ${HALF}, transparent 0 calc(50% - ${HALF}), ${GROUND} 0 calc(50% + ${HALF}), transparent 0 calc(100% - ${HALF}), ${GROUND} 0) 0 0 / ${side}em ${side}em`;
}
/** Lines across, the first half a pitch down, so none lies on the mark's own edge. */
const flat = (pitch: number): string => `linear-gradient(${GROUND} 0 ${HAIR}, transparent 0) 0 ${+(pitch / 2).toFixed(4)}em / 100% ${pitch}em`;
/** Dots of radius `r` em, one to a tile, set from the middle of the mark, so what its edges cut they cut alike. */
const dots = (pitch: number, r: number): string => `radial-gradient(circle, ${GROUND} 0 ${r}em, transparent calc(${r}em + 0.5px)) 50% 50% / ${pitch}em ${pitch}em`;

/** What each series after the first wears, by its number: `fill` the layers of a background, over a fill, and `dash`
 * the lengths along a line, in em, drawn and not by turns. The second and third are the ones most views have, so they
 * are the furthest apart: lines, then dots. No dash is dots alone: that is the tail of a line whose last bucket is not
 * whole (reference, section 13), which a scene writes on the line itself. A series past the last here is plain. */
export const PATTERNS: Record<string, { fill: string; dash: number[] }> = {
  2: { fill: slant('up', 0.45), dash: [0.6, 0.3] },
  3: { fill: dots(0.3, 0.07), dash: [0.6, 0.25, 0.1, 0.25] },
  4: { fill: slant('down', 0.45), dash: [1.2, 0.3] },
  5: { fill: flat(0.45), dash: [0.6, 0.25, 0.1, 0.25, 0.1, 0.25] },
  6: { fill: slant('up', 0.6) + ', ' + slant('down', 0.6), dash: [0.9, 0.2, 0.3, 0.2] },
};

/** A background for a mark that fills with its paint, or with `paint`: the pattern its series has over it, where patterns show. */
export const fill = (paint = 'var(--uav-paint)'): string => `background: var(--uav-pattern-fill, none) ${paint};`;
export const FILL = fill();
/** No pattern, over what a node says of itself: for a rule that draws every series in one paint (SPLIT_PLAIN in legend.ts). */
export const PATTERN_PLAIN = '--uav-pattern-fill: none !important; --uav-pattern-dash: none !important;';

/* The patterns of a view under `fig`. */
const under = (fig: string): string => `${Object.entries(PATTERNS).map(([n, p]) =>
  `${fig} [data-pattern="${n}"] { --uav-pattern-fill: ${p.fill}; --uav-pattern-dash: ${p.dash.map((d) => d + 'em').join(' ')}; }`).join('\n')}`;

export const PATTERN_CSS = `
${under('.uav[data-patterns]')}
@media (forced-colors: active), (prefers-contrast: more) {
${under('.uav')}
}`;
