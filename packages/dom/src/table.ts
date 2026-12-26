import { formats, metricOf, rowKeys, type Catalog, type Formats, type Layer, type Query, type Result, type Row } from '@unified-analytics/core';
import { companionLabel, companions, dimName, noted } from './keys.ts';

/* The table alternative: the same result as a table, in place of the marks. The element's own is here, and so are the
 * parts every table is made of, for a layout or a custom mark that lays out its own (matrix.ts's, a treemap's): a
 * field's column label, a value's words, and a row of cells. Totals are the engine's, never a sum of the rows. */

/** A cell: its words, `th` for a heading and `td` for a value, and whether it holds a number, which is set to the end. */
export type Cell = [text: string, tag: 'th' | 'td', num?: boolean];

/** A row of cells, at the end of `parent`. A heading heads its column in the head, and its row anywhere else. */
export function tableRow(parent: HTMLElement, cells: Cell[]): HTMLTableRowElement {
  const tr = parent.appendChild(document.createElement('tr'));
  for (const [s, tag, num] of cells) {
    const c = tr.appendChild(document.createElement(tag));
    c.textContent = s; if (num) c.setAttribute('data-num', ''); if (tag === 'th') c.scope = parent.tagName === 'THEAD' ? 'col' : 'row';
  }
  return tr;
}

/** A field's column label: its metric's, and after it the period before or a companion's own name, as the readout says it. */
export function fieldLabel(f: string, catalog: Catalog, F: Formats = formats()): string {
  const [m, of] = f.split('@');
  return catalog.metrics[m!]!.label + (of == null ? '' : ', ' + (of === 'previous' ? F.say('previous') : companionLabel(f, catalog)));
}

/** A field's value in a table: exact, in its own unit. */
export function valueText(v: Row[string] | undefined, f: string, catalog: Catalog, F: Formats = formats()): string {
  return F.value(v as number | null, metricOf(catalog, f)!, 'exact');
}

/** A table's caption and nothing else: what a table is rebuilt from. Nothing in it moves, so there is nothing to keep. */
export function emptyTable(table: HTMLTableElement, title: string | undefined): void {
  table.replaceChildren();
  if (title) table.createCaption().textContent = title;
}

/** A result by two dimensions as a pivot: a row per value of the first, a column per value of the second for each
 * field, then the field over all of them. Totals are the engine's, per value of each dimension, so a cell is empty
 * where the result has none. The columns run in the engine's order, as the series of a plot do, and a value its totals
 * leave out and a row has comes after them. A pair the result says twice has a row for each, as it has a place for each in
 * a plot (core's rowKeys), and the total of its value is said with the first. */
export function pivot(q: Query, result: Result, fields: string[]): { cols: Row[string][]; rows: { key: Row[string]; cells: Row[string][] }[]; foot: Row[string][] } {
  const [a, b] = q.by as [string, string], uniq = (rows: Row[], d: string) => [...new Set(rows.map((r) => r[d]))];
  const of = (d: string, v: Row[string]) => result.totalsBy?.[d]?.find((t) => t[d] === v);
  const cols = uniq([...(result.totalsBy?.[b] ?? []), ...result.rows], b), own = rowKeys(result.rows, a, b);
  return {
    cols,
    rows: [...new Set(own.values())].map((k) => {
      const at = result.rows.filter((r) => own.get(r) === k), key = at[0]![a], total = at[0] === result.rows.find((r) => r[a] === key) ? of(a, key) : undefined;
      return { key, cells: [...cols.flatMap((c) => fields.map((f) => at.find((r) => r[b] === c)?.[f])), ...fields.map((f) => total?.[f])] };
    }),
    foot: [...cols.flatMap((c) => fields.map((f) => of(b, c)?.[f])), ...fields.map((f) => result.totals[f])],
  };
}

/** The element's table: a row of the table per row of the result, or with two dimensions the pivot. */
export function paintTable(table: HTMLTableElement, title: string | undefined, q: Query, result: Result, catalog: Catalog, layers: Layer[], F: Formats = formats(), also: readonly string[] = []): void {
  const by = q.by || [], prev = q.compare === 'previous';
  // A companion of a metric that a layer encodes or the spec reads out (`also`) has a column after it, under its suffix, or its own label where the catalog has an entry for it, as the readout says it, and in its own unit. With two dimensions the table is a pivot, and has none.
  const more = (m: string) => (by.length === 2 ? [] : companions(m, result.rows[0], layers, also));
  const fields = q.metrics.flatMap((m) => [m, ...(prev ? [m + '@previous'] : []), ...more(m)]);
  const label = (f: string) => fieldLabel(f, catalog, F), value = (v: Row[string] | undefined, f: string): Cell => [valueText(v, f, catalog, F), 'td', true];
  emptyTable(table, title);
  if (by.length === 2) {
    // Two dimensions: the first down the side, the second across, and each field once more for the whole row.
    const p = pivot(q, result, fields), per = (v: Row[string][]) => v.map((x, i): Cell => (x === undefined ? ['', 'td', true] : value(x, fields[i % fields.length]!)));
    // A bin is named by both its ends, as the readout names it.
    // And with what the layers say of that value, down the side or across: the label of a rule or a dot at it, where the dimension is the plot's x (keys.ts, noted).
    const dim = (i: number, v: Row[string]) => { const d = by[i]!, row = (result.totalsBy?.[d] ?? result.rows).find((r) => r[d] === v) ?? { [d]: v }; return noted(dimName(row, d, catalog, F), { [d]: v }, layers, catalog); };
    tableRow(table.createTHead(), [[catalog.dimensions[by[0]!]!.label, 'th'], ...p.cols.flatMap((c) => fields.map((f): Cell => [dim(1, c) + (fields.length > 1 ? ', ' + label(f) : ''), 'th', true])), ...fields.map((f): Cell => [label(f), 'th', true])]);
    const tbody = table.createTBody();
    for (const r of p.rows) tableRow(tbody, [[dim(0, r.key), 'th'], ...per(r.cells)]);
    tableRow(table.createTFoot(), [[F.say('total'), 'th'], ...per(p.foot)]);
    return;
  }
  tableRow(table.createTHead(), [...by.map((d): Cell => [catalog.dimensions[d]!.label, 'th']), ...fields.map((f): Cell => [label(f), 'th', true])]);
  const body = table.createTBody(), totals = fields.map((f) => value(result.totals[f], f));
  // A row is named with what the layers say of it, after its last dimension: the label of a rule or a dot at its value of x.
  for (const r of result.rows) tableRow(body, [...by.map((d, i): Cell => [i < by.length - 1 ? dimName(r, d, catalog, F) : noted(dimName(r, d, catalog, F), r, layers, catalog), 'th']), ...fields.map((f) => value(r[f], f))]);
  // The values a limit left out are a row of their own, by the engine's figure, over the total.
  if (by.length && result.other) tableRow(body, [[F.say('others'), 'th'], ...by.slice(1).map((): Cell => ['', 'td']), ...fields.map((f) => value(result.other![f], f))]);
  if (!by.length) tableRow(body, totals);
  else tableRow(table.createTFoot(), [[F.say('total'), 'th'], ...by.slice(1).map((): Cell => ['', 'td']), ...totals]);
}
