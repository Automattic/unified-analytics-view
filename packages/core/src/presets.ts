import type { Channel, Layer, PresetLibrary, Query, Spec } from './types.ts';

/* A preset is a saved fragment of a spec, with slots filled from the query: `$metric`, `$by`, for a second
 * dimension `$split`, and for a second metric `$metric2`. A slot may be followed by a suffix, `$metric@p50`, for a
 * companion the engine returns with the field. It expands into ordinary layers before the grammar runs, and nothing downstream knows its name.
 * Names follow the @automattic/charts component that draws the same chart, where one exists. */
export const PRESETS: PresetLibrary = {
  'line': { layers: [
    { mark: 'area', encode: { x: '$by', y: '$metric' }, role: 'context' },
    { mark: 'line', encode: { x: '$by', y: '$metric' }, series: 'previous', role: 'comparison' },
    { mark: 'line', encode: { x: '$by', y: '$metric' }, role: 'primary' } ] },
  'bar-list': { layers: [
    { mark: 'bar',  encode: { y: '$by', x: '$metric' } },
    { mark: 'text', encode: { y: '$by', text: '$by' } },
    { mark: 'text', encode: { y: '$by', text: '$metric' }, align: 'end' } ] },
  'share-bar': { layers: [
    { mark: 'bar', encode: { x: '$metric', color: '$by' }, stack: 'normalize' } ] },
  // A bar for each value, up from the axis: BarChart. It is what a stack of glyphs becomes where there is no room to count them.
  'bar': { layers: [
    { mark: 'bar', encode: { x: '$by', y: '$metric' } } ] },
  // With a second dimension in the query, `$split`. Working names: check each against @automattic/charts before it ships.
  'grouped-bar': { layers: [
    { mark: 'bar', encode: { x: '$by', y: '$metric', color: '$split' } } ] },
  'stacked-bar': { layers: [
    { mark: 'bar', encode: { x: '$by', y: '$metric', color: '$split' }, stack: 'zero' } ] },
  'stacked-area': { layers: [
    { mark: 'area', encode: { x: '$by', y: '$metric', color: '$split' }, stack: 'zero' } ] },
  // Arcs about one centre. `pie` and `pie-semi-circle` follow PieChart and PieSemiCircleChart. `donut` and `gauge` are working names.
  'pie': { layers: [
    { mark: 'arc', encode: { angle: '$metric', color: '$by' } } ] },
  'donut': { layers: [
    { mark: 'arc', encode: { angle: '$metric', color: '$by', radius: 0.6 } } ] },
  'pie-semi-circle': { layers: [
    { mark: 'arc', encode: { angle: '$metric', color: '$by', radius: 0.6 }, sweep: 'half' } ] },
  // No dimension: the metric against its catalog domain. The range, the value swept to, and the target marked.
  'gauge': { layers: [
    { mark: 'arc', encode: { radius: 0.7 }, sweep: 'half', role: 'context' },
    { mark: 'arc', encode: { angle: '$metric', radius: 0.7 }, sweep: 'half' },
    { mark: 'arc', encode: { angle: '$metric', radius: 0.7 }, sweep: 'half', role: 'reference' } ] },
  // As a pivot table reads: the first dimension down the side, the second across.
  'heatmap': { layers: [
    { mark: 'cell', encode: { y: '$by', x: '$split', color: '$metric' } } ] },
  // With a second metric in the query, `$metric2`. A funnel is rows in the query's order: a bar, the count, and the rate
  // the engine gives for each step. Nothing here divides one row by another. A working name, as those above are.
  'funnel': { layers: [
    { mark: 'bar',  encode: { y: '$by', x: '$metric' } },
    { mark: 'text', encode: { y: '$by', text: '$by' } },
    { mark: 'text', encode: { y: '$by', text: '$metric' }, align: 'end' },
    { mark: 'text', encode: { y: '$by', text: '$metric2' }, align: 'end' } ] },
};

/** Whether a layer draws from the period before: the previous series, a row's change on it, or a field of it by name. Such a layer goes where there is no such period. */
export function usesPrevious(l: Layer): boolean {
  return !!l.series || Object.values(l.encode || {}).some((f) => typeof f === 'string' && f.endsWith('@previous'));
}

/* Presets a custom mark's package brings. Core cannot name a custom mark, so it cannot write the preset that draws
 * one: the package that registers the mark (marks.ts) registers its presets here, in the same slots as those above.
 * A map and two functions, as the marks' registry is. Do not let it grow into a plugin system. */
