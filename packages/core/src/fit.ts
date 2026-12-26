import { BAND_BAR, COLUMNS_BLOCK, EM, NOTE_BLOCK, NUMBER_GAP, PLOT_TOP, SCREEN_LEAST, UNIT_KEY_BLOCK, X_AXIS_BLOCK, numberSizes, type NumberSizes } from './sizes.ts';
import type { Layout } from './types.ts';

/* Fit rules: one declaration per part. Each names a container, the room the part
 * needs in it, and what happens otherwise. `fitTo()` reads them in code, for any surface;
 * a browser container compiles the same data to container queries. */
export interface FitRule {
  /** Unique within a layout: 'axes', 'secondary', 'legend', 'marks', … */
  id: string;
  /** The layout the rule is of. A rule for a mark (`mark`) may name none: it is then the mark's, in whatever layout
   * draws it, since a mark is one thing wherever it stands. */
  layout?: Layout;
  /** The view, its plot, or the room a list's rows have (`rows`), which no container query can ask: see `each`. */
  container: 'view' | 'plot' | 'rows';
  /** In em: the size of the view's type, which is its label face. The part stays while the container has at least
   * this in each. So a need follows the type, on the view and on its plot alike. */
  needs: { inline?: number | undefined; block?: number | undefined };
  /** A need that is the size of the number's own text, and so no count of em: which measure of the number it is
   * (`numberNeed`). No table holds one and no container query can ask one. A surface that has set the number's type
   * says what it takes with the room (`Rooms.number`), and where none says, `fitTo` reckons it from the scene's text
   * (`numberSizes`). Such a rule is the number's, whatever the layout: it is asked of every view whose number shows
   * alone or over its marks, after the layout's own rules. Beside its marks the number is set by its layout's rule.
   * Two more are of a layout, and of the number where it stands with its marks (`arranged`). `beside` is asked where
   * a rule has set the number beside them (`arrange: side`): the number's width there, the gap, and the marks' `share`
   * of the view. `under` is asked where the marks then stand under the number, in a box: the number's height as its
   * own rules have set it, the gap under it, and the least the bare marks are drawn in. */
  of?: 'value' | 'short' | 'delta' | 'note' | 'number' | 'beside' | 'under';
  /** For a rule of the marks beside the number (`of: 'beside'`): the least share of its container's width the marks
   * keep there, from 0 up to 1. The need is then the content's own: the number as it is set beside its marks, the gap,
   * and room enough over them that what is left is this share of the whole. */
  share?: number;
  /** For a part that is many alike, a list's rows: what each one after the first needs more, in em. The rule holds
   * where its container has no room for them all. One that hides no part then takes the last of them, whole, and
   * `fitTo` says how many stay (`Fit.rows`). One that hides a part is of what stands under every one of them, with its
   * room in the need of the first: it takes that part, and leaves the rows to the rule that is theirs. */
  each?: number;
  /** Parts or roles given up otherwise, `axis:2` for the marks drawn on the second y axis, and `number.note` for the note under the number. */
  hide: string[];
  /** Parts that appear in compensation, under the same condition. `prose` is the view's sentence, which every view
   * has and no scene holds a node for: a rule that shows it has the view give way to it whole. */
  show?: string[];
  /** Switches under the same condition, each a custom property on the figure that a layout's own rules answer to.
   * `arrange: side` sets the number beside a bare plot. A key's shorter form is one too, where it is the same part cut
   * down: `ramp: strip`, `size-key: most`. So is a drawing without an encoding whose key the rule takes:
   * `dots: one` for dots of one size, `split: plain` for series in one paint. A legend's one line is no switch: it is a
   * part of its own, which a rule shows (`show`). The number's forms are switches too: `number: short` for its value
   * in its short form, `number: small` for that in the smaller face, `delta: short` for its change. */
  set?: Record<string, string>;
  /** A preset the view becomes under the same condition: the same query, drawn another way. It takes the place of the
   * whole view, so `hide` and `show` have nothing left to act on. `viewAt()` plans again with it. A browser container
   * paints both, and the compiled rule shows one. A rule of no layout names a preset for each layout its mark is
   * drawn in, by the layout's name, and a list of them where the layout draws queries of more than one shape: the
   * first the query can fill is the one (`fallbackOf`). */
  fallback?: string | Record<string, string | string[]>;
  /** The mark a view's layers must hold for the rule to be its: a legend gives way to labels at line ends only where
   * there is a line. On a rule with a `fallback`: the mark the layout's layers must hold for the view to give way. A built-in mark
   * shares its layout with others, so a rule for one of its forms names it: a band of glyphs gives way to the share
   * bar, and the share bar, in the same layout, gives way to nothing. A custom mark's layout is its own, and needs none. */
  mark?: string;
  /** What a view must have for the rule to be its (`hasOf`): a part its scene shows, or `track`, where a row's track
   * stands beside its label, or `ends`, where every entry of a plot's legend has a label at its line's end. A plot of points has no bare form, and a row read by where its marks are needs more room
   * than a bar behind its label: each has a rule of its own, under the room the others keep their marks in. */
  has?: string;
}

