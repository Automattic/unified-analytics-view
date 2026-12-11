import { CHAR_W } from './format.ts';
import { TICK_W, columnRoom } from './scene.ts';
import type { Scene, SceneNode, TextNode } from './types.ts';

/* The sizes a surface builds a view to, in em of the view's type, where no token and no fit rule says them: gutters, the least a part is
 * drawn at, the widths at which a number takes its shorter forms. They are said once, here, so that every surface
 * reads the same ones: the DOM's stylesheets do, and a painter with no CSS would. */

/** An em in px, where a surface says no other: the label face under the token package's theme on a page of 16 px type, five sixths of
 * it. An unthemed view's label is its container's type, which a surface that knows it says as `em`. */
export const EM = (16 * 5) / 6;

/** The margins of a plot: above one with axes, the gutter under it for the x axis, and above and below a bare one.
 * The band's bar, and the line the key to sizes takes with the space above it. */
export const PLOT_TOP = 0.75, X_AXIS_BLOCK = 1.65, BARE_PAD = 0.225, BAND_BAR = 1.8, SIZE_KEY_BLOCK = 2.1;
/** The line the colour ramp takes under what it is the key to. */
export const RAMP_BLOCK = 1.8;
/** The least a half circle of seats is built to. Under that the legend gives way before the seats do. */
export const SEATS_LEAST = 12;
/** The least a unit's grid of a hundred is built to, a hairline between its cells. */
export const GRID_LEAST = 7.5;
/** A facet's views stand side by side while each has FACET_LEAST, with FACET_GAP between them, and wrap where they
 * would have less. A spec says no columns: this is how a surface counts them. */
export const FACET_LEAST = 15, FACET_GAP = 1.2;
/** How many of a facet's `count` views stand side by side in a room `inline` px wide, where an em is `em` px. The element's grid is the same sum, in CSS. */
export const facetColumns = (inline: number, count: number, em: number = EM): number => Math.max(1, Math.min(count, Math.floor((inline / em + FACET_GAP) / (FACET_LEAST + FACET_GAP) + 1e-9)));   // a room of exactly two views is two, whatever a float makes of the sum
/** The line over each of a facet's views that says its value: a line of the view's type, and the gap under it. */
export const FACET_NAME_LINE = 1.3, FACET_NAME_GAP = 0.3;
/** The room each of a facet's `count` views has, in px, where the facet has `room` and an em is `em` px: its share of
 * the width, less the gaps, and in a box its share of the height by rows, less the gaps and the line its name takes.
 * What a facet's view shows is read at this room, as the element's grid hands it (FACET_CSS), and not at the facet's. */
export function facetRoom(room: { inline: number; block?: number | null }, count: number, em: number = EM): { inline: number; block: number | null } {
  const columns = facetColumns(room.inline, count, em), lines = Math.ceil(Math.max(1, count) / columns), gap = FACET_GAP * em;
  return { inline: (room.inline - gap * (columns - 1)) / columns, block: room.block == null ? null : Math.max(0, (room.block - gap * (lines - 1)) / lines - (FACET_NAME_LINE + FACET_NAME_GAP) * em) };
}
/** A board's views stand side by side while each has BOARD_LEAST, BOARD_GAP apart, and wrap where they would have
 * less; the views of a line share it evenly, and a wide one has a line to itself. Each is set in a card, BOARD_PAD in
 * from its edge, with its title BOARD_TITLE_LINE tall and BOARD_TITLE_GAP over it. A board's spec says no columns (reference,
 * Decided 99): this is the board's default, which `<ua-board>` lays out in CSS (BOARD_CSS) and a host may lay out
 * otherwise. A need is in em of the board's type, which is its page's. */
export const BOARD_LEAST = 18, BOARD_GAP = 1, BOARD_PAD = 1, BOARD_TITLE_LINE = 1.3, BOARD_TITLE_GAP = 0.5;
/** The room each of a board's views has, in px, by the default: in order, one for each of `wide`, where the board is
 * `inline` px wide and an em is `em` px. A view's width is its card's less the card's padding; its height is its own. */
