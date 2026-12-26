import { geoEqualEarth, geoIdentity, geoPath, type ExtendedFeatureCollection, type GeoProjection } from 'd3-geo';
import { common, isDim, isMetric, layerKeys, metricOf, notShownNote, registerMark, registerPreset, roleOf, seqScale, sizeKey, sizeStep, steady } from '@unified-analytics/core';
import type { CircleNode, CustomMark, FitRule, Part, PathNode, Row, SceneNode } from '@unified-analytics/core';

/* The `geo` mark: a map of regions, as a custom mark (core's marks.ts). This is its half for core: a scene in ratios
 * and its place in pixels, with no DOM. The painter is in dom.ts.
 *
 *   { "mark": "geo", "encode": { "x": <a dimension>, "color": <a metric>, "size": <a metric> } }
 *
 * `x` is the dimension whose values are region keys: where a row is drawn is the shape whose id is its value. A
 * metric on `color` fills each region with a step of the sequential ramp, as a cell is filled, and a region the result
 * has no row for is `seq.none`. A metric on `size` stands a symbol in the middle of each region's largest part, in a
 * dot's size steps. One of the two, or both.
 *
 * A row whose value is no shape's id is not on the map: the map draws what it can, and a note under it says how many
 * rows it left out, in core's words and by the dimension's label. A row with no value there, null or empty, is one of them.
 *
 * The boundary shapes are an input, handed in when the mark is made, as the catalog is handed to core. They are
 * projected here, once, into a box 100 wide. The part holds that box's shape and is never stretched.
 *
 * A tile map is this mark with other shapes: a file of equal squares or hexagons, one for each region, drawn on a flat
 * sheet. Such a file says `planar`, and is fitted to the box as it is, with no map projection. A page that draws
 * both a map and tiles registers the mark once for each set of shapes, under a name each (`registerGeo`): the name is
 * what a spec says in `mark`, so no field of a spec chooses the shapes.
 * This is the only package that depends on d3-geo. */

/** Boundary shapes: a GeoJSON FeatureCollection with a feature for each region, whose `id` is the value the region's
 * dimension has for it, matched as it is written: "US" is not "us". `properties.name` is what the region is called.
 * A feature with a name and no id is drawn and can have no row: land no value of the dimension stands for.
 * `keys` says what the ids are, for the error a result that matches none of them gets.
 * `planar` says the coordinates are x and y on a flat sheet, y downward, and not longitude and latitude: tiles. */
export interface Shapes { type: string; keys?: string; planar?: boolean; features: { type: string; id?: string | number; properties?: { name?: string } | null; geometry: { type: string; coordinates: unknown[] } | null }[] }

const BOX = 100;      // the width of the box paths are drawn in. Its height follows from the shapes
/** How far across a map with room to spare is, in em of the view's type. The painter's part holds to it too. */
export const MAP = 36;
/** The line the note takes under the map, in em, here and in the painter. */
export const NOTE = 1.35;

/* Below the room a map needs it is not a smaller map: the view becomes the ranked list of the same query. The note goes
 * with the keys, before that, so it never takes the room of a small map, and is never beside the list, which has every row. */
export const geoRules = (layout: string): FitRule[] => [
  // The ramp and the key to sizes are the keys to a map's fills and its symbols, so they stay as long as the map: under
  // this each is in its shorter form. The note of what the map could not draw stays with them.
  { id: 'guides', layout, container: 'view', needs: { inline: 24, block: 12.75 },
    hide: [], set: { ramp: 'strip', 'size-key': 'most' } },
  { id: 'marks',  layout, container: 'view', needs: { inline: 21, block: 9 },      // regions too small to tell apart
    hide: [], fallback: 'bar-list' },
];
/** The rules of the mark under its own name, `geo`. Under another name they are `geoRules(name)`: a rule names its layout. */
export const GEO_RULES: FitRule[] = geoRules('geo');

/** How a set of shapes is made a mark. `name` is the name it is registered under, `geo` where none is given: a custom
 * mark is a layout of that name, so its rules and its painter (`geoPainterAs`) are told it too. `projection` is
 * d3-geo's. With none, shapes of the world are drawn in Equal Earth, which keeps areas true, and `planar` shapes as they are. */
export interface GeoOptions { name?: string; projection?: GeoProjection }

/** A path drawn in the scene's box, at `k` times the size. Paths here are moves and lines to absolute points, so every number in one is a length. */

/** The geo mark for a set of boundary shapes. They are fitted to the box whole, so the map is of the shapes handed in:
 * the world, one country's regions, or a sheet of tiles. */
