import { lineOf } from '../layout.ts';
import { TINT, type Scene, type TextNode } from '@unified-analytics/core';
import { attr, ensure, keyed, nodePaint, pageWay, paintVar, patternOf, prop, text } from '../dom.ts';
import { PATTERN_PLAIN, wears } from './pattern.ts';
import { SWATCH, swatch as asSwatch } from './swatch.ts';

/* The legend: what each colour is. One component, in the two forms a scene asks for, told apart by its nodes.
 *
 * Where an entry has a value, a whole split by colour, it is a grid: a swatch, a name and the value to a line, the
 * swatch an element of its own in the first column. A band and a circle of arcs have it.
 * Where an entry is a name alone, a plot or a row split into series, it is a row that wraps (`data-names`): the entry
 * holds its own swatch, drawn before its name from the scene's swatch node, so a wrap cannot part the two. That is why the
 * two forms are not one markup: a swatch that is its own element is a grid's cell, and in a wrapping row it would be
 * left at a line's end with its name on the next.
 * A name reads by its own first letter and a legend as the page does (chrome/label.ts). So an entry that holds its swatch
 * is the page's, with the swatch on the side the page starts on, and its name is an element in it, a `<bdi>`.
 *
 * Beside it, `.uav-legend-top`: the one line that stands in for the whole legend where a rule swaps them. It is in
 * its series' paint where the scene names one (a row split by colour), and else in the label's (a share's legend):
 * Figma's `Legend top`, Tone = Series | Label.
 * A line is 1.5 em where a label is 0.975 em, and follows the label's face from there (--uav-legend-line, view.ts).
 * A layout says where the two stand in its body, and what they do in a box. keys.ts marks the chosen entry, and makes
 * an entry for a series a thing to choose (reference, Decided 88). */
/** A line of the legend, in em of the view's type where a label is drawn at DRAWN.label: it follows the face from there. */
export const LEGEND_LINE = 1.5;
/** The full legend's space above it and between its lines, in em of the view's type. */
export const LEGEND_MARGIN = 0.75, LEGEND_GAP = 0.3;
export const LEGEND_CSS = `
.uav-legend { display: grid; grid-template-columns: ${SWATCH.legend}em minmax(0, 1fr) auto; grid-auto-rows: var(--uav-legend-line); gap: ${LEGEND_GAP}em 0.6em; align-items: center; margin-block-start: ${LEGEND_MARGIN}em; }
.uav-legend i { grid-column: 1; }
.uav-legend span, .uav-legend-top span { white-space: nowrap; color: var(--uav-paint); }
.uav-legend:not([data-names]) span, .uav-legend-top span, .uav-legend bdi { overflow: hidden; text-overflow: ellipsis; }
.uav-legend .uav-f-label { grid-column: 2; }
.uav-legend .uav-f-value { grid-column: 3; justify-self: end; }
.uav-legend-top { display: none; }
.uav-legend-top span { display: block; padding-block-start: 0.225em; line-height: ${lineOf('label', 1.575)}; }
/* The plan names the legend, or the view has none. */
.uav:not([data-parts~="legend"]) .uav-legend { display: none; }
.uav-legend[data-names] { display: flex; flex-wrap: wrap; gap: 0 1.05em; margin-block-start: 0.45em; }
.uav-legend[data-names] span { display: flex; align-items: baseline; min-inline-size: 0; line-height: var(--uav-legend-line); }
.uav-legend[data-names] span::before { position: relative; inset-block-start: 0.075em; margin-inline-end: 0.45em; }
/* The box a name is cut in is a little wider than its words, or a letter that leans out of its place, as a j does, would lose its edge. */
.uav-legend bdi { padding-inline: 0.2em; margin-inline: -0.2em; }`;

/** A view with no legend left and nothing in its place, for a layout's `fit` under the rule that sets `split: plain`:
 * every mark whose colour the legend was the key to is in the first series' paint, over what each wrote on itself, and
 * a tint among them in that paint's tint. With the paint goes the pattern that told a series by more than its colour
 * (chrome/pattern.ts). The series are still parted, by their gaps and their lines. */
export const SPLIT_PLAIN: Record<string, string> = {
  '[data-legend]:not([data-tone])': '--uav-paint: ' + paintVar('series.1') + ' !important; ' + PATTERN_PLAIN,
  '[data-legend][data-tone]': '--uav-paint: ' + nodePaint({ paint: 'series.1', kind: 'rect', tone: TINT.tone, opacity: TINT.opacity }) + ' !important;',
};