export function boardRooms(wide: readonly boolean[], inline: number, em: number = EM): { inline: number; block: null }[] {
  const least = Math.min(inline, BOARD_LEAST * em), gap = BOARD_GAP * em, cards: number[] = [];
  let line = 0;
  const close = () => { for (let i = 0; i < line; i++) cards.push((inline - gap * (line - 1)) / line); line = 0; };
  for (const w of wide) {
    if (w) { close(); cards.push(inline); continue; }
    // A line of exactly n views is n, whatever a float makes of the sum.
    if (line && (line + 1) * least + line * gap > inline + 1e-6) close();
    line++;
  }
  close();
  return cards.map((card) => ({ inline: Math.max(0, card - 2 * BOARD_PAD * em), block: null }));
}
/** A number's widths: under NUMBER_SHORT its value takes its short form, under DELTA_FULL its delta does, and
 * under NOTE_LEAST the note under it goes. */
export const NUMBER_SHORT = 12, DELTA_FULL = 15, NOTE_LEAST = 9;
/* The number's own face is a matrix of dots (packages/dom/src/dots.ts), and what a number takes in it is counted, not
 * measured: so the room a number needs can be said from its text alone (`numberSizes` in fit.ts). */
/** A cell of the number's dots, in em of the view's type, which a surface sets on a whole px, and a slot: the cells a character advances by. */
export const CELL = 0.3, SLOT = 6;
/** A character that takes less than a slot: the cells it advances by, and how far its glyph is set back to sit at the start of them. */
export const NARROW: Record<string, [advance: number, back: number]> = { '.': [4, 0], ',': [4, 0], ' ': [3, 0] };
/** The lines of a number in dots, in cells: its value, its change and its note. A cell parts the value from the words, and a cell is clear on every side. */
export const DOT_LINES = { value: 7, delta: 5, note: 4 } as const;
/** The least room a number in dots is cut to, in cells: two slots, less the column after the last. */
export const SCREEN_LEAST = 2 * SLOT - 1;
/** The pulse before an instant number, with the space on each side of it, and the gap under a number that stands over its marks. */
export const PULSE_ROOM = 1.5, NUMBER_GAP = 1.2;
/** What a point scale keeps inside each end of the plot. */
export const POINT_INSET = 0.15;
/** The height of a notice, where the view has room for it. */
export const NOTICE_HEIGHT = 9;
/** A dot's radius: by its size step, or the one size of a dot that has none. */
export const radius = (size?: number) => (size ? 0.15 + 0.1875 * size : 0.225);

/** A label's box, and its rank: a ranked label is given up before an unranked one, and the higher its rank the sooner. */
export interface LabelBox { x: number; y: number; w: number; h: number; rank?: number | undefined }
/** Which labels to give up so that no two are closer than `gap`. They are taken in order of rank, and one that would
 * meet a label already kept goes. For any surface that has measured its labels, as the DOM's measured pass has.
 * ponytail: every label against every kept one, and a label never moves to make room. A first cut, and not the answer
 * to label collision (reference, Open 5). */
export function declutter(boxes: LabelBox[], gap = 2): boolean[] {
  const kept: LabelBox[] = [], gone = boxes.map(() => false);
  boxes.map((_, i) => i).sort((a, b) => (boxes[a]!.rank || 0) - (boxes[b]!.rank || 0) || a - b).forEach((i) => {
    const b = boxes[i]!;
    if (kept.some((k) => b.x < k.x + k.w + gap && k.x < b.x + b.w + gap && b.y < k.y + k.h + gap && k.y < b.y + b.h + gap)) gone[i] = true; else kept.push(b);
  });
  return gone;
}


/** The room each of a row's columns takes, the first of them first: its widest text, a header among them, and COLUMN_PAD.
 * The DOM sets a column by its content. It asks this only for when to give one up. */
