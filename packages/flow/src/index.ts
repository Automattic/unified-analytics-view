import { SERIES, isDim, isMetric, layerKeys, registerMark, registerPreset, roleOf, rowKeys, tooManySeries } from '@unified-analytics/core';
import type { CustomMark, FitRule, Part, PathNode, RectNode, Row, SceneNode, TextNode } from '@unified-analytics/core';

/* The `link` mark: a ribbon from a value of one dimension to a value of another, as a custom mark (core's marks.ts).
 * One layer of it, alone, is a Sankey of one step, or of two through the value a query's `through` names: the page a
 * flow runs through, with where its visitors came from and where they went next. This is its half for core: a scene in ratios and its place in
 * pixels, with no DOM. The painter is in dom.ts.
 *
 *   { "mark": "link", "encode": { "x": <the source dimension>, "y": <the target dimension>, "size": <a metric> } }
 *
 * The query is by the two dimensions, so rows come back long, one per pair. Two columns of nodes, the sources on the
 * left and the targets on the right, each node as tall as the engine's total for its value (`result.totalsBy`), in the
 * engine's order. A ribbon for each row, as wide at each end as the row's share of the node it meets.
 *
 * The plan gave the target `x2`. Core keeps `x2` for a bar, a rule or an area that runs from one value to another,
 * and `encode` is a closed set a custom mark cannot add to, so the target is on `y`.
 *
 * It depends on core alone, and on the DOM package for its painter. One step is two stacks and a curve between them. */

const GAP = 0.02;       // of the plot's height, between one node and the next
/** How far across a node is, in em of the view's type. A scene has no sizes, so this is each painter's, as a dot's radius is. */
export const NODE = 0.6;
/** What stands between a node and its label, in em. */
export const LABEL = 0.45;

/* A node's name is the key to it, and a Sankey with no names says only that things flow. So the names stay as long as
 * the ribbons do, and short of the room they need the view is not a smaller Sankey: it becomes the grid of the same
 * pairs, which reads at any width. The first dimension is down its side and the second across, so the sources are its
 * rows and the targets its columns. */
export const LINK_RULES: FitRule[] = [
  { id: 'marks',  layout: 'link', container: 'view', needs: { inline: 24, block: 10.5 },      // a name inside each column, and ribbons between
    hide: [], fallback: 'heatmap' },
];

const round = (n: number) => Math.round(n * 100) / 100;
/** A ribbon in a box 100 by 100: from `y0`, `w0` deep, on the left edge to `y1`, `w1` deep, on the right, all in ratios of the box. */
/** A ribbon in a box 100 by 100: from `y0`, `w0` deep, at `x0` across to `y1`, `w1` deep, at `x1`, all in ratios of the box. */
const ribbon = (x0: number, y0: number, w0: number, x1: number, y1: number, w1: number) => {
  const [a, b, c, d] = [y0, y0 + w0, y1, y1 + w1].map((y) => round(y * 100)), [l, r] = [x0, x1].map((x) => round(x * 100)), m = round((l + r) / 2);
  return 'M' + l + ',' + a + 'C' + m + ',' + a + ' ' + m + ',' + c + ' ' + r + ',' + c + 'L' + r + ',' + d + 'C' + m + ',' + d + ' ' + m + ',' + b + ' ' + l + ',' + b + 'Z';
};

/* A node: `v` is what it is as tall as, `out` its total as a source and `in` as a target, `i` its place in the engine's
 * order of its first column, `o` its place down the view, and `x` its column: 0, ½ for one in the middle, or 1. */
interface Node { key: string; value: Row[string]; v: number; out: number; in: number; i: number; o: number; x: number; y: number; h: number }

