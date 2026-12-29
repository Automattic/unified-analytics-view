import { describe, expect, it } from 'vitest';
import { CONTAINER_RULES, EM, FIT_RULES, NOTE_BLOCK, PULSE_ROOM, applies, arranged, arrangedNeed, explain, fallbackOf, fitTo, gaveWay, hasOf, needAt, numberNeed, numberSizes, type FitRule, type NumberSizes } from '@unified-analytics/core';
import { catalog, moreSamples, samples, scenarios } from '@unified-analytics/fixtures';
import { heights, run, shown, specs, strays, trend, widths } from './helpers.ts';

/* How a view gives way when room is short is data, the fit rules, and one function reads them at a room with no
 * browser: fitTo(). A stylesheet compiled from the same rules reads them the same way (test/dom-compile.test.ts), and
 * the bench's check holds real frames to them. What follows holds the reader to the rules, and the rules to what they
 * promise of every sample at every room. */
const rule = (layout: string, id: string) => FIT_RULES.find((r) => r.layout === layout && r.id === id)!;

describe('applies', () => {
  const axes = rule('cartesian', 'axes'), secondary = rule('cartesian', 'secondary');
  it('is true when the container is short in either direction', () => {
    expect(applies(axes, { view: { inline: 280, block: 120 } })).toBe(false);
    expect(applies(axes, { view: { inline: 279, block: 120 } })).toBe(true);
    expect(applies(axes, { view: { inline: 280, block: 119 } })).toBe(true);
  });
  it('never matches on a size the container does not have', () => {
    expect(applies(axes, { view: { inline: 280 } })).toBe(false);
    expect(applies(axes, { view: { inline: 280, block: null } })).toBe(false);
    expect(applies(secondary, { view: { inline: 100 } })).toBe(false);
  });
  it('reads the container the rule names', () => {
    expect(applies(secondary, { view: { inline: 700 }, plot: { inline: 179, block: 184 } })).toBe(true);
    expect(applies(secondary, { view: { inline: 100 }, plot: { inline: 180, block: 90 } })).toBe(false);
  });
});

/* A need is in em, the size of the view's type, so it follows that type: a surface says the size of its label face
 * with the room, and the element asks the same in em (test/dom-compile.test.ts). */
describe('a need follows the type', () => {
  const axes = rule('cartesian', 'axes'), secondary = rule('cartesian', 'secondary'), near = (need: FitRule['needs'], px: [number, number]) => { expect(need.inline).toBeCloseTo(px[0], 6); expect(need.block).toBeCloseTo(px[1], 6); };
  it('is in em, and is so many px where a surface says no size: on a page of 16 px type', () => {
    expect([axes.needs, EM]).toEqual([{ inline: 21, block: 9 }, 16 * 5 / 6]);
    near(needAt(axes), [280, 120]);
    expect(applies(axes, { view: { inline: 280, block: 120 }, em: EM })).toBe(false);
  });
  it('grows and shrinks with it, whole, on the view and on its plot alike', () => {
    near(needAt(axes, 20), [420, 180]); near(needAt(secondary, 20), [270, 135]);
    expect(applies(axes, { view: { inline: 400, block: 300 }, em: 20 })).toBe(true);
    expect(applies(axes, { view: { inline: 420, block: 300 }, em: 20 })).toBe(false);
    expect(applies(axes, { view: { inline: 240, block: 110 }, em: 11 })).toBe(false);    // 231 by 99 at 11
    expect(applies(secondary, { view: { inline: 700 }, plot: { inline: 180, block: 90 }, em: 20 })).toBe(true);
  });
  it('is read half a px under, as a compiled query reads it, so a room of exactly the need fits whatever a float makes of it', () => {
    expect([279.4, 279.6, 280].map((inline) => applies(axes, { view: { inline } }))).toEqual([true, false, false]);
  });
  it('is what fitTo reads, and what explain says the room is short of', () => {
    const { ratio: scene, plan, result } = run(trend, 400), marks = plan.layers.map((l) => l.mark);
    expect(fitTo(scene, { view: { inline: 400 } }, FIT_RULES, { marks }).parts).toContain('x-axis');
    expect(fitTo(scene, { view: { inline: 400 }, em: 20 }, FIT_RULES, { marks }).parts).not.toContain('x-axis');
    const because = explain(trend, result, catalog, { inline: 400, em: 20 }).entries.find((b) => b.rule === 'axes')!;
    expect(because.why).toContain('needs 420 px wide');
    expect(because.lever).toBe('give the view 420 px wide');
  });
});