/** Whether a rule is one a container query can ask: its need is so many em of the view or of its plot. One whose need
 * is the content's own (`of`, `each`) is read by `fitTo`, and a surface applies it some other way. */
export const queried = (r: FitRule): boolean => r.of == null && r.each == null;
/** Whether a rule is of the number where it stands with its marks: beside them, or over them in a box. Its need is the
 * content's own, as the number's rules' are, but it is its layout's and takes parts and sets switches as a layout's
 * rule does. No query can ask it, so a surface that has read the number says which of them hold, and a stylesheet
 * answers to that word (`compileFitRules` in packages/dom). */
export const arranged = (r: FitRule): boolean => r.of === 'beside' || r.of === 'under';

/** The room a container has. A view that takes its natural height has no `block`. */
export interface Room { inline: number; block?: number | null }

/** Half a px, which a need is read under: a container laid out at exactly its need measures a hair under it at a
 * fractional zoom, and its part would go at the very size the rule says it fits. A compiled query asks the same. */
export const SLACK = 0.5;

/* The defaults. A context passes its containers a different set, as `rules.fit`.
 * What these cannot say is a surface's to measure: the width of a row's value and of each column after it, labels
 * that would meet, and anything that depends on how tall the content is (reference, section 10.2).
 * A rule names every part it takes, one that stands inside another among them: a reader with no browser has no
 * nesting to go by, and test/fit.test.ts holds a view to be its number alone wherever a rule takes its marks. */
/* What is picked (docs/focus-plan.md, step 8). Every need in the rules below is one of these, or a sum of them and of
 * the gutters a surface builds to (sizes.ts). Each was set by eye, for the part it is of, and is in em, the size of
 * the view's type. They are what a need has yet to be worked out from, and they are said here once, so that what is
 * picked can be counted. The container's defaults read the ones it states again (container.ts), so each is one number. */
export const LEAST = {
  /** A plot with its axes; with a legend under it; with a label on each point; with the whole key to its dots' sizes. */
  plot: { inline: 21, block: 9 }, plotLegend: { inline: 24, block: 13.5 }, plotPointLabels: { inline: 25.5, block: 13.5 }, plotSizeKey: { inline: 24, block: 12 },
  /** A plot wide enough for the date in the middle of its x axis. */
  plotMidTick: 28.5,
  /** A plot's own box, in which a comparison, a reference and a fill still read. */
  secondary: { inline: 13.5, block: 6.75 },
  /** A plot with no axes; the number that stands beside it; the gap between the two. */
  bare: { inline: 4.8, block: 3.45 }, number: 5.7, gap: 0.9,
  /** The least share of the view a bare plot keeps beside the number. */
  share: 0.5,
  /** A row's label; a row; the gap between two rows; a track read by where its marks are, beside its label. */
  label: 6.75, row: 2.1, rowGap: 0.3, track: 5.25,
  /** A legend whole, across; its one line, tall; a list whose rows are divided, with its legend whole under it. */
  legend: 12.75, legendLine: 1.8, dividedRows: 11.25,
  /** A band's bar across. */
  band: 8.25,
  /** A circle; one with a name for each slice round its rim; one with the number in its hole, across its own box. */
  circle: { inline: 5.4, block: 4.8 }, rim: { inline: 17.25, block: 9 }, hole: 9,
  /** A grid; one with its ramp and its key to sizes whole. */
  grid: { inline: 11.25, block: 6.75 }, gridKeys: { inline: 18, block: 11.25 },
  /** A notice. */
  notice: { inline: 11.25, block: 3 },
  /** Counted glyphs, whatever their form: across, what a plot with its axes needs, and tall, ten of them with an axis and the line that says what one is worth. */
  glyphs: { inline: 21, block: 12 },
};
/** What stands over or under a list's rows takes of the view's height, in em, where that is the same whatever it
 * holds: the headers, the legend's one line, the key to a unit's glyphs. The track lies over the rows and takes none,
 * and nor does the note under the last of them: it stands in their room, and goes before a row does (`others`).
 * A part that is not here is as tall as its content, as a legend that wraps is, and the rows' room is then the surface's to say. */
