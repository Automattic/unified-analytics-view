import { LABEL_LEAST, cuttable, whereOf, type LabelStep, type MarkView, type RectNode, type Row, type TextNode, type Where } from '@unified-analytics/core';
import { FOCUS, FROM_TOP, IN_BOX, IS, attr, chooseItem, emptyTable, ensure, fieldLabel, heldBy, holdShape, keyed, LABEL, MARK, NO_VALUE, lineOf, nodePaint, paintRamp, prop, RAMP_STRIP, readout, registerPainter, roveItems, tableRow, text, token, valueText, type Cell, type LayoutPainter } from '@unified-analytics/dom';
import { ASPECT, GAP, HEAD, HEAD_MOST, KID_GAP, LINE, MAX, boxesOf } from './index.ts';

/* The `partition` mark's half for the DOM: the painter of its layout, for registerPainter().
 *
 * The part holds its shape, as a map's does: as wide as the view up to 36 em, and its height follows from the scene's
 * aspect. Boxes are HTML, set by the scene's ratios, so nothing here runs on resize but the measured pass.
 *
 *   .uav-plot                    the tree a reader steps through
 *     div                        a parent's box, set in the part
 *       .uav-head                where its name stands: a line at the top of a parent that is divided, or the whole box
 *         span.uav-label
 *       .uav-kids                its children, where it is divided
 *         i                      a child's box, set in the room under the parent's name
 *           span.uav-label
 *   .uav-ramp                    where a metric is on color
 *
 * A name shows only where it fits its box. That is the measured pass's: it reads each name against the box it stands
 * in and hides the ones that do not fit, and with a parent's name its children's, so a child is never named without
 * the parent it is in.
 *
 * A box is not a row of the result one for one, so no box carries `data-row`, the element's keyboard (keys.ts) leaves
 * this layout alone, and the one here stands in for it, as a grid's does. One tab stop, nothing chosen on focus.
 * Left and right step among the parents, in the engine's order, and stop at the ends. Down goes into the chosen
 * parent, to its first child, and left and right then step among its children. Up comes back out to the parent.
 * Enter or Space activates, and Escape lets go. To assistive technology it is a tree of two levels, and each box is
 * named by its readout, which says its value: never by area or colour alone. The table is long, and not the pivot a
 * query by two dimensions has elsewhere: a page is in one section, so a pivot of them is a column for every page and
 * nearly every cell of it empty.
 * ponytail: version 4 has no model for a hierarchy, so this one is a proposal. Steps go by the engine's order and not
 * by where a box lies, so an arrow does not always move the way it points.
 * Below the room a treemap needs, the `marks` rule's `fallback` shows the same query as a list in its place. That is
 * the element's doing (view.ts), and nothing here knows of it. */
const at = (gap: number, off: number) => `inset-inline-start: calc(var(--uav-x) * 100% + ${off}px); inset-block-start: calc(${FROM_TOP} + ${off}px); inline-size: calc(var(--uav-w) * 100% - ${gap}px); block-size: calc(var(--uav-v) * 100% - ${gap}px);`;
const shape = holdShape(MAX + 'em', 'var(--uav-aspect, ' + ASPECT + ')');
const css = `
.uav[data-layout="partition"] .uav-body { display: flex; flex-direction: column; }
.uav[data-layout="partition"] .uav-plot { ${shape.part} container-type: inline-size; }
/* Parents are ${GAP} px apart, ${GAP / 2} px in from the part's edge all round, and children ${KID_GAP} px (index.ts): the gap is what tells one box
 * from the next, and a parent's is the wider. A child gives up its gap at its far edges, and the room that holds the
 * children is that much larger, so the last of them end where their parent does. */
.uav[data-layout="partition"] .uav-plot > div { position: absolute; ${at(GAP, GAP / 2)} display: flex; flex-direction: column; overflow: hidden; border-radius: ${token('border-radius-bar')}; background: var(--uav-paint); }
.uav[data-layout="partition"] .uav-head { position: absolute; inset: 0; overflow: hidden; }
.uav[data-layout="partition"] .uav-plot[data-divided] .uav-head { position: relative; inset: auto; flex: none; block-size: ${HEAD}em; max-block-size: ${Math.round(HEAD_MOST * 100)}%; }
.uav[data-layout="partition"] .uav-kids { position: relative; flex: 1; min-block-size: 0; margin-inline-end: -${KID_GAP}px; margin-block-end: -${KID_GAP}px; }
.uav[data-layout="partition"] .uav-kids i { position: absolute; ${at(KID_GAP, 0)} overflow: hidden; border-radius: ${token('border-radius-cell')}; background: var(--uav-paint); }
/* A box with nothing on the ramp is an outline, as its swatch is. A parent that is divided is the ground of its children, and is filled. */
.uav[data-layout="partition"] .uav-plot :is(div, i)[data-none] { ${NO_VALUE.box} }
/* A child stands on that fill, so with no value it has the view's ground in it. */
.uav[data-layout="partition"] .uav-kids i[data-none] { background: ${token('color-background')}; }
.uav[data-layout="partition"] .uav-label { position: absolute; inset-inline-start: 0; inset-block-start: 0; inline-size: max-content; padding: 0.125em 0.5em; line-height: ${lineOf('tick', LINE)}; pointer-events: none; ${LABEL} }
/* Boxes lie edge to edge and a parent cuts off what leaves it, so the chosen one is outlined inside its own edge. */
.uav[data-layout="partition"] .uav-plot { outline: none; }
.uav[data-layout="partition"] .uav-plot:focus-visible::after { content: ""; position: absolute; inset: 0; pointer-events: none; ${FOCUS.around} }
.uav[data-layout="partition"] .uav-plot ${IS.focus} { ${FOCUS.inside} }
.uav[data-layout="partition"] .uav-ramp:empty { display: none; }
/* In a box the part gives way to the height and its width follows, as a map does. */
${IN_BOX} {
  .uav[data-layout="partition"] .uav-body { container-type: size; overflow: hidden; }
  .uav[data-layout="partition"] .uav-plot { ${shape.box} }
  .uav[data-layout="partition"] .uav-ramp { flex: none; }
}`;

