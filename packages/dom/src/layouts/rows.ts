import { COLUMNS_BLOCK, EM, NOTE_BLOCK, SLACK, columnRooms, inColumn, ruleFor, type PathNode, type RowNode, type Scene, type SceneNode, type TextNode } from '@unified-analytics/core';
import { LEGEND_FIT, paintLegend } from '../chrome/legend.ts';
import { attr, ensure, ensureSvg, keyed, prop, svg, text } from '../dom.ts';
import { FILL } from '../chrome/pattern.ts';
import { token } from '../tokens.ts';
import { IN_BOX, NUMBER_ALONE, em, type LayoutPainter } from '../layout.ts';
import { TRACK_CSS, TRACK_FIT, trackMark } from './track.ts';
import { paintPaths } from './points.ts';
import { paintUnitKey } from '../chrome/unit.ts';

/* A dimension on y: a row for each of its values. The body is one grid, with a track for the label, which gives way,
 * and one for each column of values, sized by its content. The headers and every row are subgrids of it, so a column
 * lines up down the list and nothing here sets a width. The bar lies in the row's own track: behind the label and
 * the first column, and short of the ranked columns beyond it.
 *
 * A ranked column is given up when the view is narrower than the label's room and every column's up to it. That
 * need is core's own (columnRooms), in characters, written on the cell, and a clamp on the cell's width answers
 * it: a container query cannot hold a number that depends on the data. Only the need is estimated, never a width.
 *
 * Under a height limit only whole rows show: the list is as tall as the rows that fit, rounded down.
 *
 * Under the last row stands a note of what the query's limit left out, where the engine says what that comes to: a line
 * in the headers' face, its figures in the rows' columns. It is no row, so nothing chooses it, and it stands outside
 * the list a reader steps through. It is in the rows' own room, and goes before one of them does.
 *
 * A row divided into series has their key under the rows, in a grid row of its own: a swatch and a name for each, in a
 * line that wraps, as a split plot's is (chrome/legend.ts), or the one line that names the series with the most, in its colour. The plan
 * names the first, and a fit rule swaps them. Either comes out of the rows' room in a box. */
/** A cell's padding at each side, in the view's em: a header in one face stands over values in another, so the two share it. A column's room as read here is its text and both: what it takes on the page, where
 * core's columnRooms() estimates 14 for it from no face. */
const PAD = 0.6;
const short = '(100cqi - var(--uav-need) + 0.01px) * 999999';

/** The room each column takes, as core reckons it (columnRooms), at the width a character has in this view. Core's is
 * for the faces a view has with no tokens, and a page's may be wider, as a pixel face is: a column that is kept past
 * the room it really takes leaves the label none. Where a width cannot be read, core's stands. It is read in the measured
 * pass, once every view queued with this one has painted: read as it paints, a page of lists was laid out once for each. */