const WITH_ROWS: Record<string, number> = { columns: COLUMNS_BLOCK, 'legend-top': LEAST.legendLine, 'unit-key': UNIT_KEY_BLOCK, track: 0, note: 0 };
/** Every part of a plot's body, and of a list's: what a rule takes where the view is its number alone. */
const PLOT = ['plot', 'points', 'point-labels', 'x-axis', 'y-axis', 'y-axis-2', 'labels', 'legend', 'ramp', 'size', 'unit-key'];
const ROWS = ['rows', 'track', 'columns', 'note', 'legend', 'legend-top', 'unit-key'];
/** A legend's ladder, said once, for the layouts whose legend has nothing but its own one line to give way to: a list
 * divided into series, a band and a circle. It is whole while the view has its width, and its height where a rule can
 * say one (`whole`): a list's wraps, and the height it is given is picked. A band's and a circle's is a line for each
 * entry, which depends on the data and is the surface's to see to. Under that it is its one line. And where the view
 * has no room for the least of its marks (`marks`, tall) with that line under them, the line goes and the colours go
 * with it. What differs from one layout to the next is the least of its marks. */
const legend = (layout: Layout, marks: number, whole?: number): FitRule[] => [
  { id: 'legend',     layout, container: 'view', needs: { inline: LEAST.legend, ...(whole != null && { block: whole }) },
    hide: ['legend'], show: ['legend-top'] },
  { id: 'legend-top', layout, container: 'view', needs: { block: marks + LEAST.legendLine },
    hide: ['legend', 'legend-top'], set: { split: 'plain' } },
];
export const FIT_RULES: FitRule[] = [
  // A plot with axes. The second y axis is the key to what is measured in a second unit, which is read against nothing
  // else: it stays as long as the first does, and what is drawn on it goes when it goes. A bare plot is of one unit.
  // It has no room for a key to sizes either, so its dots are drawn at one size: what a size meant goes with what said it.
  { id: 'axes',      layout: 'cartesian', container: 'view', needs: LEAST.plot,
    hide: ['x-axis', 'y-axis', 'y-axis-2', 'grid', 'axis:2', 'size'], show: ['number'], set: { arrange: 'side', dots: 'one' } },
  // A plot told apart by colour has a legend, which becomes a label at the end of each line. That is for a view with
  // a line or an area in it, and only where every entry has a line end (`ends`, hasOf): bars and dots have no ends to
  // label, so a legend with an entry for them has nothing to give way to and stays. Both go
  // when the axes do, and the colours go with them: a bare plot's series are in one paint, as a split by `detail` is.
  { id: 'legend',      layout: 'cartesian', mark: 'line', has: 'ends', container: 'view', needs: LEAST.plotLegend,
    hide: ['legend'], show: ['labels'] },
  { id: 'legend-area', layout: 'cartesian', mark: 'area', has: 'ends', container: 'view', needs: LEAST.plotLegend,
    hide: ['legend'], show: ['labels'] },
  { id: 'labels',      layout: 'cartesian', container: 'view', needs: LEAST.plot,
    hide: ['labels', 'legend', 'ramp'], set: { split: 'plain' } },   // and a ramp, which has no shorter form a bare plot has room for
  { id: 'point-labels', layout: 'cartesian', container: 'view', needs: LEAST.plotPointLabels,   // labels on points go first
    hide: ['point-labels'] },
  { id: 'size',      layout: 'cartesian', container: 'view', needs: LEAST.plotSizeKey,      // then the key to the sizes of dots, down to its largest step: it stays as long as sized dots do
    hide: [], set: { 'size-key': 'most' } },
  { id: 'points',    layout: 'cartesian', has: 'points', container: 'view', needs: LEAST.plot,   // a plot of points has no sparkline form: under the axes' need it is the number alone
    hide: PLOT, show: ['number'] },
  { id: 'mid-tick',  layout: 'cartesian', container: 'view', needs: { inline: LEAST.plotMidTick }, hide: ['x-tick.mid'] },
  // A short plot keeps its unranked y ticks: 9 em for the plot, 0.75 above it and 1.65 for the x axis.
  // ponytail: it asks the view, since the y axis stands outside the plot's container. Wrong when the number is above
  // the plot. A rule on the plot, and the y axis inside that container, would say it properly.
  { id: 'y-ticks',   layout: 'cartesian', container: 'view', needs: { block: LEAST.plot.block + PLOT_TOP + X_AXIS_BLOCK }, hide: ['y-tick.ranked'] },
  { id: 'secondary', layout: 'cartesian', container: 'plot', needs: LEAST.secondary,       // comparison and reference layers stay legible above this
    hide: ['role:comparison', 'role:reference', 'role:context'] },
  { id: 'marks',     layout: 'cartesian', container: 'view', needs: { inline: LEAST.number + LEAST.gap + LEAST.bare.inline, block: LEAST.bare.block },       // 5.7 em for the number, a gap of 0.9 and a bare plot of 4.8
    hide: PLOT, show: ['number'] },
  // A bare plot beside the number keeps half the view (reference, Decided 92). The number there is as wide as its
  // text, so a long one would leave a plot too small to read: where it would, the plot stands under the number, the
  // whole width of the view, and the number takes its own forms again, as it does over a plot with axes. In a box too
  // short for the two, one over the other, the view is its number alone. A container that would sooner drop the plot
  // than stack it gives `beside` the `hide` and `show` of `under`, and one that wants another share says it.
  { id: 'beside',    layout: 'cartesian', container: 'view', needs: {}, of: 'beside', share: LEAST.share, hide: [], set: { arrange: 'over' } },
  { id: 'under',     layout: 'cartesian', container: 'view', needs: {}, of: 'under', hide: PLOT, show: ['number'] },
  // A divided row's legend is whole while the rows have three of their own over it, and its one line goes where it would leave no two rows.
  ...legend('rows', 2 * LEAST.row + LEAST.rowGap, LEAST.dividedRows),
  // After the legend's rules, as every layout's is: where two rules say otherwise of a part the later one wins, and the one that takes the marks has the last word.
  { id: 'marks',     layout: 'rows',      container: 'view', needs: { inline: LEAST.label, block: LEAST.row },        // the label, and one row: a surface shows whole rows, so a box shorter than one shows none. The value's room is measured, and each ranked column's
    hide: ROWS, show: ['number'] },
  // A band's one line names its largest segment. Its last step never shows: the rule after it takes the bar at the
  // height that step would leave it with no key, so a band is not drawn in one paint.
  ...legend('band', BAND_BAR),
  { id: 'marks',     layout: 'band',      container: 'view', needs: { inline: LEAST.band, block: BAND_BAR + LEAST.legendLine },       // the bar and the one-line legend, 1.8 em each
    hide: ['band', 'legend', 'legend-top', 'unit-key'], show: ['number'] },
  // A circle's one line stays while the least circle has room over it. Under that the segments are in one paint.
  ...legend('radial', LEAST.circle.block),
  // Labels round the rim: the circle, and a label's width to either side of it. They are the key to which slice is
  // which, so under that they thin to the ones with no rank, about four, and stay as long as the circle does.
  { id: 'rim',        layout: 'radial', container: 'view', needs: LEAST.rim,
    hide: ['rim.ranked'] },
  { id: 'hole',       layout: 'radial', container: 'plot', needs: { inline: LEAST.hole },                    // the number sits in a donut's hole while the circle is this wide
    hide: ['hole'] },
  { id: 'marks',      layout: 'radial', container: 'view', needs: LEAST.circle,          // the least circle, and what stands in it and round it
    hide: ['radial', 'hole', 'rim', 'legend', 'legend-top', 'unit-key'], show: ['number'] },
  // A grid has no bare form. Its ramp is the key to its colours and its key to sizes to its dots, so neither goes before
  // the grid: under this each is in its shorter form, the ramp a thin strip of every step and the sizes their largest alone.
  { id: 'ramp',      layout: 'matrix',    container: 'view', needs: LEAST.gridKeys,
    hide: [], set: { ramp: 'strip', 'size-key': 'most' } },
  { id: 'marks',     layout: 'matrix',    container: 'view', needs: LEAST.grid,       // its labels thin by rank where they would meet, which is measured
    hide: ['plot', 'point-labels', 'x-axis', 'y-axis', 'ramp', 'size'], show: ['number'] },
  { id: 'notice',    layout: 'notice',    container: 'view', needs: LEAST.notice,
    hide: ['notice'], show: ['number'] },
  { id: 'track',     layout: 'rows',      has: 'track', container: 'view', needs: { inline: LEAST.label + LEAST.track },    // a track beside its label: the label's 6.75 em and 5.25 to read a mark's place in. The value's room is measured
    hide: ROWS, show: ['number'] },
  /* The `unit` mark, wherever it is drawn: one rule, of no layout, and the one rule here that names a preset. Glyphs
   * are counted, so under the room that takes they are not drawn smaller: the view becomes the preset of the same
   * query that needs less, whole, and that one steps down to the number by its own rules. Which preset is by where
   * the glyphs stand: a stack becomes bars, a run of them a ranked list, a hundred cells the share bar, and seats the
   * half pie. A grid with no dimension has no share bar to become, so it is given the gauge after it, which reads the
   * same metric against the same range. The room is one, whatever the form: a stack's, which is ten glyphs with an
   * axis and the line under them. That line says what a glyph is worth, and is the key to them: a count of dots says
   * nothing with no word of what one is. So no rule takes the line alone, and the room is the glyphs' and the line's
   * together. A legend under the glyphs is not counted: it has a ladder of its own (`legend`, above), and in a box the
   * element has it down to its one line before the glyphs go.
   * ponytail: one height for every form. A run could keep its glyphs in less, three rows and the line, and a grid
   * under the number is drawn smaller than a grid alone before it goes. Give a form a rule of its own, with its
   * layout, before this one, if either is missed. */
  { id: 'glyphs',    mark: 'unit', container: 'view', needs: LEAST.glyphs, hide: [],
    fallback: { cartesian: 'bar', rows: 'bar-list', band: ['share-bar', 'gauge'], radial: 'pie-semi-circle' } },
  /* The number's own ladder (reference, Decided 79). Its rules are under `none`, the layout of a view that is its
   * number and nothing else, and are every view's: the number is in every scene, and takes these steps wherever it
   * shows alone or over its marks. A need here is the size of the number's own text (`of`), which the view's width is
   * held to, and its height where it has one. Each is read as the number stands by the rules before it, so their order
   * is the ladder: the value in its short form, then in its smaller face, the change in its short form, the note
   * gone, and at last the sentence in place of it all. */
  { id: 'value',      layout: 'none', container: 'view', needs: {}, of: 'value',  hide: [], set: { number: 'short' } },       // the value, whole
  { id: 'short',      layout: 'none', container: 'view', needs: {}, of: 'short',  hide: [], set: { number: 'small' } },       // its short form, in the number's face
  { id: 'delta',      layout: 'none', container: 'view', needs: {}, of: 'delta',  hide: [], set: { delta: 'short' } },        // the change, with what it is a change on
  { id: 'note',       layout: 'none', container: 'view', needs: {}, of: 'note',   hide: ['number.note'] },                    // the note's own width, and its line under the number
  { id: 'number',     layout: 'none', container: 'view', needs: {}, of: 'number', hide: ['number'], show: ['prose'] },        // the least the number is set at, and its height without its note
  // What a limit left out, in a note under a list's last row, stays while the rows' room has every row and its line. It
  // is the engine's figure for the values past the limit and says nothing of a row a box cuts, so under a list that is
  // cut it would be read as all that is not shown, which it is not. So it goes first, before any row does.
  { id: 'others',     layout: 'rows', has: 'note', container: 'rows', needs: { block: LEAST.row + NOTE_BLOCK }, each: LEAST.row + LEAST.rowGap, hide: ['note'] },
  // A list in a box shows whole rows. The first needs a row's height of the room the rows have, and each one after it a gap and a row more.
  { id: 'whole-rows', layout: 'rows', container: 'rows', needs: { block: LEAST.row }, each: LEAST.row + LEAST.rowGap, hide: [] },
];

