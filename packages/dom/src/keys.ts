import { POINT_INSET, formats, holds, layerKeys, metricOf, most, notesOf, partialNote, rowKeys, unitsOf, whereOf, type Catalog, type Formats, type Layer, type Query, type RectNode, type Result, type Row, type Scene, type Gesture, type Where } from '@unified-analytics/core';
import { attr, ensure, paintVar, prop } from './dom.ts';
import { centred, say, tip as chip } from './chrome/tip.ts';
import { apart } from './measure.ts';
import { FOCUS, HOVER, SELECTED, token } from './tokens.ts';
import { SWATCH, swatch as swatchOf } from './chrome/swatch.ts';
import { nearest } from './layouts/points.ts';
import { IS, STATE, emphasise, gestureOf, hold, rove, type Emphasis, type How } from './rove.ts';
import { FROM_TOP, em } from './layout.ts';

/* Hit targets, the keyboard and the readout. A layout marks the element that holds its points with `data-hits`
 * ("x" where they run across, "y" where they run down), and each point is a child carrying `data-row`. Bars in a
 * list and segments of a band are their own targets. A plot has no element per point, so it gets a layer of them.
 *
 * The keyboard is version 4's, read from `useKeyboardNavigation` on Jetpack trunk: one tab stop, nothing chosen on
 * focus, left and right step and stop at the ends, Enter or Space activates the chosen point, Escape lets go of it
 * and Tab moves on. To assistive technology the holder is a listbox and each point an option named by its readout,
 * so the words on screen and the words announced are one string.
 *
 * Points at two metrics have no order along either axis. Loose, an arrow goes to the nearest point that way
 * (layouts/points.ts). Joined by a line they have the line's order, which is the rows': left and right step back and
 * on along it, as along any line, wherever on the plot that takes the reader, and up and down do nothing.
 *
 * A plot split into series has several values at each point. The point's readout says them all, and up and down
 * step through the series there: up from the whole point to the first series, which is the foot of a stack, and
 * down again to the whole. Left and right keep the series. Version 4 was not read for this; it is ours until it is.
 *
 * A list whose rows are divided into series has them along each row, so there left and right step through the series
 * of the chosen row, in their order: on from the whole row to its first series, and back again to the whole. Up and
 * down step from row to row and keep the series. Only the series the row has are stepped through: by `detail` a row
 * may hold a few of many.
 *
 * A plot split by `detail` has series in one paint and no legend, and may have any number of them. Its point says how
 * many there are and which has the most, and not every one. Up and down step through them as they do through
 * colours, one at a time in the engine's order: a chosen one stands out of the mass, which is the one way to read a
 * single line of many. ponytail: one press a series, so the fortieth of forty is forty presses away. Home, End and a
 * step of several would shorten it, if a plot of that many is ever read by keyboard.
 *
 * A series' key is a thing to choose as well: its entry in the legend, and its name at its line's end, which stands
 * in for the legend where a rule swaps them (reference, Decided 88). Each holder of them is a tab stop of its own,
 * after the points', and is the same model: nothing chosen on focus, the arrows step and stop at the ends, Enter or
 * Space activates, Escape lets go. The pointer chooses the entry it is over. A chosen entry brings its whole series
 * out, Highlighted wherever it is drawn with the rest of the plot Dimmed, as a series chosen at a point is. Activated,
 * it proposes the filter the series is, its value of the split's dimension, on `ua-select`: what that does to the
 * selection is the host's, as for a point. It is not version 4's, whose legend hides a series: nothing here is hidden,
 * since what a view is of is its query's (reference, Open 25). An entry for a metric, where a plot's layers measure
 * several, is no value of a dimension, so no filter says it, and it is not chosen.
 *
 * A plot whose x has an order of its own, a time or a number, takes a drag: a mouse pressed on one point and let go on
 * another proposes the run between them, both included, as the filter it is (`ua-select`, with a run for its `where`).
 * It is version 4's drag to zoom, said as a selection, since a view filters no row: a host that zooms puts the run in
 * its query's `where` and asks the engine again. The keyboard reaches the same run with what it has: Enter at one end
 * and Shift with Enter at the other. A touch that moves is a scroll, and proposes none. */

/** The companions of a metric the view asked for: the fields of `row` that came with `m` and that one of the plan's
 * layers encodes or its spec names to be read out (`also`, the plan's `readout`), in the engine's order. A result may
 * carry more, and those are not the view's to say. The comparison is not one of these: the query asks for it. The
 * readout and the table both list by this. */
export function companions(m: string, row: Row | undefined, layers: Layer[], also: readonly string[] = []): string[] {
  return Object.keys(row ?? {}).filter((f) => f.startsWith(m + '@') && f !== m + '@previous' && (also.includes(f) || layers.some((l) => Object.values(l.encode || {}).includes(f))));
}

/** The fields a row's readout says a value of, for one of the query's metrics: the metric, its period before where the
 * query compares, and its companions, each where the row has it. A crosshair that says fewer has the readout with it. */
export function saidOf(m: string, row: Row, q: Query, layers: Layer[], also: readonly string[] = []): string[] {
  return [m, ...(q.compare === 'previous' ? [m + '@previous'] : []), ...companions(m, row, layers, also)].filter((f) => row[f] != null);
}

/** What a companion is called beside its metric's value: its own label where the catalog has an entry for it ("rank"),
 * and its suffix where it has none ("p25"). Its value is written in its own unit either way (core's metricOf). */
export function companionLabel(f: string, catalog: Catalog): string {
  return Object.hasOwn(catalog.metrics, f) ? catalog.metrics[f]!.label.toLowerCase() : f.slice(f.indexOf('@') + 1);
}

/** A row's value of a dimension, as the readout and a table name it: a bin by both its ends, as its label on an axis is. */
export function dimName(row: Row, d: string, catalog: Catalog, F: Formats = formats()): string {
  return row[d + '@end'] == null ? F.dimension(row[d], catalog.dimensions[d]!) : F.bin(row[d], row[d + '@end'], catalog.dimensions[d]);
}

/** A row's name with what the view's layers say of it: the `label` of each rule or dot that is `at` its value of x
 * (core's notesOf). A note is drawn where there is room for it, and is said wherever the row is named: in its readout,
 * in the name a screen reader has for its point, under the crosshair and in the table. So it is never drawn only. */
export const noted = (name: string, row: Row | undefined, layers: Layer[], catalog: Catalog): string => (row ? [name, ...notesOf(layers, catalog, row)].join(', ') : name);

/** What the readout says for one row of the result, in the catalog's formats: the dimension value, each metric
 * (marked when its bucket is unfinished), its comparison if the row has one, and each companion of it that a layer
 * encodes or the spec names (`also`), under its suffix: what a range or a tick is drawn from is said as well as shown.
 * A metric no layer draws is said as any other is: what is read out and never drawn is one more of the query's. */
export function readout(row: Row, q: Query, catalog: Catalog, layers: Layer[], F: Formats = formats(), also: readonly string[] = []): string {
  // Two bins are each named by their dimension as well: two bare ranges do not say which is which.
  const both = (q.by || []).filter((d) => row[d + '@end'] != null).length > 1;
  const names = (q.by || []).map((d) => (both && row[d + '@end'] != null ? catalog.dimensions[d]!.label + ' ' : '') + dimName(row, d, catalog, F)).join(', '), partial = partialNote(row, F);
  const dims = names && noted(names, row, layers, catalog);
  // Never a row of dashes: a row with nothing to say, no value, no period before and no companion, says so in words.
  if (!q.metrics.some((m) => saidOf(m, row, q, layers, also).length)) return (dims ? dims + ': ' : '') + F.say('noData');
  const values = q.metrics.map((m) => {
    const def = catalog.metrics[m]!, prev = q.compare === 'previous' ? row[m + '@previous'] : null;
    const more = companions(m, row, layers, also).filter((f) => row[f] != null).map((f) => ', ' + companionLabel(f, catalog) + ' ' + F.value(row[f] as number, metricOf(catalog, f)!)).join('');
    return def.label + ' ' + F.value(row[m] as number | null, def) + (partial && ' ' + partial) + (prev == null ? '' : ', ' + F.say('previous') + ' ' + F.value(prev as number, def)) + more;
  }).join('; ');
  return dims ? dims + ': ' + values : values;
}

/** Whether a row's own words already say every value its readout would: each metric's, the period before where the
 * query compares, and what the engine sent with it. Such a row has no readout to show: it would be the row again.
 * ponytail: by the values alone. A label cut short for room is not counted as unsaid; the table has it whole. */
export function written(shown: string, row: Row, q: Query, catalog: Catalog, layers: Layer[], F: Formats = formats(), also: readonly string[] = []): boolean {
  return q.metrics.every((m) => {
    const def = catalog.metrics[m]!, prev = q.compare === 'previous' && row[m + '@previous'] != null ? [m + '@previous'] : [];
    return [m, ...prev, ...companions(m, row, layers, also).filter((f) => row[f] != null)].every((f) => shown.includes(F.value(row[f] as number | null, metricOf(catalog, f) ?? def)));
  });
}

/** What the readout says for one point of a split plot, from the rows there: the x value, each metric with the
 * engine's total for that x when the result has one, and the value of every series. With `mass`, where the series
 * are in one paint and may be many, it says how many there are and the one with the most there, by name: a comparison
 * of the engine's rows, as the prose's leader is.
 * ponytail: no companion is said of a point of several series, drawn or read out. A series chosen there says its own
 * (readout). Each series' line can say them when a split view is read for them unchosen. */
export function readoutAt(rows: Row[], total: Row | undefined, q: Query, catalog: Catalog, x: string, split: string, mass = false, F: Formats = formats(), layers: Layer[] = []): string {
  const of = catalog.dimensions[split]!, { name, metrics } = headAt(rows, total, q, catalog, x, F, layers);
  return name + ': ' + q.metrics.map((m, i) => {
    // A series with no value here says so in words, as a row's readout does, and never with a dash.
    const def = catalog.metrics[m]!, said = (r: Row) => F.dimension(r[split], of) + ' ' + (r[m] == null ? F.say('noDataOf') : F.value(r[m] as number, def));
    const top = most(rows, m);
    return metrics[i] + ' (' + (mass ? F.say('counted', { count: F.count(rows.length), dimension: of.label }, rows.length) + (top?.[m] != null ? ', ' + F.say('theMost', { said: said(top) }) : '') : rows.map(said).join(', ')) + ')';
  }).join('; ');
}

/** What a point of a split plot is called, and each metric there with the engine's total for the point where the result
 * has one: the head of its readout, in words (readoutAt) and as drawn (readoutLines). */