export const linkMark: CustomMark = {
  rules: LINK_RULES,
  reads: { x: ['dimension'], y: ['dimension'], size: ['metric'] },
  fields: [],   // it draws in paints of its own, and takes no field beside its channels

  scene({ layers, guides, query, result, catalog, formats: F }) {
    const l = layers[0]!, { x: src, y: tgt, size: m } = l.encode || {}, by = query.by || [];
    if (layers.length > 1) throw new Error('A Sankey draws one "' + l.mark + '" layer, and this view has ' + layers.length + '. Keep one, with the source on x, the target on y and the metric on size.');
    if (!isDim(catalog, src) || !isDim(catalog, tgt) || src === tgt) throw new Error('A "' + l.mark + '" layer runs from the values of one dimension to the values of another, the source on x and the target on y, and this one has ' + JSON.stringify(src) + ' on x and ' + JSON.stringify(tgt) + ' on y. '
      + (by.length === 2 ? 'Encode "' + by[0] + '" on x and "' + by[1] + '" on y.' : 'Make query.by two dimensions, the source and then the target, and encode the first on x and the second on y.'));
    if (!isMetric(catalog, m)) throw new Error('A "' + l.mark + '" layer needs the metric each ribbon is as wide as on size, and this one has ' + JSON.stringify(m) + ' there. Encode one of the query\'s metrics: ' + query.metrics.join(', ') + '.');
    // A node is as tall as the engine's total for its value. The rows are one per pair, and are never summed to make one.
    const none = [src, tgt].find((d) => !Array.isArray(result.totalsBy?.[d]));
    if (none) throw new Error('A "' + l.mark + '" layer makes each node as tall as the engine\'s total for its value, and this result has no totalsBy for "' + none + '". Return it from the query layer: a row for each value of "' + none + '", holding its total of "' + m + '".');
    const sources = result.totalsBy![src]!.length;
    if (sources > SERIES) throw new Error(tooManySeries('Running from "' + src + '"', sources, 'sources'));

    // Each column in the engine's order. A value with no total, or one of zero, has no node: there is nothing to be as tall as.
    // The value a flow runs through (query.through, Decided 98) is one node, in a column of its own between the two: the
    // page, with where its visitors came from on its left and where they went next on its right. As tall as the larger
    // of its two totals, each the engine's; the ribbons on each side take their share of that side's. Any other value
    // on both sides, a page that led to it and that it led to, is a node on each.
    const totals = [src, tgt].map((d) => { const rows = result.totalsBy![d]!, keys = rowKeys(rows, d); return rows.map((r, i) => ({ key: keys.get(r)!, value: r[d], v: r[m] as number, i })).filter((n) => n.v > 0); });
    const centre = Object.values(query.through || {})[0], asTarget = new Map(totals[1]!.map((n) => [n.key, n.v]));
    const node = (n: (typeof totals)[number][number], x: number, out: number, into: number): Node => ({ ...n, v: Math.max(out, into), out, in: into, o: 0, x, y: 0, h: 0 });
    const middle = centre == null ? [] : totals[0]!.filter((n) => String(n.value) === String(centre) && asTarget.has(n.key)).map((n) => node(n, 0.5, n.v, asTarget.get(n.key)!)), through = new Set(middle.map((n) => n.key));
    const cols = [totals[0]!.filter((n) => !through.has(n.key)).map((n) => node(n, 0, n.v, 0)), middle, totals[1]!.filter((n) => !through.has(n.key)).map((n) => node(n, 1, 0, n.v))].filter((c, j) => j !== 1 || c.length);
    cols.flat().forEach((n, o) => { n.o = o; });
    // The plot is as tall as the engine's total, so with a `limit` a column stops short of the foot by what the values
    // past the limit hold. Where a column's nodes come to more than that, as they do for a metric that does not add up,
    // or the engine gives no total, the plot is as tall as the tallest column. That is geometry: no value is made of it.
    const whole = Math.max(result.totals[m] || 0, ...cols.map((c) => c.reduce((s, n) => s + n.v, 0)));
    const unit = (1 - GAP * (Math.max(1, ...cols.map((c) => c.length)) - 1)) / (whole || 1);
    for (const c of cols) c.reduce((y, n) => { n.y = y; n.h = n.v * unit; return y + n.h + GAP; }, 0);

    // A ribbon for each row whose value is above zero and whose two ends have a node. At a source the ribbons lie in
    // the targets' order, and at a target in the sources', so two from one node do not cross.
    const from = new Map(cols.flat().filter((n) => n.x < 1).map((n) => [n.key, n])), to = new Map(cols.flat().filter((n) => n.x > 0).map((n) => [n.key, n])), pairs = rowKeys(result.rows, src, tgt);
    const key = (r: Row) => pairs.get(r) + ':' + r[tgt];
    const flows = result.rows.map((r) => ({ r, s: from.get(String(r[src])), t: to.get(String(r[tgt])), v: r[m] as number, y0: 0, y1: 0 })).filter((f): f is typeof f & { s: Node; t: Node } => !!f.s && !!f.t && f.s !== f.t && f.v > 0);
    const used = new Map<string, number>(), take = (n: Node, side: string, w: number) => { const at = used.get(side + n.key) ?? 0; used.set(side + n.key, at + w); return n.y + at; };
    // Each end is the row's share of its node's total on that side, of the depth that total takes.
    const ends = (f: (typeof flows)[number]) => [f.v / f.s.out * f.s.out * unit, f.v / f.t.in * f.t.in * unit] as const;
    for (const f of flows.slice().sort((a, b) => a.s.o - b.s.o || a.t.o - b.t.o)) f.y0 = take(f.s, 'out:', ends(f)[0]);
    for (const f of flows.slice().sort((a, b) => a.t.o - b.t.o || a.s.o - b.s.o)) f.y1 = take(f.t, 'in:', ends(f)[1]);

    // Paint follows the source: a series colour for each, by its place in the engine's order, and its ribbons in that
    // colour's soft tone. A target is where several sources meet, so it is no one's colour.
    const id = layerKeys(layers)[0]!, role = roleOf(l), paint = (n: Node) => 'series.' + (n.i + 1);
    const nodes: SceneNode[] = flows.map((f): PathNode => ({ key: id + ':' + key(f.r), part: 'plot', kind: 'path', d: ribbon(f.s.x, f.y0, ends(f)[0], f.t.x, f.y1, ends(f)[1]), points: [], fill: true,
      paint: paint(f.s), opacity: 0.35, tone: 'soft', row: key(f.r), layer: 'data', role }));
    // A node in the middle is a source, so its colour is its place among the sources'. Its key is its target's, being the page.
    const dimOf = (n: Node) => (n.x ? tgt : src);
    nodes.push(...cols.flat().map((n): RectNode => ({ key: 'node:' + dimOf(n) + ':' + n.key, part: 'plot', kind: 'rect', x: n.x, y: Math.max(0, 1 - (n.y + n.h)), h: n.h, paint: n.x === 1 ? 'ink.muted' : paint(n), layer: 'data', role })));
    // A label for each node, ranked by its node's size within its column: where two would meet, the larger node's stands.
    // One in the middle stands across its node, centred, over the ribbons' ends, with a ring of the ground to read on.
    cols.forEach((c) => {
      const ranks = c.slice().sort((a, b) => b.v - a.v);
      nodes.push(...c.map((n): TextNode => ({ key: 'label:' + dimOf(n) + ':' + n.key, part: 'labels', kind: 'text', text: F.dimension(n.value, catalog.dimensions[dimOf(n)]!), x: n.x, y: 1 - (n.y + n.h / 2),
        anchor: n.x === 0.5 ? 'middle' : n.x ? 'end' : 'start', baseline: 'middle', font: 'tick', paint: 'ink', layer: 'guide', rank: ranks.indexOf(n) + 1, says: 'name', ...(n.x === 0.5 && { halo: true }) })));
    });
    // A plan's guides are on or off together, and the labels are this mark's.
    const parts: Part[] = guides.ramp || guides.size ? ['plot', 'labels'] : ['plot'];
    return { nodes, rows: result.rows.map(key), parts };
  },

};

/** Register the `link` mark, and the preset that draws it. A spec then names the mark in `mark`, or the preset in `use`. */
export function registerLink(): void {
  registerMark('link', linkMark);
  // Core cannot name this mark, so its preset is registered here. A working name: check it against @automattic/charts before it ships.
  registerPreset('sankey', { layers: [{ mark: 'link', encode: { x: '$by', y: '$split', size: '$metric' } }] });
}