/** The rule a layout has under an id. A part with no rule needs no room. */
export function ruleFor(rules: FitRule[], layout: Layout, id: string): FitRule | undefined {
  return rules.find((r) => r.layout === layout && r.id === id);
}

/** What a rule needs in px, where an em is `em` px: what a surface that measures in px holds its room to. */
export function needAt(rule: FitRule, em: number = EM): FitRule['needs'] {
  const at = (n?: number) => (n == null ? undefined : n * em);
  return { inline: at(rule.needs.inline), block: at(rule.needs.block) };
}

/** What a rule of the number's needs, in px, as the number stands: `set` is what the rules before it have made of it.
 * The value whole, across. Its short form, across, in the number's face. The change in its long form, across. The
 * note: its own width, and its line under the number as it is set. The number: the least it is set at across, which
 * on a screen of dots is the least screen where that is less, and its height as it is set, without its note.
 * A shorter form is never asked for more room than a fuller one, and a measure the number has none of is no need. */
export function numberNeed(of: Exclude<NonNullable<FitRule['of']>, 'beside' | 'under'>, sizes: NumberSizes, set: Record<string, string> = {}): FitRule['needs'] {
  const form = (fit: string) => sizes.forms.find((f) => f.fit === fit), last = sizes.forms.at(-1), now = form(formOf(set)) ?? last;
  const least = (...of: (number | undefined)[]) => { const has = of.filter((n): n is number => n != null); return has.length ? Math.min(...has) : undefined; };
  const value = form('')?.inline, short = form('short') && least(form('short')!.inline, value);
  if (of === 'value') return { inline: value };
  if (of === 'short') return { inline: short };
  if (of === 'delta') return { inline: sizes.delta ?? undefined };
  if (of === 'note') return sizes.note && now ? { inline: sizes.note.inline, block: now.block + sizes.note.block } : {};
  return last && now ? { inline: least(last.inline, short, value, sizes.screen ? SCREEN_LEAST * sizes.screen : undefined), block: now.block } : {};
}
/** What a rule of the number with its marks needs (`arranged`), in px, where an em is `em` px. Beside them: the number
 * as it is set there, which is its last form, small and short, then the gap, and room enough over the two that the
 * marks keep the rule's `share` of the view. Under the number, in a box: the number's height as its own rules have set
 * it (`set`), without its note, the gap under a number that stands over its marks, and the least a bare plot is drawn
 * in. Where the marks have that room, the note is given up before they are: its own rule is asked for their room too (`fitTo`). */