function headAt(rows: Row[], total: Row | undefined, q: Query, catalog: Catalog, x: string, F: Formats, layers: Layer[]): { name: string; metrics: string[] } {
  const first = rows[0] ?? {}, partial = partialNote(first, F);
  return {
    name: noted(F.dimension(first[x], catalog.dimensions[x]!), rows[0], layers, catalog),
    metrics: q.metrics.map((m) => { const def = catalog.metrics[m]!; return def.label + (total ? ' ' + F.value(total[m] as number | null, def) + (partial && ' ' + partial) : ''); }),
  };
}

/** The readout of a point of a split plot as it is drawn: a head that says the x and each metric with the engine's
 * total there, and a line to each series, its name and its value, which the readout sets beside a swatch of the
 * series' paint. readoutAt() says the same in words, for the point's name. More than one metric: each line has
 * their values in the head's order. */
export function readoutLines(rows: Row[], total: Row | undefined, q: Query, catalog: Catalog, x: string, split: string, F: Formats = formats(), layers: Layer[] = []): { head: string; lines: { series: string; name: string; value: string }[] } {
  const of = catalog.dimensions[split]!, { name, metrics } = headAt(rows, total, q, catalog, x, F, layers), head = name + ': ' + metrics.join('; ');
  return { head, lines: rows.map((r) => ({ series: String(r[split]), name: F.dimension(r[split], of), value: q.metrics.every((m) => r[m] == null) ? F.say('noData') : q.metrics.map((m) => F.value(r[m] as number | null, catalog.metrics[m]!)).join(', ') })) };
}

/** Where each key stands among `keys`, the first of two alike, as `indexOf` would say. It is asked for every point a
 * plot has, so a search each time would be a hundred times the work for ten times the points. */
const placesOf = (keys: readonly string[]): Map<string, number> => new Map(keys.map((k, i) => [k, i] as const).reverse());

/** The rows of the result at each point of the scene. One each, in step, unless the plot is split into series:
 * then `x` and `split` name the two dimensions, and a point has a row per series, in the series' order, whether they
 * are painted apart (`scene.series`) or not (`scene.detail`). A point is
 * found by the key core gave its rows (rowKeys), never by their value: two rows may say one value, and each has a
 * point of its own. */
export function rowsAt(scene: Scene, q: Query, result: Result): { rows: Row[][]; x?: string | undefined; split?: string } {
  const keys = scene.rows ?? [], by = q.by || [], order = scene.series ?? scene.detail ?? [];
  // ponytail: scene.rows and result.rows are taken to run in step, as every scene builder with no split makes them.
  if (!order.length || by.length !== 2) return { rows: keys.map((_, i) => (result.rows[i] ? [result.rows[i]!] : [])), x: by[0] };
  const x = by.find((d) => result.rows.length > 0 && keys.includes(String(result.rows[0]![d]))) ?? by[0]!, split = by.find((d) => d !== x)!;
  const places = placesOf(order), rank = (r: Row) => places.get(String(r[split])) ?? -1, own = rowKeys(result.rows, x, split), at = new Map(keys.map((k) => [k, [] as Row[]]));
  for (const r of result.rows) at.get(own.get(r)!)?.push(r);
  return { rows: keys.map((k) => at.get(k)!.sort((a, b) => rank(a) - rank(b))), x, split };
}

/** A value a crosshair marks at one point of a plot: how far up the plot it is, what it says, which y axis it is read
 * on (the second unit's is the far one), and the line it is a point of. */
export interface CrossMark { t: number; text: string; side: 0 | 1; role?: string; series?: string; /** The field of the row it says. */ field: string }

/** A crosshair at a point: what it says there, its plot, where that, the body and the point stand on the screen, and how wide the second y axis is. */
interface CrossAt { marks: CrossMark[]; plot: HTMLElement; p: DOMRect; b: DOMRect; r: DOMRect; far: number }

/** What each line of a plot draws at each of its rows, by row: a line's value there, in its metric's format, and where
 * the scene set it. A line is read against the axes, so these are what a crosshair says on them. A filled area says
 * nothing of its own, and neither does a bar or a dot, which wears the outline and keeps the readout.
 * `rows` are the result's at each point, as rowsAt() gives them, and `split` the dimension a split plot's series are of.
 * With `only`, the marks of that one row: a crosshair stands at one, and a value is put in words when it is asked for. */
export function crossMarks(scene: Scene, layers: Layer[], rows: Row[][], catalog: Catalog, split?: string, F: Formats = formats(), only?: string): Map<string, CrossMark[]> {
  const out = new Map<string, CrossMark[]>(), keys = scene.rows ?? [], places = only == null ? placesOf(keys) : new Map([[only, keys.indexOf(only)]]);
  if (scene.layout !== 'cartesian') return out;
  const ids = layerKeys(layers), units = unitsOf(catalog, layers), seen = new Set<string>();
  layers.forEach((l, li) => {
    const y = l.encode?.y, def = metricOf(catalog, y);
    if (l.mark !== 'line' || typeof y !== 'string' || !def) return;
    const prev = l.series === 'previous', field = prev ? y + '@previous' : y, side = units.indexOf(unitsOf(catalog, [l])[0]!) > 0 ? 1 : 0;
    for (const n of scene.nodes) {
      // A line's unfinished bucket is a path of its own: a dot of one point in a plot (core's scene.ts), and elsewhere a stroke from the last whole row, which is then in both. Each unfinished bucket after the first of a run is keyed with its row after that.
      if (n.kind !== 'path' || n.fill || n.part !== 'plot' || n.key.replace(/:partial(:lead)?(:.+)?$/, '') !== (n.series == null ? ids[li] : ids[li] + ':' + n.series)) continue;
      for (const p of n.points) {
        if (p.row == null) continue;                                       // where an area's ends cross, which is no row's
        const place = places.get(p.row);
        if (place == null) continue;
        const at = rows[place] ?? [], row = n.series == null ? at[0] : at.find((r) => String(r[split!]) === n.series), id = li + ':' + (n.series ?? '') + ':' + p.row;
        if (row?.[field] == null || seen.has(id)) continue;
        seen.add(id);
        const partial = prev ? '' : partialNote(row, F);
        out.set(p.row, (out.get(p.row) ?? []).concat({ t: p.y, text: F.value(row[field] as number, def) + (partial && ' ' + partial), side, field, ...(n.role && { role: n.role }), ...(n.series != null && { series: n.series }) }));
      }
    }
  });
  return out;
}

/** Where up and down move to among the series at one point, from `at` (-1 when the whole point is chosen). Null
 * when the key is not such a step. It stops at the last series, and at the whole point on the way back.
 * `along` is a list's: its series lie along the row, so the keys are right and left, or left and right where the page reads from the right. */
export function stepSeries(key: string, at: number, count: number, along = false, rtl = false): number | null {
  // Along a row the series run the way the page reads, and an arrow moves the way it points.
  const on = along ? (rtl ? 'ArrowLeft' : 'ArrowRight') : 'ArrowUp', back = along ? (rtl ? 'ArrowRight' : 'ArrowLeft') : 'ArrowDown';
  const d = key === on ? 1 : key === back ? -1 : 0;
  return d && count ? Math.min(Math.max(at + d, -1), count - 1) : null;
}

/** Where a key moves to among `count` points, from `at` (-1 when none is chosen). Null when the key is not a step.
 * Up and down step only where the points run down the page. Where they run across it from the right, `rtl`, left is
 * the way on and right the way back: an arrow moves the way it points. */
export function step(key: string, at: number, count: number, vertical = false, rtl = false): number | null {
  const on = rtl ? 'ArrowLeft' : 'ArrowRight', back = rtl ? 'ArrowRight' : 'ArrowLeft';
  const d = key === on || (vertical && key === 'ArrowDown') ? 1 : key === back || (vertical && key === 'ArrowUp') ? -1 : 0;
  return d && count ? Math.min(Math.max(at + d, 0), count - 1) : null;
}

/** The filter a drag from one row to another is: the run of the dimension along x between the two, both included, by
 * the order its values are written in, whichever end the drag began at. Null where either row has no value of it. */
export function runOf(x: string | undefined, a: Row | undefined, b: Row | undefined): Where | null {
  const u = x == null ? null : a?.[x], v = x == null ? null : b?.[x];
  if (u == null || v == null || typeof u === 'boolean' || typeof v === 'boolean') return null;
  return { [x!]: u <= v ? { from: u, to: v } : { from: v, to: u } };
}

/** The hit targets of a plot: one per row that drew a mark, tiling the plot from edge to edge, each reaching half
 * way to its neighbours. `c` is where the row's own x falls inside its target, for the rule that marks it: the
 * middle of its bars taken together, since a group has several side by side. */
export function hitNodes(scene: Scene): (RectNode & { c: number })[] {
  const cx = new Map<string, number>(), bars = new Map<string, [lo: number, hi: number]>();
  for (const n of scene.nodes) {
    if (n.part !== 'plot') continue;
    if (n.kind === 'rect' && n.row != null && n.x != null) { const b = bars.get(n.row); bars.set(n.row, [Math.min(b?.[0] ?? n.x, n.x), Math.max(b?.[1] ?? n.x, n.x + (n.w || 0))]); }
    else if (n.kind === 'path') { for (const p of n.points) if (p.row != null) cx.set(p.row, p.x); }
    else if (n.kind === 'circle' && n.row != null && n.x != null) cx.set(n.row, n.x);       // a dot on a time or category axis
    // A row's rule, or its tick. Half a tick is to one side of its band's middle, so it gives way to a mark that stands at the middle.
    else if (n.kind === 'line' && n.row != null && n.x != null && (!cx.has(n.row) || n.x === n.x2)) cx.set(n.row, (n.x + (n.x2 ?? n.x)) / 2);
  }
  bars.forEach(([lo, hi], row) => cx.set(row, lo + (hi - lo) / 2));
  const at = (scene.rows ?? []).filter((r) => cx.has(r)).map((r) => [r, cx.get(r)!] as const);
  // Columns of widths of their own meet where one's bars end and the next one's begin, which is not half way between their middles.
  const own = scene.scale === 'linear' && at.every(([r]) => bars.has(r)), edge = (a: string, b: string) => (bars.get(a)![1] + bars.get(b)![0]) / 2;
  return at.map(([row, x], i) => {
    const lo = i ? (own ? edge(at[i - 1]![0], row) : (at[i - 1]![1] + x) / 2) : 0, hi = i < at.length - 1 ? (own ? edge(row, at[i + 1]![0]) : (x + at[i + 1]![1]) / 2) : 1;
    return { key: 'hit:' + row, part: 'plot', kind: 'rect', row, x: lo, w: hi - lo, c: hi > lo ? (x - lo) / (hi - lo) : 0.5, paint: 'rule', layer: 'guide' };
  });
}

/** The plot's dots, where every row has one to wear Selected in place of its share's frame: the holder says so
 * (`data-every`, points.ts). Where only some rows have a dot, a dot `at` a value among them, a run of selected points
 * keeps its one frame, and the dot wears the outline as well. A held point is asked one at a time, as it always was:
 * the dot there wears the outline and its row has the readout, and a point with no dot has its crosshair. */