/** The name in an entry that holds its swatch beside it: made once, in place of whatever the entry held. */
function nameIn(entry: Element): Element {
  const had = entry.querySelector(':scope > bdi');
  if (!had) entry.replaceChildren(document.createElement('bdi'));
  return had ?? entry.firstElementChild!;
}
/** Both legends, after whatever the body holds already: the full one in the form its nodes ask for, and the one line.
 * Each is there, empty, where the scene has none, and reads the way the page does whichever way the body is set. */
export function paintLegend(body: HTMLElement, scene: Scene): void {
  const legend = ensure(body, 'div', 'uav-legend'), top = ensure(body, 'div', 'uav-legend-top');
  pageWay(legend, body); pageWay(top, body);
  const nodes = scene.nodes.filter((n) => n.part === 'legend'), names = nodes.length > 0 && !nodes.some((n) => n.kind === 'text' && n.font === 'value');
  attr(legend, 'data-names', names ? '' : null);
  // An entry's swatch and its name share what follows the colon in their keys: a series' value, or a metric's name.
  const worn = wears(scene), id = (key: string) => key.slice(key.indexOf(':') + 1), swatch = new Map(nodes.filter((n) => n.kind === 'rect').map((n) => [id(n.key), n.paint]));
  keyed(legend, names ? nodes.filter((n) => n.kind === 'text') : nodes, (n) => (n.kind === 'text' ? 'span' : 'i'), (el, n) => {
    // A swatch wears what its series' marks do (chrome/pattern.ts): their pattern where they fill, and none where they
    // are dots, which have none. One a name holds is a line where the series is drawn by lines alone, and has their dash.
    const paint = n.kind === 'text' ? swatch.get(id(n.key)) ?? n.paint : n.paint, as = worn.get(paint);
    if (n.kind !== 'text') { asSwatch(el, 'legend'); attr(el, 'data-pattern', as === 'fill' ? patternOf(n) : null); return; }
    asSwatch(el, names ? (as === 'line' ? 'legend line' : 'legend') : null, true); text(el, n, names ? nameIn(el) : el); prop(el, '--uav-swatch', names ? paintVar(paint) : null);
    attr(el, 'dir', !names && n.font !== 'value' ? 'auto' : null);
    if (names) attr(el, 'data-pattern', as ? patternOf({ paint }) : null);
  });
  keyed(top, scene.nodes.filter((n): n is TextNode => n.part === 'legend-top' && n.kind === 'text'), () => 'span', (el, n) => { text(el, n); attr(el, 'dir', 'auto'); });
}

/** The swap of a band's legends in a box, which a circle of arcs has too: the full legend while the body's height
 * (100cqb) is at least --uav-legend-block, and the one line under it, with the full one's gap gone as well. A clamp
 * does it, since that need depends on the data. Declarations for `.uav-legend` and `.uav-legend-top`. */
export const LEGEND_SWAP = {
  full: `overflow: hidden; max-block-size: max(0px, (100cqb - var(--uav-legend-block) + 0.01px) * 999999);\n    margin-block-start: clamp(0px, (100cqb - var(--uav-legend-block) + 0.01px) * 999999, ${LEGEND_MARGIN}em);`,
  top: 'display: block; overflow: hidden; max-block-size: max(0px, (var(--uav-legend-block) - 100cqb) * 999999);',
};
/** What the legend's ladder (core's fit rules) needs of a stylesheet beyond its data, for the `fit` of every layout that
 * has it. Under `legend` the rule hides the whole legend and shows its one line, and that line stands whatever a box's
 * height says of the swap above. Under `legend-top` neither is left, and the marks are in one paint. */
export const LEGEND_FIT: Record<string, Record<string, string>> = { legend: { '.uav-legend-top': 'max-block-size: none;' }, 'legend-top': SPLIT_PLAIN };
/** The height the full legend needs in a box, as --uav-legend-block: `least` em for what stands over it, the legend's
 * margin, and a line and its gap for each of --uav-rows, less the last gap. */
export const legendBlock = (least: number): string => `calc(${+(least + LEGEND_MARGIN - LEGEND_GAP).toFixed(4)}em + var(--uav-rows, 1) * (var(--uav-legend-line) + ${LEGEND_GAP}em))`;
/** For the measured pass of a layout whose legends a box clips to nothing rather than hides (band, radial): the one
 * with no height left is taken from assistive technology too, so a reader hears the legend that shows, and only it. */
export function hideCutLegends(body: HTMLElement): void {
  for (const el of body.querySelectorAll<HTMLElement>(':scope > :is(.uav-legend, .uav-legend-top)')) attr(el, 'aria-hidden', el.getBoundingClientRect().height < 1 ? 'true' : null);
}