export function arrangedNeed(rule: FitRule, sizes: NumberSizes, em: number = EM, set: Record<string, string> = {}): FitRule['needs'] {
  const last = sizes.forms.at(-1), now = sizes.forms.find((f) => f.fit === formOf(set)) ?? last;
  if (!last || !now) return {};
  if (rule.of === 'beside') return { inline: (last.inline + LEAST.gap * em) / (1 - Math.min(Math.max(rule.share ?? 0, 0), 0.95)) };
  return { block: now.block + UNDER * em };
}
/** What bare marks take under the number, in em: the gap under a number that stands over its marks, and the least they are drawn in. */
const UNDER = NUMBER_GAP + LEAST.bare.block;
/** The form a number stands in, as the ruler names it (`NUMBER_FITS`), by the switch the rules have set. */
const formOf = (set: Record<string, string>): string => (set.number === 'small' ? 'small short' : set.number === 'short' ? 'short' : '');

/** True when the rule's container is short of the room its part needs, so its `hide`, `show` and `set` take effect.
 * A size the container does not have never matches, as an unknown container query never does. */
export function applies(rule: FitRule, room: Rooms): boolean {
  return shortOf(room[rule.container], needAt(rule, room.em));
}
/** Whether a container is short of a need, in px, in either direction. */
function shortOf(c: Room | null | undefined, need: FitRule['needs']): boolean {
  const short = (need?: number, has?: number | null) => need != null && has != null && has < need - SLACK;
  return !!c && (short(need.inline, c.inline) || short(need.block, c.block));
}