describe('fitTo: a view at a room, read off its rules', () => {
  // A scene of four parts, with the number and a second form of the legend there to be shown, and rules of its own.
  const scene = { layout: 'toy', parts: ['plot', 'axis', 'legend'], nodes: ['number', 'plot', 'axis', 'legend', 'legend-top'].map((part) => ({ part })) };
  const R = (id: string, needs: FitRule['needs'], more: Partial<FitRule> = {}): FitRule => ({ id, layout: 'toy', container: 'view', needs, hide: [], ...more });
  // An em of one px, so that a toy rule's need reads as the px its room is given in.
  const at = (inline: number, rules: FitRule[], view = {}, plot?: { inline: number; block: number } | null) => fitTo(scene, { view: { inline }, ...(plot !== undefined && { plot }), em: 1 }, rules, view);

  it('every rule short of its need holds, each on its own: it hides, shows in its place and sets', () => {
    const rules = [R('axis', { inline: 300 }, { hide: ['axis', 'grid'], set: { arrange: 'side' } }), R('legend', { inline: 200 }, { hide: ['legend'], show: ['legend-top'] })];
    expect(at(300, rules)).toEqual({ parts: ['plot', 'axis', 'legend'], hidden: [], set: {}, held: [] });
    expect(at(299, rules)).toMatchObject({ parts: ['plot', 'legend'], hidden: ['axis', 'grid'], set: { arrange: 'side' } });
    expect(at(199, rules)).toMatchObject({ parts: ['plot', 'legend-top'], hidden: ['axis', 'grid', 'legend'] });
    expect(at(199, rules).held.map((h) => [h.rule.id, h.hid, h.showed])).toEqual([['axis', ['axis'], []], ['legend', ['legend'], ['legend-top']]]);
  });
  it('the number leads where a rule shows it, and a part the scene has nothing for is not shown', () => {
    const rules = [R('marks', { inline: 100 }, { hide: ['plot', 'axis', 'legend'], show: ['number', 'note'] })];
    expect(at(99, rules).parts).toEqual(['number']);
    expect(at(99, [R('side', { inline: 100 }, { show: ['number'] })]).parts).toEqual(['number', 'plot', 'axis', 'legend']);
  });
  it('where two rules say otherwise of one part, the later one wins, as in a stylesheet', () => {
    const swap = R('legend', { inline: 200 }, { hide: ['legend'], show: ['legend-top'] }), take = R('top', { inline: 150 }, { hide: ['legend', 'legend-top'] });
    expect(at(149, [swap, take]).parts).toEqual(['plot', 'axis']);
    expect(at(149, [take, swap]).parts).toEqual(['plot', 'axis', 'legend-top']);
    expect(at(149, [R('a', { inline: 200 }, { set: { key: 'short' } }), R('b', { inline: 150 }, { set: { key: 'gone' } })]).set).toEqual({ key: 'gone' });
  });
  it('a rule for a mark is asked of a view that holds it, and one for a kind of view of that kind', () => {
    const forLine = R('ends', { inline: 300 }, { hide: ['legend'], mark: 'line' }), forTrack = R('track', { inline: 300 }, { hide: ['plot'], has: 'track' }), forLegend = R('key', { inline: 300 }, { hide: ['axis'], has: 'legend' });
    expect([at(200, [forLine], { marks: ['bar'] }).parts, at(200, [forLine], { marks: ['bar', 'line'] }).parts]).toEqual([['plot', 'axis', 'legend'], ['plot', 'axis']]);
    expect(at(200, [forTrack, forLegend]).parts).toEqual(['plot', 'legend']);
    expect(fitTo({ ...scene, track: 'beside' }, { view: { inline: 200 }, em: 1 }, [forTrack]).parts).toEqual(['axis', 'legend']);
    expect([hasOf(scene), hasOf({ ...scene, track: 'beside' })]).toEqual([['plot', 'axis', 'legend'], ['plot', 'axis', 'legend', 'track']]);
  });
  it('a rule on the plot is asked of a plot that was measured, holds where there is none, and is passed over where nobody said', () => {
    const inside = R('inside', { inline: 120 }, { container: 'plot', hide: ['legend'] });
    expect(at(700, [inside]).parts).toContain('legend');
    expect(at(700, [inside], {}, { inline: 119, block: 80 }).parts).not.toContain('legend');
    expect(at(700, [inside], {}, { inline: 120, block: 80 }).parts).toContain('legend');
    expect(at(700, [inside], {}, null).parts).not.toContain('legend');
    // A plot an earlier rule took has nothing left in it.
    expect(at(99, [R('marks', { inline: 100 }, { hide: ['plot'] }), inside]).parts).toEqual(['axis']);
  });
  it('a fallback takes the whole view: the first that the query can fill', () => {
    const list = R('list', { inline: 300 }, { fallback: 'bar-list' }), bar = R('bar', { inline: 300 }, { fallback: 'share-bar' });
    expect(at(299, [list, bar], { fills: () => true })).toMatchObject({ parts: [], fallback: list });
    expect(at(299, [list, bar], { fills: (use: string) => use === 'share-bar' }).fallback).toBe(bar);
    expect(at(300, [list, bar], { fills: () => true }).fallback).toBeUndefined();
    expect(at(299, [list, bar], { fills: () => true }).becomes).toBe('bar-list');
  });
  it('a rule of no layout is its mark\'s in whatever layout draws it, and names the preset for each', () => {
    const glyphs = R('glyphs', { inline: 300 }, { layout: undefined, mark: 'unit', fallback: { toy: ['share-bar', 'gauge'], other: 'bar' } }), holds = { marks: ['unit'], fills: () => true };
    expect(at(299, [glyphs], holds)).toMatchObject({ parts: [], fallback: glyphs, becomes: 'share-bar' });
    expect(at(299, [glyphs], { ...holds, fills: (use: string) => use !== 'share-bar' }).becomes).toBe('gauge');
    expect(fitTo({ ...scene, layout: 'other' }, { view: { inline: 299 }, em: 1 }, [glyphs], holds).becomes).toBe('bar');
    // Not of a view that does not hold the mark, nor in a layout it names no preset for, nor where the query fills none of them.
    expect(at(299, [glyphs], { marks: ['bar'], fills: () => true }).fallback).toBeUndefined();
    expect(fitTo({ ...scene, layout: 'matrix' }, { view: { inline: 299 }, em: 1 }, [glyphs], holds).fallback).toBeUndefined();
    expect(at(299, [glyphs], { ...holds, fills: () => false }).fallback).toBeUndefined();
    // What it gave up is said by the layout it was drawn in, and one that hides is asked the same way.
    expect([gaveWay(glyphs, 'toy'), fallbackOf(glyphs, 'toy'), fallbackOf(glyphs, 'matrix')]).toEqual(['toy (unit)', 'share-bar', undefined]);
    expect(at(299, [R('key', { inline: 300 }, { layout: undefined, mark: 'unit', hide: ['legend'] })], holds).parts).toEqual(['plot', 'axis']);
  });
});

