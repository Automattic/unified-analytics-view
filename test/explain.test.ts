import { describe, expect, it } from 'vitest';
import { explain, type Explanation, type ExplainRoom, type Spec } from '@unified-analytics/core';
import { catalog, moreSamples, runQuery, samples, type Scenario } from '@unified-analytics/fixtures';

const all: Record<string, { spec: Spec }> = { ...samples, ...moreSamples };
/** An explanation as lines, one an entry: part | what | from | why | lever. Golden, so a change in what a view says of itself is read in the diff. */
const lines = (e: Explanation) => [e.layout, ...e.entries.map((b) => [b.part ?? '-', b.what, b.from, b.why, b.lever ?? ''].join(' | '))];
const of = (name: string, room?: ExplainRoom, scenario?: Scenario, spec = all[name]!.spec) => explain(spec, runQuery(spec.query, scenario), catalog, room);

describe('explain', () => {
  it('says every part a view shows, and the place in the spec it comes from', () => {
    for (const [name, s] of Object.entries(all)) {
      const e = of(name), shown = e.entries.filter((b) => b.what === 'shown');
      expect(e.entries[0]!.what, name).toMatch(/^the layout is |^the view is its number/);
      for (const b of shown) expect(b.from, name + ' ' + b.part).toMatch(/^layers\[\d+\]|^use "|^query\.|^result|^the layout/);
      // A spec written as layers is named by its own paths, a preset through its name.
      if (s.spec.layers) expect(shown.every((b) => !b.from.startsWith('use ')), name).toBe(true);
    }
  });
  it('says which rule hides a part at a room, what it needs and what it has, and the room that would change it', () => {
    expect(lines(of('trend', { inline: 250 }))).toMatchSnapshot();
    expect(lines(of('mix', { inline: 120 }))).toMatchSnapshot();
    expect(lines(of('donut', { inline: 120, block: 100 }))).toMatchSnapshot();
    expect(lines(of('pages', { inline: 80 }))).toMatchSnapshot();
    expect(lines(of('dual', { inline: 480, block: 100 }))).toMatchSnapshot();
  });
  it('says a key\'s shorter form, and what went with a key that could not stay', () => {
    const what = (name: string, room: ExplainRoom, part: string) => of(name, room).entries.find((b) => b.part === part && b.rule)?.what;
    expect(what('heatmap', { inline: 220, block: 130 }, 'ramp')).toBe('shown as a thin strip');
    expect(what('bubble', { inline: 300, block: 150 }, 'size')).toBe('shown as its largest step');
    expect(what('rose', { inline: 200, block: 110 }, 'rim')).toBe('thinned to about four');
    expect(what('series', { inline: 250 }, 'labels')).toBe('hidden, and the marks it keyed drawn in one colour');
    expect(what('donut', { inline: 170, block: 80 }, 'legend')).toBe('hidden, and the marks it keyed drawn in one colour');
    // Bars have no line end to label, so no rule acts on their legend while the axes are there.
    expect(what('grouped', { inline: 300 }, 'legend')).toBeUndefined();
  });
  it('says why a comparison is not drawn, and what to add', () => {
    const spec = all.trend!.spec, asked = of('trend', undefined, 'no-prior');
    if (spec.query.compare === 'previous') expect(asked.entries.find((b) => b.what === 'not drawn')?.why).toBe('the result has no previous period to compare with');
    const { compare: _, ...query } = spec.query, unasked = of('trend', undefined, undefined, { ...spec, query });
    const missing = unasked.entries.find((b) => b.what === 'not drawn');
    if (missing) expect(missing.lever).toBe('add "compare": "previous" to the query');
  });
  // What the measured pass used to say of the number, the element alone could say. Its forms are rules now, and are said as rules are.
  it('says the number\'s form by the rule that set it, what the rule needed and the room that would change it, and the sentence where the number has no room', () => {
    const number = (room: ExplainRoom) => of('trend', room).entries.filter((b) => ['value', 'short', 'delta', 'note', 'number'].includes(b.rule ?? '')).map((b) => [b.part ?? '-', b.what, b.rule, b.lever].join(' | '));
    expect(number({ inline: 250 })).toEqual([]);                             // beside its plot, the number is its layout's to set
    expect(number({ inline: 120 })).toEqual(['number | its change set shorter | delta | give the view 192.8 px wide']);
    expect(number({ inline: 100, block: 70 })).toEqual([
      'number | its value set shorter | value | give the view 116 px wide', 'number | its value set smaller | short | give the view 116 px wide',
      'number | its change set shorter | delta | give the view 192.8 px wide', 'number | shown without its note | note | give the view 110.2 px wide and 76 px tall',
    ]);
    const prose = of('trend', { inline: 120, block: 40 });
    expect(prose.entries.find((b) => b.rule === 'number')).toMatchObject({ what: 'shown as its sentence', from: 'query.metrics[0]', rule: 'number', lever: 'give the view 60 px tall', why: 'rule "number" needs 44 px wide and 60 px tall of the view, and it has 120 × 40' });   // across, the least a screen of dots is cut to
    expect(prose.entries.filter((b) => b.what === 'shown' || b.what === 'shown in its place')).toEqual([]);
    // A surface that set the number's type says what it took, and that is what the rule is said to need.
    const read = { forms: [{ fit: '', inline: 150, block: 52 }], delta: null, note: null };
    expect(of('trend', { inline: 120, number: read }).entries.find((b) => b.rule === 'number')!.why).toBe('rule "number" needs 150 px wide and 52 px tall of the view, and it has 120 × natural height');
  });
  it('says how many of a list\'s rows show in a box, and that nobody asked where the rows\' room is their surface\'s to say', () => {
    const rows = (name: string, room: ExplainRoom) => of(name, room).entries.filter((b) => b.rule === 'whole-rows').map((b) => [b.part, b.what, b.why, b.lever ?? ''].join(' | '));
    expect(rows('pages', { inline: 346, block: 100 })).toEqual(['rows | 3 of 8 rows shown | rule "whole-rows" needs 28 px tall of the room the rows have for the first and 32 px for each one after, and it has what the view\'s 100 px leave it | give the rows 252 px tall']);
    expect(rows('pages', { inline: 346, block: 400, rows: { inline: 346, block: 61 } })[0]).toMatch(/^rows \| 2 of 8 rows shown \| .* and it has 61 px \|/);
    expect([rows('pages', { inline: 346 }), rows('pages', { inline: 346, block: 400 })]).toEqual([[], []]);
    // A list divided into series has a legend that wraps under its rows, as tall as its content.
    expect(rows('likert', { inline: 346, block: 300 })).toEqual(['rows | not asked | rule "whole-rows" needs the room the rows have, and a part stands with them here whose height is its content\'s: give that room as the room\'s "rows" to ask | ']);
    expect(rows('likert', { inline: 346, block: 100 })[0]).toMatch(/^rows \| 2 of \d+ rows shown/);
  });
  it('says what a limit left out where a list closes with it, and which rule took it in a box that has not every row and it', () => {
    const note = (room?: ExplainRoom) => of('others', room).entries.filter((b) => b.part === 'note' || b.rule === 'others').map((b) => [b.part, b.what, b.from, b.why, b.lever ?? ''].join(' | '));
    expect(note()).toEqual(['note | shown | result.other | what the limit left out, by the engine\'s own figure | ']);
    expect(note({ inline: 346, block: 196 })).toEqual(note());
    expect(note({ inline: 346, block: 180 })).toEqual(['note | hidden | result.other | rule "others" needs 48 px tall of the room the rows have for the first and 32 px for each one after, and it has what the view\'s 180 px leave it | give the rows 176 px tall']);
    // A box that cuts the rows has taken it already, and says both.
    expect(of('others', { inline: 346, block: 100 }).entries.filter((b) => b.rule).map((b) => [b.part, b.what, b.rule])).toEqual([['note', 'hidden', 'others'], ['rows', '2 of 5 rows shown', 'whole-rows']]);
    // Over a legend that wraps, nobody has said what room the rows have: neither rule was asked.
    const spec = all.likert!.spec, result = { ...runQuery(spec.query), other: { [spec.query.metrics[0]!]: 40 } };
    expect(explain(spec, result, catalog, { inline: 346, block: 300 }).entries.filter((b) => b.what === 'not asked').map((b) => [b.part, b.rule])).toEqual([['note', 'others'], ['rows', 'whole-rows']]);
  });
  it('says a view a rule hands to another preset is drawn as that preset', () => {
    const e = of('units', { inline: 200 });
    expect(e.entries.at(-1)!.what).toMatch(/^drawn as "/);
  });
});

describe('bar layers in one list, drawn over one another', () => {
  const layered = (first: string, second: string): Spec => ({ spec: 'view/0', query: { metrics: ['visitors', 'pageviews'], by: ['page'], range: '28d' },
    layers: [{ mark: 'bar', encode: { x: first, y: 'page' } }, { mark: 'bar', encode: { x: second, y: 'page' } }, { mark: 'text', encode: { y: 'page', text: 'page' } }] });
  const over = (spec: Spec) => explain(spec, runQuery(spec.query), catalog).entries.filter((b) => b.what === 'drawn over one another');
  it('says so, and in how many rows the later bar hides the earlier one wholly', () => {
    const spec = layered('visitors', 'pageviews'), rows = runQuery(spec.query).rows, hid = rows.filter((r) => (r.pageviews as number) >= (r.visitors as number)).length;
    const [b, ...more] = over(spec);
    expect(more).toEqual([]);
    expect(b).toMatchObject({ from: 'layers[0], layers[1]' });
    expect(b!.why).toBe('a list draws each bar layer from zero in its row\'s one track, in layer order and in one paint, so "pageviews" is painted over "visitors" and hides it wholly in ' + hid + ' of ' + rows.length + ' rows');
    expect(b!.lever).toMatch(/stack/);
  });
  it('says so where no row is hidden, since a longer later value would be', () => {
    const [b] = over(layered('pageviews', 'visitors'));
    expect(b!.why).toMatch(/"visitors" is painted over "pageviews"$/);
  });
  it('says nothing of a bar behind a measured one, or of bars that run from zero apart', () => {
    for (const name of ['bullet', 'tornado', 'pages', 'conversions']) expect(over(all[name]!.spec), name).toEqual([]);
  });
});