export const EVERY_DOT = '.uav-dots[data-every]';
/* Nothing here changes a size the measured pass reads: the readout is out of flow, and a chosen point gains only
 * an outline, an underline, a tint or a rule.
 *
 * A chosen mark says how it was chosen, in the states every atom has (rove.ts): Focus where the keys chose it, and
 * Hover where the pointer did. The holder with focus and the mark an arrow key chose in it wear one outline (FOCUS in tokens.ts): inside a holder and a row, which are clipped at their
 * edge, about a mark that stands free, and as the edge of a shape in an SVG. What the pointer is over wears none:
 * whatever holds a datum, its marks are Highlighted and every other mark stands back, Dimmed (#relay; reference,
 * Decided 89), and a row has a tint behind it besides (HOVER). A plot of lines has no mark at a point to bring out,
 * so a rule stands there, in the width and colour of whichever holds it; where a bar or a dot is there, the rule goes. */
/* The holders of series' keys: the legend of names, and the names at the line ends that stand in for it. */
const SERIES_KEYS = ':is(.uav-legend[data-names], .uav-labels)';
/* Whether an element has the keyboard's focus, in the document or the shadow tree it is in. */
const focused = (el: Element): boolean => (el.getRootNode() as Partial<DocumentOrShadowRoot>).activeElement === el;
const isKeys = (el: Element): boolean => !!el.classList && (el.classList.contains('uav-labels') || (el.classList.contains('uav-legend') && el.hasAttribute('data-names')));

/* The marks a held datum is read against (#relay): what is drawn from a row or a series. What only echoes one, or is
 * there to be pointed at, is none: a hit target, a legend's swatch, the copy of a region's edge, and the ground a map's
 * symbols stand on, which carries its row and draws nothing of it. A segment of a row is one (ranges.ts): a whisker
 * stands back with its box, an error bar with its dot, and a rug's stroke with its point. */
const MARKS = 'i[data-row], i[data-series], path[data-row], path[data-series]', NO_MARK = '.uav-hits, .uav-legend, .uav-legend-top, .uav-over, .uav-cross, .uav-land > [data-role="context"]';
/* A holder of things that are its own elements keeps their emphasis itself (chooseItem). */
const ITEMS = '[data-items]';

export const KEYS_CSS = `
:is([data-hits], .uav-cells):focus-visible { ${FOCUS.inside} }
/* A row's bar and its text are positioned, and so are the rows of a list, so they are painted over an outline drawn
 * inside the row or the list that holds them. There the outline is a box of its own, over them all. The rows are
 * subgrids of the view's columns, and Safari lays out again, on its own and by its own text, a row whose boxes change:
 * so the box is there whatever the state, and focus and the frame of what is selected only paint it. */
.uav-rows::after, .uav-row::after { content: ""; position: absolute; inset: 0; pointer-events: none; border-radius: inherit; }
.uav-rows:focus-visible { outline: none; }
.uav-rows:focus-visible::after, .uav-row${IS.focus}::after { ${FOCUS.inside} }
:is(.uav-bars, .uav-dots, .uav-points, .uav-band, .uav-cells) ${IS.focus} { ${FOCUS.around} }
svg[data-hits] path${IS.focus} { ${FOCUS.stroke} }
.uav-row${IS.hover} { ${HOVER.row} }
/* A point of a line with no dot drawn on it has no paint to bring out, so the pointer's is ringed. */
.uav-points i[data-bare]${IS.hover} { ${HOVER.around} }
/* The readout is a tooltip chip at a point (chrome/tip.ts), as wide as its words up to a width of its own. It stands
 * over a plot raised for its crosshair (below), which it may be shown with, where it is not in the top layer. */
.uav-readout { z-index: 3; left: 0; top: 0; inline-size: max-content; max-inline-size: min(40em, 100%); }
/* At a point of a split plot it is a head and a line to each series: a swatch of its paint, its name, and its value at the end. */
.uav-readout[data-lines] { display: grid; grid-template-columns: ${em(SWATCH.readout)} minmax(0, 1fr) auto; column-gap: 0.5em; align-items: center; min-inline-size: min(20em, 100%); }
.uav-readout[data-lines] > b { grid-column: 1 / -1; font-weight: inherit; }
.uav-readout[data-lines] > span:nth-of-type(2n) { text-align: end; }
/* In the top layer it is placed on the screen, over whatever holds the view, and is as wide as its words up to a width of its own. */
.uav-readout[popover] { position: fixed; inset: auto; margin: 0; border: 0; overflow: visible; max-inline-size: min(40em, 100vw - 1em); }
/* A line is read against the axes, so at a point of one the readout is a crosshair: the rule that stands at the point,
 * one that lies at each line's value there, and that value said on the axis it is read from, with the point's own
 * name on the x axis. It is drawn in the plot's box and its words stand over the tick labels they are among. A value
 * wider than its axis's gutter grows into the plot and never out of the view. The second line of a comparison is
 * said more quietly, on the secondary surface. Each of its words is a tooltip chip on an axis (chrome/tip.ts).
 * It says each line's value and no more. Where the row says more, a metric no line draws, the ends of an area, a
 * field the spec reads out, the readout is shown with it, over the plot (#show). */
/* The crosshair's words hang past the plot, over the axes. The plot is a layer of its own, so it is the plot that is
 * raised while it has a crosshair, or the axis labels after it would be drawn over them. */
.uav-plot:has(> .uav-cross) { z-index: 2; }
.uav-cross { position: absolute; inset: 0; z-index: 1; pointer-events: none; }
.uav-cross i { position: absolute; inset-inline: 0; inset-block-start: calc(${FROM_TOP} - var(--uav-rule) / 2); block-size: var(--uav-rule); background: var(--uav-rule-paint); }
.uav-cross-x { inset-block-start: calc(100% + 0.375em); unicode-bidi: plaintext; }
.uav-cross-y { translate: 0 -50%; text-align: end; }
.uav-cross-y[data-side="1"] { text-align: start; }
/* A row that says its own value has told the reader what the readout would, so there the readout waits, as a tooltip
 * does, and is not in the way of the list. A mark that is read against an axis, a ramp or a legend says no number, so
 * its readout comes at once. It waits only to appear: once it is up it follows the pointer or the keys from row to
 * row, and it is hidden again by leaving. The words a screen reader is given do not wait.
 * The readout is taken out with \`hidden\`, so its first style is where the wait starts from. */
.uav:has(.uav-row > .uav-f-value) > .uav-readout { transition: visibility 0s ${token('motion-delay-tooltip')}; }
@starting-style { .uav:has(.uav-row > .uav-f-value) > .uav-readout { visibility: hidden; } }
:is(.uav-hits, .uav-drag) { position: absolute; inset: 0; }
.uav-body[data-scale="point"] :is(.uav-hits, .uav-drag) { inset-inline: ${POINT_INSET}em; }
:is(.uav-hits, .uav-drag) i { position: absolute; inset-block: 0; inset-inline-start: calc(var(--uav-x) * 100%); inline-size: calc(var(--uav-w) * 100%); }
/* The run a mouse is being dragged along (Keys.#drag) is the pointer's, and wears the pointer's look (HOVER in
 * tokens.ts): its hairline, about the run from the rule that stood at the point it began on to the rule at the point
 * it has reached, which is where the frame of the run will be if the host marks it. Along bars it is from the first
 * bar's edge to the last one's. It is chrome and no atom, a box of its own over the plot that takes no pointer, and nothing is selected
 * until the host says so. The hairline is a border, which forced colours keep. It has no tint: the pointer's tint is
 * made to lie behind a row's words, and over marks a theme's may be opaque. Figma: the Plot selection set, Kind = Drag,
 * and its Point and Run for the line and the frame of what is selected along a plot, below. */
.uav-drag { pointer-events: none; }
.uav-drag i { box-sizing: border-box; border: ${HOVER.width} solid ${HOVER.color}; }
/* Between two rules, each side is on its rule and not beside it: a rule is centred on its point's place. */
.uav-drag i[data-rules] { translate: calc(${HOVER.width} / -2); inline-size: calc(var(--uav-w) * 100% + ${HOVER.width}); }
/* Hit targets are not marks. On a data change they take their new places at once, and one whose row has gone
 * goes at once: motion.ts keeps a leaving node only while --uav-leaving is set. */
.uav[data-moving] .uav-hits [data-key] { transition: none; }
.uav[data-moving] .uav-plot .uav-hits [data-exit] { --uav-leaving: initial; transition: none; }
.uav-hits ${IS.held}::before { content: ""; position: absolute; inset-block: 0; inset-inline-start: calc(var(--uav-c) * 100% - var(--uav-rule) / 2); inline-size: var(--uav-rule); background: var(--uav-rule-paint); }
.uav-plot:has(:is(.uav-bars, .uav-dots) > ${IS.held}) .uav-hits ${IS.held}::before { display: none; }
/* What is held is told by the rest standing back: every mark that is not of the held datum is Dimmed, in any layout,
 * each set by the relay (#relay, chooseItem). It is one look for the pointer and for the keys, for a mark and for its
 * key, and nothing is drawn round the pointer's mark. It comes and goes over a moment, but not while a change of data
 * is moving the marks (motion.ts), and not for a reader who asks for less motion. It is that share of what the mark
 * had (--uav-o, dom.ts): one the scene draws light, an incomplete bucket's bar, would else come forward by standing back. */
.uav-body ${IS.dimmed} { opacity: calc(var(--uav-o, 1) * ${token('opacity-dim')}) !important; }
@media (prefers-reduced-motion: no-preference) {
  .uav:not([data-moving]) .uav-body :is(i, path, [role="gridcell"], [role="treeitem"]) { transition: opacity ${token('motion-duration-exit')} ${token('motion-easing-update')}; }
}
/* In a plot split by detail every line is drawn light, so that many together read darker. The one chosen is drawn whole. */
.uav-body[data-mass] .uav-plot path${IS.highlighted} { opacity: 1 !important; }
/* A series chosen in a row of a list: the rest of that row's stand back, and a dot of many is drawn whole. Only where
 * a series is held (data-held-series, #relay): a row held whole keeps its dots light, so that many together still read darker. */
.uav-body[data-held-series] .uav-row > i${IS.highlighted} { opacity: 1 !important; }
/* A legend's entry of the chosen row or series is Highlighted, and underlined. A line end's name is a plot label, which draws its own (chrome/label.ts). */
:is(.uav-legend, .uav-legend-top) span${IS.highlighted} { text-decoration: underline; }
/* A holder of series' keys with the keyboard's focus, and the entry an arrow chose in it, wear the one outline. The
 * pointer's entry has no look but its series': Highlighted, with it. */
${SERIES_KEYS}:focus-visible { ${FOCUS.inside} }
${SERIES_KEYS} > span${IS.focus} { ${FOCUS.around} }
/* An entry that can be chosen says so to the pointer, as a row's entry of a whole does: it is no text to select. */
:is(${SERIES_KEYS} > [role="option"], .uav-legend > [data-row]) { cursor: pointer; }
/* Where the host keeps no selection, choosing an entry activates nothing, so it is not offered to the pointer. */
.uav:not([data-select]) :is(${SERIES_KEYS} > [role="option"], .uav-legend > [data-row]) { cursor: auto; }
/* Selected: what the host keeps picked is framed (SELECTED in tokens.ts), every atom of it that is a mark, a row or a
 * swatch, in any layout: these rules name what a thing is, and no layout. Every one asks for the state, so a view with
 * nothing selected is drawn by none of them. A mark that stands free wears the frame round it, and is lifted over its
 * neighbours inside its own holder, so the frame is whole where bars are stacked. */
:is(.uav-bars, .uav-dots, .uav-points) ${IS.selected} { ${SELECTED.around} z-index: 1; }
:is(.uav-bars, .uav-dots, .uav-points):has(> ${IS.selected}) { isolation: isolate; }
:is(.uav-bars, .uav-dots, .uav-points):has(> ${IS.selected}) > ${IS.held} { z-index: 2; }
/* What lies against the next of its kind wears it inside its own edge: a cell, a segment of a band, a swatch. */
.uav-band > ${IS.selected}, [role="gridcell"]${IS.selected}, .uav-swatch${IS.selected}, .uav-swatch-before${IS.selected}::before { ${SELECTED.inside} }
/* A point of a line has no mark of its own there. Its place is where its value stands along x, which is where the
 * pointer's rule and the crosshair stand, so selected it is a line there, in the frame's width: one value is one line,
 * and no box about the room it has to be pointed at. A run of points, the days a reader dragged along or reached
 * across with Shift, is one frame from the first one's line to the last one's. The plot is set from the left
 * whichever way the page reads, so its start is the left. Where a bar is there to wear the frame, or a dot at every
 * row (EVERY_DOT), none of this is drawn, as with the rule of a held point. A dot at some rows only, a point
 * annotation's, wears its outline and the run keeps its frame. */
.uav-hits > ${IS.selected}::after { content: ""; position: absolute; inset-block: 0; box-sizing: border-box; pointer-events: none;
  inset-inline-start: calc(var(--uav-c) * 100% - ${SELECTED.width} / 2); inline-size: 0; border-inline-start: ${SELECTED.edge}; }
.uav-hits > ${IS.selected}:has(+ ${IS.selected})::after { inset-inline-end: 0; inline-size: auto; border-block: ${SELECTED.edge}; }
.uav-hits > ${IS.selected} + ${IS.selected}::after { inset-inline-start: 0; inline-size: calc(var(--uav-c) * 100% + ${SELECTED.width} / 2); border-inline-start: 0; border-inline-end: ${SELECTED.edge}; border-block: ${SELECTED.edge}; }
.uav-hits > ${IS.selected} + ${IS.selected}:has(+ ${IS.selected})::after { inline-size: auto; inset-inline: 0; border-inline: 0; border-block: ${SELECTED.edge}; }
.uav-plot:has(:is(.uav-bars, ${EVERY_DOT}) > ${IS.selected}) .uav-hits > ${IS.selected}::after { display: none; }
/* Held as well, a point's rule is over its line: focus keeps its colour there. */
.uav-hits > ${IS.selected}${IS.held}::before { z-index: 1; }
/* A row, and a box that holds boxes, have their own content painted over their edge, so there the frame is a box of
 * its own, over it, with the corners a row's tint has. A row has that box always (above), so its frame is only a
 * border on it. A selected thing inside a selected thing says nothing more: a treemap's box is framed once. */
.uav-row${IS.selected} { border-radius: ${token('border-radius-bar')}; }
.uav-row${IS.selected}::after { border: ${SELECTED.edge}; }
[role="treeitem"]${IS.selected}:not(${IS.selected} *)::after { ${SELECTED.over} }
/* A shape is framed by its own edge, said over whatever its layout says of that edge. */
.uav .uav-body :is([data-hits], .uav-over) > path${IS.selected} { ${SELECTED.stroke} }
/* A selected atom that is also held wears both. Focus, and the ring of a place with no paint, keep their looks and stand a pixel
 * clear of the frame: outside it round a free mark, and inside it where the frame is a box of its own, which steps in
 * to leave them the edge. A shape has one edge to draw both on, so there the edge is as wide as the two, and focus has
 * its colour. */
:is(.uav-bars, .uav-dots, .uav-points) ${IS.selected}${IS.held} { outline-offset: calc(${SELECTED.width} + 1px); }
:is(.uav-row, [role="treeitem"])${IS.selected}${IS.focus}::after { inset: calc(${FOCUS.width} + 1px); }
.uav-row${IS.selected}${IS.focus}::after { ${FOCUS.around} }
.uav .uav-body :is([data-hits], .uav-over) > path${IS.selected}${IS.focus} { stroke: ${FOCUS.color}; stroke-width: calc(${SELECTED.width} + ${FOCUS.width}); }`;

