import { describe, expect, it } from 'vitest';
import { CONTAINER_RULES, EM, FIT_RULES, NOTE_BLOCK, SLACK, fitTo } from '@unified-analytics/core';
import { compileFitRules } from '@unified-analytics/dom';
import { rows } from '../packages/dom/src/layouts/rows.ts';

// String work only: there is no DOM here. What the browser makes of the rows is checked on the bench.
describe('the rows layout', () => {
  it('gives up its body with its marks, so the number stands alone', () => {
    const css = compileFitRules(FIT_RULES.filter((r) => r.layout === 'rows' && r.id === 'marks'), { rows: rows.fit! });
    const fig = '.uav[data-layout="rows"]';
    expect(css.split('\n').slice(0, 8)).toEqual([
      '/* rows marks */', '@container uav-view (inline-size < calc(6.75em - 0.5px)) {',
      '  ' + fig + ' :is(.uav-rows, .uav-track, .uav-columns, .uav-note, .uav-legend, .uav-legend-top, .uav-unit-key) { display: none; }', '  ' + fig + ' .uav-number { display: block; }',
      '  ' + fig + ' { grid-template: "number" auto / minmax(0, 1fr); }', '  ' + fig + ' .uav-body { display: none; }', '  ' + fig + ' .uav-number { align-self: start; margin: 0; }',
      '}',
    ]);
  });

  it('keeps its headers in a short box: no rule takes them but the ones that take the rows, and the rows under them are clipped to whole rows', () => {
    expect(compileFitRules(FIT_RULES.filter((r) => r.layout === 'rows' && !r.hide.includes('rows')), { rows: rows.fit! })).not.toContain('.uav-columns');
    // Whole rows is core's `whole-rows` rule, and the stylesheet is the same sum at the same sizes: a row of the room
    // the rows have for the first and a gap and a row more for each after, read half a px under.
    expect(rows.css).toContain(':is(.uav-rows, .uav-track) { max-block-size: calc(round(down, 100% + var(--uav-row-gap) + 0.5px, var(--uav-row-block) + var(--uav-row-gap)) - var(--uav-row-gap)); }');
    const whole = FIT_RULES.find((r) => r.id === 'whole-rows')!, { rowHeight, gap } = CONTAINER_RULES.rows;
    expect([whole.needs.block, whole.each, SLACK]).toEqual([rowHeight, rowHeight + gap, 0.5]);
    // floor((room + gap + slack) / (row + gap)) is one more than floor((room + slack - row) / (row + gap)): the stylesheet's count and fitTo's.
    for (const room of [0, 20, 27.4, 27.6, 28, 59.4, 59.6, 60, 91.6, 100, 400]) {
      const css = Math.max(0, Math.floor((room + gap * EM + SLACK) / ((rowHeight + gap) * EM)));
      expect(fitTo({ layout: 'rows', parts: ['rows'], rows: Array<string>(20).fill('r'), nodes: [{ part: 'rows' }] }, { view: { inline: 300, block: 400 }, rows: { inline: 300, block: room } }, [whole]).rows, room + ' px').toBe(css);
    }
  });

  it('sets what a limit left out under the last row, in the rows\' columns, and in a box only where every row and its own line have room', () => {
    const note = '.uav[data-layout="rows"] .uav-note', all = 'calc(var(--uav-n) * (var(--uav-row-block) + var(--uav-row-gap)) - var(--uav-row-gap))';
    // In a stack it is as far down as the rows reach, and the list is so much taller. A map has a note as well, and no rule here is its.
    expect(rows.css).toContain(note + ' { grid-row: 2; align-self: start; align-items: center; block-size: 1.5em; margin-block-start: ' + all + '; overflow: hidden; }');
    expect(rows.css).toContain('.uav[data-layout="rows"]:not([data-parts~="note"]) .uav-note { display: none; }');
    expect(rows.css.match(/(\S+) \.uav-note/g)!.filter((s) => !/\[data-layout="rows"\]/.test(s))).toEqual([]);
    // In a box it is whole or gone, by core's `others` rule: the stylesheet is the same sum at the same sizes, every
    // row and the note's line of the room the rows have, read half a px under.
    expect(rows.css).toContain('max-block-size: max(0px, (100% - ' + all + ' - 1.5em + 0.5px + 0.01px) * 999999); }');
    const rule = FIT_RULES.find((r) => r.id === 'others')!, { rowHeight, gap } = CONTAINER_RULES.rows;
    expect([rule.needs.block, rule.each, rule.hide]).toEqual([rowHeight + NOTE_BLOCK, rowHeight + gap, ['note']]);
    for (const n of [1, 5, 12]) for (const off of [-40, -0.6, -0.4, 0, 0.6, 40]) {
      const need = (n * (rowHeight + gap) - gap + NOTE_BLOCK) * EM, css = off + SLACK + 0.01 > 0;
      const fit = fitTo({ layout: 'rows', parts: ['rows', 'note'], rows: Array<string>(n).fill('r'), nodes: [{ part: 'rows' }, { part: 'note' }] }, { view: { inline: 300, block: 600 }, rows: { inline: 300, block: need + off } }, [rule]);
      expect(fit.parts.includes('note'), n + ' rows, ' + off + ' px from their need').toBe(css);
    }
  });

  it('sets no column\'s width: the headers and the rows are subgrids, and a ranked column goes by a need written on its cell', () => {
    expect(rows.css).toContain('grid-template-columns: subgrid');
    expect(rows.css).toContain('> [data-rank] { max-inline-size: max(0px, (100cqi - var(--uav-need) + 0.01px) * 999999);');
    expect(rows.css).not.toMatch(/\bch\b/);
  });

  it('lays what runs down the list over the rows\' tracks, as tall as the rows and as wide as their marks have, and turned over where the page reads from the right', () => {
    // The paths are the plot's, drawn by the plot's painter (points.ts): the list holds them in one SVG and turns it on its side in paint().
    expect(rows.css).toContain('.uav-track { grid-row: 2; grid-column: var(--uav-track); position: relative; align-self: start; pointer-events: none;');
    expect(rows.css).toContain('block-size: calc(var(--uav-n) * (var(--uav-row-block) + var(--uav-row-gap)) - var(--uav-row-gap)); }');
    expect(rows.css).toContain('.uav-track svg { position: absolute; inset-block-start: calc(var(--uav-row-gap) / -2); inset-inline-start: var(--uav-row-gap); inline-size: calc(100% - 2 * var(--uav-row-gap));');
    expect(rows.css).toContain('.uav[data-layout="rows"]:not([data-parts~="track"]) .uav-track { display: none; }');
    expect(rows.css).toContain('.uav-track:dir(rtl) svg { scale: -1 1; }');
  });
  it('gives up the list for the number in a box shorter than one row, by the same rule', () => {
    const [wide, tall] = compileFitRules(FIT_RULES.filter((r) => r.layout === 'rows' && r.id === 'marks'), { rows: rows.fit! }).split('/* rows marks */\n').filter(Boolean).map((block) => block.trim().split('\n'));
    expect([wide![0], tall![0]]).toEqual(['@container uav-view (inline-size < calc(6.75em - 0.5px)) {', '@container uav-view (block-size < calc(' + CONTAINER_RULES.rows.rowHeight + 'em - 0.5px)) {']);
    expect(tall!.slice(1)).toEqual(wide!.slice(1));
  });

  it('takes its row height and gap from the rule set, never from its stylesheet', () => {
    expect(rows.css).toContain('block-size: var(--uav-row-block)');
    expect(rows.css).toContain('gap: var(--uav-row-gap)');
    expect(rows.css).not.toMatch(/\b(28|4)px/);
  });
});