export function geoMark(shapes: Shapes, { name = 'geo', projection }: GeoOptions = {}): CustomMark {
  if (!shapes || shapes.type !== 'FeatureCollection' || !Array.isArray(shapes.features) || !shapes.features.length || shapes.features.some((f) => !f || (f.id == null && !f.properties?.name))) {
    throw new Error('The geo mark needs boundary shapes: a GeoJSON FeatureCollection in which every feature has an "id", the value the region\'s dimension has for it, or where no value stands for it a "properties.name". Hand one to geoMark() or registerGeo().');
  }
  // A tile is a few units across where a country is many, so its corners are kept to a hundredth: every tile the same size.
  const all = shapes as unknown as ExtendedFeatureCollection, rules = geoRules(name);
  // d3-geo's identity fits to a width as a projection does, and its types do not say so.
  const flat = () => geoIdentity() as unknown as GeoProjection;
  const path = geoPath((projection ?? (shapes.planar ? flat() : geoEqualEarth())).fitWidth(BOX, all)).digits(shapes.planar ? 2 : 1);
  const height = path.bounds(all)[1][1], aspect = Math.round(BOX / height * 1000) / 1000;
  // Where a region's symbol and its label stand: the centroid of its largest part, as the map draws it. That of the
  // whole is drawn off by parts that lie far away: with Guiana, France's stood in Spain. A part that is bent round
  // another region, as Norway is, may have its centroid off it, and then it is the middle of the region's widest
  // stretch at that height. So it is on the region's own land, whatever its shape.
  const middle = (f: (typeof all.features)[number], d: string): [number, number] => {
    const g = f.geometry, parts = g?.type === 'MultiPolygon' ? g.coordinates.map((coordinates) => ({ type: 'Polygon' as const, coordinates })) : [];
    const areas = parts.map((p) => path.area(p)), [x, y] = path.centroid(parts[areas.indexOf(Math.max(...areas))] ?? f);
    // Where the region's edge crosses that height, from left to right: into it and out of it, by turns.
    const rings = d.split('M').slice(1).map((ring) => ring.replace('Z', '').split('L').map((p) => p.split(',').map(Number)));
    const cuts = rings.flatMap((ring) => ring.flatMap(([bx, by], i) => { const [ax, ay] = ring.at(i - 1)!; return ay! > y !== by! > y ? [ax! + (bx! - ax!) * (y - ay!) / (by! - ay!)] : []; })).sort((a, b) => a - b);
    const runs = cuts.flatMap((from, i) => (i % 2 ? [] : [[from, cuts[i + 1]!] as const]));
    if (!runs.length || runs.some(([from, to]) => from <= x && x <= to)) return [x, y];
    const [from, to] = runs.reduce((most, r) => (r[1] - r[0] > most[1] - most[0] ? r : most));
    return [(from + to) / 2, y];
  };
  const regions = all.features.map((f) => { const d = path(f) ?? '', [x, y] = middle(f, d); return { id: f.id == null ? null : String(f.id), key: String(f.id ?? f.properties!.name), d, x: steady(x / BOX), t: steady(1 - y / height) }; }).filter((s) => s.d && Number.isFinite(s.x + s.t));

  return {
    rules,
    reads: { x: ['dimension'], color: ['metric'], size: ['metric'] },
    fields: ['paint'],   // the paint of its symbols

    scene({ layers, guides, query, result, catalog, formats: F }) {
      const l = layers[0]!, { x: dim, color, size } = l.encode || {}, rows = result.rows;
      if (layers.length > 1) throw new Error('A map draws one "' + l.mark + '" layer, and this view has ' + layers.length + '. Put the metric to fill by on color and the metric for symbols on size, in one layer.');
      if (!isDim(catalog, dim)) throw new Error('A "' + l.mark + '" layer needs the dimension whose values are region keys on x, and this one has ' + JSON.stringify(dim) + ' there. Encode one of the query\'s dimensions on x: ' + ((query.by || []).join(', ') || 'it has none, so add one to query.by') + '.');
      // A metric is one of the catalog's, or a companion the engine sends with one ("visitors@share"), in its own unit where the catalog gives it one.
      if (![color, size].some((f) => isMetric(catalog, f)) || (color != null && !isMetric(catalog, color)) || (size != null && !isMetric(catalog, size))) {
        throw new Error('A "' + l.mark + '" layer needs a metric on color, to fill each region by, or on size, for a symbol on each, and this one has ' + JSON.stringify(color) + ' on color and ' + JSON.stringify(size) + ' on size. Encode one of the query\'s metrics: ' + query.metrics.join(', ') + '.');
      }
      // A row with no value for the dimension, null or empty, has no shape, and is no sign that the shapes are the wrong ones.
      const named = rows.filter((r) => r[dim] != null && r[dim] !== '');
      const at = new Map<string | null, Row>(named.map((r) => [String(r[dim]), r])), drawn = regions.filter((s) => at.has(s.id));
      const keyed = regions.filter((s) => s.id != null);
      if (named.length && !drawn.length) {
        throw new Error('None of the ' + named.length + ' values of "' + dim + '" is the id of a boundary shape. The first is "' + named[0]![dim] + '", and the shapes ' + (shapes.keys ? 'are keyed on ' + shapes.keys + ': ' : 'have ') + keyed.slice(0, 2).map((s) => '"' + s.id + '"').join(', ') + ' and ' + (keyed.length - 2) + ' more. Have the engine send those ids for "' + dim + '", or hand geoMark() shapes whose ids are its values.');
      }
      const of = (id: string | null, f: unknown) => (typeof f === 'string' ? (at.get(id)?.[f] as number | null | undefined) : undefined);
      const values = (f: unknown) => drawn.map((s) => of(s.id, f)).filter((v): v is number => v != null);
      // The colour scale runs over the regions drawn, as a grid's runs over its cells: geometry, read from the rows.
      const fill = isMetric(catalog, color) ? seqScale(values(color), metricOf(catalog, color)!, result, F) : null;
      const top = common(result, 'size', [0, Math.max(0, ...values(size)) || 1])[1], id = layerKeys(layers)[0]!, role = roleOf(l);
      // Every shape handed in is drawn, in the shapes' own order, so the map does not change with the ranking. One the
      // result has a row for carries it. Under symbols the regions are the ground they stand on, in the tone of no value.
      const nodes: SceneNode[] = regions.map((s): PathNode => ({ key: id + ':' + s.key, part: 'plot', kind: 'path', d: s.d, points: [], fill: true,
        paint: fill ? fill.paint(of(s.id, color)) : 'seq.none', layer: fill ? 'data' : 'guide', role: fill ? role : 'context', ...(at.has(s.id) && { row: s.id! }) }));
      if (typeof size === 'string') nodes.push(...drawn.filter((s) => of(s.id, size) != null).map((s): CircleNode => ({ key: id + ':' + s.key + ':symbol', part: 'points', kind: 'circle', pulse: false, x: s.x, y: s.t,
        size: sizeStep(of(s.id, size)!, top), opacity: 0.7, row: s.id!, paint: l.paint || 'series.1', layer: 'data', role })));
      // Rows the map has no shape for: a count of rows, and of nothing in them.
      const ids = new Set(regions.map((s) => s.id)), note = notShownNote(rows.length - named.filter((r) => ids.has(String(r[dim]))).length, catalog.dimensions[dim]!.label, F);
      if (note) nodes.push({ key: 'note:not-shown', part: 'note', kind: 'text', text: note, anchor: 'start', baseline: 'middle', font: 'tick', paint: 'ink.muted', layer: 'guide' });
      if (fill) nodes.push(...fill.ramp(regions.some((s) => of(s.id, color) == null)));
      if (typeof size === 'string') nodes.push(...sizeKey(metricOf(catalog, size)!, top, F));
      const sized = typeof size === 'string', parts: Part[] = ['plot'];
      if (sized) parts.push('points');
      if (note && (guides.ramp || guides.size)) parts.push('note');
      if (fill && guides.ramp) parts.push('ramp');
      if (sized && guides.size) parts.push('size');
      return { nodes, rows: rows.map((r) => String(r[dim])), aspect, parts };
    },

    // A region's place is where its symbol stands: the middle of its largest part, in the map's box.
    places: () => (key) => { const s = regions.find((r) => r.id === key); return s ? { x: s.x, y: s.t } : null; },

  };
}