/** A view's readout: one element, the figure's own, which every layout that says what is under the pointer sets.
 * In the top layer where there is one, so nothing that holds the view can clip it: a card, a scrolling panel. */
export function readoutOf(fig: HTMLElement): HTMLElement {
  const tip = chip(ensure(fig, 'div', 'uav-readout'), 'point');
  if (typeof tip.showPopover === 'function') tip.setAttribute('popover', 'manual');
  return tip;
}
/** An element of the readout's, with its words. */
function el(tag: string, words: string): HTMLElement { const e = document.createElement(tag); e.textContent = words; return e; }
/** Take the readout away. */
export function hideReadout(tip: HTMLElement): void {
  tip.hidden = true;
  watching.get(tip)?.abort(); watching.delete(tip);
  if (tip.hasAttribute('popover') && tip.isConnected && tip.matches(':popover-open')) tip.hidePopover();
}
// What is listening for the scroll that takes a shown readout away. Let go when it is hidden, however that came about.
const watching = new WeakMap<HTMLElement, AbortController>();
/** Show the readout, with the words it already has, at a point: over the point's middle, `--uav-c` along it where
 * the point says, and above it, or below where there is no room above inside the view, or over the view's top.
 * ponytail: placed once, when chosen. A scroll or a resize of the window takes it away; a view resized alone leaves it. */
export function placeReadout(tip: HTMLElement, fig: HTMLElement, point: HTMLElement): void {
  tip.hidden = false;
  const floats = tip.hasAttribute('popover') && tip.isConnected;
  if (floats && !tip.matches(':popover-open')) {
    tip.showPopover();
    // It is set on the screen and not in the page, so it would be left behind by a scroll. It goes instead. A scroll
    // does not leave the shadow tree it happens in, so every tree the view is inside is listened to, and the window.
    const gone = new AbortController(), heard = { capture: true, passive: true, signal: gone.signal };
    watching.set(tip, gone);
    for (let node: Node | null = fig; node; node = node instanceof ShadowRoot ? node.host : null) {
      node = node.getRootNode();
      node.addEventListener('scroll', () => hideReadout(tip), heard);
    }
    addEventListener('scroll', () => hideReadout(tip), heard);
    // A resize moves the point out from under it as surely.
    addEventListener('resize', () => hideReadout(tip), heard);
  }
  const f = fig.getBoundingClientRect(), r = point.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
  const c = parseFloat(point.style.getPropertyValue('--uav-c')), mid = r.left + r.width * (Number.isFinite(c) ? c : 0.5);
  if (floats) {
    // On the screen, a little in from its edge, and inside the view's own box, as it is without a top layer (below):
    // round the box is the host's, a card's title over the view or the next card under it. So above the point where
    // that is inside the box, else below it where that is, else over the box's top. A plot's point is a column the
    // plot's height, so there that is the plot's top, or under the plot where the box has room for it there.
    const above = r.top - h - 2, below = r.bottom + 2, edge = document.documentElement, head = Math.max(4, f.top), foot = Math.min(f.bottom, edge.clientHeight - 4);
    tip.style.setProperty('left', centred(mid, w, 4, edge.clientWidth - 4) + 'px');
    tip.style.setProperty('top', (above >= head ? above : below + h <= foot ? below : head) + 'px');
    return;
  }
  // Without a top layer: always inside the view, over its top where it is too small for above or below, because whatever
  // holds a view may clip at its edge. Rects are in the page's px and the readout is placed in the figure's own: under a
  // transform the two differ, by kx and ky.
  const W = fig.offsetWidth, H = fig.offsetHeight, kx = W > 0 && f.width > 0 ? W / f.width : 1, ky = H > 0 && f.height > 0 ? H / f.height : 1;
  const above = (r.top - f.top) * ky - h - 2, below = (r.bottom - f.top) * ky + 2;
  tip.style.setProperty('left', centred((mid - f.left) * kx, w, 0, f.width * kx) + 'px');
  tip.style.setProperty('top', (above >= 0 ? above : below + h <= f.height * ky ? below : 0) + 'px');
}

/** Atoms by the row each is drawn from. */
function byRow(atoms: Element[]): Map<string, Element[]> {
  const out = new Map<string, Element[]>();
  for (const el of atoms) { const row = el.getAttribute('data-row'); if (row != null) out.set(row, (out.get(row) ?? []).concat(el)); }
  return out;
}

/** The interaction of one view. It listens on the body, which outlives every paint, so nothing is bound per point. */
export class Keys {
  #host: HTMLElement; #fig: HTMLElement; #body: HTMLElement; #tip: HTMLElement;
  // The points' keys, where each stands among them (#place), the rows at each and what each is called.
  #keys: string[] = []; #places = new Map<string, number>(); #rows: Row[][] = []; #says: string[] = [];
  // At a point of a plot split into series painted apart, the readout's lines, and the paint of each series.
  #lines: ((i: number) => ReturnType<typeof readoutLines>) | null = null; #paints = new Map<string, string>();
  #at: string | null = null;
  // What the host keeps selected: a filter, and every atom whose rows all hold it is marked. The element only proposes one (#activate).
  #selected: Where | null = null;
  // The dimension a series is a value of, whether or not a point has series to step through.
  #of: string | undefined;
  // The series of a split plot, the one chosen at the point, and what a readout of one needs.
  #order: string[] = []; #series: string | null = null; #split: string | undefined; #q: Query | null = null; #catalog: Catalog | null = null; #layers: Layer[] = []; #F: Formats = formats(); #also: readonly string[] = [];
  // How the chosen point was chosen. Each has its own look, and a paint keeps the one it found.
  #how: 'keys' | 'pointer' = 'pointer';
  // What a crosshair says at a row of a plot of lines, the dimension on x, and the crosshair once one is drawn.
  #cross: (row: string) => CrossMark[] = () => []; #x: string | undefined; #crossEl: HTMLElement | null = null;
  // What the last #show() left held: the row and the series, every atom by its row, where the point stood, and whether
  // the readout was left out. It is good until a paint or the measured pass, which may change what there is to hold, and
  // it is kept only from the end of those, when the points have been named (`#still`).
  #shown: { row: string; series: string | null; atoms: Map<string, Element[]>; place: string; quiet: boolean } | null = null; #still = false;
  // Whether a drag has just been let go, so that the click it ends in is not a point's (#drag).
  #dragged = false;
  // The holders of series' keys this paint made, the filter each series that has a key is, and the series whose key is held, with how.
  #holders: HTMLElement[] = []; #filters = new Map<string, Where>(); #entry: { series: string; how: How } | null = null;

