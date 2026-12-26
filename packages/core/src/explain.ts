import { CONTAINER_RULES } from './container.ts';
import { SLACK, arranged, fitTo, needAt, type FitRule, type Room, type Rooms } from './fit.ts';
import { EM, type NumberSizes } from './sizes.ts';
import { GUIDE_CHANNEL } from './guides.ts';
import { customMarks } from './marks.ts';
import { PRESETS, expand, fills, usesPrevious } from './presets.ts';
import { alongTime, facets, layoutOf, resolve } from './plan.ts';
import { filterSaid } from './prose.ts';
import { buildScene, layerKeys, measuresOf, standsBy } from './scene.ts';
import { baseOf } from './types.ts';
import type { Catalog, ContainerRules, Layout, PresetLibrary, Result, Spec, Where } from './types.ts';

/* Why a view looks as it does, said in the words of its spec. Every entry names the place in the spec it came from,
 * and the lever that changes it, where the spec has one. A decision with no lever is a default, and the rules are
 * where it is fixed.
 *
 * It explains what a surface does, `<ua-view>` among them: the view planned once, the parts that plan has, and the fit rules
 * that hold at a given room. What the measured pass decides at the real size (labels thinned, the number's shorter
 * forms) is the element's to say: `UaView.explain()` adds it. */

export interface Because {
  /** The part it is about, where it is about one. */
  part?: string | undefined;
  /** What happened: "the layout is rows", "shown", "hidden", "shown in its place", "not drawn", a key's shorter
   * form ("shown as a thin strip"), or what went with a key ("hidden, and the marks it keyed drawn in one colour"). */
  what: string;
  /** Where in the spec it came from: a path such as `layers[0].encode.color` or `query.metrics[0]`. A layer of
   * a preset is named through it: `use "bar-list", layer 1`. */
  from: string;
  why: string;
  /** The fit rule that decided it, by its id, where one did. */
  rule?: string;
  /** What would change it: in the spec, or for what a fit rule decided, the room the surface would have to give, since
   * a spec has no say in what a container gives up. Absent where nothing does, and the default decides. */
  lever?: string | undefined;
}
export interface Explanation { layout: Layout; entries: Because[] }

/** The room a view has: its width, its height where it was handed one, and its plot's, where it has been measured. */
export interface ExplainRoom { inline: number; block?: number | null; plot?: Room | null; em?: number; /** What the number takes and the room a list's rows have, where a surface has read them (`Rooms`). */ number?: NumberSizes; rows?: Room | null }
/** What is said of the number under each of its own rules, by the measure the rule asks for (`FitRule.of`). */
const FORMS: Record<string, string> = { value: 'its value set shorter', short: 'its value set smaller', delta: 'its change set shorter', note: 'shown without its note' };

/** A key's shorter form, by the switch a fit rule sets for it: the part, and what is said of it. */
const SHORTER: Record<string, [part: string, what: string]> = { 'ramp: strip': ['ramp', 'shown as a thin strip'], 'size-key: most': ['size', 'shown as its largest step'] };
/** What the marks give up when a rule takes their key, by the switch it sets: the parts that are that key, and what is said of them. */
const PLAIN: Record<string, [parts: string[], what: string]> = { 'split: plain': [['legend', 'legend-top', 'labels', 'ramp'], 'hidden, and the marks it keyed drawn in one colour'], 'dots: one': [['size'], 'hidden, and the dots drawn at one size'] };
/** A part a rule thins and does not take, by the target it names. */
const THINNED: Record<string, [part: string, what: string]> = { 'rim.ranked': ['rim', 'thinned to about four'] };
/** The parts the marks are drawn in. */
const DATA = new Set(['plot', 'points', 'rows', 'band', 'radial', 'track']);
const px = (n: number) => Math.round(n * 10) / 10;
const has = (r?: Room | null) => (r ? Math.round(r.inline) + ' × ' + (r.block == null ? 'natural height' : Math.round(r.block)) : 'none');

/** What is said of a facet before its views: how many there are, and of what. */
export const facetBecause = (spec: Spec, catalog: Catalog, count: number, first: string): Because => ({
  what: 'drawn as ' + count + ' view' + (count === 1 ? '' : 's') + ', one for each ' + (catalog.dimensions[spec.facet!]?.label ?? spec.facet!).toLowerCase(), from: 'facet',
  why: 'a facet is a view for each value of "' + spec.facet + '", every one on the same scales, and where they stand is the surface\'s. What follows is said of the first, "' + first + '", at its own room',
  lever: 'remove "facet" to draw them as one view',
});

