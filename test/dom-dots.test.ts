import { describe, expect, it } from 'vitest';
import { DOT_LINES, NARROW, NUMBER_FITS, NUMBER_GAP, PULSE_ROOM, SCREEN_LEAST, SLACK, SLOT, buildScene, resolve } from '@unified-analytics/core';
import { catalog, runQuery, samples } from '@unified-analytics/fixtures';
import { CELL, DOTS_CSS, FACE, FAMILY, amount, declared, dotted, rolls, unit } from '../packages/dom/src/dots.ts';
import { fitNumber } from '../packages/dom/src/measure.ts';
import { cartesian } from '../packages/dom/src/layouts/cartesian.ts';
import { once } from '../packages/dom/src/motion.ts';
import { BASE_CSS } from '../packages/dom/src/view.ts';

// The dot-matrix face is a font a page loads and a stylesheet that sets it, so the stylesheet is held here with no DOM. How a number
// looks in it is checked in a browser on the bench.
describe('the dot-matrix face', () => {
  it('is a pixel face a page loads, set at eight cells to the em so one of its pixels is one cell', () => {
    expect(FAMILY).toBe('Ans Mono Scroll');
    expect(DOTS_CSS).toContain('font: normal 400 calc(var(--uav-u) * 8) / 1 "Ans Mono Scroll", "Ans Mono", monospace;');
    // Its optical size is forced, to draw each pixel smaller than its cell: the size it is set at would fill it.
    expect(DOTS_CSS).toContain('font-optical-sizing: none;');
    expect(DOTS_CSS).toContain('font-variation-settings: "opsz" var(--ua-charts-font-optical-size-display, 72), "SCRL" 0;');
    for (const ch of '0123456789.,-') expect(FACE, ch).toContain(ch);
  });
  it('sets a value whole, or not at all: one character it has no glyph for and the value stays in the plain face', () => {
    expect(dotted('10.5k')).toEqual(['1', '0', '.', '5', 'k']);
    for (const s of ['$48.2k', '6.9%', '2m 05s', '340ms', '1.2 MB', '–', '1,234']) expect(dotted(s), s).not.toBeNull();
    for (const s of ['CA$5', 'New', '']) expect(dotted(s), s).toBeNull();
  });
  it('asks whether the page has declared the face before trusting it is there, whatever quotes its name comes back in', () => {
    // A browser's check() says yes of a family no one has declared, and the number would be set in dots of no face.
    expect(declared([])).toBe(false);
    expect(declared([{ family: 'Ans Mono' }, { family: 'Inter' }])).toBe(false);
    for (const family of ['Ans Mono Scroll', '"Ans Mono Scroll"', "'Ans Mono Scroll'"]) expect(declared([{ family: 'Inter' }, { family }]), family).toBe(true);
  });
  it('has every character of the number in each sample the bench shows', () => {
    for (const [name, { spec }] of Object.entries(samples)) for (const scenario of ['typical', 'no-prior', 'empty'] as const) {
      const result = runQuery(spec.query, scenario), scene = buildScene(resolve(spec, result, catalog), spec.query, result, catalog);
      for (const n of scene.nodes) if (n.kind === 'text' && n.font === 'display') for (const s of [n.text, n.short ?? n.text]) expect(dotted(s), name + ': ' + s).not.toBeNull();
    }
  });
  it('sets a character in a slot six cells by seven, with no rule of its own: the slot says which it is', () => {
    expect(DOTS_CSS).toContain('.uav-glyph-run i::before { content: attr(data-ch); }');
    expect(DOTS_CSS).toContain('.uav-glyph-run i[data-roll]::after { content: attr(data-was); }');
    expect(DOTS_CSS).not.toContain('box-shadow');
    // A point advances by four cells, not six: the face sets it at the start of its own.
    expect(DOTS_CSS).toContain('.uav-glyph-run i[data-ch="."] { inline-size: calc(var(--uav-u) * 4); }');
  });
  it('holds nothing past its screen where the number fits it: a glyph\'s box is its five cells by seven, and the last slot is a column short', () => {
    // The face's em is eight rows and its advance six columns; a glyph is lit in five by seven. A box that kept the eighth row or
    // the sixth column held more than the screen shows, and the bench's check read every number as cut by a cell.
    const glyph = /\.uav-glyph-run i::before, \.uav-glyph-run i\[data-roll\]::after \{([^}]*)\}/.exec(DOTS_CSS)![1]!;
    expect(glyph).toContain(`inline-size: calc(var(--uav-u) * ${SLOT - 1}); block-size: calc(var(--uav-u) * ${DOT_LINES.value}); overflow: clip;`);
    expect(DOTS_CSS).not.toMatch(/:last-child \{ margin-inline-end: calc\(var\(--uav-u\) \* -1\); \}/);
    // A unit's type is a line of the face's size: its box is the slot's height, and cuts it there.
    expect(DOTS_CSS).toMatch(/\.uav-glyph-run sup \{ flex: none; align-self: stretch; display: flex; align-items: flex-end; contain: paint;/);
    expect(DOTS_CSS).toContain(`.uav-glyph-run > :last-child { inline-size: calc(var(--uav-u) * ${SLOT - 1}); }`);
    for (const [ch, [advance]] of Object.entries(NARROW)) expect(DOTS_CSS).toContain(`.uav-glyph-run i[data-ch="${ch}"]:last-child { inline-size: calc(var(--uav-u) * ${advance - 1}); }`);
  });
  it('keeps a cell so much of the view\'s em, on a whole px, and is in the element\'s base sheet', () => {
    // 0.3 of the view's type, to the nearest px and never under one: 4 px at the default type, and at the bench's.
    expect(CELL).toBe(0.3);
    expect(DOTS_CSS).toContain('@supports (inline-size: round(1px, 1px)) { .uav-glyphs, .uav-number { --uav-u: max(1px, round(calc(var(--uav-em) * 0.3), 1px)); } }');
    // Where an engine cannot round, its px at the default type. It is said in those two places and nowhere else.
    expect(DOTS_CSS).toContain('.uav-glyphs, .uav-number { --uav-u: 4px; }');
    expect(DOTS_CSS.match(/--uav-u:/g)).toHaveLength(2);
    expect(BASE_CSS).toContain(DOTS_CSS);
    expect(NUMBER_FITS.at(-1)).toBe('small short');
    // The words are still there where a shadow is not drawn.
    expect(DOTS_CSS).toMatch(/@media \(forced-colors: active\) \{\s+\.uav-glyphs, \.uav-hole \.uav-glyphs \{ display: none; \}/);
  });

  // A screen fills its room. A number too wide for it keeps its cells and loses its end.
  it('is on a screen, which is as wide as its room at a whole cell and never shrinks a cell to fit', () => {
    expect(DOTS_CSS).toContain('overflow: hidden;');
    expect(DOTS_CSS).toContain(' inline-size: round(down, 100% + 0.5px, var(--uav-u));');
    // It has no surface of its own: the cells sit on what the view is on.
    // The one room it adds is a row of cells under the words that share a view's screen.
    expect(DOTS_CSS).not.toMatch(/color-screen|elevation-screen|radius-screen|padding(?!: var\(--uav-u\))/);
    expect(DOTS_CSS).not.toContain('tight');
  });
  it('reads its room half a px under before it cuts it to whole cells, as a fit rule does, so a screen as wide as its number keeps its last column at any zoom', () => {
    // At a fractional zoom a cell is no whole number of the engine's layout units, and each slot is laid out a hair under
    // its cells: a screen, or the field behind it, as wide as the slots it holds then measures a hair under them, and cut
    // down to a whole cell it lost the last column of the number and the row and column of the screen round it.
    const cuts = [...DOTS_CSS.matchAll(/round\(down, ([^,]+), var\(--uav-u\)\)/g)].map((m) => m[1]);
    expect(cuts).toHaveLength(3);
    expect(new Set(cuts)).toEqual(new Set([`100% + ${SLACK}px`]));
  });
  it('sets a unit in type, in small capitals at the number\'s size, beside the cells', () => {
    expect(['k', 'M', '%', 's', '$', '€'].every(unit)).toBe(true);
    expect(Array.from('1,234.5 -–').some(unit)).toBe(false);
    expect(DOTS_CSS).toMatch(/\.uav-glyph-run sup \{[^}]*font: normal 400 calc\(var\(--uav-u\) \* 8\)[^}]*font-variant-caps: all-small-caps;/);
  });
  it('shares a view\'s screen with the change and the note under the number, each line a whole number of cells', () => {
    expect(DOTS_CSS).toContain('.uav-glyphs::before, .uav-number:has(> b .uav-glyphs)::before { content: "█');
    expect(DOTS_CSS).toContain('inline-size: round(down, 100% + 0.5px, var(--uav-u)); block-size: round(down, 100% + 0.5px, var(--uav-u)); overflow: hidden;');
    // The value's own screen draws no cells there, or they would be drawn twice.
    expect(DOTS_CSS).toContain('.uav-number .uav-glyphs::before { content: none; }');
    // The lines under it are handed their heights, and a row between, which each takes in its own rule.
    expect(DOTS_CSS).toContain('--uav-line-delta: calc(var(--uav-u) * 5); --uav-line-note: calc(var(--uav-u) * 4); --uav-line-gap: var(--uav-u); }');
    expect(BASE_CSS).toMatch(/\.uav-number > span \{ display: block; line-height: var\(--uav-line-delta, calc\(1\.35 \/ [\d.]+\)\);/);
    expect(BASE_CSS).toMatch(/\.uav-number > \.uav-f-tick \{ line-height: var\(--uav-line-note, calc\(1\.2 \/ [\d.]+\)\); \}/);
    expect(BASE_CSS).toContain('.uav-number > b + span { margin-block-start: var(--uav-line-gap, 0px); }');
  });
  it('draws the unlit cells in the face itself, its full cell at the lit characters\' size and optical size, in rows no screen outruns', () => {
    const field = /\.uav-glyphs::before, [^{]*\{([^}]*)\}/.exec(DOTS_CSS)![1]!;
    // The same em and optical size as a lit character, so an unlit dot is drawn by the outline a lit one is.
    expect(field).toContain('font: normal 400 calc(var(--uav-u) * 8) / calc(var(--uav-u) * 8) "Ans Mono", monospace; font-optical-sizing: none; font-variation-settings: "opsz" ');
    expect(DOTS_CSS).toMatch(/\.uav-glyph-run i \{[^}]*font: normal 400 calc\(var\(--uav-u\) \* 8\)/);
    // Rows of whole cells, each wider than any screen, cut by the screen at a whole cell: none wraps short of the edge.
    const rows = /content: "([^"]*)";/.exec(field)![1]!.split('\\A ');
    expect(rows.length).toBeGreaterThanOrEqual(4);
    for (const row of rows) expect(row).toMatch(/^█{80}$/);
    expect(field).toContain('white-space: pre;');
    // Read by no one: the screen's words are in the document already.
    expect(field).toContain(`content: "${rows.join('\\A ')}" / "";`);
  });
  it('runs a number too wide for its screen past under the pointer, right to left and round again, and shows its end at once with reduced motion', () => {
    expect(DOTS_CSS).toContain('left: round(to-zero, calc(var(--uav-e, 0) * 100%), var(--uav-u)); translate: round(to-zero, calc(var(--uav-s, 0) * -100%), var(--uav-u)) 0; }');
    // It leaves by its own width, and comes in again from the screen's far edge.
    expect(DOTS_CSS).toContain('55% { --uav-s: 1; --uav-e: 0; } 55.001% { --uav-s: 0; --uav-e: 1; }');
    // One that fits does not move: only a screen the measured pass found too narrow runs.
    expect(DOTS_CSS).toContain('.uav-glyphs[data-over]:hover .uav-glyph-run { animation: uav-run 6s linear infinite; }');
    expect(DOTS_CSS).toContain('@media (prefers-reduced-motion: reduce) { .uav-glyphs[data-over]:hover .uav-glyph-run { animation: none; --uav-s: 1; --uav-e: 1; } }');
  });
  // What a number takes in the face is counted, so core says a number's room from its text with nothing measured
  // (numberSizes): the cell, the slot, the narrow characters, the lines and what stands by the number are core's, and
  // the stylesheets are written from them. The bench's check holds what core reckons to what each frame set.
  it('is written from core\'s cells, slots and lines, which a number\'s room is reckoned from', () => {
    expect([CELL, SLOT, NARROW, DOT_LINES, SCREEN_LEAST]).toEqual([0.3, 6, { '.': [4, 0], ',': [4, 0], ' ': [3, 0] }, { value: 7, delta: 5, note: 4 }, 11]);
    expect(DOTS_CSS).toContain('.uav-glyph-run i { position: relative; flex: none; inline-size: calc(var(--uav-u) * 6); block-size: calc(var(--uav-u) * 7);');
    // A cell clear on every side, the lines' cells, and one between the value and the words under it.
    expect(DOTS_CSS.replace(/\s+/g, ' ')).toContain('.uav-number:has(> b .uav-glyphs) { position: relative; isolation: isolate; padding: var(--uav-u); --uav-line-delta: calc(var(--uav-u) * 5); --uav-line-note: calc(var(--uav-u) * 4); --uav-line-gap: var(--uav-u); }');
    // The pulse with its margins, and the gap under a number that stands over its marks.
    expect(BASE_CSS).toContain('inline-size: calc(100% - calc(var(--uav-em) * ' + PULSE_ROOM + ')); }');
    expect(BASE_CSS).toContain('.uav-number { margin-block-end: ' + NUMBER_GAP + 'em; }');
  });
  it('keeps a number on a screen where no form fits its room, down to the least a screen is, and gives up one in type', () => {
    const forms = [{ fit: '', inline: 130, block: 52 }, { fit: 'short', inline: 105, block: 52 }, { fit: 'small short', inline: 90, block: 42 }];
    // `screen` is a cell of it in px, as the stylesheet set it: the least room is eleven of them.
    expect(fitNumber({ inline: 80 }, { forms, delta: null, note: null, screen: 4 })).toBe('small short');
    expect(fitNumber({ inline: SCREEN_LEAST * 4 }, { forms, delta: null, note: null, screen: 4 })).toBe('small short');
    expect(fitNumber({ inline: SCREEN_LEAST * 4 - 1 }, { forms, delta: null, note: null, screen: 4 })).toBeNull();
    // In larger type the cells are larger, and so is the least a screen is.
    expect(fitNumber({ inline: 60 }, { forms, delta: null, note: null, screen: 6 })).toBeNull();
    expect(fitNumber({ inline: 80 }, { forms, delta: null, note: null })).toBeNull();
    // Its height is still a reason to give it up: a screen is cut across, never down.
    expect(fitNumber({ inline: 80, block: 30 }, { forms, delta: null, note: null, screen: 4 })).toBeNull();
  });

  // The readout sketch's roll: only what changed moves, the last character first, up for a rise and down for a fall.
  it('rolls the characters that changed, by their place from the end, the last first', () => {
    expect(rolls(['1', '2', '3'], ['1', '2', '4'])).toEqual([null, null, { was: '3', wait: 0 }]);
    expect(rolls(['1', '9', '9'], ['2', '0', '0'])).toEqual([{ was: '1', wait: 2 }, { was: '9', wait: 1 }, { was: '9', wait: 0 }]);
    // A number that gains a character: the new place held a space, and the places are counted from the end.
    expect(rolls(['9', '9', '9'], ['1', ',', '0', '0', '0'])).toEqual([{ was: ' ', wait: 4 }, { was: ' ', wait: 3 }, { was: '9', wait: 2 }, { was: '9', wait: 1 }, { was: '9', wait: 0 }]);
    expect(rolls(['1', '0', '.', '5', 'k'], ['1', '0', '.', '7', 'k'])).toEqual([null, null, null, { was: '5', wait: 0 }, null]);
  });
  it('tells a rise from a fall by what a value comes to, suffix and all', () => {
    expect(amount('10.5k')).toBe(10500); expect(amount('$1,843')).toBe(1843); expect(amount('6.9%')).toBe(6.9); expect(amount('2m 05s')).toBe(2);
    expect(amount('1.2M')).toBe(1200000); expect(amount('-4')).toBe(-4); expect(amount('–')).toBeNull();
    expect(amount('999')! < amount('1.2k')!).toBe(true);
  });
  it('rolls on the face\'s own axis, a whole row a step, each character waiting its turn, and not at all with reduced motion', () => {
    expect(DOTS_CSS).toContain('animation: var(--ua-charts-motion-duration-roll, 384ms) steps(8) calc(var(--uav-wait, 0) * var(--ua-charts-motion-duration-roll, 384ms) / 8) both;');
    // The new character comes up from eight rows under, and the old one goes out over the top: down, the other way.
    expect(DOTS_CSS).toContain('@keyframes uav-roll-in-u { from { font-variation-settings: "opsz" var(--ua-charts-font-optical-size-display, 72), "SCRL" -8; } to { font-variation-settings: "opsz" var(--ua-charts-font-optical-size-display, 72), "SCRL" 0; } }');
    expect(DOTS_CSS).toContain('@keyframes uav-roll-out-d { from { font-variation-settings: "opsz" var(--ua-charts-font-optical-size-display, 72), "SCRL" 0; } to { font-variation-settings: "opsz" var(--ua-charts-font-optical-size-display, 72), "SCRL" -8; } }');
    // Outside the motion query the old character is not drawn, so the new one simply stands.
    expect(DOTS_CSS).toMatch(/\.uav-glyph-run i\[data-roll\]::after \{ display: none; \}\n@media \(prefers-reduced-motion: no-preference\)/);
  });

  // What plays once is taken off when it is over, so a part a resize brings back does not play again.
  it('draws a plot\'s lines in from the start when the plot first shows, and only then', () => {
    expect(cartesian.css).toContain('@media (prefers-reduced-motion: no-preference) { .uav-plot > :is(svg, .uav-hatch)[data-draw] { animation: uav-draw var(--ua-charts-motion-duration-draw, 1400ms) linear both; } }');
    expect(cartesian.css).toContain('@keyframes uav-draw { from { clip-path: inset(-0.6em 100% -0.6em -0.6em); } to { clip-path: inset(-0.6em); } }');
    const off: string[] = [], el = { removeAttribute: (a: string) => void off.push(a) } as unknown as Element;
    // With no frames to play in, the marks come straight off.
    once(el, ['data-roll', 'data-was']);
    expect(off).toEqual(['data-roll', 'data-was']);
  });
});