function roomsHere(body: HTMLElement, scene: Scene): number[] {
  // Both faces are put in before either is read, so the page is laid out once for the two.
  const probes = ['tick', 'value'].map((face) => {
    const probe = body.appendChild(document.createElement('span'));
    probe.className = 'uav-f-' + face; probe.textContent = '0'.repeat(10);
    probe.style.position = 'absolute'; probe.style.visibility = 'hidden'; probe.style.whiteSpace = 'nowrap';
    return probe;
  });
  // What is measured is in px, and core's estimate and the padding are in em: the body is set in the view's face.
  const [tick, value] = probes.map((probe) => probe.getBoundingClientRect().width / 10), room: number[] = [], unit = parseFloat(getComputedStyle(body).fontSize) || EM;
  for (const probe of probes) probe.remove();
  if (!tick || !value) return columnRooms(scene).map((r) => r * unit);
  for (const n of scene.nodes.filter(inColumn)) {
    const i = n.rank || 0;
    room[i] = Math.max(room[i] || 0, Math.ceil(n.text.length * (n.font === 'tick' ? tick : value)) + 2 * PAD * unit);
  }
  return room;
}
/** A list's note. A map has one too, so this one is named by its layout, which weighs nothing here. */
const NOTE = ':where(.uav[data-layout="rows"]) .uav-note';
/** A line whose cells stand in the columns: a row, the headers over them all and the note under them. */
const LINE = `:is(.uav-row, .uav-columns, ${NOTE})`;
/** How tall the rows are where every one of them shows, from the head of the first to the foot of the last. */
const ALL = 'calc(var(--uav-n) * (var(--uav-row-block) + var(--uav-row-gap)) - var(--uav-row-gap))';
const css = `
.uav[data-layout="rows"] .uav-body { display: grid; grid-template: auto minmax(0, 1fr) / var(--uav-tracks, minmax(0, 1fr)); }
.uav-columns, .uav-rows, .uav-row, ${NOTE} { grid-column: 1 / -1; display: grid; grid-template-columns: subgrid; }
.uav-columns { grid-row: 1; align-items: center; block-size: var(--uav-columns-block); max-block-size: max(0px, ${short}); overflow: hidden; }
.uav[data-layout="rows"]:not([data-parts~="columns"]) .uav-columns { display: none; }
.uav-rows { position: relative; grid-row: 2; align-content: start; row-gap: var(--uav-row-gap); overflow: hidden; }
.uav-row { position: relative; align-items: center; block-size: var(--uav-row-block); }
.uav-row > i { position: absolute; grid-column: var(--uav-track, 1 / 3); inset-block: 0; inset-inline-start: calc(var(--uav-x, 0) * 100%); inline-size: max(0.225em, calc(var(--uav-v) * 100%));
  ${FILL} border-radius: ${token('border-radius-bar')}; }
${LINE} > span { position: relative; grid-row: 1; padding-inline: ${em(PAD)}; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; color: var(--uav-paint); }
.uav-row > .uav-f-label { grid-column: var(--uav-col, 1); padding-inline-end: 0; }
${LINE} > span:not(.uav-f-label) { grid-column: var(--uav-col); }
${LINE} > [data-anchor="end"] { text-align: end; }
.uav-columns > [title] { cursor: help; }
.uav[data-definitions] .uav-columns > [title] { text-decoration: underline dotted; text-underline-offset: 0.2em; }
${LINE} > [data-rank] { max-inline-size: max(0px, ${short}); padding-inline: min(${em(PAD)}, max(0px, ${short})); }
.uav[data-layout="rows"] :is(.uav-legend, .uav-legend-top) { grid-column: 1 / -1; grid-row: 3; }
/* The note of what the limit left out stands in the rows' own part of the grid, as far down it as they reach, so it is
 * under the last of them and not at the foot of a taller box. The list is then no taller than its rows, or it would
 * lie under the note. */
.uav[data-layout="rows"] .uav-note { grid-row: 2; align-self: start; align-items: center; block-size: ${NOTE_BLOCK}em; margin-block-start: ${ALL}; overflow: hidden; }
.uav[data-layout="rows"]:not([data-parts~="note"]) .uav-note { display: none; }
.uav[data-layout="rows"][data-parts~="note"] .uav-rows { align-self: start; }
/* What runs down a list from row to row (core's \`track\` part): the plot's lines and areas, drawn by the plot's painter
 * in one SVG laid over the tracks of all the rows and turned on its side. A place along a plot's x is then a place down
 * the rows, and a value up its y a value along the track. The SVG is as tall as the rows with half a gap above each and
 * below it, so the middle of a row is the middle of its share, and as wide as a row's marks have: a gap inside each end
 * of the track (track.ts). Its holder is the rows' own box, and in a box it is clipped as they are, to the rows that show. */
.uav-track { grid-row: 2; grid-column: var(--uav-track); position: relative; align-self: start; pointer-events: none;
  block-size: ${ALL}; }
.uav[data-layout="rows"]:not([data-parts~="track"]) .uav-track { display: none; }
.uav-track svg { position: absolute; inset-block-start: calc(var(--uav-row-gap) / -2); inset-inline-start: var(--uav-row-gap); inline-size: calc(100% - 2 * var(--uav-row-gap));
  block-size: calc(var(--uav-n) * (var(--uav-row-block) + var(--uav-row-gap))); overflow: visible; }
/* A track is read from the side the page starts on, and a turned plot from the left: where the page reads from the right, it is turned over. */
.uav-track:dir(rtl) svg { scale: -1 1; }
/* Whole rows: core's \`whole-rows\` rule, as a stylesheet says it. The rows' room is the track they stand in (100%), the
 * first row needs its own height of it and each one after a gap and a row more, and the need is read half a px under,
 * as every rule's is (core's SLACK). fitTo() is the same sum at the same room (rowsRoom, below). */
${IN_BOX} {
  :is(.uav-rows, .uav-track) { max-block-size: calc(round(down, 100% + var(--uav-row-gap) + ${SLACK}px, var(--uav-row-block) + var(--uav-row-gap)) - var(--uav-row-gap)); }
  .uav-track { overflow: hidden; }
  /* The note is whole or gone: core's \`others\` rule, the same sum with the note's line after the last row. A box is a
   * height to stand down from, so it is let down by that and not by a margin, which would reach past a box that cuts the rows. */
  .uav[data-layout="rows"] .uav-note { position: relative; margin-block-start: 0; inset-block-start: min(100%, ${ALL}); max-block-size: max(0px, (100% - ${ALL} - ${NOTE_BLOCK}em + ${SLACK}px + 0.01px) * 999999); }
}`;