/** The rooms a view's rules ask about: its own, and its plot's. A plot nobody has measured is left out, and no rule on
 * it is asked. `null` says there is no plot to measure, and what sits in one has gone with it. A room is in px, and
 * `em` is the size of the view's type in px, its label face, where that is not `EM`.
 * `number` is what the view's number takes, in px, from a surface that has set its type and read it: left out, it is
 * reckoned from the scene's text. `rows` is the room a list's rows have, from a surface that has laid the view out:
 * left out, it is the view's height less what stands with the rows, where each of those has a height that can be said. */
export interface Rooms { view: Room; plot?: Room | null; em?: number; number?: NumberSizes; rows?: Room | null }

/** What the fit rules make of a view at a room. */
export interface Fit {
  /** The parts that show: the view's own, less the ones a rule hides, with the ones a rule shows in their place. */
  parts: string[];
  /** Every target a rule hides here, parts among them. The rest name marks or labels inside a part: by role
   * (`role:comparison`), by axis (`axis:2`), a rim's ranked names (`rim.ranked`), a tick (`x-tick.mid`). */
  hidden: string[];
  /** The switches set here: a key's shorter form, the number beside the plot, a drawing without an encoding, the number's own forms. */
  set: Record<string, string>;
  /** How many of a list's rows show, the first of them: the whole ones the room its rows have holds. Said wherever
   * the view was handed a height and that room can be said. Absent at natural height, where every row shows, and in a
   * box where a part stands with the rows whose height is its content's: the rows' room is then the surface's to say. */
  rows?: number;
  /** The rule under which the view gives way, whole, to a preset. Nothing of this view shows then: `parts` is empty. */
  fallback?: FitRule;
  /** The preset it becomes under that rule: the one the rule names, or names for this view's layout (`fallbackOf`). */
  becomes?: string;
  /** Each rule that holds here, in order: the parts it took that were showing, and the ones it put in their place. */
  held: { rule: FitRule; hid: string[]; showed: string[] }[];
}

/** What a view holds, as its rules ask of it: its scene, its layers' marks, and whether its query
 * fills a preset a rule would have it become. `via` is what it has given way from already (`gaveWay`). */
export interface FitView { marks?: string[]; fills?: (preset: string) => boolean; via?: string[] }

/** What a view has, for a rule that is for one kind of view (`has`): each part its scene shows, and `track` where a
 * row's track stands beside its label. A surface says the same of its figure, for the compiled rules to ask. */
export const hasOf = (scene: { parts: string[]; track?: string | undefined; nodes?: readonly { part: string; key?: string }[] }): string[] => {
  const has = scene.track && !scene.parts.includes('track') ? [...scene.parts, 'track'] : scene.parts;
  // `ends`: every entry of the legend has a label where its line ends, so the labels may stand for it. A dot or a bar has no end.
  const keyed = (scene.nodes ?? []).filter((n) => n.part === 'legend' && n.key?.startsWith('legend:')), labelled = new Set((scene.nodes ?? []).filter((n) => n.part === 'labels').map((n) => n.key));
  return keyed.length && keyed.every((n) => labelled.has('label:' + n.key!.slice(7))) ? [...has, 'ends'] : has;
};

