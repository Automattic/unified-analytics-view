import { describe, expect, it } from 'vitest';
import { LABEL_STEPS, cuttable, settle, stack, type Along } from '../packages/core/src/index.ts';
import type { TextNode } from '../packages/core/src/index.ts';
import { moreSamples, samples } from '@unified-analytics/fixtures';
import { run } from './helpers.ts';

/* The rules every label gives way by (packages/core/src/labels.ts, docs/label-rules-plan.md): moved, cut, marked, and
 * given up only where even its marker has no room. */

const name = (at: number, size: number, more: Partial<Along> = {}): Along => ({ at, size, anchor: 0.5, says: 'name', least: 30, mark: 10, ...more });
const tick = (at: number, size: number, more: Partial<Along> = {}): Along => ({ at, size, anchor: 0.5, says: 'tick', ...more });

describe('the steps', () => {
  it('a name may be cut and marked, and a tick or a value is whole or gone', () => {
    expect(LABEL_STEPS.name).toEqual(['whole', 'moved', 'cut', 'marked', 'gone']);
    expect(LABEL_STEPS.tick).toEqual(['whole', 'moved', 'gone']);
    expect(LABEL_STEPS.value).toEqual(['whole', 'moved', 'gone']);
  });
  it('words with no letter in them are a figure, and are not cut', () => {
    expect(cuttable('/about')).toBe(true);
    expect(cuttable('Ünïcode')).toBe(true);
    expect(cuttable('2015')).toBe(false);
    expect(cuttable('★★★★★')).toBe(false);
    expect(cuttable('1,960')).toBe(false);
  });
});

describe('a name near an edge', () => {
  it('is moved inward, over its own point, and not given up', () => {
    // The last band's name, centred on it, would run 20 px past the view.
    const [a, b] = settle([name(50, 40), name(180, 80)], [0, 200], 6);
    expect(a).toEqual({ step: 'whole', lo: 30, size: 40 });
    expect(b!.step).toBe('moved');
    expect(b!.lo + b!.size).toBeLessThanOrEqual(200);
    expect(b!.lo).toBeLessThanOrEqual(180);
    expect(b!.size).toBe(80);
  });
  it('is cut where moving it would meet its neighbour, and still stands over its point', () => {
    const [a, b] = settle([name(100, 40), name(185, 80)], [0, 200], 6);
    expect(a!.step).toBe('whole');
    expect(b!.step).toBe('cut');
    expect(b!.lo).toBeGreaterThanOrEqual(a!.lo + a!.size + 6 - 0.001);
    expect(b!.lo + b!.size).toBeLessThanOrEqual(200 + 0.001);
    expect(b!.lo).toBeLessThanOrEqual(185);
  });
  it('is marked where even its least would not fit, and given up only where its marker would not', () => {
    expect(settle([name(195, 80)], [0, 200])[0]!.step).toBe('moved');
    expect(settle([name(195, 80)], [150, 200])[0]!.step).toBe('cut');
    expect(settle([name(195, 80)], [180, 200])[0]!.step).toBe('marked');
    expect(settle([name(195, 80)], [194, 200])[0]!.step).toBe('gone');
  });
});