export function columnRooms(scene: Scene): number[] {
  const values: number[] = [], headers: number[] = [];
  scene.nodes.forEach((n) => {
    if (!inColumn(n)) return;
    const i = n.rank || 0, of = n.part === 'columns' ? headers : values;
    of[i] = Math.max(of[i] || 0, n.text.length);
    values[i] ??= 0;
  });
  return values.map((v, i) => columnRoom(v, headers[i]));
}
/** Whether a node is text in a column of a row's values: a value, or the header over one. The header over the labels
 * is no column of values: it starts where they do and takes no room of its own. */
export const inColumn = (n: SceneNode): n is TextNode => n.kind === 'text' && ((n.part === 'columns' && n.anchor !== 'start') || (n.part === 'rows' && n.font === 'value'));
export const COLUMNS_BLOCK = 1.5;   // what the headers take over the rows
/** What the key to a unit's glyphs takes under them: its line, at the face a tick is drawn in with no theme, and the space over it. */
export const UNIT_KEY_BLOCK = 1.5;

/** One way of setting the number: the `data-fit` tokens that ask for it, the width of its value with the pulse before
 * it, and its height with its change and without its note. */
export interface NumberForm { fit: string; inline: number; block: number }
/** What a view's number takes, in px: what the number's fit rules ask the room for (`of`, in fit.ts). A surface that
 * has set the number's type reads these off it, as the element's ruler does, and one that has not is handed `numberSizes`. */
export interface NumberSizes {
  /** In the order they are tried: the fullest first. */
  forms: NumberForm[];
  /** The width the change's long form takes: its text, and the cell the number keeps clear on each side of it. Null when it has no shorter one, or there is no change. */
  delta: number | null;
  note: { inline: number; block: number } | null;
  /** The number is in dots, on a screen, which is cut to its room where no form fits: a cell of it, in px. */
  screen?: number;
}
/** The ways the number is set, as `data-fit` tokens, fullest first. */
export const NUMBER_FITS = ['', 'short', 'small short'];

/** What a scene's number takes where an em is `em` px, said from its text with nothing measured. Null for a scene with
 * no number. The value is counted in the number's own face, the dots: a slot for each character, on cells of a whole
 * px, with a cell clear on every side, which is to the px what the element sets where a page has that face. Its
 * smaller form is the same cells, so it is as wide. The words under it are in the page's faces, which core cannot
 * know: the change and the note are so many characters at a rough advance, and a surface that sets type reads them.
 * ponytail: a value the face has no character for is set in the page's own face, and is reckoned here in slots all the same. */
export function numberSizes(nodes: { part: string; key?: string; text?: unknown; short?: unknown }[], em: number = EM): NumberSizes | null {
  const said = (key: string) => nodes.find((n) => n.part === 'number' && n.key === key && typeof n.text === 'string') as { text: string; short?: string } | undefined;
  const value = said('value'), delta = said('delta'), note = said('sub');
  if (!value) return null;
  const u = Math.max(1, Math.round(em * CELL)), pulse = nodes.some((n) => n.part === 'number' && n.key === 'pulse') ? PULSE_ROOM * em : 0;
  // The slots, less the column after the last, a cell on each side, and what the pulse takes, which the ruler counts on both.
  const inline = (s: string) => (Array.from(s).reduce((n, ch) => n + (NARROW[ch]?.[0] ?? SLOT), 0) + 1) * u + 2 * pulse;
  const block = (DOT_LINES.value + 2 + (delta || note ? 1 : 0) + (delta ? DOT_LINES.delta : 0)) * u, short = value.short ?? value.text;
  return {
    forms: NUMBER_FITS.map((fit) => ({ fit, inline: inline(fit ? short : value.text), block })),
    delta: delta?.short != null ? delta.text.length * CHAR_W * em + 2 * u : null,
    note: note ? { inline: note.text.length * TICK_W * em, block: DOT_LINES.note * u } : null,
    screen: u,
  };
}