/* What the listeners read. They are bound once to the part, which outlives every paint, and this is set by each. */
interface Tree { rows: Map<string, { row: Row; rows: Row[]; where: Where }> }
const trees = new WeakMap<HTMLElement, Tree>();
const ITEM = '[role="treeitem"]:not([data-exit])';

/** Where a key moves to in a tree of two levels, from the box chosen: `at` is its place among its siblings, `count`
 * how many they are, `depth` 0 for a parent and 1 for a child, and `kids` how many children a parent has. Null where
 * the key is no step, or there is nowhere to go. From nothing, any arrow is the first parent. */
export function stepBox(key: string, chosen: { at: number; count: number; depth: 0 | 1; kids: number } | null): { to: 'first' | 'sibling' | 'child' | 'parent'; at: number } | null {
  const d = ({ ArrowRight: 1, ArrowLeft: -1 } as Record<string, number>)[key];
  if (!d && key !== 'ArrowDown' && key !== 'ArrowUp') return null;
  if (!chosen) return { to: 'first', at: 0 };
  if (d) return { to: 'sibling', at: Math.min(Math.max(chosen.at + d, 0), chosen.count - 1) };
  if (key === 'ArrowDown') return chosen.depth === 0 && chosen.kids ? { to: 'child', at: 0 } : null;
  return chosen.depth === 1 ? { to: 'parent', at: 0 } : null;
}

/* The interaction is the element's own, for a holder of elements (roveItems). A box's is the step through the tree. */
function bind(plot: HTMLElement): void {
  const items = (of: Element) => Array.from(of.querySelectorAll<HTMLElement>(':scope > ' + ITEM)).filter((el) => el.getClientRects().length > 0);
  roveItems(plot, ITEM, (e, on) => {
    const beside = on ? items(on.parentElement!) : [], kids = on?.querySelector('.uav-kids');
    const to = stepBox(e.key, on ? { at: beside.indexOf(on), count: beside.length, depth: on.parentElement === plot ? 0 : 1, kids: kids ? items(kids).length : 0 } : null);
    // An arrow with nowhere to go is still the tree's: the page behind it does not scroll, and take the readout with it.
    if (to || (on && e.key.startsWith('Arrow'))) e.preventDefault();
    if (!to) return null;
    return (to.to === 'first' ? items(plot)[0] : to.to === 'sibling' ? beside[to.at] : to.to === 'child' ? items(kids!)[0] : on!.parentElement!.closest<HTMLElement>(ITEM)) ?? null;
  }, (el) => trees.get(plot)!.rows.get(el.dataset.key!));
}

/** What each box says, by its node's key: the readout every mark's row has (dom's readout), of the row it came from,
 * named by its parent's value and then its own. A parent's values are the engine's totals for it. This is a box's
 * accessible name and its readout, so no value is said by area or colour alone. `rows` are the rows inside it. */