describe('the rule set', () => {
  it('has one rule per id in a layout', () => {
    const ids = FIT_RULES.map((r) => r.layout + '/' + r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('asks a bare plot beside the number for the height the container draws it at', () => {
    expect(rule('cartesian', 'marks').needs.block).toBe(CONTAINER_RULES.bare.height);
  });
  it('has one ladder for a legend, in a list, a band and a circle: the least of its marks is what differs', () => {
    const ladder = (layout: string) => ['legend', 'legend-top'].map((id) => { const { layout: _, needs, ...what } = rule(layout, id); return [what, needs.inline]; });
    expect(ladder('band')).toEqual(ladder('rows'));
    expect(ladder('radial')).toEqual(ladder('rows'));
    // The one line goes where the least of the marks has no room over it: two rows, a bar, the least circle.
    expect(['rows', 'band', 'radial'].map((l) => +rule(l, 'legend-top').needs.block!.toFixed(4))).toEqual([6.3, 3.6, 6.6]);
    // A band's bar goes at that same height, so a band is never drawn in one paint.
    expect(rule('band', 'marks').needs.block).toBe(rule('band', 'legend-top').needs.block);
    expect(shown(run(specs.mix!, 346, 40)).parts).toEqual(['number']);
  });
  it('is the container\'s to replace', () => {
    const swap = (id: string, needs: FitRule['needs']) => ({ ...CONTAINER_RULES, fit: FIT_RULES.map((r) => (r.id === id ? { ...r, needs } : r)) });
    const at = (rules = CONTAINER_RULES, w = 250, h: number | null = null, sc: (typeof scenarios)[number] = 'typical') => shown(run(trend, w, h, sc, { rules }));
    expect(at().parts).toEqual(['number', 'plot']);
    expect(at({ ...CONTAINER_RULES, fit: FIT_RULES.map((r) => (r.layout === 'cartesian' && r.id === 'axes' ? { ...r, needs: { inline: 15 } } : r)) }).parts).toEqual(['number', 'y-axis', 'plot', 'x-axis']);
    // A part with no rule needs no room, so it is never given up.
    expect(at({ ...CONTAINER_RULES, fit: [] }, 20, 10)).toEqual({ parts: ['number', 'y-axis', 'plot', 'x-axis'], set: {}, hidden: [], rules: [] });
    // A context that moves a rule moves what it takes: the middle date, and the room a notice has.
    expect([at(CONTAINER_RULES, 346).hidden, at(swap('mid-tick', { inline: 22.5 }), 346).hidden]).toEqual([['x-tick.mid'], []]);
    // Under a notice's room the view is its number, and a box of 30 px has not that either: it is the sentence.
    expect([at(CONTAINER_RULES, 346, 30, 'empty').parts, at(swap('notice', { inline: 11.25, block: 1.5 }), 346, 30, 'empty').parts]).toEqual([['prose'], ['notice']]);
  });
});

/* The number's forms were the measured pass's to decide. They are rules now (reference, Decided 79): a need that is the
 * size of the number's own text, which a surface that set the type says with the room, and core reckons where none does. */
describe('the number\'s own rules: a need that is the size of its text', () => {
  // About what a browser reads off "10,482" and "10.5k" in type, with a change and a note: what test/dom-measure.test.ts holds the element to.
  const sizes: NumberSizes = { forms: [{ fit: '', inline: 130, block: 52 }, { fit: 'short', inline: 105, block: 52 }, { fit: 'small short', inline: 74, block: 42 }], delta: 190, note: { inline: 100, block: 16 } };
  const alone = { layout: 'none', parts: ['number'], nodes: [] };
  const at = (inline: number, block: number | null = null, rules = FIT_RULES) => fitTo(alone, { view: { inline, block }, number: sizes }, rules);
  const held = (inline: number, block: number | null = null) => at(inline, block).held.map((h) => h.rule.id);

  it('each holds from one em under the size it asks for, and not at that size', () => {
    // Across: the change in full, the value whole, its short form in the number's face, the note, and the least the number is set at.
    for (const [id, inline] of [['delta', 190], ['value', 130], ['short', 105], ['note', 100], ['number', 74]] as const) {
      expect(held(inline), id + ' at its need').not.toContain(id);
      expect(held(inline - EM), id + ' an em under').toContain(id);
    }
    // And tall, in a box: the note needs its line under the number, and the number its own height without it.
    for (const [id, block] of [['note', 68], ['number', 52]] as const) {
      expect(held(346, block), id + ' at its need').not.toContain(id);
      expect(held(346, block - EM), id + ' an em under').toContain(id);
    }
    expect(held(346)).toEqual([]);
  });
  it('they are the ladder: a shorter value, a smaller one, a shorter change, no note, and then the sentence', () => {
    expect(at(346)).toMatchObject({ parts: ['number'], set: {}, hidden: [] });
    expect(at(170)).toMatchObject({ parts: ['number'], set: { delta: 'short' }, hidden: [] });
    expect(at(120)).toMatchObject({ parts: ['number'], set: { number: 'short', delta: 'short' }, hidden: [] });
    expect(at(104)).toMatchObject({ parts: ['number'], set: { number: 'small', delta: 'short' }, hidden: [] });
    expect(at(80)).toMatchObject({ parts: ['number'], set: { number: 'small', delta: 'short' }, hidden: ['number.note'] });
    expect(at(73)).toMatchObject({ parts: ['prose'], hidden: ['number.note', 'number'] });
    expect(at(73).held.at(-1)).toMatchObject({ rule: { id: 'number' }, hid: ['number'], showed: ['prose'] });
  });
  it('a height is asked of the number as the rules before have set it', () => {
    // In its smaller face the number is 42 tall, so its note has room in 58 and it stands in 42. Whole, it is 52.
    expect([at(104, 58).hidden, at(120, 58).hidden]).toEqual([[], ['number.note']]);
    expect([at(104, 42).parts, at(120, 42).parts, at(346, 51).parts]).toEqual([['number'], ['prose'], ['prose']]);
  });
  it('a rule that holds says what it needed, in em, as any rule does', () => {
    const [value, , , note] = at(80).held.map((h) => h.rule);
    expect(value).toMatchObject({ id: 'value', of: 'value', needs: { inline: 130 / EM } });
    expect(note).toMatchObject({ id: 'note', needs: { inline: 100 / EM, block: (42 + 16) / EM } });
    expect(numberNeed('number', sizes, { number: 'small' })).toEqual({ inline: 74, block: 42 });
    // On a screen of dots the number is cut to its room before it is given up: the least screen is eleven cells.
    expect(numberNeed('number', { ...sizes, screen: 4 }).inline).toBe(44);
    // A shorter form is never asked for more room than a fuller one, and a number with no change or note has no rule for one.
    expect(numberNeed('short', { ...sizes, forms: [sizes.forms[0]!, { fit: 'short', inline: 140, block: 52 }] }).inline).toBe(130);
    expect([numberNeed('delta', { ...sizes, delta: null }), numberNeed('note', { ...sizes, note: null })]).toEqual([{ inline: undefined }, {}]);
  });
  it('are the container\'s to replace, as every rule is: with none of them the number gives way to nothing', () => {
    expect(at(20, 20, FIT_RULES.filter((r) => !r.of))).toMatchObject({ parts: ['number'], set: {}, held: [] });
    expect(FIT_RULES.filter((r) => r.of).map((r) => [r.id, r.layout, r.of])).toEqual([['beside', 'cartesian', 'beside'], ['under', 'cartesian', 'under'], ['value', 'none', 'value'], ['short', 'none', 'short'], ['delta', 'none', 'delta'], ['note', 'none', 'note'], ['number', 'none', 'number']]);
  });
  it('are asked of any layout, where the number shows alone or over its marks: beside them its layout sets it', () => {
    const ids = (w: number, h: number | null = null, spec = trend) => run(spec, w, h).fit.held.map((x) => x.rule.id).filter((id) => FIT_RULES.some((r) => r.of && r.id === id));
    // A trend at 260 is its number beside a bare plot, and at 120 its number alone. With its axes it shows no number.
    expect([run(trend, 260).fit.parts, ids(260), ids(700)]).toEqual([['number', 'plot'], [], []]);
    expect([run(trend, 120).fit.parts, ids(120), ids(100)]).toEqual([['number'], ['delta'], ['value', 'short', 'delta', 'note']]);
    // Over a list, the number that has no room takes the list with it.
    expect([run(specs.live!, 346, 100).fit.parts, run(specs.live!, 346, 30).fit.parts]).toEqual([['number', 'rows'], ['prose']]);
  });
  it('core reckons the sizes from the scene\'s text where no surface says them: the value in cells of its own face, the words by their characters', () => {
    const nodes = [{ part: 'number', key: 'value', text: '10,482', short: '10.5k' }, { part: 'number', key: 'delta', text: '↑ 12% on previous period', short: '↑ 12%' }, { part: 'number', key: 'sub', text: 'Sum of daily counts' }];
    // A cell is 0.3 em on a whole px, 4 at the default type. Five slots of six and a comma of four, less the last column, and a cell on each side: 35.
    const said = numberSizes(nodes)!;
    expect(said.forms).toEqual([{ fit: '', inline: 140, block: 60 }, { fit: 'short', inline: 116, block: 60 }, { fit: 'small short', inline: 116, block: 60 }]);
    expect([said.screen, said.note!.block, Math.round(said.delta!), Math.round(said.note!.inline)]).toEqual([4, 16, 166, 110]);
    // In larger type the cells are larger, on a whole px still.
    expect([numberSizes(nodes, 20)!.forms[0], numberSizes(nodes, 15)!.screen]).toEqual([{ fit: '', inline: 210, block: 90 }, 5]);
    // A value alone is its seven rows and a cell over and under. One with a note keeps the row that parts them. A pulse before it is counted on both sides, as the ruler counts it.
    expect(numberSizes([nodes[0]!])!.forms[0]!.block).toBe(36);
    expect(numberSizes([{ part: 'number', key: 'pulse' }, { part: 'number', key: 'value', text: '7' }, nodes[2]!])!.forms[0]).toEqual({ fit: '', inline: 7 * 4 + 2 * PULSE_ROOM * EM, block: 40 });
    expect(numberSizes([{ part: 'plot' }])).toBeNull();
    // What a surface read is asked in its place.
    const scene = { layout: 'none', parts: ['number'], nodes };
    expect([fitTo(scene, { view: { inline: 135 } }, FIT_RULES).set.number, fitTo(scene, { view: { inline: 135 }, number: sizes }, FIT_RULES).set.number]).toEqual(['short', undefined]);
  });
});

/* A bare plot beside the number keeps half the view (reference, Decided 92). The number there is as wide as its text,
 * so the room the two need is the content's own, and a rule all the same. */
describe('a bare plot beside the number', () => {
  const beside = rule('cartesian', 'beside'), under = rule('cartesian', 'under');
  // The trend's number is 116 px beside its plot, at the default type: five slots and a point, in cells of 4 px. The gap is 0.9 em, 12 px.
  const number = (w: number, h: number | null = null) => numberSizes(run(trend, w, h).ratio.nodes)!, GAP = 0.9 * EM;
  const how = (w: number, h: number | null = null, spec = trend) => { const { fit } = run(spec, w, h); return [fit.parts.join(' '), fit.set.arrange]; };

  it('keeps half the view: where it would have less, it stands under the number', () => {
    expect([beside.share, beside.set, beside.hide]).toEqual([0.5, { arrange: 'over' }, []]);
    const n = number(250).forms.at(-1)!.inline, need = 2 * (n + GAP);
    expect([n, Math.round(need)]).toEqual([116, 256]);
    expect(arrangedNeed(beside, number(250)).inline).toBeCloseTo(need);
    expect([how(256), how(255), how(170)]).toEqual([['number plot', 'side'], ['number plot', 'over'], ['number plot', 'over']]);
    // At every width a sample is beside its plot, the plot has half the view or more.
    for (const [name, spec] of Object.entries(specs)) for (const w of widths) for (const h of heights) {
      const { fit, ratio } = run(spec, w, h);
      if (fit.set.arrange !== 'side' || !fit.parts.includes('plot')) continue;
      const taken = numberSizes(ratio.nodes)!.forms.at(-1)!.inline + GAP;
      expect(w - taken, name + ' at ' + w + ' by ' + h).toBeGreaterThanOrEqual(w / 2 - 0.5);
    }
  });
  it('is asked only where a rule has set the number beside the plot, and the number takes its own forms once it is over it', () => {
    const ids = (w: number, h: number | null = null) => run(trend, w, h).fit.held.map((x) => x.rule.id);
    expect(ids(700)).toEqual([]);
    expect(ids(260)).not.toContain('beside');
    // Under the plot's own least, the marks go by the rule that always took them, and this one is not asked.
    expect([ids(250), ids(170).slice(-2), ids(120).includes('beside')]).toEqual([[...ids(260), 'beside'], ['beside', 'delta'], false]);
    // The rule is held as it was asked: its need said in em, as every need is.
    expect(run(trend, 250).fit.held.find((x) => x.rule.id === 'beside')!.rule.needs.inline! * EM).toBeCloseTo(256);
  });
  it('in a box too short for the two, one over the other, the view is its number alone', () => {
    // The number with its change is 60 px tall, the gap under it 1.2 em and the least bare plot 3.45 em: 122 px.
    expect(Math.round(arrangedNeed(under, number(250, 130)).block!)).toBe(122);
    expect([how(250, 130), how(250, 122), how(250, 121), how(250, 100)]).toEqual([['number plot', 'over'], ['number plot', 'over'], ['number', 'over'], ['number', 'over']]);
    // The note under the number is 16 px more, and goes before the plot does.
    const note = (h: number) => !run(trend, 250, h).fit.hidden.includes('number.note');
    expect([note(138), note(137), how(250, 137)]).toEqual([true, false, ['number plot', 'over']]);
    // Alone, the number has its note wherever a number alone has: the plot's room is no longer asked of it.
    expect([note(121), note(100), note(75)]).toEqual([true, true, false]);
    // A box that short and wide enough keeps the plot beside the number, as it did.
    expect(how(500, 100)).toEqual(['number plot', 'side']);
  });
  it('is the container\'s to say: another share, or the plot given up where it would have been set under', () => {
    const swap = (r: Partial<FitRule>) => ({ ...CONTAINER_RULES, fit: FIT_RULES.map((f) => (f.id === 'beside' ? { ...f, ...r } : f)) });
    const at = (w: number, r: Partial<FitRule>) => { const { fit } = run(trend, w, null, 'typical', { rules: swap(r) }); return [fit.parts.join(' '), fit.set.arrange]; };
    expect([at(250, { share: 0.4 }), at(170, { share: 0.4 }), at(170, { share: 0 })]).toEqual([['number plot', 'side'], ['number plot', 'over'], ['number plot', 'side']]);
    expect(at(250, { hide: under.hide, show: ['number'], set: {} })).toEqual(['number', 'side']);
    expect(run(trend, 170, null, 'typical', { rules: { ...CONTAINER_RULES, fit: FIT_RULES.filter((f) => !arranged(f)) } }).fit.set.arrange).toBe('side');
  });
  it('is said by explain, with the room it wanted', () => {
    const said = explain(trend, run(trend, 250).result, catalog, { inline: 250 }).entries.find((b) => b.rule === 'beside')!;
    expect(said).toMatchObject({ part: 'number', what: 'set over its marks', lever: 'give the view 256 px wide' });
    expect(said.why).toContain('less than 50%');
  });
});

/* A list in a box shows whole rows, which was its stylesheet's alone to say. It is a rule now, of the room the rows have. */
describe('whole rows', () => {
  const rule = FIT_RULES.find((r) => r.id === 'whole-rows')!;
  const list = (parts = ['rows'], rows = 9) => ({ layout: 'rows', parts, rows: Array<string>(rows).fill('r'), nodes: parts.map((part) => ({ part })) });
  // An em of 10 px: a row is 21 and the gap 3, so three rows are 69.
  const at = (block: number | null, scene = list(), rows?: number) => fitTo(scene, { view: { inline: 346, block }, ...(rows != null && { rows: { inline: 346, block: rows } }), em: 10 }, FIT_RULES);

  it('the first needs a row of the room the rows have, and each one after it a gap and a row more: the sizes a list is built to', () => {
    expect([rule.container, rule.needs.block, rule.each]).toEqual(['rows', CONTAINER_RULES.rows.rowHeight, CONTAINER_RULES.rows.rowHeight + CONTAINER_RULES.rows.gap]);
    for (const n of [1, 2, 3, 8]) {
      const need = 21 + (n - 1) * 24;
      expect(at(need).rows, n + ' rows at their need').toBe(n);
      if (n > 1) expect(at(need - 10).rows, n + ' rows an em under').toBe(n - 1);
    }
    // Half a px under is read as the need, as it is for every rule.
    expect([at(68.6).rows, at(68.4).rows]).toEqual([3, 2]);
  });
  it('holds where the room has not every row, and says how many stay', () => {
    expect(at(69)).toMatchObject({ parts: ['rows'], rows: 3 });
    expect(at(69).held.at(-1)).toMatchObject({ rule: { id: 'whole-rows' }, hid: [], showed: [] });
    expect([at(213).rows, at(213).held.map((h) => h.rule.id)]).toEqual([9, []]);
    // A view of natural height shows every row, and one too short for a row is its number, by the rule that takes the marks.
    const numbered = { ...list(), nodes: [{ part: 'rows' }, { part: 'number' }] };
    expect([at(null).rows, at(11, numbered).parts, at(11, numbered).rows]).toEqual([undefined, ['number'], undefined]);
  });
  it('is asked of the view\'s height less what stands with the rows, where that can be said, and of the room a surface gives', () => {
    // The headers take 1.5 em and the legend's one line 1.8.
    expect([at(84, list(['columns', 'rows'])).rows, at(83, list(['columns', 'rows'])).rows]).toEqual([3, 2]);
    expect(at(87, list(['rows', 'legend-top'])).rows).toBe(3);
    // A legend that wraps is as tall as its content: the rows' room is then the surface's to say.
    expect([at(300, list(['rows', 'legend'])).rows, at(300, list(['rows', 'legend']), 69).rows, at(300, list(), 45).rows]).toEqual([undefined, 3, 2]);
  });
  it('counts the number over a list as it is set, with the gap under it', () => {
    // A live count over its pages in a box of 100 px: 56 for the number in dots, 16 under it, and a row of 28.
    const live = specs.live!;
    expect([run(live, 346, 100).fit.rows, run(live, 346, 132).fit.rows, run(live, 346).fit.rows]).toEqual([1, 2, undefined]);
  });
});

/* What a limit left out is a note under a list's rows (core's `others` rule). It is of the rows past the limit and of
 * none a box cut, so under a list that is cut it would say too little: it goes before a row does. */
describe('what a limit left out, under a list\'s rows', () => {
  const rule = FIT_RULES.find((r) => r.id === 'others')!, { rowHeight, gap } = CONTAINER_RULES.rows;
  // An em of 10 px: a row is 21, the gap 3 and the note 15, so three rows are 69 and the note under them ends at 84.
  const list = (parts = ['rows', 'note'], rows = 3) => ({ layout: 'rows', parts, rows: Array<string>(rows).fill('r'), nodes: parts.map((part) => ({ part })) });
  const at = (block: number | null, scene = list(), rows?: number) => { const f = fitTo(scene, { view: { inline: 346, block }, ...(rows != null && { rows: { inline: 346, block: rows } }), em: 10 }, FIT_RULES); return [f.parts.join(' '), f.rows, f.held.filter((h) => h.hid.length || h.rule.id === 'whole-rows').map((h) => h.rule.id).join(' ')]; };

  it('needs the room of every row and of its own line, at the sizes a list is built to', () => {
    expect([rule.layout, rule.has, rule.container, rule.hide]).toEqual(['rows', 'note', 'rows', ['note']]);
    expect([rule.needs.block, rule.each]).toEqual([rowHeight + NOTE_BLOCK, rowHeight + gap]);
    for (const n of [1, 2, 3, 8]) {
      const need = 21 + (n - 1) * 24 + 15;
      expect(at(need, list(undefined, n)), n + ' rows and the note at their need').toEqual(['rows note', n, '']);
      expect(at(need - 1, list(undefined, n)), n + ' rows and the note a px under').toEqual(['rows', n, 'others']);
    }
    // Half a px under is read as the need, as it is for every rule.
    expect([at(83.6)[0], at(83.4)[0]]).toEqual(['rows note', 'rows']);
  });
  it('goes before any row does, and never stands under a list a box has cut', () => {
    expect([at(84), at(83), at(69), at(68), at(45)]).toEqual([['rows note', 3, ''], ['rows', 3, 'others'], ['rows', 3, 'others'], ['rows', 2, 'others whole-rows'], ['rows', 2, 'others whole-rows']]);
    // At its natural height a view has the room of all it holds, and one too short for a row is its number.
    expect(at(null)).toEqual(['rows note', undefined, '']);
    const numbered = { ...list(), nodes: [{ part: 'rows' }, { part: 'note' }, { part: 'number' }] };
    expect(at(11, numbered)).toEqual(['number', undefined, 'marks']);
  });
  it('is asked of the room the rows have: under the headers, and over a legend, which a surface has read', () => {
    expect([at(99, list(['columns', 'rows', 'note'])), at(98, list(['columns', 'rows', 'note']))]).toEqual([['columns rows note', 3, ''], ['columns rows', 3, 'others']]);
    // With no word of that room nothing is asked, of the note or of the rows.
    const divided = list(['rows', 'note', 'legend']);
    expect([at(300, divided), at(300, divided, 84), at(300, divided, 83)]).toEqual([['rows note legend', undefined, ''], ['rows note legend', 3, ''], ['rows legend', 3, 'others']]);
  });
  it('is no rule of a list with no note, nor of a map\'s note, which has rules of its own', () => {
    expect(at(68, list(['rows']))).toEqual(['rows', 2, 'whole-rows']);
    expect(FIT_RULES.filter((r) => r.hide.includes('note')).map((r) => [r.layout, r.id])).toEqual([['rows', 'marks'], ['rows', 'track'], ['rows', 'others']]);
  });
  it('is the sample\'s to show: five pages and the rest, at the room of the seven lines and a px under it', () => {
    // On a page of 16 px type an em is 13 and a third: 20 px of headers, five rows of 28 with 4 between, and 20 for the note.
    const { spec } = moreSamples.others!, parts = (h: number) => { const { fit } = run(spec, 346, h); return [fit.parts.join(' '), fit.rows]; };
    expect([parts(196), parts(195), parts(176), parts(175)]).toEqual([['columns rows note', 5], ['columns rows', 5], ['columns rows', 5], ['columns rows', 4]]);
  });
});

describe('what the rules promise, of every sample at every room', () => {
  const all = { ...specs, ...Object.fromEntries(Object.entries(moreSamples).map(([k, s]) => [k, s.spec])) };
  const DATA = ['plot', 'rows', 'band', 'radial', 'notice'];
  /** Every sample, in every data state, at every room of the sweep: what `run` gives there, and the parts its scene shows with all its room. */
  const sweep = (each: (r: ReturnType<typeof run>, at: string, full: string[]) => void) => {
    for (const [name, spec] of Object.entries(all)) for (const sc of scenarios) for (const h of heights) for (const w of widths) { const r = run(spec, w, h, sc); each(r, [name, sc, w, h].join(' '), r.ratio.parts); }
  };
  it('covers the six samples and the rest', () => expect(Object.keys(all).length).toBeGreaterThan(Object.keys(samples).length + 40));

  it('a view always shows something, and only parts its scene has', { timeout: 60000 }, () => {
    const wrong: string[] = [];
    sweep((r, at) => { if (!r.fit.parts.length || strays(r.fit, r.ratio).length) wrong.push(at + ': ' + r.fit.parts.join(' ')); });
    expect(wrong).toEqual([]);
  });
  // A reader with no browser has no nesting to go by, so a rule that takes the marks names all that stands with them.
  // And where the number itself has no room, its own rule has the sentence stand for the whole view.
  it('where a rule takes its marks, a view is its number alone, or its sentence where the number has no room', { timeout: 60000 }, () => {
    const wrong: string[] = [];
    sweep((r, at, full) => { const marks = full.find((p) => DATA.includes(p)); if (marks && !r.fit.parts.includes(marks) && !['number', 'prose'].includes(r.fit.parts.join())) wrong.push(at + ': ' + r.fit.parts.join(' ')); });
    expect(wrong).toEqual([]);
  });
  it('the sentence stands alone, and only where the number\'s own rule put it', { timeout: 60000 }, () => {
    const wrong: string[] = [];
    sweep((r, at) => { if (r.fit.parts.includes('prose') && (r.fit.parts.length > 1 || r.fit.held.at(-1)?.rule.id !== 'number')) wrong.push(at + ': ' + r.fit.parts.join(' ')); });
    expect(wrong).toEqual([]);
  });
  // The reader's account of test/guides.test.ts: a key leaves no sooner than the marks it keys, at any room, in any sample.
  it('no key goes while its marks stay, unless a shorter form stands in or the marks give up what it was the key to', { timeout: 60000 }, () => {
    const wrong: string[] = [];
    sweep((r, at, full) => {
      const { parts, set, hidden } = r.fit, gone = (key: string) => full.includes(key) && !parts.includes(key), marks = full.find((p) => DATA.includes(p));
      if (!marks || !parts.includes(marks)) return;
      const left = [
        gone('legend') && !parts.includes('labels') && !parts.includes('legend-top') && set.split !== 'plain' && 'legend',
        gone('size') && set.dots !== 'one' && 'size', gone('y-axis-2') && !hidden.includes('axis:2') && 'y-axis-2',
        gone('ramp') && set.split !== 'plain' && 'ramp',                   // a plot's bars and dots are then in one paint, as a legend's series are
        ...['unit-key', 'columns', 'rim'].map((key) => gone(key) && key),
      ].filter(Boolean);
      if (left.length) wrong.push(at + ': ' + left.join(' '));
    });
    expect(wrong).toEqual([]);
  });
});