/** A view at a room, read off its fit rules with no browser. It is the reading a stylesheet compiled from the same
 * rules gives (`compileFitRules` in packages/dom): every rule of the layout whose container is short of its need
 * holds, each on its own, and where two say otherwise of one part the later one wins. A rule for a mark is asked only
 * of a view that holds it, one for a kind of view (`has`) only of that kind. `rules` are the context's, with a custom
 * mark's own after them. A rule whose need is the content's own (`of`, `each`) is read after the rest, wherever it
 * stands among them: what it is asked of is what they have left showing. Pure, and it measures nothing: such a need is
 * what a surface said it read (`Rooms`), or what core reckons from the scene, and what else depends on the content is
 * the surface's to see to. A surface that has said what the view has already (`has`, as `hasOf` gave it) is taken at
 * its word, for a scene it kept without its nodes' keys. */
export function fitTo(scene: { layout: Layout; parts: string[]; track?: string | undefined; rows?: string[] | undefined; has?: readonly string[] | undefined; nodes: { part: string; key?: string; text?: unknown; short?: unknown }[] }, room: Rooms, rules: FitRule[], view: FitView = {}): Fit {
  const marks = view.marks ?? [], has = scene.has ?? hasOf(scene), em = room.em ?? EM;
  const swap = fallbackRule(rules, scene.layout, view.via, view.fills && { marks, fills: view.fills });
  const fit: Fit = { parts: scene.parts.slice(), hidden: [], set: {}, held: [] }, gone = new Set<string>();
  const mine = (r: FitRule) => (!r.layout || r.layout === scene.layout) && (!r.mark || marks.includes(r.mark)) && (!r.has || has.includes(r.has));
  // A rule that holds does what it says. `held` is the rule as it was asked: with its need said in em, where that is the content's.
  const hold = (r: FitRule, held: FitRule = r) => {
    const hid = r.hide.filter((t) => fit.parts.includes(t)), showed = (r.show ?? []).filter((t) => !fit.parts.includes(t) && scene.nodes.some((n) => n.part === t));
    r.hide.forEach((t) => gone.add(t)); (r.show ?? []).forEach((t) => gone.delete(t));
    // The number leads where it shows, as it does in a scene. The rest stand after what is there.
    fit.parts = [...showed.filter((t) => t === 'number'), ...fit.parts.filter((p) => !hid.includes(p)), ...showed.filter((t) => t !== 'number')];
    Object.assign(fit.set, r.set);
    fit.held.push({ rule: held, hid, showed });
  };
  // A need that is the content's own, as it was asked: said in em, as every need is.
  const asked = (r: FitRule, need: FitRule['needs']): FitRule => ({ ...r, needs: { ...(need.inline != null && { inline: need.inline / em }), ...(need.block != null && { block: need.block / em }) } });
  for (const r of rules) {
    if (!queried(r) || !mine(r)) continue;
    // A rule on the plot holds when there is no plot left: what sits in it has gone with it.
    if (!applies(r, room) && !(r.container === 'plot' && (room.plot === null || gone.has('plot')))) continue;
    if (r.fallback) {
      if (r !== swap) continue;                                             // a preset the query cannot fill is no fallback of this view's
      fit.held.push({ rule: r, hid: fit.parts, showed: [] });
      return { ...fit, parts: [], fallback: r, becomes: fallbackOf(r, scene.layout, view.fills)! };
    }
    hold(r);
  }
  // The number's own rules, of whatever layout, once the layout's have said whether it shows and where. Beside its
  // marks (`arrange: side`, with something still beside it) it is set by the rule that put it there.
  const sizes = room.number ?? numberSizes(scene.nodes, em), beside = () => fit.set.arrange === 'side' && fit.parts.length > 1 && fit.parts.includes('number');
  const over = () => fit.set.arrange === 'over' && fit.parts.length > 1 && fit.parts.includes('number');
  // Beside its marks, first: whether they keep their share of the view there. Where they do not, the rule says what
  // becomes of them, and the number is no longer beside them, so its own rules are asked after.
  if (sizes) for (const r of rules) {
    if (r.of !== 'beside' || !mine(r) || !beside()) continue;
    const need = arrangedNeed(r, sizes, em);
    if (shortOf(room[r.container], need)) hold(r, asked(r, need));
  }
  // The marks under the number, in a box: asked once the number's value has its form, and before its note is asked.
  // Where the box has no room for the two, the marks go, and the note is then asked as a number alone has it asked.
  let asked_under = false;
  const under = () => {
    if (asked_under || !sizes) return;
    asked_under = true;
    if (over()) for (const r of rules) {
      if (r.of !== 'under' || !mine(r)) continue;
      const need = arrangedNeed(r, sizes, em, fit.set);
      if (shortOf(room[r.container], need)) hold(r, asked(r, need));
    }
  };
  if (sizes && fit.parts.includes('number') && !beside()) for (const r of rules) {
    if (!r.of || arranged(r)) continue;
    if (r.of === 'note' || r.of === 'number') under();
    const need = numberNeed(r.of as Parameters<typeof numberNeed>[0], sizes, fit.set);
    // Over bare marks that have their room, the note goes before they do: it is asked for their room with its own.
    if (r.of === 'note' && need.block != null && over()) need.block += UNDER * em;
    if (!shortOf(room[r.container], need)) continue;
    const held = asked(r, need);
    if (!r.show?.includes('prose')) { hold(r, held); continue; }
    // The sentence takes the place of the whole view, the marks under the number among it.
    fit.held.push({ rule: held, hid: fit.parts, showed: ['prose'] });
    fit.parts.forEach((p) => gone.add(p));
    fit.parts = ['prose'];
    break;
  }
  // Where a container's rules have none of the number's own, the marks under it are asked all the same.
  if (!fit.parts.includes('prose')) under();
  // Whole rows, last: what stands with them has taken its form by now.
  const count = scene.rows?.length ?? 0;
  if (count && fit.parts.includes('rows')) for (const r of rules) {
    if (r.each == null || !mine(r)) continue;
    const c = r.container !== 'rows' || room.rows !== undefined ? room[r.container] : rowsRoom(fit, room, em, sizes ? numberBlock(sizes, fit.set, gone.has('number.note')) + NUMBER_GAP * em : undefined);
    if (c?.block == null) continue;
    const fits = Math.max(0, Math.min(count, Math.floor((c.block + SLACK - (r.needs.block ?? 0) * em) / (r.each * em)) + 1));
    // What stands under every row goes where they and it do not all fit. The rows are counted by the rule that is theirs.
    if (r.hide.length) { if (fits < count) hold(r); continue; }
    fit.rows = fits;
    if (fits < count) fit.held.push({ rule: r, hid: [], showed: [] });
  }
  fit.hidden = [...gone];
  return fit;
}
/** A number's height as it is set, in px: its form's, and its note's where it has kept one. */
function numberBlock(sizes: NumberSizes, set: Record<string, string>, noteGone: boolean): number {
  const form = sizes.forms.find((f) => f.fit === formOf(set)) ?? sizes.forms.at(-1);
  return (form?.block ?? 0) + (sizes.note && !noteGone ? sizes.note.block : 0);
}
/** The room a list's rows have where no surface has said: the view's height, less what each part that stands with them
 * takes (`WITH_ROWS`, and `number`: the number with the gap under it). Undefined for a view of natural height, which
 * shows every row, and where a part stands with the rows whose height is its content's. */