export function boxNames(view: Omit<MarkView, 'guides'> & { readout?: readonly string[] }): Map<string, { says: string; row: Row; rows: Row[]; where: Where }> {
  const { query, catalog, layers, formats: F } = view, [dim, detail] = [layers[0]!.encode!.x as string, layers[0]!.encode!.detail as string];
  const says = (r: Row, by: string[]) => readout(r, { ...query, by }, catalog, layers, F, view.readout);
  type Said = [string, { says: string; row: Row; rows: Row[]; where: Where }];
  return new Map(boxesOf(view).flatMap((g): Said[] => [[g.key, { says: says(g.row, [dim]), row: g.row, rows: g.rows, where: whereOf(g.row, [dim]) }],
    ...g.kids.map((c): Said => [c.key, { says: says(c.row, [dim, detail]), row: c.row, rows: [c.row], where: whereOf(c.row, [dim, detail]) }])]));
}

/** How far a box's name gives way, as every label does (core's labels.ts): whole where the box is as wide and as tall as
 * it is, cut to the box's width where its first three characters still fit, a marker where its dots do, and given up
 * where the box is shorter than its line or narrower than a marker. `pad` is its padding across, `em` its face's size. */
export function boxStep(words: string, name: { width: number; height: number }, box: { width: number; height: number }, em: number, pad: number): LabelStep {
  if (!words || name.height > box.height + 0.5) return 'gone';
  if (nameFits(name, box)) return 'whole';
  const n = [...words].length, least = pad + ((name.width - pad) / n) * LABEL_LEAST + em;
  if (cuttable(words) && n > LABEL_LEAST && box.width + 0.5 >= least) return 'cut';
  return box.width + 0.5 >= pad + MARK * em ? 'marked' : 'gone';
}
/** A name fits where the box it stands in is as wide and as tall as it is, to half a pixel. */
export const nameFits = (name: { width: number; height: number }, box: { width: number; height: number }) => name.width <= box.width + 0.5 && name.height <= box.height + 0.5;

