import { describe, expect, it } from 'vitest';
import type { NumberSizes } from '@unified-analytics/core';
import { fitBeside, fitNumber, thin } from '../packages/dom/src/measure.ts';

// The measured pass's decisions are functions of sizes, so they are held here with no DOM. The reading of the
// sizes, and that the pass settles at every width and height, is checked in a browser on the bench.
// The number's form is no longer the pass's to decide: fitNumber hands what the ruler read to the number's own fit
// rules (core's fitTo) and writes what they say. These are the cases it was held to when it decided for itself, and
// the rules are held to every one of them.

// About what a browser gives "10,482" and "10.5k" with a delta and a note.
const sizes: NumberSizes = {
  forms: [{ fit: '', inline: 130, block: 52 }, { fit: 'short', inline: 105, block: 52 }, { fit: 'small short', inline: 74, block: 42 }],
  delta: 190, note: { inline: 100, block: 16 },
};
const at = (inline: number, block: number | null = null) => fitNumber({ inline, block }, sizes);

// Beside its marks the number was its layout's alone to set. Whether the marks keep their share of the view there is
// a rule now (reference, Decided 91), and the pass hands it what the ruler read: the number is 74 px beside its plot,
// the gap 0.9 em, 12 px at the default type, so the two need 172 px for the plot to have half.
describe('fitBeside', () => {
  const scene = { layout: 'cartesian' as const, parts: ['plot', 'x-axis', 'y-axis'], nodes: [{ part: 'number' }, { part: 'plot' }] };
  const held = (inline: number, block: number | null = null) => fitBeside(scene, ['line'], { view: { inline, block }, number: sizes });
  it('says nothing while the marks have their share: the number stays beside them, as its layout sets it', () => {
    expect([held(250), held(172), held(700)]).toEqual([null, null, null]);
  });
  it('names the rule that holds where they have not, and the form the number\'s own rules then give it', () => {
    expect(held(171)).toEqual({ held: ['beside'], number: 'delta-short' });
    // Under the least a plot is drawn in beside a number, the marks go by the rule that always took them, and this one is not asked.
    expect(held(125)).toBeNull();
  });
  it('in a box, the note goes before the plot does, and then the plot: the number alone, which has its note again', () => {
    // The number is 52 px, the gap under it 1.2 em and the least bare plot 3.45 em: 114 px, and 16 more for the note.
    expect([held(171, 130), held(171, 129), held(171, 114), held(171, 113)]).toEqual([
      { held: ['beside'], number: 'delta-short' }, { held: ['beside'], number: 'delta-short no-note' },
      { held: ['beside'], number: 'delta-short no-note' }, { held: ['beside', 'under'], number: 'delta-short' }]);
  });
});

describe('fitNumber', () => {
  it('takes the fullest form whose value fits, and falls to prose when none does', () => {
    expect(at(346)).toBe('');
    expect(at(170)).toBe('delta-short');
    expect(at(120)).toBe('short delta-short');
    expect(at(104)).toBe('small short delta-short');
    expect(at(80)).toBe('small short delta-short no-note');
    expect(at(73)).toBeNull();
  });

  it('keeps the note only while it fits whole, and the long delta likewise', () => {
    expect(at(100)).not.toContain('no-note');
    expect(at(99)).toContain('no-note');
    expect(at(190)).toBe('');
    expect(at(189)).toBe('delta-short');
  });

  it('gives up the note before the number when a box it was handed is too short, and never at natural height', () => {
    expect(at(346, 68)).toBe('');
    expect(at(346, 67)).toBe('no-note');               // 52 and a 16 px note
    expect(at(346, 52)).toBe('no-note');
    expect(at(346, 51)).toBeNull();
    expect(at(120, 60)).toBe('short delta-short no-note');
    expect(at(104, 58)).toBe('small short delta-short');
    expect(at(104, 57)).toBe('small short delta-short no-note');
    expect(at(80, 60)).toBe('small short delta-short no-note');
    expect(at(80, 41)).toBeNull();
  });

  it('once it has gone to prose while narrowing in a 60 or a 40 px box, stays there', () => {
    for (const block of [60, 40]) {
      let prose = false;
      for (let w = 420; w >= 40; w--) { const fit = at(w, block); if (prose) expect(fit).toBeNull(); prose = fit == null; }
      expect(prose).toBe(true);
    }
    expect(at(420, 40)).toBeNull();
    expect(at(74, 60)).not.toBeNull();
  });

  it('says nothing of a delta or a note the number does not have', () => {
    expect(fitNumber({ inline: 20 }, { forms: [{ fit: '', inline: 20, block: 34 }], delta: null, note: null })).toBe('');
  });

  it('is the same whichever way the size was reached', () => {
    for (const block of [null, 60, 40]) {
      const down: (string | null)[] = [], up: (string | null)[] = [];
      for (let w = 420; w >= 40; w--) down.push(at(w, block));
      for (let w = 40; w <= 420; w++) up.push(at(w, block));
      expect(up.reverse()).toEqual(down);
    }
  });
});

describe('thin', () => {
  const row = (width: number, ...centres: number[]) => centres.map((c) => ({ lo: c - width / 2, hi: c + width / 2 }));

  it('gives up nothing while the labels stand clear', () => {
    expect(thin(row(30, 0, 50, 100))).toEqual([false, false, false]);
    expect(thin([])).toEqual([]);
  });

  it('gives up a ranked label before an unranked one', () => {
    const [a, b, c] = row(40, 0, 40, 80);
    expect(thin([a!, { ...b!, rank: 1 }, c!])).toEqual([false, true, false]);
    expect(thin([{ ...a!, rank: 1 }, b!, { ...c!, rank: 1 }])).toEqual([true, false, true]);
  });

  it('keeps both ends, then every label that clears the ones kept', () => {
    expect(thin(row(30, 0, 20, 40, 60, 80, 100))).toEqual([false, true, false, true, true, false]);
  });

  it('counts a gap narrower than the least as a collision', () => {
    expect(thin(row(30, 0, 35))).toEqual([false, true]);
    expect(thin(row(30, 0, 36))).toEqual([false, false]);
  });
});
