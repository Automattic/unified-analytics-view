// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { buildScene, expand, facets, resolve, type RectNode, type Result, type Row, type Spec } from '@unified-analytics/core';
import { UaView, defineUaView } from '@unified-analytics/dom';
import { rowsAt } from '../packages/dom/src/keys.ts';
import { pivot } from '../packages/dom/src/table.ts';
import { registerLinkPainter } from '@unified-analytics/flow/dom';
import { registerGeoPainters } from '@unified-analytics/geo/dom';
import { registerPartitionPainter } from '@unified-analytics/partition/dom';
import { catalog, facetSamples, moreSamples, runQuery, samples } from '@unified-analytics/fixtures';

/* An answer has a row for each value its query is by, or for each pair. One that says a value or a pair again loses no
 * figure without a word: the second row has a key (`Google#2`), a mark and a line of the table of its own, wherever a
 * view has a place to give it (reference, section 11). A cell of a grid, a region of a map and a column as wide as its
 * share are one place, and there the answer is refused, by the two rows. */
defineUaView(); registerGeoPainters(); registerLinkPainter(); registerPartitionPainter();
const all = { ...samples, ...moreSamples }, by = (name: string) => all[name]!.spec.query.by ?? [];
const answer = (spec: Spec): Result => structuredClone(runQuery(expand(spec).query, 'typical'));
/** A row said again, with 777 for its every figure. */
const again = (r: Row): Row => Object.fromEntries(Object.entries(r).map(([f, v]) => [f, typeof v === 'number' && !(f.split('@')[0]! in catalog.dimensions) ? 777 : v]));
/** A sample's answer with its first row said twice, and its last left out, since a view may have as many rows as it has colours. */
const twice = (spec: Spec): Result => { const result = answer(spec); return { ...result, rows: [result.rows[0]!, again(result.rows[0]!), ...result.rows.slice(1, -1)] }; };
const build = (spec: Spec, result: Result) => buildScene(resolve(spec, result, catalog), expand(spec).query, result, catalog);
const names = Object.keys(all).filter((n) => by(n).length);
/** What a sample has one of for a value, or a pair, where it has one place and no other for a second row. */
const one = (name: string): string | undefined => { const { layout } = resolve(all[name]!.spec, answer(all[name]!.spec), catalog); return layout === 'matrix' ? 'a grid has one place' : layout.startsWith('geo') ? 'a map has one region' : name === 'marimekko' ? 'a column as wide as its share has one place' : undefined; };
const painted = (inputs: object, table = false): Promise<UaView> => {
  const view = document.body.appendChild(new UaView());
  view.toggleAttribute('table', table);
  return new Promise((done) => { for (const said of ['ua-drawn', 'ua-refused']) view.addEventListener(said, () => done(view), { once: true }); Object.assign(view, inputs); });
};

describe('a value or a pair the result says twice', () => {
  it.each(names.filter((n) => !one(n)))('%s: has a key and a line of the table for each', async (name) => {
    const { spec } = all[name]!, result = twice(spec), keys = build(spec, result).nodes.map((n) => n.key);
    expect(keys.filter((k, i) => keys.indexOf(k) !== i), 'keys two nodes share').toEqual([]);
    const view = await painted({ spec, result, catalog }, true), root = view.shadowRoot!;
    expect(root.querySelector('.uav-error')!.textContent).toBe('');
    expect([...root.querySelectorAll('.uav-table td')].some((el) => /777/.test(el.textContent!)), 'the second figure is in the table').toBe(true);
    view.remove();
  });
  it.each(names.filter(one))('%s: is refused by the two rows, since it has one place for them', (name) => {
    const { spec } = all[name]!, result = twice(spec), x = expand(spec).layers![0]!.encode!.x, dims = by(name).slice().sort((a, b) => Number(b === x) - Number(a === x));
    expect(() => build(spec, result)).toThrow('Rows 1 and 2 of the result are both of ' + dims.map((d) => 'the "' + d + '" ' + JSON.stringify(result.rows[0]![d])).join(' and ') + ', and ' + one(name) + ' for the two. Return one row for each from the query layer, and where two things share a name send what tells them apart.');
  });
  it.each([['stripes', 'date.day'], ['calendar', 'date.week'], ['bins2d', 'load_time'], ['bins2d', 'page_weight']])('%s by %s: is no fault in a grid that has no place for it, and each row is listed', async (name, d) => {
    const { spec } = all[name]!, whole = answer(spec), result = { ...whole, rows: [...whole.rows, { ...whole.rows[0]!, [d]: null }, { ...again(whole.rows[0]!), [d]: null }] };
    expect(build(spec, result).nodes).toEqual(build(spec, whole).nodes);
    const view = await painted({ spec, result, catalog }, true), was = await painted({ spec, result: whole, catalog }, true), cells = (v: UaView) => [...v.shadowRoot!.querySelectorAll('.uav-table tbody td')].map((el) => el.textContent!).filter((t) => /\d/.test(t));
    expect(cells(view)).toHaveLength(cells(was).length + 2);
    expect(cells(view).filter((t) => /777/.test(t))).toHaveLength(1);
    view.remove(); was.remove();
  });
  it('is no fault in a map whose shapes have none for it: each row is listed, and the note counts both', async () => {
    const { spec } = all.unmapped!, whole = answer(spec), [d] = by('unmapped') as [string], note = (r: Result) => build(spec, r).nodes.find((n) => n.part === 'note') as { text: string };
    for (const value of [null, 'Atlantis']) {
      const result = { ...whole, rows: [...whole.rows, { ...again(whole.rows[0]!), [d]: value }, { ...again(whole.rows[0]!), [d]: value }] };
      expect(Number(/\d+/.exec(note(result).text)![0])).toBe(Number(/\d+/.exec(note(whole).text)![0]) + 2);
      const view = await painted({ spec, result, catalog }, true);
      expect([...view.shadowRoot!.querySelectorAll('.uav-table td')].filter((el) => /777/.test(el.textContent!))).toHaveLength(2);
      view.remove();
    }
  });
  it('is a line of its own in a table of two dimensions, which says the total of a value once', () => {
    const { spec } = all.grouped!, { query } = expand(spec), result = twice(spec), [a, b] = query.by as [string, string], { cols, rows } = pivot(query, result, ['visitors']);
    const first = result.rows[0]!, total = result.totalsBy![a]!.find((t) => t[a] === first[a])!.visitors, at = cols.indexOf(first[b]!);
    expect(rows.slice(0, 2).map((r) => r.key)).toEqual([first[a], first[a]]);
    expect([rows[0]!.cells[at], rows[0]!.cells.at(-1)]).toEqual([first.visitors, total]);
    expect(rows[1]!.cells).toEqual([...cols.map((c) => (c === first[b] ? 777 : undefined)), undefined]);
  });
  it('is read with its segment in a circle divided twice, which has one place for the two', () => {
    const { spec } = all.sunburst!, { query } = expand(spec), result = twice(spec), first = result.rows[0]!, { rows, x } = rowsAt(build(spec, result), query, result);
    expect(rows[0]).toEqual(expect.arrayContaining([first, result.rows[1]]));
    expect(rows.flat()).toHaveLength(result.rows.length);
    expect(rows.every((rs) => rs.every((r) => r[x!] === rs[0]![x!]))).toBe(true);
  });
  it('has its key by its place in the answer, so two that change places change keys, and each is drawn by its own figures', () => {
    // Nothing in the answer says which is which: a value that is its own is the host's to send (docs/host-guide.md).
    const { spec } = all.pages!, m = expand(spec).query.metrics[0]!, result = twice(spec), [first, second, ...rest] = result.rows as [Row, Row, ...Row[]];
    for (const rows of [[first, second, ...rest], [second, first, ...rest]]) {
      const scene = build(spec, { ...result, rows }), bar = (k: string) => (scene.nodes.find((n) => n.key === 'primary:bar:' + k) as RectNode).x!;
      expect(scene.rows!.slice(0, 2)).toEqual(['/', '/#2']);
      expect(bar('/') / bar('/#2')).toBeCloseTo((rows[0]![m] as number) / (rows[1]![m] as number), 6);
    }
  });
});