const NAMES = new Set<string>(), HEARD: ((name: string) => void)[] = [];
/** Every name registerGeo() has registered the mark under, in order: each needs a painter of that name (dom.ts's registerGeoPainters). */
export const geoNames = (): ReadonlySet<string> => NAMES;
/** Call `f` with each name the mark is registered under: those so far, and each one registerGeo() adds after, as shapes loaded later are. */
export function eachGeoName(f: (name: string) => void): void { NAMES.forEach((n) => f(n)); HEARD.push(f); }

/** Register the `geo` mark with its boundary shapes, and the presets that draw it. A spec then names the mark in
 * `mark`, or a preset in `use`.
 *
 * Other shapes are the same mark registered again under a name of its own, and `presets` names the presets that draw
 * it: the one that fills each region on `color`, and the one that stands a symbol on each on `size`. Under `geo` there
 * is `choropleth`, and under another name there are only the ones given. A map of symbols is written as its layer.
 * Each name is a custom mark of its own, and is held to what any is (test/admission.test.ts). */
export function registerGeo(shapes: Shapes, { presets, ...options }: GeoOptions & { presets?: { color?: string; size?: string } } = {}): void {
  const name = options.name ?? 'geo';
  registerMark(name, geoMark(shapes, options));
  if (!NAMES.has(name)) { NAMES.add(name); HEARD.forEach((f) => f(name)); }
  // Core cannot name this mark, so its presets are registered here. Working names: check each against @automattic/charts before it ships.
  const { color, size } = presets ?? (name === 'geo' ? { color: 'choropleth' } : {});
  if (color) registerPreset(color, { layers: [{ mark: name, encode: { x: '$by', color: '$metric' } }] });
  if (size) registerPreset(size, { layers: [{ mark: name, encode: { x: '$by', size: '$metric' } }] });
}