/** What is said of a selection a host has set on a view (`selected`): what the view marks by it, which is what the
 * selection says of the dimensions the view draws (`by`), and that it is not filtered by it. Null where it marks
 * nothing. A plan knows no selection, so this is a surface's to add: `UaView.explain()` does. */
export const selectedBecause = (selected: Where | null | undefined, by: readonly string[], catalog: Catalog): Because | null => {
  const said = filterSaid(Object.fromEntries(Object.entries(selected ?? {}).filter(([d]) => by.includes(d) && catalog.dimensions[d])), catalog);
  return said ? { what: 'marked as selected: ' + said, from: 'selected', why: 'the host keeps this selection and set it on the view. A view marks what it draws of a selection and is not filtered by it: what it is of is its query\'s "where". Activating what is marked again proposes letting it go' } : null;
};

/** Why a view looks as it does: where in the spec each part comes from, and at a room, each fit rule that holds there
 * and the lever that changes it. `given` are the context's rules, as resolve() takes them: its language, where its number
 * stands, its own fit rules. */
export function explain(spec0: Spec, result: Result, catalog: Catalog, room?: ExplainRoom, given: ContainerRules = CONTAINER_RULES, presets: PresetLibrary = PRESETS): Explanation {
  // A facet is explained by its first view, at the room that view has, after what is said of them all.
  if (spec0.facet != null) {
    const views = facets(spec0, result, catalog, given, presets), first = views[0]!, e = explain(first.spec, first.result, catalog, room, given, presets);
    return { ...e, entries: [facetBecause(spec0, catalog, views.length, first.label), ...e.entries] };
  }
  const spec = expand(spec0, presets), layers = spec.layers ?? [], q = spec.query;
  // A layer of a preset is named through it, as the preset's own layers[i].
  const at = (i: number) => (spec0.layers ? '' : 'use "' + spec0.use + '": ') + 'layers[' + i + ']';
  const plan = resolve(spec0, result, catalog, given, presets), scene = buildScene(plan, q, result, catalog);
  const out: Because[] = [];

  // A plan's layers are copies, with their roles: each is found again in the spec by what it is.
  const origin = (k: number) => { const pl = plan.layers[k]!; return layers.findIndex((l) => l.mark === pl.mark && l.series === pl.series && JSON.stringify(l.encode) === JSON.stringify(pl.encode)); };
  const of = (k: number) => at(origin(k));
  if (plan.layout === 'notice' || plan.layout === 'none') {
    out.push({ what: plan.layout === 'notice' ? 'the layout is a notice' : 'the view is its number', from: 'result', why: result.meta.empty ? 'no rows came back for this query and range' : 'there are no layers to draw' });
  } else {
    const choice = layoutOf(catalog, plan.layers);
    out.push({ what: 'the layout is ' + choice.layout, from: of(choice.layer), why: choice.why, lever: 'change what that layer puts on x, y, color or angle' });
  }
  const only = filterSaid(result.meta.where, catalog);
  if (only) out.push({ what: 'filtered to ' + only, from: 'query.where', why: 'the engine answered for the rows where this holds, so every number and mark here is of those alone', lever: 'remove it from "where" to draw the whole' });
  if (plan.readout) out.push({ what: 'read out: ' + plan.readout.join(', '), from: 'readout', why: 'the spec names what a row says beside its metric\'s value, in the readout and the table, whether or not a mark draws it', lever: 'take a field out of "readout" to leave it unsaid' });
  // Layers of the period before need it in the query and in the result.
  layers.forEach((l, i) => {
    if (!usesPrevious(l) || plan.layers.some((p) => p.series === l.series)) return;
    const asked = q.compare === 'previous';
    out.push({ what: 'not drawn', from: at(i) + '.series', why: asked ? 'the result has no previous period to compare with' : 'the query does not ask for the previous period', lever: asked ? undefined : 'add "compare": "previous" to the query' });
  });

  // A row with no value along a time or a quantity has no place there, so no mark is its (scene.ts, standsBy).
  for (const f of standsBy(catalog, plan.layout, plan.layers)) {
    const n = result.rows.filter((r) => r[f] == null).length, one = n === 1;
    if (n) out.push({ what: n + ' of ' + result.rows.length + ' rows not drawn', from: 'result', why: (one ? 'it has' : 'they have') + ' no "' + f + '", and a row stands along that axis at its value of it. The table lists ' + (one ? 'it' : 'them'), lever: 'have the engine send ' + (one ? 'its' : 'their') + ' "' + f + '"' });
  }

  // A band or a circle with no share to draw is whole, and painted as no value (scene.ts, `shares`).
  const divided = plan.share && (plan.layout === 'band' || plan.layout === 'radial') ? plan.layers.findIndex((l) => l.encode?.color != null) : -1;
  if (divided >= 0 && !scene.nodes.some((n) => n.part === plan.layout && n.row != null && (n.kind === 'rect' ? n.w! > 0 : n.kind !== 'arc' || n.a1 > n.a0))) {
    const ch = plan.layers[divided]!.encode!.x != null ? 'x' : 'angle', m = plan.layers[divided]!.encode![ch] as string, total = result.totals[m];
    out.push({ part: plan.layout, what: 'drawn whole, in the paint of no value', from: of(divided) + '.encode.' + ch,
      why: 'a segment is its share of the engine\'s total of "' + m + '", and ' + (total == null ? 'the result has no total' : total ? 'no row has a value above 0' : 'that total is 0') + '. The legend says each value',
      ...(total == null && { lever: 'have the engine send a total of "' + m + '"' }) });
  }

  // A list draws every bar layer that runs from zero along a metric in its row's one track, in layer order, so a later
  // one covers an earlier one wherever it is as long. Nothing refuses that yet, and nothing is dropped without a word
  // (Decided 55): it is said, with the rows where it hides the earlier bar wholly (David, 2026-12-08).
  if (plan.layout === 'rows') {
    const keyOf = layerKeys(plan.layers), paintOf = (k: number) => scene.nodes.find((n) => n.key.startsWith(keyOf[k]! + ':') && n.kind === 'rect')?.paint;
    const runs = plan.layers.flatMap((l, k) => { const x = l.encode?.x; return l.mark === 'bar' && typeof x === 'string' && !(x in catalog.dimensions) && l.encode?.x2 == null ? [{ k, x }] : []; });
    runs.forEach((a, n) => runs.slice(n + 1).forEach((b) => {
      const val = (r: Record<string, unknown>, f: string) => (typeof r[f] === 'number' && Number.isFinite(r[f]) ? (r[f] as number) : null);
      const hid = result.rows.filter((r) => { const u = val(r, a.x), v = val(r, b.x); return u != null && v != null && u * v >= 0 && Math.abs(v) >= Math.abs(u); }).length;
      out.push({ what: 'drawn over one another', from: of(a.k) + ', ' + of(b.k), lever: 'have the engine answer the two as values of one dimension, and divide one bar by it with "stack": "zero" or facet the list by it; or write "' + a.x + '" as a column of text',
        why: 'a list draws each bar layer from zero in its row\'s one track, in layer order' + (paintOf(a.k) === paintOf(b.k) ? ' and in one paint' : '') + ', so "' + b.x + '" is painted over "' + a.x + '"' + (hid ? ' and hides it wholly in ' + hid + ' of ' + result.rows.length + ' rows' : '') });
    }));
  }

  // Where each part comes from: a guide from the field on its channel, a part of marks from the layers drawn in it.
  const keys = layerKeys(plan.layers), source = (part: string): { from: string; why: string } => {
    // Over a plot along time the number is there by the container's rule, which no spec sets.
    if (part === 'number' || part === 'hole') return { from: 'query.metrics[0]', why: 'the total of "' + q.metrics[0] + '", from the engine' + (part === 'number' && alongTime(plan.layout, plan.layers, catalog) ? ', which a plot along time carries over its marks by the container\'s rule (tldrValue.above)' : '') };
    if (part === 'notice') return { from: 'result', why: 'no rows came back' };
    const ch = GUIDE_CHANNEL[part], on = plan.layers.map((l, k) => ((l.encode as Record<string, unknown> | undefined)?.[ch!] != null ? k : -1)).filter((k) => k >= 0);
    // The second y axis is the last layer's to measure on y; every other guide is the first's.
    const j = !ch || !on.length ? -1 : part === 'y-axis-2' ? on.at(-1)! : on[0]!;
    if (part === 'labels' && j < 0) { const d = plan.layers.findIndex((l) => l.encode?.detail != null); if (d >= 0) return { from: of(d) + '.encode.detail', why: 'a label at the end of each series' }; }
    if (j >= 0) { const f = (plan.layers[j]!.encode as Record<string, unknown>)[ch!]; return { from: of(j) + '.encode.' + ch, why: JSON.stringify(f) + ' on ' + ch }; }
    // With nothing on color, a plot's legend is of the metrics its layers measure: the first layer of each says which.
    const told = part === 'legend' || part === 'labels' ? measuresOf(catalog, plan.layers) : [];
    if (told.length > 1) return { from: told.map((m) => of(plan.layers.findIndex((l) => [l.encode?.y, l.encode?.y2].some((f) => typeof f === 'string' && (f === m || baseOf(f) === m)))) + '.encode.y').join(', '), why: 'the layers measure ' + told.length + ' metrics, told apart by colour' };
    const drawn = [...new Set(scene.nodes.filter((n) => n.part === part).map((n) => keys.findIndex((k) => n.key === k || n.key.startsWith(k + ':'))).filter((k) => k >= 0))];
    // A part some layouts draw from the layers whole, with no key of a layer's own on its nodes: the band, a grid of glyphs.
    if (!drawn.length && DATA.has(part)) drawn.push(...plan.layers.map((_, k) => k));
    if (drawn.length) return { from: (spec0.layers ? '' : 'use "' + spec0.use + '": ') + drawn.map((k) => 'layers[' + origin(k) + ']').join(', '), why: drawn.map((k) => plan.layers[k]!.mark).filter((m, n, a) => a.indexOf(m) === n).join(' and ') + ' marks' };
    const unit = plan.layers.findIndex((l) => l.mark === 'unit');
    if (part === 'unit-key' && unit >= 0) return { from: of(unit), why: 'what one glyph is worth' };
    return { from: customMarks().has(plan.layout) ? at(0) : 'the layout', why: 'the ' + plan.layout + ' layout draws it' };
  };
  const parts = scene.parts.filter((p) => p !== 'number' || plan.tldrValue);
  for (const p of parts) out.push({ part: p, what: 'shown', ...source(p) });
  if (!room) return { layout: plan.layout, entries: out };

  // At this room: each fit rule of the layout that holds, and what it does to the parts the plan has.
  // The number's own rules are every layout's, as a rule of no layout is.
  const custom = customMarks().get(plan.layout), rules = given.fit.concat(custom ? custom.rules : []).filter((r) => !r.layout || r.layout === plan.layout || r.of);
  // Which rules hold is the reader's to say (fitTo), as it is for any surface. A plot nobody measured is asked nothing.
  const rooms: Rooms = { view: { inline: room.inline, block: room.block ?? null }, ...(room.plot !== undefined && { plot: room.plot }), ...(room.em != null && { em: room.em }), ...(room.number && { number: room.number }), ...(room.rows !== undefined && { rows: room.rows }) };
  const fit = fitTo(scene, rooms, rules, { marks: plan.layers.map((l) => l.mark), fills: (use) => fills(use, q, presets) });
  // A need is in em, and is said in px as it stands at this room's type: what the container is short of.
  const need = (r: FitRule, least = needAt(r, room.em)) => [least.inline && px(least.inline) + ' px wide', least.block && px(least.block) + ' px tall'].filter(Boolean).join(' and ');
  const gone = new Set<string>(), placed = new Set<string>(), said = (r: FitRule) => 'rule "' + r.id + '" needs ' + need(r) + ' of the ' + r.container + ', and it has ' + has(rooms[r.container]);
  for (const { rule: r } of fit.held) {
    // What the room is short of: a width, a height, or both. A spec has no say in what a container gives up, so the
    // one thing that changes a rule's verdict is the room, and that is the surface's to give.
    const c = rooms[r.container], least = needAt(r, room.em), short = [least.inline != null && c && c.inline < least.inline - SLACK && px(least.inline) + ' px wide', least.block != null && c?.block != null && c.block < least.block - SLACK && px(least.block) + ' px tall'].filter(Boolean).join(' and ');
    const lever = short ? 'give the ' + r.container + ' ' + short : undefined;
    if (r.fallback) {
      const j = plan.layers.findIndex((l) => !r.mark || l.mark === r.mark);
      out.push({ what: 'drawn as "' + fit.becomes + '"', from: of(j), why: said(r), rule: r.id, lever });
      return { layout: plan.layout, entries: out };
    }
    // The number's own rules: each sets it in a shorter form and takes no part, and the last has the sentence stand for the whole view.
    if (r.of && !arranged(r)) {
      const prose = !!r.show?.includes('prose');
      if (prose) for (const p of [...parts, ...placed]) gone.add(p);
      out.push({ ...(!prose && { part: 'number' }), what: prose ? 'shown as its sentence' : FORMS[r.of]!, from: 'query.metrics[0]', why: said(r), rule: r.id, lever });
      continue;
    }
    // Whole rows: the rule takes the last of them, and names how many stay.
    if (r.each != null) {
      const all = (scene.rows?.length ?? 0), em = room.em ?? EM, first = (r.needs.block ?? 0) * em;
      out.push({ part: 'rows', what: fit.rows + ' of ' + all + ' rows shown', from: source('rows').from, rule: r.id, lever: 'give the rows ' + px(first + (all - 1) * r.each * em) + ' px tall',
        why: 'rule "' + r.id + '" needs ' + px(first) + ' px tall of the room the rows have for the first and ' + px(r.each * em) + ' px for each one after, and it has ' + (rooms.rows ? Math.round(rooms.rows.block ?? 0) + ' px' : 'what the view\'s ' + Math.round(room.block ?? 0) + ' px leave it') });
      continue;
    }
    // The marks' share beside the number: the rule sets the number over them, and takes no part unless it says so.
    if (r.of === 'beside' && r.set?.arrange === 'over') out.push({ part: 'number', what: 'set over its marks', from: 'query.metrics[0]', why: said(r) + ': beside the number the marks would have less than ' + Math.round((r.share ?? 0) * 100) + '% of it', rule: r.id, lever });
    let acted = false;
    // What a rule does to a part without taking it: a key in its shorter form, by a switch, and a rim thinned to its unranked names.
    const less = new Map<string, string>([...Object.entries(r.set ?? {}).flatMap(([k, v]): [string, string][] => (SHORTER[k + ': ' + v] ? [SHORTER[k + ': ' + v]!] : [])), ...r.hide.flatMap((t): [string, string][] => (THINNED[t] ? [THINNED[t]!] : []))]);
    const plain = Object.entries(r.set ?? {}).flatMap(([k, v]) => (PLAIN[k + ': ' + v] ? [PLAIN[k + ': ' + v]!] : []));
    for (const p of [...r.hide, ...less.keys()]) {
      if ((!parts.includes(p as never) && !placed.has(p)) || gone.has(p)) continue;
      gone.add(p); acted = true;
      out.push({ part: p, what: less.get(p) ?? plain.find(([of]) => of.includes(p))?.[1] ?? 'hidden', from: source(p).from, why: said(r), rule: r.id, lever });
    }
    // What a rule shows takes the place of what it hid, so it is said only where the rule hid something.
    if (acted) for (const p of r.show ?? []) if (!gone.has(p) && !out.some((b) => b.part === p && b.what === 'shown in its place')) { placed.add(p); out.push({ part: p, what: 'shown in its place', from: source(p).from, why: said(r), rule: r.id }); }
  }
  // A rule on the plot, where the room says nothing of the plot, is not asked. It is said so where the view has what
  // the rule would take, so no reader takes its silence for the part staying.
  if (room.plot === undefined) for (const r of rules) {
    if (r.container !== 'plot' || (r.mark && !plan.layers.some((l) => l.mark === r.mark)) || fit.held.some((h) => h.rule === r)) continue;
    const of = r.hide.filter((t) => (parts.includes(t as never) && !gone.has(t)) || plan.layers.some((l) => t === 'role:' + l.role));
    if (of.length) out.push({ part: of.filter((t) => parts.includes(t as never)).join(' ') || undefined, what: 'not asked', from: 'the room', why: 'rule "' + r.id + '" needs ' + need(r) + ' of the plot, and the room says nothing of the plot: give its size as the room\'s "plot" to ask', rule: r.id });
  }
  // So is a list's whole rows, in a box where something stands with the rows that is as tall as its content, and nobody said what room that leaves them.
  const whole = rules.find((r) => r.each != null);
  if (whole && room.block != null && scene.rows?.length && fit.parts.includes('rows') && fit.rows == null) out.push({ part: 'rows', what: 'not asked', from: 'the room', why: 'rule "' + whole.id + '" needs the room the rows have, and a part stands with them here whose height is its content\'s: give that room as the room\'s "rows" to ask', rule: whole.id });
  // A part shown and then hidden is said once, as hidden: one the plan shows, and one a rule put in another's place.
  return { layout: plan.layout, entries: out.filter((b) => !((b.what === 'shown' || b.what === 'shown in its place') && gone.has(b.part!))) };
}