/** The room a list's rows have, in px: the track of the body's grid they stand in, before it is cut to whole rows.
 * Null where the body is no list's, or is not laid out. It is what core's `whole-rows` rule is asked of (`Rooms.rows`). */
export function rowsRoom(body: HTMLElement): number | null {
  if (!body.querySelector(':scope > .uav-rows')) return null;
  const track = parseFloat(getComputedStyle(body).gridTemplateRows.split(' ')[1] ?? '');
  return Number.isFinite(track) ? track : null;
}

/** What the measured pass needs to set each column's room again from the widths it reads: the scene, the label's room,
 * and the cells that hold a room, by the rank of their column. */
const painted = new WeakMap<HTMLElement, { scene: Scene; label: number; cells: [HTMLElement | SVGElement, number | undefined][] }>();
/** The room a ranked column needs to stay: the label's, in em, and every column's up to its own. Core's rooms are in em, and the ones read here in px. */
const needOf = (label: number, rooms: number[], rank: number | undefined, measured = false) => {
  if (!rank) return null;
  const sum = rooms.slice(0, rank + 1).reduce((s, w) => s + w, 0);
  return measured ? `calc(${em(label)} + ${sum}px)` : em(label + sum);
};

export const rows: LayoutPainter = {
  layout: 'rows',
  css: css + TRACK_CSS,
  // The number alone. The body goes whole, so the gap its grid row would hold goes with it.
  // `show` compiles to a block, which the one line of a legend is. The legend it stands in for is a row that wraps.
  // And with no legend left, a divided row's series are in one paint, parted by their gaps.
  // The wrap clips whole rows, so a box shorter than one row shows none: under a row's height the list goes and the
  // number stands in, as it does under the width. Both are the `marks` rule's needs, in core.
  fit: { ...LEGEND_FIT, marks: NUMBER_ALONE, ...TRACK_FIT },

  paint(body, scene, rules) {
    const head = ensure(body, 'div', 'uav-columns'), list = ensure(body, 'div', 'uav-rows'), foot = ensure(body, 'div', 'uav-note'), by = new Map<string, SceneNode[]>();
    const beside = scene.track === 'beside', room = (id: string) => ruleFor(rules.fit, 'rows', id)?.needs.inline;
    // Core's rooms until the measured pass reads the faces (measure, below).
    const rooms = columnRooms(scene), label = (beside ? room('track') : undefined) ?? room('marks') ?? 0, cells: [HTMLElement | SVGElement, number | undefined][] = [];
    painted.set(body, { scene, label, cells });
    // A row's labels stand side by side in the order they come, each before the last in a column as wide as its text.
    // Beside its label the track is a column too. `first` is the column of the first value.
    const col = new Map<string, number>(), count = new Map<string, number>();
    for (const n of scene.nodes) if (n.part === 'rows' && n.kind === 'text' && n.font === 'label') { col.set(n.key, (count.get(n.row!) ?? 0) + 1); count.set(n.row!, col.get(n.key)!); }
    const lead = Math.max(1, ...count.values()) - 1, first = lead + (beside ? 3 : 2);
    // The room a view needs to show the column of this rank: the label's, by the `marks` rule, and each column's up to it.
    const need = (rank?: number) => needOf(label, rooms, rank);
    list.setAttribute('data-hits', 'y');                                     // each row is its own hit target
    prop(body, '--uav-tracks', 'auto '.repeat(lead) + (beside ? 'minmax(0, auto) ' : '') + 'minmax(0, 1fr)' + ' auto'.repeat(rooms.length));
    prop(body, '--uav-track', beside ? first - 1 + ' / ' + first : lead ? '1 / ' + (first + 1) : null); attr(body, 'data-track', scene.track);
    prop(body, '--uav-row-block', rules.rows.rowHeight + 'em'); prop(body, '--uav-row-gap', rules.rows.gap + 'em'); prop(body, '--uav-columns-block', COLUMNS_BLOCK + 'em');
    prop(body, '--uav-n', scene.rows?.length ?? 0);
    const notes = scene.nodes.filter((n): n is TextNode => n.part === 'note' && n.kind === 'text');
    // A column's cell says which track is its own, so one that is given up leaves the others where they are.
    const cell = (c: HTMLElement | SVGElement, n: TextNode) => {
      text(c, n); c.setAttribute('data-anchor', n.anchor);
      // What the column's metric counts, when its header is pointed at: the header is marked as an abbreviation is.
      if (n.part === 'columns') { if (n.note) (c as HTMLElement).title = n.note; else c.removeAttribute('title'); }
      // The header over the labels stands in their column, the first, and is never given up for room.
      if (n.part === 'columns' && n.anchor === 'start') prop(c, '--uav-col', 1);
      // The note's word starts where that header does and has the labels' room, so it widens no column that stands before them. A note that is one line has every column's.
      else if (n.part === 'note' && n.anchor === 'start') prop(c, '--uav-col', '1 / ' + (notes.length > 1 ? lead + 2 : -1));
      else if (n.font !== 'label') { prop(c, '--uav-col', (n.rank || 0) + first); prop(c, '--uav-need', need(n.rank)); cells.push([c, n.rank]); }
      else prop(c, '--uav-col', lead ? col.get(n.key) : null);
    };
    // Headers stand over more than one column, so they go with the second.
    prop(head, '--uav-need', need(1)); cells.push([head, 1]);
    keyed(head, scene.nodes.filter((n): n is TextNode => n.part === 'columns' && n.kind === 'text'), () => 'span', cell);
    for (const n of scene.nodes) if (n.part === 'rows' && n.kind !== 'row' && n.row != null) by.set(n.row, (by.get(n.row) ?? []).concat(n));
    keyed(list, scene.nodes.filter((n): n is RowNode => n.kind === 'row'), () => 'div', (el, r) => {
      el.classList.add('uav-row');
      keyed(el, by.get(r.row) ?? [], (n) => (n.kind === 'text' ? 'span' : 'i'), (c, n) => {
        if (n.kind === 'text') cell(c, n);
        // A bar lies from where its track has zero to its value. A part of the range behind the marks is a guide, and says so.
        else if (n.kind === 'rect') { const from = n.x2 ?? 0; prop(c, '--uav-x', Math.min(from, n.x!) || null); prop(c, '--uav-v', Math.abs(n.x! - from)); attr(c, 'data-mark', n.layer === 'guide' ? 'band' : null); }
        else if (n.kind === 'line' || n.kind === 'circle') trackMark(c, n);
      });
    });
    keyed(foot, notes, () => 'span', cell);
    // What runs down the list from row to row: the plot's paths, in one SVG over the rows' tracks, turned on its side
    // by the group they are in. Along a path's x is down the rows, and up its y is along the track from its start.
    const track = ensure(body, 'div', 'uav-track'), sheet = ensureSvg(track), turned = sheet.querySelector('g') ?? sheet.appendChild(svg('g'));
    turned.setAttribute('transform', 'matrix(0 1 -1 0 100 0)');
    paintPaths(turned, scene.nodes.filter((n): n is PathNode => n.part === 'track' && n.kind === 'path'));
    paintUnitKey(body, scene);
    // The key to a divided row's series, and the one line that stands in for it.
    paintLegend(body, scene);
  },

  // The columns' rooms at the width a character has here. The tracks stay as painted: they count the columns, and
  // the faces change no count.
  measure(body) {
    const p = painted.get(body);
    if (!p) return;
    const rooms = roomsHere(body, p.scene);
    for (const [el, rank] of p.cells) prop(el, '--uav-need', needOf(p.label, rooms, rank, true));
  },
};