  constructor(host: HTMLElement, fig: HTMLElement, body: HTMLElement) {
    this.#host = host; this.#fig = fig; this.#body = body;
    this.#tip = readoutOf(fig);
    this.#tip.setAttribute('aria-hidden', 'true'); this.#tip.hidden = true;
    const row = (e: Event) => { const k = (e.target as Element).closest?.('[data-row]')?.getAttribute('data-row'); return k != null && this.#places.has(k) ? k : null; };
    rove<{ row: string; series: string | null }>(body, {
      hit: (e) => {
        const k = row(e);
        if (k == null) return null;
        // An arc of a circle's second ring is a target of its own: the pointer chooses it there, as up and down do (layouts/radial.ts).
        const of = (e.target as Element).closest?.('.uav-under [data-series]')?.getAttribute('data-series');
        return { row: k, series: of != null && this.#order.includes(of) ? of : null };
      },
      chosen: () => (this.#at == null ? null : { row: this.#at, series: this.#series }),
      same: (a, b) => a.row === b.row && a.series === b.series,
      // A click anywhere on the chosen row's point activates the series the keys chose there.
      under: (t, at) => t.row === at.row,
      choose: (t, how) => { if (!t || !this.#stays(t.row, t.series, how)) this.#show(t?.row ?? null, t?.series ?? null, how); },
      activate: (how, e) => this.#activate(how, e),
      holder: () => this.#box(),
      // Focus leaving a holder of series' keys is not the points' to answer: a click on a point takes it from there.
      blurs: (el) => !this.#holders.includes(el as HTMLElement),
      step: (e) => {
        const box = this.#box()!, points = this.#points(box), at = points.findIndex((el) => el.getAttribute('data-row') === this.#at);
        // Points in two dimensions: an arrow goes to the nearest point that way (layouts/points.ts). A proposal, not version 4's.
        if (box.dataset.hits === 'xy') {
          const near = nearest(e.key, at, points.map((el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }));
          return near == null ? null : { row: points[near]!.getAttribute('data-row')!, series: null };
        }
        // In a list the series lie along the chosen row, and are the ones that row has.
        const list = box.dataset.hits === 'y' && this.#order.length > 0, here = list ? (this.#rows[this.#place(this.#at)] ?? []).map((r) => String(r[this.#split!])) : this.#order;
        const series = at >= 0 && (list || box.dataset.hits === 'x') ? stepSeries(e.key, here.indexOf(this.#series ?? ''), here.length, list, getComputedStyle(box).direction === 'rtl') : null;
        if (series != null) return { row: this.#at!, series: here[series] ?? null };
        // A plot's points run from the left whatever the page, as its whole frame does (cartesian.ts), and a band's the way the page reads.
        const to = step(e.key, at, points.length, box.dataset.hits === 'y', box.dataset.hits === 'x' && getComputedStyle(box).direction === 'rtl');
        return to == null ? null : { row: points[to]!.getAttribute('data-row')!, series: this.#series };
      },
    });
    // The series' keys, by the same interaction: what is chosen is a series, by its entry.
    rove<string>(body, {
      hit: (e) => {
        const el = (e.target as Element).closest?.('[data-series]:not([data-row])'), s = el && this.#holders.includes(el.parentElement!) ? el.getAttribute('data-series') : null;
        return s != null && this.#filters.has(s) ? s : null;
      },
      chosen: () => this.#entry?.series ?? null,
      // A key chosen takes the place of a point that was: the series is brought out whole, and nothing is read out.
      // Letting go where no key is held is not this holder's to do: the point a touch chose stays for its click.
      choose: (s, how) => { if (s == null && !this.#entry) return; this.#entry = s == null ? null : { series: s, how: how ?? 'pointer' }; this.#show(null); },
      activate: (_, e) => {
        // Its key is the series itself, as a point's is its row: the same from the legend and from a line's end.
        const on = this.#entry?.series;
        if (on != null) propose(this.#host, on, this.#filters.get(on)!, gestureOf(e));
        return on != null;
      },
      holder: () => this.#holders.find((h) => focused(h)) ?? null,
      // And focus leaving the points is not theirs: a click on an entry takes it from the points, and is for the entry.
      blurs: (el) => this.#holders.includes(el as HTMLElement),
      step: (e) => {
        const holder = this.#holders.find((h) => focused(h));
        if (!holder) return null;
        // A legend's entries run the way the page reads, and wrap. The names at the line ends run down the plot's side, wherever each line ended.
        const down = holder.classList.contains('uav-labels'), entries = this.#entries(holder);
        if (down) entries.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
        const to = step(e.key, entries.findIndex((el) => el.getAttribute('data-series') === this.#entry?.series), entries.length, down, !down && getComputedStyle(holder).direction === 'rtl');
        return to == null ? null : entries[to]!.getAttribute('data-series');
      },
    });
    this.#drag(row);
  }

  /** Bind the drag, once, to the body: a mouse pressed on a point of a plot whose x has an order, moved to another and
   * let go proposes the run between them. Until it reaches a second point, and has moved half an em, it is a press,
   * and a click on the point it pressed: on a plot of many days a point is a pixel wide, and a hand that slips
   * one has not dragged. From there the view holds the pointer, so the drag goes on past the plot's edge and stops at
   * its last point, and the click that follows is on no point and activates none. Back at the point it began on it is
   * no run, and proposes nothing, and Escape gives it up. */
  #drag(row: (e: Event) => string | null): void {
    const body = this.#body;
    // Where it began and has reached, the pointer it is, where across the screen it was pressed, and what is listening for its end.
    let from: string | null = null, to: string | null = null, id = -1, x0 = 0, heard: AbortController | null = null;
    const end = () => { from = to = null; heard?.abort(); heard = null; this.#frame(null, null); };
    // A point of the plot, and not what echoes one elsewhere: a legend's entry, a rug's tick.
    const point = (e: Event) => (this.#box()?.contains(e.target as Node) ? row(e) : null);
    body.addEventListener('pointerdown', (e) => {
      end();
      if (e.pointerType !== 'mouse' || e.button !== 0 || !this.#runs() || (from = point(e)) == null) return;
      id = e.pointerId; x0 = e.clientX;
      // A press let go outside the view is over, though the body never hears of it; so is one given up with Escape,
      // and one whose pointer the browser takes back. The body hears its own first, and proposes there.
      const on = { signal: (heard = new AbortController()).signal };
      const over = (p: PointerEvent) => { if (p.pointerId === id) end(); };                  // its own pointer's end, and no other's
      addEventListener('pointerup', over, on); addEventListener('pointercancel', over, on);
      addEventListener('keydown', (k: KeyboardEvent) => { if (k.key === 'Escape') end(); }, { ...on, capture: true });
      this.#box()?.addEventListener('lostpointercapture', end, on);
    });
    body.addEventListener('pointermove', (e) => {
      if (from == null || e.pointerId !== id) return;
      // A button let go where nothing could see it, over another window: the drag is over.
      if (!(e.buttons & 1)) return end();
      // Held, the pointer's events are the holder's and name no point: the one it is over is found by where it is.
      const k = point(e) ?? this.#under(e.clientX);
      if (k == null || k === (to ?? from)) return;
      if (to == null) {
        if (Math.abs(e.clientX - x0) < (parseFloat(getComputedStyle(body).fontSize) || 16) / 2) return;
        try { this.#box()?.setPointerCapture?.(e.pointerId); } catch { /* a pointer that is already gone has nothing to hold */ }
      }
      to = k;
      this.#show(k, null, 'pointer');
      this.#frame(from, to);
    });
    body.addEventListener('pointerup', (e) => {
      if (from == null || e.pointerId !== id) return;
      const at = (k: string | null) => this.#rows[this.#place(k)]?.[0], where = to != null && to !== from ? runOf(this.#x, at(from), at(to)) : null;
      // A press let go on the next point over, short of a drag, is a click on the point it pressed. The browser sends
      // that click to what holds the two, which is no point, so it is activated here.
      const slip = to == null && (point(e) ?? this.#under(e.clientX)) !== from ? from : null;
      if (slip != null) { this.#show(slip, null, 'pointer'); this.#activate('pointer', e); }
      // The click that follows either is spent, wherever a browser sends it: back on the point a drag began on, it
      // activates none. It follows at once, so the next turn of the loop is past it.
      if (to != null || slip != null) { this.#dragged = true; setTimeout(() => { this.#dragged = false; }); }
      end();
      if (where) propose(this.#host, null, where, gestureOf(e));
    });
    // A press that is on its way to being a drag selects no text of the axes it passes.
    body.addEventListener('selectstart', (e) => { if (from != null) e.preventDefault(); });
  }
  /** Whether a drag along the points is a run: they are a plot's, across it, and the dimension along them is a time
   * or a number. The order a categorical dimension is drawn in is no order of its values, as with Shift (core's select). */
  #runs(): boolean {
    if (KEEPS_NONE.has(this.#host)) return false;
    const box = this.#box(), type = this.#x == null ? undefined : this.#catalog?.dimensions[this.#x]?.type;
    return !!box && box.classList.contains('uav-hits') && box.dataset.hits === 'x' && (type === 'time' || type === 'number');
  }
  /** The point on show that a place across the screen is in: the one that starts nearest at or before it, and the
   * leftmost where none does. A plot's points tile it from the left whichever way the page reads. */
  #under(x: number): string | null {
    const box = this.#box();
    // By where each is, and not by the order of the rows, which an engine may send ranked.
    let at: HTMLElement | undefined, best = -Infinity, first: HTMLElement | undefined, least = Infinity;
    for (const el of box ? this.#points(box) : []) {
      const left = el.getBoundingClientRect().left;
      if (left <= x && left > best) { at = el; best = left; }
      if (left < least) { first = el; least = left; }
    }
    return (at ?? first)?.getAttribute('data-row') ?? null;
  }
  /** Frame the run a drag is along, from one point to another, or take the frame away. It runs from one point's place
   * along x to the other's, the line its rule stands at (`--uav-c`), and where a point is bars, which have a width,
   * from the near edge of the one's to the far edge of the other's. */
  #frame(from: string | null, to: string | null): void {
    const box = this.#box(), of = (k: string | null) => (k == null || !box ? undefined : (Array.from(box.children) as HTMLElement[]).find((el) => el.getAttribute('data-row') === k));
    const a = of(from), b = of(to), plot = box?.parentElement;
    if (!plot || !a || !b || a === b) { this.#body.querySelector('.uav-drag')?.remove(); return; }
    const frame = ensure(plot, 'div', 'uav-drag'), el = (frame.firstElementChild as HTMLElement | null) ?? frame.appendChild(document.createElement('i'));
    frame.setAttribute('aria-hidden', 'true');
    const n = (p: HTMLElement, name: string) => Number(p.style.getPropertyValue(name)), bars = Array.from(plot.querySelectorAll<HTMLElement>('.uav-bars > [data-row]'));
    // A point's bars are in the plot's own ratios, as its share is, so their edges are read off them: the share
    // reaches half way to each neighbour, past the bars it holds.
    const ends = (p: HTMLElement): [number, number] => {
      const own = bars.filter((bar) => bar.getAttribute('data-row') === p.getAttribute('data-row'));
      if (own.length) return [Math.min(...own.map((bar) => n(bar, '--uav-x'))), Math.max(...own.map((bar) => n(bar, '--uav-x') + n(bar, '--uav-w')))];
      const x = n(p, '--uav-x'), w = n(p, '--uav-w'), c = p.style.getPropertyValue('--uav-c') === '' ? 0.5 : n(p, '--uav-c');
      return [x + c * w, x + c * w];
    };
    const lo = Math.min(ends(a)[0], ends(b)[0]), hi = Math.max(ends(a)[1], ends(b)[1]);
    prop(el, '--uav-x', lo); prop(el, '--uav-w', hi - lo);
    el.toggleAttribute('data-rules', !bars.some((bar) => [a, b].some((p) => p.getAttribute('data-row') === bar.getAttribute('data-row'))));
  }
  /** The entries of a holder of series' keys that can be chosen and are on show: one the measured pass gave up is passed over. */
  #entries(holder: HTMLElement): HTMLElement[] {
    return (Array.from(holder.children) as HTMLElement[]).filter((el) => this.#filters.has(el.getAttribute('data-series') ?? '') && !el.hasAttribute('data-thin') && !el.hasAttribute('data-exit') && el.getClientRects().length > 0);
  }

  /** After each paint: name the points the layout made, and keep the chosen one if it is still there. */
  paint(scene: Scene, q: Query, result: Result, catalog: Catalog, layers: Layer[], F: Formats = formats(), also: readonly string[] = []): void {
    this.#F = F; this.#also = also; this.#shown = null; this.#still = false;
    // A point of a plot of points is one row whatever colours it, so it is read as a row, and has no series to step through.
    const found = rowsAt(scene, q, result), { rows, x } = found, split = scene.parts?.includes('points') ? undefined : found.split, totals = (x != null && split != null && result.totalsBy?.[x]) || [];
    // The engine's total at each point, the first where it sends two.
    const total = new Map(totals.map((t) => [String(t[x!]), t] as const).reverse());
    this.#of = found.split; this.#keys = scene.rows ?? []; this.#places = placesOf(this.#keys); this.#rows = rows; this.#order = split == null ? [] : scene.series ?? scene.detail ?? []; this.#split = split; this.#q = q; this.#catalog = catalog; this.#layers = layers;
    this.#says = this.#keys.map((k, i) => (split == null ? readout(rows[i]![0] ?? {}, q, catalog, layers, F, also) : readoutAt(rows[i]!, total.get(k), q, catalog, x!, split, !scene.series, F, layers)));
    // A point is named whether or not it is ever held. What is drawn at one that is held, its crosshair's words and its readout's lines, is put in words then.
    this.#x = x; this.#cross = (row) => crossMarks(scene, layers, rows, catalog, split, F, row).get(row) ?? [];
    // A mass is in one paint, so it is said in words alone (readoutAt). Series painted apart each have a line and a swatch.
    this.#lines = split == null || !scene.series ? null : (i) => readoutLines(rows[i]!, total.get(scene.rows![i]!), q, catalog, x!, split, F, layers);
    this.#paints = split == null || !scene.series ? new Map() : new Map(scene.nodes.filter((n) => n.series != null && n.layer === 'data').reverse().map((n) => [n.series!, n.paint]));
    // A series painted apart has a key, and is chosen by it where a filter can say it: by the row's own value of the split.
    const of = found.split;
    this.#filters = new Map((of == null ? [] : scene.series ?? []).flatMap((s) => { const row = result.rows.find((r) => String(r[of!]) === s), where = row && whereOf(row, [of]); return where && Object.keys(where).length ? [[s, where] as const] : []; }));
    this.#holders = (Array.from(this.#body.children ?? []) as HTMLElement[]).filter(isKeys);
    for (const holder of this.#holders) {
      // To assistive technology a holder with series to choose is a listbox of them, as the points' is, each an option
      // by its name. The names at the line ends are a picture where they are not (layouts/cartesian.ts), and say so again.
      const entries = (Array.from(holder.children) as HTMLElement[]).filter((el) => this.#filters.has(el.getAttribute('data-series') ?? '')), any = entries.length > 0, ends = holder.classList.contains('uav-labels');
      attr(holder, 'role', any ? 'listbox' : null); attr(holder, 'aria-multiselectable', any ? 'true' : null); attr(holder, 'tabindex', any ? 0 : null);
      attr(holder, 'aria-label', of != null && any ? catalog.dimensions[of]?.label : null); attr(holder, 'aria-orientation', any ? (ends ? 'vertical' : 'horizontal') : null);
      if (ends) attr(holder, 'aria-hidden', any ? null : 'true');
      for (const el of Array.from(holder.children)) { const on = entries.indexOf(el as HTMLElement); attr(el, 'role', on < 0 ? null : 'option'); attr(el, 'id', on < 0 ? null : (ends ? 'end-' : 'key-') + on); if (on < 0) attr(el, 'aria-selected', null); }
    }
    // A key held by the keyboard, or by a mouse still over the view, is kept through a paint, as a point is.
    const entry = this.#entry;
    if (entry && !(this.#filters.has(entry.series) && (this.#holders.some((h) => focused(h)) || this.#body.matches(':hover')))) this.#entry = null;
    const box = this.#box();
    if (box) {
      attr(box, 'role', 'listbox'); attr(box, 'aria-multiselectable', 'true'); attr(box, 'aria-label', catalog.dimensions[x!]?.label);
      // Points in two dimensions have no one orientation, and the attribute has no value for both.
      attr(box, 'aria-orientation', box.dataset.hits === 'y' ? 'vertical' : box.dataset.hits === 'xy' ? null : 'horizontal');
    }
    // The options are named by name(), which reads what shows, so the view calls it once every view queued with it has painted.
    // Held by the keyboard, or by a mouse still over the view: no pointerover follows for an element that was kept, so a
    // point let go here would take the readout, and the next click, with it.
    const at = this.#at, held = at != null && this.#places.has(at) && !!box && (box.matches(':focus') || this.#body.matches(':hover'));
    // A view with no points of its own to choose, a treemap's, shows the one readout itself (chooseItem), and a paint
    // that keeps its choice has just shown it again: the keys leave it be.
    if (box || at != null || entry) this.#show(held && !this.#entry ? at : null, held && !this.#entry && this.#series != null && this.#order.includes(this.#series) ? this.#series : null);
    this.select(this.#selected);
    // A point is an option until the pass finds it is not on show. Said here, while nothing of the paint is styled yet:
    // a stylesheet reads the role, so said with the names it had every point of a long line styled once more.
    for (const el of Array.from(box?.children ?? [])) if (!el.hasAttribute('role')) el.setAttribute('role', 'option');
  }

  /** Mark Selected every atom whose rows all hold the filter the host keeps, and every other not. So a filter on the
   * dimension along x marks every mark at a point, one on the split marks a whole series, its line and its legend
   * entry with it, and one on both marks a single mark. A selection outlives a paint where its data do. */
  select(where: Where | null): void {
    // Where the host keeps no selection, nothing is marked, as nothing is said to be (#say).
    const held = (this.#selected = where && Object.keys(where).length && !KEEPS_NONE.has(this.#host) ? where : null);
    this.#body.querySelectorAll('[data-row], [data-series], [data-key]').forEach((el) => { const of = held ? this.#stands(el) : []; el.toggleAttribute(STATE.selected, of.length > 0 && of.every((r) => holds(r, held!))); });
    this.#say();
  }
  /** Say what is selected to assistive technology: each thing that can be chosen says whether it is, as the state says to a stylesheet. */
  #say(): void {
    // Where the host keeps no selection, nothing can be selected, and nothing says whether it is.
    const none = KEEPS_NONE.has(this.#host);
    this.#body.querySelectorAll(CHOSEN).forEach((el) => attr(el, 'aria-selected', none ? null : String(el.hasAttribute(STATE.selected))));
    for (const el of Array.from(this.#box()?.children ?? [])) { const c = this.#called.get(el); if (c) attr(el, 'aria-label', this.#named(el, c.says, c.pair)); }
  }
  // What each point was last called, and the one series' row it was called by where a series is chosen in it, before
  // what is said after it of the selection (#named).
  #called = new WeakMap<Element, { says: string; pair?: Row | undefined }>();
  /** Call a point by its readout, or by nothing: `pair` is the row of the series chosen in it, where its name is that
   * series' alone. Only an option has a name: a point that is not on show is its holder's picture, and a name would
   * bring it back to a screen reader. */
  #call(el: Element, says: string | undefined, pair?: Row): void {
    if (says == null || el.getAttribute('role') !== 'option') { this.#called.delete(el); attr(el, 'aria-label', null); return; }
    this.#called.set(el, { says, pair });
    attr(el, 'aria-label', this.#named(el, says, pair));
  }
  /** A point's name with what is selected there. A point of several series is one option, which is selected only when
   * all of it is, so where some of its series are selected and not all, their names follow its own: else a series
   * framed on the screen would be said nowhere. While the point is named by one series, the series chosen in it, what
   * follows is of that series alone: its name where it is selected, and nothing where it is not.
   * ponytail: by the rows a point has. A point that has only the selected series' row is wholly selected, and says so
   * as an option does, beside neighbours that name the series. */
  #named(el: Element, says: string, pair?: Row): string {
    const held = this.#selected, of = this.#of, rows = held && of != null ? this.#rows[this.#place(el.getAttribute('data-row'))] ?? [] : [];
    if (!held || of == null || rows.length < 2) return says;
    const on = (pair ? [pair] : rows).filter((r) => holds(r, held));
    return on.length && (pair || on.length < rows.length) ? this.#F.say('selectedOf', { said: says, names: on.map((r) => this.#F.dimension(r[of], this.#catalog!.dimensions[of]!)).join(this.#F.say('comma')) }) : says;
  }

  /** The rows an element stands for: what its holder says of it where its things are no rows (roveItems); the rows at
   * its point (`data-row`), of its series where it is one's (`data-series`); or every row of its series. */
  #stands(el: Element): Row[] {
    for (let up = el.parentElement; up; up = up.parentElement) { const d = stood.get(up)?.(el as HTMLElement) as { row?: Row; rows?: Row[] } | undefined; if (d) return d.rows ?? (d.row ? [d.row] : []); }
    const k = el.getAttribute('data-row'), s = el.getAttribute('data-series');
    if (k == null && s == null) return [];
    const at = k == null ? this.#rows.flat() : this.#rows[this.#place(k)] ?? [];
    return s == null || this.#of == null ? (k == null ? [] : at) : at.filter((r) => String(r[this.#of!]) === s);
  }

  /** Name the options: after each paint, and after the measured pass, which can take points away. A point is an option
   * only while it is on show (#points), so a list cut by a height limit counts the rows it shows, one leaving is no
   * option, and a list with none on show is no tab stop. Where a group of glyphs share a row, a unit's cells or its
   * seats, the first of them is the group's option and the rest are its picture, as are the glyphs that are no row's. */
  name(): void {
    // A fit rule may have taken the holder the keys were in, or the measured pass the entry itself, with no paint and
    // no blur to say so: its series is let go, as a point that is no longer on show is not activated.
    const on = this.#entry;
    this.#shown = null; this.#still = true;
    if (on?.how === 'keys' && !this.#holders.some((h) => focused(h) && h.getClientRects().length > 0 && this.#entries(h).some((el) => el.getAttribute('data-series') === on.series))) { this.#entry = null; this.#show(null); }
    const box = this.#box();
    if (!box) return;
    const shown = new Set(this.#points(box));
    attr(box, 'tabindex', shown.size ? 0 : null);
    for (const el of Array.from(box.children)) {
      const on = shown.has(el as HTMLElement), i = on ? this.#place(el.getAttribute('data-row')) : -1;
      attr(el, 'role', on ? 'option' : 'presentation'); attr(el, 'id', on ? 'hit-' + i : null);
      // The point a series is chosen in keeps that series' name (#show), which a pass that only measured must not take.
      const pair = on && el.getAttribute('data-row') === this.#at ? this.#pair(i) : undefined;
      this.#call(el, !on ? undefined : pair ? readout(pair, this.#q!, this.#catalog!, this.#layers, this.#F, this.#also) : this.#says[i], pair);
      if (!on) attr(el, 'aria-selected', null);
    }
    this.#say();
  }

  /** Where a row's key stands among the points, or -1 where it is none of theirs. */
  #place(k: string | null): number { return this.#places.get(k ?? '') ?? -1; }
  #box(): HTMLElement | null { return this.#body.querySelector<HTMLElement>('[data-hits]'); }
  /** The points on show, in the order of the result. One a fit rule or a height limit has taken away is passed over. */
  #points(box: HTMLElement): HTMLElement[] {
    // One to a row: the first of a group of glyphs that share one.
    const c = box.getBoundingClientRect(), by = new Map<string | null, HTMLElement>();
    for (const el of Array.from(box.children) as HTMLElement[]) if (!by.has(el.getAttribute('data-row'))) by.set(el.getAttribute('data-row'), el);
    return this.#keys.flatMap((k) => by.get(k) ?? []).filter((el) => { const r = el.getBoundingClientRect(); return el.getClientRects().length > 0 && r.left < c.right && r.top < c.bottom; });
  }

  /** Choose a row, or none, and with it one series there, or all. Everything drawn from the row is marked, and so is
   * what is drawn from the series: its mark at the row, its line, its name. The readout is set by the row's point. */
  #show(key: string | null, series: string | null = null, how = this.#how): void {
    this.#at = key; this.#series = series = key == null ? null : series; this.#how = how;
    const box = this.#box(), tip = this.#tip, was = this.#shown;
    this.#shown = null;
    // A point chosen takes the place of a series' key that was.
    const lit: Element[] = [], entry = key == null ? this.#entry : (this.#entry = null);
    const held = new Map<Element, Element>();                                // the entry held in each holder of keys
    // From one row to another only what is drawn from the two of them changes: the rest stands back already, and what a
    // series chosen at both brought out is out. A long list has thousands of atoms, and the pointer comes to a new row every few px.
    const changed = was && key != null && was.series === series ? [...new Set([was.row, key])].flatMap((k) => was.atoms.get(k) ?? []) : undefined;
    const atoms = changed ?? Array.from(this.#body.querySelectorAll('[data-row], [data-series]'));
    // What is read of the page is read before anything is written, so that the page is not laid out again after each
    // write. The first of a group of glyphs is its point.
    const point = (key != null && box && atoms.find((el) => el.getAttribute('data-row') === key && el.parentElement === box)) || null;
    const place = this.#still && key != null ? this.#placeOf(point) : '', crossed = point ? this.#crossAt(point, key!, series, atoms) : null;
    for (const el of atoms) {
      const row = el.getAttribute('data-row'), of = el.getAttribute('data-series'), on = key != null && row === key;
      // What echoes a row elsewhere, its rug tick and its legend entry, is Highlighted with it, and is not itself held.
      const echo = !!el.closest?.('.uav-ranges, .uav-legend, .uav-legend-top');
      if (row != null) hold(el, on && !echo ? how : null);
      // A series' key is held where it is the one chosen, and everything drawn from its series is Highlighted with it, at every row.
      else if (this.#holders.includes(el.parentElement!)) { const mine = entry != null && of === entry.series; hold(el, mine ? entry.how : null); if (mine) held.set(el.parentElement!, el); }
      if ((on && echo) || (of != null && (entry ? of === entry.series : of === series && (row == null || on)))) lit.push(el);
    }
    this.#relay(lit, key, entry ? entry.series : series, changed);
    if (box) attr(box, 'aria-activedescendant', point?.id);
    for (const holder of this.#holders) attr(holder, 'aria-activedescendant', held.get(holder)?.id);
    const marks = crossed?.marks ?? [], i = this.#place(key), pair = this.#pair(i);
    // A crosshair says each line's value there and no more. Where the row says more, a metric or a companion that no
    // line draws, it would be said nowhere a reader looks: the readout stands with the crosshair.
    // By field and not by count: two lines of one field say it twice, and a field neither says.
    const at = pair ?? this.#rows[i]?.[0], drawn = new Set(marks.map((m) => m.field));
    const cross = marks.length > 0 && (!at || this.#q!.metrics.flatMap((m) => saidOf(m, at, this.#q!, this.#layers, this.#also)).every((f) => drawn.has(f)));
    if (!point || cross) hideReadout(tip);
    this.#drawCross(point, crossed, how);
    const says = pair ? readout(pair, this.#q!, this.#catalog!, this.#layers, this.#F, this.#also) : this.#says[i] ?? '';
    // The option is named by what is read out, so a series chosen inside it is announced as it is shown.
    // ponytail: the name of the option in focus changes under it. Whether a screen reader says so is not checked.
    // With no point held, each has its own name again: the one a series was chosen in gives that series' up.
    if (this.#order.length && box) for (const el of changed?.filter((el) => el.parentElement === box) ?? Array.from(box.children)) this.#call(el, el === point ? says : this.#says[this.#place(el.getAttribute('data-row'))], el === point ? pair : undefined);
    if (point && !cross) this.#readOut(point, i, says, pair);
    if (this.#still && key != null) this.#shown = { row: key, series, atoms: was?.atoms ?? byRow(atoms), place, quiet: !!tip.hidden };
  }

  /** Set the readout at a point, or leave it out where the point's row says all of it: `says` are its words, and `pair` is the row of the series chosen there. */
  #readOut(point: Element, i: number, says: string, pair: Row | undefined): void {
    const tip = this.#tip;
    // A row that has every value in writing is its own readout. The option's name still says it to a screen reader.
    const row = pair ?? (this.#order.length ? undefined : this.#rows[i]?.[0]);
    if (row && point.classList?.contains('uav-row') && written(point.textContent ?? '', row, this.#q!, this.#catalog!, this.#layers, this.#F, this.#also)) { hideReadout(tip); return; }
    const lines = pair || i < 0 ? null : this.#lines?.(i);
    say(tip, !lines ? says : [el('b', lines.head), ...lines.lines.flatMap((l) => {
      const swatch = document.createElement('i'); swatchOf(swatch, 'readout');
      prop(swatch, '--uav-paint', paintVar(this.#paints.get(l.series) ?? 'series.1')); swatch.setAttribute('data-legend', '');   // a series' colour, plain where its marks are
      return [swatch, el('span', l.name), el('span', l.value)];
    })]);
    // Over the arc of a second ring where one is chosen, and else over the row's point.
    placeReadout(tip, this.#fig, (this.#series != null && this.#body.querySelector<HTMLElement>('.uav-under ' + IS.highlighted)) || (point as HTMLElement));
  }

  /** Where a point stands on the screen, and the figure it is in. */
  #placeOf(point: Element | null): string { return [this.#fig, point].map((el) => { const r = el?.getBoundingClientRect(); return r ? [r.left, r.top, r.width, r.height].join() : ''; }).join(' '); }
  /** Whether a row is held just so already, with nothing moved and its readout as it was left. The pointer comes to a
   * row again each time it crosses something drawn in it, a bar, a word, the rule of a crosshair, and nothing is to be done. */
  #stays(row: string, series: string | null, how: How | undefined): boolean {
    const on = this.#shown, box = this.#box();
    if (!on || on.row !== row || on.series !== series || this.#how !== how || !!this.#tip.hidden !== on.quiet) return false;
    return this.#placeOf(on.atoms.get(row)?.find((el) => el.parentElement === box) ?? null) === on.place;
  }

  /** Relay emphasis. What echoes the held datum elsewhere, its entry in a legend, its name at a line's end, its rug
   * tick, is Highlighted (`lit`). And every mark is read against the datum: the row held, the series held, or both.
   * A mark that is of it is Highlighted, one of another row or another series is Dimmed, and one the datum says
   * nothing of is left as it is: a line through every point, while a point is held. Nothing is inferred from another
   * atom by a stylesheet: the body says only whether a series is held (`data-held-series`). `atoms` are the only ones
   * whose emphasis can have changed, where that is known (#show). */
  #relay(lit: Element[], key: string | null, series: string | null, atoms?: Element[]): void {
    const to = new Map<Element, Emphasis>(lit.map((el) => [el, 'highlighted']));
    if (key != null || series != null) (atoms?.filter((el) => el.matches?.(MARKS)) ?? this.#body.querySelectorAll(MARKS)).forEach((el) => {
      if (el.closest?.(NO_MARK)) return;
      const row = el.getAttribute('data-row'), of = el.getAttribute('data-series'), byRow = row != null && key != null, bySeries = of != null && series != null;
      if (byRow || bySeries) to.set(el, (!byRow || row === key) && (!bySeries || of === series) ? 'highlighted' : 'dimmed');
    });
    (atoms ?? this.#body.querySelectorAll('[data-emphasis]')).forEach((el) => { if (!to.has(el) && !el.closest?.(ITEMS)) emphasise(el, null); });
    to.forEach((e, el) => emphasise(el, e));
    // Whether a series is held, at a point or whole: a row held whole brings out every mark of it, and a stylesheet
    // that has a look for the one series brought out cannot tell the two apart by the marks.
    attr(this.#body, 'data-held-series', series != null ? '' : null);
  }

  /** What the crosshair says at a point, with where its plot, the body and the point stand and how wide the second y
   * axis is; or nothing where the readout says it instead: where an axis is not on show to read a value against, where
   * a bar or a dot at the point wears the outline, and at the whole of a point of a split plot, whose series the
   * readout names one by one. A series chosen there has the crosshair to itself. `atoms` hold every atom of the row. */
  #crossAt(point: Element, key: string, series: string | null, atoms: Element[]): CrossAt | null {
    const every = this.#cross(key), marks = this.#order.length ? every.filter((m) => series != null && m.series === series) : every, body = this.#body;
    if (!marks.length) return null;
    const shown = (sel: string) => (body.querySelector(sel)?.getClientRects().length ?? 0) > 0;
    if (!shown('.uav-x-axis') || !shown('.uav-y-axis') || atoms.some((el) => el.getAttribute('data-row') === key && el.matches(':is(.uav-bars, .uav-dots) > *'))) return null;
    const plot = point.closest<HTMLElement>('.uav-plot')!;
    return { marks, plot, p: plot.getBoundingClientRect(), b: body.getBoundingClientRect(), r: point.getBoundingClientRect(), far: body.querySelector('.uav-y-axis-2')?.getBoundingClientRect().width ?? 0 };
  }

  /** Draw the crosshair at a point, or take it away. The rules lie where the scene set each value. The words are
   * placed once, as the readout is: the point's name under it and inside the view, and each value on its axis, a
   * line clear of the next (measure.ts), with the one there is no room for left out. All of them are written before
   * the first is measured, so the page is laid out for them once.
   * ponytail: placed in the page's px over the plot's own, so under a transform the words are off by its scale. */
  #drawCross(point: Element | null, at: CrossAt | null, how: 'keys' | 'pointer'): void {
    if (!point || !at) { if (this.#crossEl?.isConnected) { this.#crossEl.replaceChildren(); hold(this.#crossEl, null); } this.#crossEl = null; return; }
    const { marks, plot, p, b, r, far } = at, cross = this.#crossEl = ensure(plot, 'div', 'uav-cross');
    const add = <K extends 'i' | 'span'>(tag: K, cls: string) => { const el = cross.appendChild(document.createElement(tag)); if (cls) el.className = cls; return el; };
    hold(cross, how); cross.setAttribute('aria-hidden', 'true'); cross.replaceChildren();
    for (const m of marks) prop(add('i', ''), '--uav-t', m.t);
    // How far the body runs to either side of the plot: the gutters the axes are in.
    const before = p.left - b.left, after = b.right - p.right;
    const row = this.#rows[this.#place(point.getAttribute('data-row'))]?.[0], dim = this.#x == null ? undefined : this.#catalog!.dimensions[this.#x];
    const name = row && dim ? chip(add('span', 'uav-cross-x'), 'axis') : null;
    if (name) say(name, noted(this.#F.dimension(row![this.#x!], dim!), row!, this.#layers, this.#catalog!));
    const sides = ([0, 1] as const).map((side) => {
      const its = marks.filter((m) => m.side === side), gutter = side ? far : before;
      const says = its.map((m) => { const el = chip(add('span', 'uav-cross-y'), 'axis', m.role === 'comparison' ? 'secondary' : 'primary'); say(el, m.text); attr(el, 'data-role', m.role); attr(el, 'data-side', side); return el; });
      // Over its axis from the edge of the view, at least as wide as the gutter, and into the plot where it is wider.
      for (const el of says) { prop(el, side ? 'inset-inline-end' : 'inset-inline-start', -gutter + 'px'); prop(el, 'min-inline-size', Math.max(0, gutter - 3) + 'px'); }
      return { its, says };
    }).filter(({ says }) => says.length);
    const wide = name?.offsetWidth ?? 0, tall = sides.map(({ says }) => says[0]!.offsetHeight);
    const c = parseFloat((point as HTMLElement).style.getPropertyValue('--uav-c'));
    if (name) prop(name, 'left', centred(r.left + r.width * (Number.isFinite(c) ? c : 0.5) - p.left, wide, -before, p.width + after) + 'px');
    sides.forEach(({ its, says }, n) => apart(its.map((m) => (1 - m.t) * p.height), tall[n]! + 1, p.height).forEach((y, i) => { says[i]!.toggleAttribute('data-thin', y == null); prop(says[i]!, 'top', y == null ? null : y + 'px'); }));
  }

  /** The row of the chosen series at a point, when one is chosen and has a row there. */
  #pair(i: number): Row | undefined {
    return this.#series == null ? undefined : this.#rows[i]?.find((r) => String(r[this.#split!]) === this.#series);
  }

  /** `row` is the chosen series' at the point, or the point's first. `rows` is every row at the point. By a key, false
   * where no point on show is chosen. A click is on the row's own element, a legend's entry or a map's region among
   * them, whether or not the row has a point on show. */
  #activate(how: How, e?: Event): boolean {
    const box = this.#box();
    if (how === 'pointer' && this.#dragged) return false;
    if (this.#at == null || (how === 'keys' && (!box || !this.#points(box).some((el) => el.getAttribute('data-row') === this.#at)))) return false;
    const i = this.#place(this.#at), rows = this.#rows[i] ?? [], row = this.#pair(i) ?? rows[0];
    if (row) this.#host.dispatchEvent(new CustomEvent('ua-activate', { bubbles: true, composed: true, detail: { row, rows } }));
    // The datum is the point, or the chosen series' mark at it: its value along x, and of the split where a series is chosen.
    if (row) propose(this.#host, this.#at, whereOf(row, [this.#x, this.#pair(i) ? this.#split : undefined]), gestureOf(e));
    return true;
  }
}

/** Choose an element of a holder of them, or none, and say how, as the element's points are chosen. The readout is
 * the element's own name, and is the view's one readout, shown and placed as a point's is. */
export function chooseItem(holder: HTMLElement, el: HTMLElement | null, how: How = 'pointer'): void {
  holder.querySelectorAll(IS.held).forEach((on) => { if (on !== el) hold(on, null); });
  if (el) hold(el, how);
  // The rest stand back, as the marks of a plot do round a held one (#relay). A thing that holds the chosen one, or is
  // in it, is of it, and one inside a thing that stands back stands back with that and is not set back again.
  const item = things.get(holder), back = new Set<Element>();
  if (item) holder.querySelectorAll(item).forEach((it) => {
    const dim = !!el && it !== el && !it.contains(el) && !el.contains(it) && !back.has(it.parentElement?.closest(item) as Element);
    if (dim) back.add(it);
    emphasise(it, dim ? 'dimmed' : it === el ? 'highlighted' : null);
  });
  attr(holder, 'aria-activedescendant', el?.id);
  const fig = holder.closest<HTMLElement>('.uav')!, tip = readoutOf(fig);
  if (!el) { hideReadout(tip); return; }
  say(tip, el.getAttribute('aria-label') ?? '');
  placeReadout(tip, fig, el);
}

/** Propose a selection to the host: `where` is the filter the activated datum is, its value of each dimension it is
 * of; `how` is how it was activated (gestureOf); and `key` is its key in the view. The view decides nothing of what
 * that does to the selection: the host folds the proposal into the filter it keeps (core's select(), or boardSelect()
 * for a board) and sets the result back on the view (`selected`). */
function propose(from: Element, key: string | null, where: Where, how: Gesture): void {
  if (KEEPS_NONE.has(from)) return;
  from.dispatchEvent(new CustomEvent('ua-select', { bubbles: true, composed: true, detail: { key, where, how } }));
}

/* The views whose host keeps no selection (`rules.select` false): they propose none, by a click, a key or a drag. */
const KEEPS_NONE = new WeakSet<Element>();
/** Say whether a view's host keeps a selection. Where it keeps none, the view proposes none and offers no drag. */
export function keepsSelection(view: Element, keeps: boolean): void { if (keeps) KEEPS_NONE.delete(view); else KEEPS_NONE.add(view); }

/* The things that can be chosen, by the role each has: what says whether it is selected. */
const CHOSEN = '[role="option"], [role="gridcell"], [role="treeitem"]';

/* What each thing of a holder bound by roveItems activates with, by the holder: read where a selection is marked, for the rows the thing stands for. */
const stood = new WeakMap<Element, (el: HTMLElement) => object | undefined>();
/* The selector of a holder's things, by the holder, for the emphasis chooseItem relays among them. */
const things = new WeakMap<Element, string>();

/** rove() for a holder whose things are its own elements, each named by its readout: a grid's cells, a treemap's
 * boxes, a custom mark's. `item` selects them, and `step` says where a key goes from the chosen one, or from none.
 * `detail` is what the chosen one activates with, if it has anything to: its `row`, the `rows` it stands for where
 * they are several, and the filter it is (`where`), which is what it proposes as the selection. Bind it once, to a holder that outlives
 * every paint; a paint that lets go of the chosen one, or keeps it, says so with chooseItem(). */
export function roveItems(holder: HTMLElement, item: string, step: (e: KeyboardEvent, on: HTMLElement | null) => HTMLElement | null, detail: (el: HTMLElement) => object | undefined): void {
  // `item` may be a list of selectors, each of which the chosen one may match.
  const chosen = () => holder.querySelector<HTMLElement>(':is(' + item + ')' + IS.held);
  stood.set(holder, detail); things.set(holder, item); holder.setAttribute('data-items', '');
  rove<HTMLElement>(holder, {
    hit: (e) => (e.target as Element).closest?.<HTMLElement>(item) ?? null,
    chosen,
    choose: (el, how) => chooseItem(holder, el, how),
    activate: (_, e) => {
      const on = chosen(), d = on && detail(on);
      // From the view's element where the holder is in its shadow root, and from the holder where it is not.
      const from = (holder.getRootNode() as Partial<ShadowRoot>).host ?? holder;
      if (d) from.dispatchEvent(new CustomEvent('ua-activate', { bubbles: true, composed: true, detail: d }));
      const where = (d as { where?: Where } | undefined)?.where;
      if (on && where) propose(from, on.getAttribute('data-key'), where, gestureOf(e));
      return !!on;
    },
    step: (e) => step(e, chosen()),
  });
}