const REGISTERED = new Map<string, PresetLibrary[string]>();

/** Register a preset under a name, or replace the one registered under it. */
export function registerPreset(name: string, preset: PresetLibrary[string]): void {
  if (!/^[\w-]+$/.test(name)) throw new Error('A preset cannot be named ' + JSON.stringify(name) + ': the name is written into specs. Use letters, digits, "_" and "-" only.');
  if (Object.hasOwn(PRESETS, name)) throw new Error('A preset cannot be named "' + name + '", which core has already. Register it under another name.');
  if (!Array.isArray(preset?.layers) || !preset.layers.length) throw new Error('The preset "' + name + '" has no layers, so a view that uses it would have nothing to draw. Hand registerPreset() { layers: [...] } with one layer at least.');
  REGISTERED.set(name, preset);
}
/** The presets registered, by name. */
export function customPresets(): ReadonlyMap<string, PresetLibrary[string]> {
  return REGISTERED;
}
/** Every name a spec may `use`: the library's, then the registered ones it does not have. */
export const presetNames = (presets: PresetLibrary = PRESETS): string[] => Object.keys(presets).concat([...REGISTERED.keys()].filter((n) => !Object.hasOwn(presets, n)));

/* What a query is short of for a preset's slots, as the error says it, or null where it has them all. */
function lacks(q: Partial<Query>, use: string, p: PresetLibrary[string]): string | null {
  const [by, split] = q.by || [], [m, m2] = q.metrics || [], asks = (slot: string) => p.layers.some((l) => Object.values(l.encode || {}).indexOf(slot) >= 0);
  if (!by && asks('$by')) return 'The "' + use + '" preset needs a dimension in query.by.';
  if (!split && asks('$split')) return 'The "' + use + '" preset needs two dimensions in query.by: the one on the axis, then the one to split by.';
  if (!m2 && asks('$metric2')) return 'The "' + use + '" preset needs two metrics in query.metrics, and this query has ' + (m ? 'one' : 'none') + '. Add the second: a funnel\'s is the rate the engine returns for its count, and a connected scatter\'s is the metric on y.';
  return null;
}
// The library handed in first, by its own keys, so "constructor" is no preset. Then the registry.
const find = (use: string, presets: PresetLibrary) => (Object.hasOwn(presets, use) ? presets[use] : REGISTERED.get(use));
/** Whether a query has what a preset's slots ask of it: a dimension, a second one, a second metric. expand() refuses
 * a preset the query cannot fill, in the words `lacks` has. This asks first, for a fit rule's `fallback`, which is passed
 * over where the query has not (fit.ts). A name that is no preset's is not answered here: expand() refuses it. */
export function fills(use: string, q: Partial<Query>, presets: PresetLibrary = PRESETS): boolean {
  const p = find(use, presets);
  return !p || !lacks(q, use, p);
}

export function expand(spec: Spec, presets: PresetLibrary = PRESETS): Spec {
  if (!spec.use) return spec;
  const p = find(spec.use, presets);
  if (!p) throw new Error('Unknown preset "' + spec.use + '". The library has: ' + (Object.keys(presets).join(', ') || 'none') + '. Registered: ' + ([...REGISTERED.keys()].join(', ') || 'none') + '. Use one of those, or register it with registerPreset(' + JSON.stringify(spec.use) + ', …) before the view is resolved.');
  const q = spec.query || {}, [by, split] = q.by || [], [m, m2] = q.metrics || [], short = lacks(q, spec.use, p);
  if (short) throw new Error(short);
  const { use: _use, ...out } = spec;
  if (spec.layers) return out;                               // layers written in the spec win over the preset
  const slots: Record<string, string | undefined> = { $by: by, $split: split, $metric: m, $metric2: m2 };
  out.layers = p.layers.filter((l) => !usesPrevious(l) || q.compare === 'previous').map((l) => {
    const c: Layer = JSON.parse(JSON.stringify(l));
    const enc = c.encode || {};
    (Object.keys(enc) as Channel[]).forEach((ch) => {
      // A slot, and after it the suffix of a companion, which stays as it is written.
      const f = enc[ch], [slot, ...suffix] = typeof f === 'string' ? f.split('@') : [];
      if (slot != null && slot in slots) enc[ch] = suffix.length ? [slots[slot], ...suffix].join('@') : slots[slot]!;
    });
    return c;
  });
  return out;
}