function rowsRoom(fit: Fit, room: Rooms, em: number, number: number | undefined): Room | undefined {
  let block = room.view.block;
  if (block == null) return undefined;
  for (const p of fit.parts) {
    const takes = p === 'rows' ? 0 : p === 'number' ? number : WITH_ROWS[p] != null ? WITH_ROWS[p]! * em : undefined;
    if (takes == null) return undefined;
    block -= takes;
  }
  return { inline: room.view.inline, block: Math.max(0, block) };
}

/** What a view gives up under a rule's `fallback`, as `via` holds it: its layout, which a rule of no layout is handed,
 * and with it the mark where the rule is for one. */
export const gaveWay = (rule: FitRule, layout: Layout = rule.layout!): string => (rule.mark ? layout + ' (' + rule.mark + ')' : layout);

/** The preset a view laid out as `layout` becomes under a rule's `fallback`: the one the rule names, or names for that
 * layout, and of several the first the view's query can fill (`fills`). None where the rule names none for the layout. */
export function fallbackOf(rule: FitRule, layout: Layout, fills: (preset: string) => boolean = () => true): string | undefined {
  const named = typeof rule.fallback === 'string' ? rule.fallback : rule.fallback?.[layout];
  return [named ?? []].flat().find(fills);
}

/** The rule under which a layout gives way to a preset: the first of its rules, or of a mark's own, that names a `fallback`.
 * `view` says what the view holds, where the caller knows: its layers' marks, for a rule that
 * is for one mark, and whether its query has what a preset's slots ask for. A rule whose preset the query cannot fill
 * is passed over, so a layout that draws queries of more than one shape names a fallback for each, in rules of the
 * same need, and the first that can be drawn is the one: a preset that takes a dimension and, after it, one that takes none. With no
 * `view` a rule for a mark is passed over too: nothing says the view holds it.
 * `via` holds what the view has already given up on its way here (`gaveWay`). A fallback that leads back to one of
 * them would never settle, so that throws. */
export function fallbackRule(rules: FitRule[], layout: Layout, via: string[] = [], view?: { marks: string[]; fills(preset: string): boolean }): FitRule | undefined {
  const rule = rules.find((r) => (!r.layout || r.layout === layout) && r.fallback && (!r.mark || !!view?.marks.includes(r.mark)) && fallbackOf(r, layout, view?.fills) != null), gave = rule && gaveWay(rule, layout);
  if (gave && via.includes(gave)) throw new Error('A fit rule\'s "fallback" leads back to the "' + gave + '" layout (' + via.concat(gave).join(', then ') + '), so the view would never settle. Name a preset that is laid out another way, or remove "fallback" from the rule.');
  return rule;
}