export const partitionPainter: LayoutPainter = {
  layout: 'partition',
  css,
  // The ramp as a thin strip, under the mark's `guides` rule: it stays as long as the boxes do.
  fit: { guides: RAMP_STRIP },

  paint(body, scene, _rules, data) {
    const plot = ensure(body, 'div', 'uav-plot'), names = boxNames(data);
    prop(plot, '--uav-aspect', scene.aspect ?? ASPECT);
    // The scene's order says what is whose: a parent's box, its name, then each child's box with its name after it.
    const parents: RectNode[] = [], kids = new Map<string, RectNode[]>(), labels = new Map<string, TextNode>();
    let last: RectNode | undefined;
    for (const n of scene.nodes) {
      if (n.part !== 'plot') continue;
      if (n.kind === 'text' && last) labels.set(last.key, n);
      if (n.kind !== 'rect') continue;
      if (n.pair) kids.get(parents[parents.length - 1]!.key)!.push(n); else { parents.push(n); kids.set(n.key, []); }
      last = n;
    }
    const divided = parents.some((p) => kids.get(p.key)!.length > 0) || parents.some((p) => p.tone === 'soft' || p.role === 'context');
    plot.toggleAttribute('data-divided', divided);
    let count = 0;
    // The ratios are set in the names the element can move on a data change (motion.ts): x and w across, and a box's
    // top as how far up the room it is, which is its foot and its height together, with how far down it runs from there.
    const box = (el: HTMLElement | SVGElement, n: RectNode, level: number) => {
      prop(el, '--uav-x', n.x); prop(el, '--uav-w', n.w); prop(el, '--uav-t', (n.y ?? 0) + (n.h ?? 0)); prop(el, '--uav-v', n.h);
      attr(el, 'role', 'treeitem'); attr(el, 'aria-level', level); attr(el, 'id', 'box-' + count++); attr(el, 'aria-label', names.get(n.key)?.says);
    };
    const name = (slot: Element, n: TextNode | undefined) => {
      const el = ensure(slot, 'span', 'uav-label');
      el.setAttribute('aria-hidden', 'true');
      if (!n) { el.textContent = ''; return; }
      text(el, n); prop(el, '--uav-paint', nodePaint(n)); el.toggleAttribute('data-halo', !!n.halo); attr(el, 'data-rank', n.rank);
    };
    keyed(plot, parents, () => 'div', (el, n) => {
      const mine = kids.get(n.key)!;
      box(el, n, 1);
      attr(el, 'aria-expanded', mine.length ? 'true' : null);
      name(ensure(el, 'div', 'uav-head'), labels.get(n.key));
      const group = ensure(el, 'div', 'uav-kids');
      attr(group, 'role', mine.length ? 'group' : null);
      keyed(group, mine, () => 'i', (c, k) => { box(c, k, 2); name(c, labels.get(k.key)); });
    });
    if (!trees.has(plot)) bind(plot);
    trees.set(plot, { rows: new Map([...names].map(([k, v]) => [k, { row: v.row, rows: v.rows, where: v.where }])) });
    attr(plot, 'role', 'tree'); attr(plot, 'aria-multiselectable', 'true'); attr(plot, 'tabindex', parents.length ? 0 : null);
    attr(plot, 'aria-label', data.catalog.dimensions[(data.layers[0]?.encode?.x ?? '') as string]?.label);
    // A box that a data change took away takes the choice with it. One that is still here keeps it.
    const on = plot.querySelector<HTMLElement>(IS.held);
    if (on && (on.hasAttribute('data-exit') || !(plot.matches(':focus') || plot.matches(':hover')))) chooseItem(plot, null);
    else if (on) chooseItem(plot, on, heldBy(on)!);
    // One that went with no fade to wait for (motion.ts) is not here to ask, and the rest still stand back from it.
    else if (plot.querySelector(IS.dimmed)) chooseItem(plot, null);

    paintRamp(body, scene);
  },

  /* A row for each row of the result, under a row for its parent that holds the engine's total for it, and the engine's
   * total for the whole at the foot. Nothing is summed. With one dimension it is the table every view has. */
  table(table, title, _scene, { query: q, result, catalog, formats: F }) {
    const by = q.by || [], [a, b] = by, fields = q.metrics.flatMap((m) => (q.compare === 'previous' ? [m, m + '@previous'] : [m]));
    const row = (parent: HTMLElement, heads: string[], from: Row) => tableRow(parent, [...heads.map((s): Cell => [s, 'th']), ...fields.map((f): Cell => [valueText(from[f], f, catalog, F), 'td', true])]);
    const say = (d: string, r: Row) => F.dimension(r[d], catalog.dimensions[d]!);
    emptyTable(table, title);
    tableRow(table.createTHead(), [...by.map((d): Cell => [catalog.dimensions[d]!.label, 'th']), ...fields.map((f): Cell => [fieldLabel(f, catalog, F), 'th', true])]);
    const body = table.createTBody();
    if (b == null) for (const r of result.rows) row(body, [say(a!, r)], r);
    else for (const top of result.totalsBy?.[a!] ?? []) {
      row(body, [say(a!, top), F.say('all')], top);
      for (const r of result.rows) if (r[a!] === top[a!]) row(body, [say(a!, r), say(b, r)], r);
    }
    // Under the second dimension the foot says nothing, and a cell with nothing in it is no heading.
    tableRow(table.createTFoot(), [[F.say('total'), 'th'], ...by.slice(1).map((): Cell => ['', 'td']), ...fields.map((f): Cell => [valueText(result.totals[f], f, catalog, F), 'td', true])]);
  },

  /* A name is read against the box it stands in, and one that does not fit is hidden, keeping its box. A child's goes
   * with its parent's. Nothing written here changes a size that is read, so one run settles it. */
  measure(body) {
    const labels = Array.from(body.querySelectorAll<HTMLElement>('.uav-plot .uav-label')), fits = new Map<Element, boolean>();
    // Each is read as it stands whole, so what the last pass cut or marked is set whole first.
    for (const el of labels) el.removeAttribute('data-label');
    const read = labels.map((el) => ({ el, name: el.getBoundingClientRect(), box: el.parentElement!.getBoundingClientRect(), em: parseFloat(getComputedStyle(el).fontSize), pad: parseFloat(getComputedStyle(el).paddingInlineStart) * 2 }));
    for (const { el, name, box, em, pad } of read) {
      const words = el.textContent ?? '', step = boxStep(words, name, box, em, pad);
      fits.set(el, step !== 'gone');
      attr(el, 'data-label', step === 'whole' || step === 'gone' ? null : step === 'marked' ? 'mark' : step);
      // A cut name's words take the box's width less its padding, which stands either side of them.
      prop(el, '--uav-cut', step === 'cut' ? (box.width - pad).toFixed(2) + 'px' : null);
    }
    for (const [el, fit] of fits) {
      const above = el.closest('.uav-kids')?.parentElement?.querySelector(':scope > .uav-head > .uav-label');
      el.toggleAttribute('data-thin', !fit || (above != null && !fits.get(above)));
    }
  },
};

/** Register the `partition` mark's painter. */
export const registerPartitionPainter = (): void => registerPainter(partitionPainter);