/* Two things under one name, as where a host hands over labels for ids: the engine's totals for the dimension then have
 * two rows of one value. A row of the result finds its total by that value, so which of the two is its own is not known.
 * What is drawn against the total is refused, by the two rows; what is not is drawn as before. */
describe('two totals for one value', () => {
  const alike = (result: Result, d: string): Result => {
    const [one, two] = result.totalsBy![d]!.map((r) => r[d]), named = (rows: Row[]) => rows.map((r) => (r[d] === two ? { ...r, [d]: one! } : r));
    return { ...result, rows: named(result.rows), totalsBy: { ...result.totalsBy, [d]: named(result.totalsBy![d]!) } };
  };
  // What is as wide, as tall or as long as the total for a value of the dimension, is a share of it, or says it. A grid
  // says it at the end of the value's one row or column, and is refused by it where no pair of the two is said twice.
  const against = ['treemap section', 'sunburst device', 'marimekko channel', 'sankey channel', 'sankey landing', 'pyramid age', 'likert question', 'divided channel', 'strip channel'];
  const pairs = names.filter((n) => by(n).length === 2 && !one(n)).flatMap((n) => by(n).map((d) => [n, d] as const));
  const said = (result: Result, d: string) => 'Rows 1 and 2 of totalsBy["' + d + '"] are both of the "' + d + '" ' + JSON.stringify(result.totalsBy![d]![0]![d]) + ', and ';

  it.each(pairs)('%s by %s: is refused by the two rows where it is drawn against the total, and drawn where it is not', (name, d) => {
    const { spec } = all[name]!, result = alike(answer(spec), d);
    if (against.includes(name + ' ' + d)) expect(() => build(spec, result)).toThrow(said(result, d) + 'a row of the result finds its total by that value. Return one row for each from the query layer, and where two things share a name send what tells them apart.');
    else expect(() => build(spec, result)).not.toThrow();
  });
  it.each(names.filter((n) => by(n).length === 2 && one(n)?.startsWith('a grid')).flatMap((n) => by(n).map((d) => [n, d] as const)))('%s by %s: is refused, whether or not a pair of the two is said twice', (name, d) => {
    const { spec } = all[name]!, result = alike(answer(spec), d), seen = new Set<string>(), pair = (r: Row) => JSON.stringify(by(name).map((f) => r[f]));
    const once = { ...result, rows: result.rows.filter((r) => !seen.has(pair(r)) && seen.add(pair(r))) };
    expect(() => build(spec, once)).toThrow(said(result, d) + 'a row of the result finds its total by that value.');
  });
  it('is refused in a facet, which has a view for each value', () => {
    for (const { spec } of Object.values(facetSamples)) {
      const f = spec.facet!, whole = structuredClone(runQuery(spec.query)), two = spec.query.by!.length === 2, result = two ? alike(whole, f) : { ...whole, rows: [whole.rows[0]!, again(whole.rows[0]!), ...whole.rows.slice(1)] };
      expect(() => facets(spec, result, catalog)).toThrow((two ? said(result, f) : 'Rows 1 and 2 of the result are both of the "' + f + '" ' + JSON.stringify(whole.rows[0]![f]) + ', and ') + 'a facet has one view for the two.');
    }
  });
});