describe('names that meet', () => {
  it('share the room between them, and a short one lends what it does not need', () => {
    // 100 px between the two points, less the gap: the short name needs 10 of its half, so the long one has 84.
    const [a, b] = settle([name(0, 20, { anchor: 0 }), name(100, 200, { anchor: 0.5 })], [0, 400], 6);
    expect(a!.step).toBe('whole');
    expect(b!.step).toBe('moved');
    expect(b!.size).toBe(200);
    expect(b!.lo).toBeGreaterThanOrEqual(26 - 0.001);
  });
  it('are each cut to their share, never under their least, and a crowded one is marked and gives its room back', () => {
    const out = settle([name(20, 60), name(60, 60), name(100, 60), name(140, 60), name(180, 60)], [0, 200], 4);
    expect(out.map((s) => s.step)).toEqual(['cut', 'cut', 'cut', 'cut', 'cut']);
    const tight = settle([name(20, 60), name(40, 60), name(60, 60), name(80, 60), name(100, 60)], [0, 120], 4);
    expect(tight.some((s) => s.step === 'marked')).toBe(true);
    expect(tight.every((s) => s.step !== 'gone')).toBe(true);
    // No two stand closer than the gap, whatever each became.
    const kept = tight.filter((s) => s.step !== 'gone').sort((a, b) => a.lo - b.lo);
    for (let i = 1; i < kept.length; i++) expect(kept[i]!.lo).toBeGreaterThanOrEqual(kept[i - 1]!.lo + kept[i - 1]!.size + 4 - 0.001);
  });
  it('a figure is not cut: it is marked where it is not whole', () => {
    const out = settle([name(20, 40, { least: undefined }), name(50, 40, { least: undefined })], [0, 200], 4);
    expect(out.map((s) => s.step)).toEqual(['marked', 'whole']);
  });
  it('markers that would meet are given up, the ranked first', () => {
    const out = settle([name(10, 60, { rank: 1 }), name(13, 60)], [5, 20], 2);
    expect(out[0]!.step).toBe('gone');
    expect(out[1]!.step).toBe('marked');
  });
  it('a line whose names cannot each keep a marker is sampled as ticks are, whole, and none is marked', () => {
    // Twenty-four hours, a band of 10 px each and a marker of 13: there is no room to mark them all.
    const out = settle(Array.from({ length: 24 }, (_, h) => name(5 + h * 10, 28, { least: 22, mark: 13 })), [0, 240], 4);
    const kept = out.flatMap((s, i) => (s.step === 'gone' ? [] : [i]));
    expect(out.some((s) => s.step === 'marked' || s.step === 'cut')).toBe(false);
    expect(kept[0]).toBe(0);
    expect(kept.length).toBeGreaterThan(4);
    const steps = kept.slice(1).map((k, j) => k - kept[j]!);
    expect(new Set(steps).size).toBe(1);
  });
  it('is sampled where a sample keeps more names read than marking does, and marked where marking keeps more', () => {
    // Bands of 20 px: every name could be marked, but every other one whole says more.
    const hours = settle(Array.from({ length: 24 }, (_, h) => name(10 + h * 20, 28, { least: 22, mark: 13 })), [0, 480], 4);
    expect(hours.some((s) => s.step === 'marked')).toBe(false);
    expect(hours.filter((s) => s.step !== 'gone').length).toBe(12);
    // One long name among short ones: marking it costs no other name, and a sample would.
    const pages = settle([name(20, 30), name(60, 30), name(100, 120, { least: 50 }), name(140, 30), name(180, 30)], [0, 200], 4);
    expect(pages.map((s) => s.step)).toEqual(['whole', 'whole', 'marked', 'whole', 'whole']);
  });
});

describe('ticks', () => {
  it('are moved inward at an edge and thinned where they would meet, never cut', () => {
    const out = settle([tick(0, 30), tick(50, 30, { rank: 1 }), tick(60, 30), tick(100, 30)], [0, 100], 6);
    expect(out[0]).toEqual({ step: 'moved', lo: 0, size: 30 });
    expect(out[1]!.step).toBe('gone');
    expect(out[3]).toEqual({ step: 'moved', lo: 70, size: 30 });
    expect(out.every((s) => s.step !== 'cut' && s.step !== 'marked')).toBe(true);
  });
});

describe('a stack', () => {
  it('places every label whole where there is room, and marks the ones there is not', () => {
    expect(stack([10, 12, 14], [10, 10, 10], [4, 4, 4], 100).map((s) => s.marked)).toEqual([false, false, false]);
    const tight = stack([10, 12, 14, 16], [10, 10, 10, 10], [4, 4, 4, 4], 28);
    expect(tight.map((s) => s.marked)).toEqual([false, false, false, true]);
    expect(tight.every((s) => s.at != null)).toBe(true);
    // One with no marker is given up.
    expect(stack([10, 12, 14, 16], [10, 10, 10, 10], [4, 4, 4, undefined], 28)[3]!.at).toBeNull();
  });
  it('marks all or none: where a marker would have no room, none is marked', () => {
    const crowded = stack([10, 12, 14, 16, 18, 20], [10, 10, 10, 10, 10, 10], [8, 8, 8, 8, 8, 8], 22);
    expect(crowded.some((s) => s.marked)).toBe(false);
    expect(crowded.filter((s) => s.at != null).length).toBe(3);
  });
});

describe('every label says what it is', () => {
  const all = Object.fromEntries(Object.entries({ ...samples, ...moreSamples }).map(([id, s]) => [id, s.spec]));
  const labels = new Set(['x-axis', 'y-axis', 'y-axis-2', 'labels', 'point-labels', 'rim']);
  it('in every sample, a label in or about the marks says whether it is a tick, a name or a value', () => {
    for (const [id, spec] of Object.entries(all)) {
      const scene = run(spec, 700).ratio;
      for (const n of scene.nodes) if (n.kind === 'text' && labels.has(n.part)) expect((n as TextNode).says, id + ' ' + n.key).toBeDefined();
    }
  });
  it('a category is named, and a time or a quantity along an axis is ticked', () => {
    const say = (id: string, part: string) => { const scene = run(all[id]!, 700).ratio; return new Set(scene.nodes.filter((n): n is TextNode => n.kind === 'text' && n.part === part).map((n) => n.says)); };
    expect(say('trend', 'x-axis')).toEqual(new Set(['tick']));
    expect(say('trend', 'y-axis')).toEqual(new Set(['tick']));
    expect(say('tinted', 'x-axis')).toEqual(new Set(['name']));
  });
});
