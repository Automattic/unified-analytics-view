import { describe, expect, it } from 'vitest';
import { FIT_RULES, arcD, buildScene, expand, resolve, tldrProse, type ArcNode, type Result, type Spec, type TextNode } from '@unified-analytics/core';
import { compileFitRules } from '@unified-analytics/dom';
import { catalog, moreSamples as written, runQuery, scenarios } from '@unified-analytics/fixtures';
import { radial } from '../packages/dom/src/layouts/radial.ts';
import { err, round, run, shown, validView as view, strays } from './helpers.ts';
import { inUse, useExamples } from './examples.ts';

useExamples();   // the presets the library no longer ships, which these cases still write `use` with
const moreSamples = inUse(written);   // and the samples as they were written with them

// Step 2 of docs/archive/uncommon-coverage-plan.md: an `arc` that reads data on `angle` and `radius`, and a second ring by
// `detail`. Held to its own sweep, facts and golden scenes, as test/radial.test.ts holds the circle divided by colour.
const specs = Object.fromEntries(['rose', 'rings', 'sunburst'].map((k) => [k, moreSamples[k]!.spec])) as Record<string, Spec>;
const { rose, rings, sunburst } = specs;
const arcs = (spec: Spec, w = 346) => run(spec, w).ratio.nodes.filter((n): n is ArcNode => n.kind === 'arc');
const arc = (encode: Record<string, string | number>, by = ['channel'], more = {}): Spec => ({ spec: 'view/0', query: { metrics: ['visitors'], by }, layers: [{ mark: 'arc', encode, ...more }] });

describe('the sweep, with data on angle and radius', () => {
  const heights = [null, 300, 160, 100, 60, 40], widths = [54, 80, 120, 170, 229, 250, 290, 346, 500, 700];
  for (const [name, spec] of Object.entries(specs)) {
    it(name + ': unique keys, no NaN, arcs inside the circle, and at every room parts the scene has', () => {
      for (const sc of scenarios) for (const h of heights) for (const w of widths) {
        const at = [name, sc, w, h].join(' ');
        const { ratio, fit } = run(spec!, w, h, sc);
        const all = ratio.nodes.map((n) => n.key);
        expect(new Set(all).size, 'duplicate keys: ' + at).toBe(all.length);
        expect(JSON.stringify(ratio, (_, v) => (typeof v === 'number' && isNaN(v) ? 'NaN' : v)), 'NaN: ' + at).not.toMatch(/NaN/);
        expect(strays(fit, ratio), 'parts with nothing in them: ' + at).toEqual([]);
        for (const n of ratio.nodes) if (n.kind === 'arc') {
          expect(n.a0 >= 0 && n.a0 <= n.a1 && n.a1 <= 1 && n.r0 >= 0 && n.r0 < n.r1 && n.r1 <= 1, 'arc: ' + at + ' ' + n.key).toBe(true);
          expect(n.d, at).toBe(arcD(n));
        }
      }
    });
    it(name + ': resolves in every data state, and steps down to the number, as a donut does', () => {
      expect(view(spec), JSON.stringify(view.errors)).toBe(true);
      expect(view(expand(spec!)), JSON.stringify(view.errors)).toBe(true);
      for (const sc of scenarios) {
        expect(run(spec!, 346, null, sc).plan.layout, sc).toBe(sc === 'empty' ? 'notice' : 'radial');
        // Under the room its marks need a circle is its number, and so is a notice under its own.
        expect(run(spec!, 346, 60, sc).fit.parts, sc).toEqual(sc === 'empty' ? ['notice'] : ['number']);
        expect(run(spec!, 120, null, sc).fit.parts.join() === 'number', sc).toBe(sc === 'empty');
        expect(run(spec!, 700, null, sc).fit.held, sc).toEqual([]);
      }
    });
  }
});

describe('golden scenes', () => {
  const sizes: [number, number | null][] = [[346, null], [150, null], [346, 100]];
  for (const name of Object.keys(specs)) it(name + ', at each room', () => expect(sizes.map(([w, h]) => [w, h, shown(run(specs[name]!, w, h))])).toMatchSnapshot());
  for (const name of Object.keys(specs)) it('the ratio scene of ' + name, () => expect(run(specs[name]!, 346).ratio).toMatchSnapshot());
});

describe('a rose: a dimension on angle and a metric on radius', () => {
  it('the engine answers an hour and a weekday in their own order, and a limit keeps the first of them', () => {
    const hours = runQuery(rose!.query).rows.map((r) => r.hour);
    expect(hours.slice(0, 3).concat(hours.slice(-2))).toEqual(['12am', '1am', '2am', '10pm', '11pm']);
    expect(runQuery({ metrics: ['visitors'], by: ['weekday'], limit: 3 }).rows.map((r) => r.weekday)).toEqual(['Mon', 'Tue', 'Wed']);
  });
  it('an equal slice for each row, in the engine\'s order, reaching out by the square root of its value, from the centre and in one paint', () => {
    const { ratio, result } = run(rose!, 346), segs = arcs(rose!), top = Math.max(...result.rows.map((r) => r.visitors as number));
    expect(ratio).toMatchObject({ layout: 'radial', aspect: 1, parts: ['radial', 'rim'] });
    expect(ratio.rows).toEqual(result.rows.map((r) => r.hour));
    expect(ratio.series).toBeUndefined();
    expect(segs.map((n) => n.key)).toEqual(result.rows.map((r) => 'primary:arc:' + r.hour));
    expect(segs.map((n) => round(n.a0))).toEqual(result.rows.map((_, j) => round(j / 24)));
    expect(segs.map((n) => round(n.a1 - n.a0 + 0.004))).toEqual(result.rows.map(() => round(1 / 24)));
    expect(segs.map((n) => n.r1)).toEqual(result.rows.map((r) => Math.sqrt((r.visitors as number) / top)));
    expect(segs.every((n) => n.r0 === 0 && n.paint === 'series.1' && n.role === 'primary')).toBe(true);
    // No number in a hole: radius holds the metric, so there is none.
    expect(ratio.nodes.some((n) => n.part === 'hole' || n.part === 'legend')).toBe(false);
  });
  it('a row with no value, or none above zero, has no slice and keeps its place and its label', () => {
    const result = runQuery(rose!.query);
    result.rows[1]!.visitors = null; result.rows[2]!.visitors = 0;
    const ratio = buildScene(resolve(rose!, result, catalog), rose!.query, result, catalog);
    expect(ratio.nodes.filter((n) => n.kind === 'arc').map((n) => n.row).slice(0, 2)).toEqual(['12am', '3am']);
    expect(ratio.rows!.slice(0, 4)).toEqual(['12am', '1am', '2am', '3am']);
    expect(ratio.nodes.filter((n) => n.part === 'rim')).toHaveLength(24);
  });
  it('a label for each slice round the rim, where the middle of the slice meets it, ranked so they thin evenly', () => {
    const labels = run(rose!, 346).ratio.nodes.filter((n): n is TextNode => n.part === 'rim' && n.kind === 'text');
    expect(labels.map((n) => n.text).slice(0, 3)).toEqual(['12am', '1am', '2am']);
    expect(labels.filter((n) => !n.rank).map((n) => n.text)).toEqual(['12am', '6am', '12pm', '6pm']);
    expect(labels.filter((n) => n.rank === 1).map((n) => n.text)).toEqual(['3am', '9am', '3pm', '9pm']);
    expect(labels.filter((n) => n.rank === 2)).toHaveLength(16);
    // The sixth hour starts at a quarter turn, so its middle is a little past the right of the circle.
    expect([round(labels[6]!.x!), round(labels[6]!.y!), labels[6]!.anchor]).toEqual([round(0.5 + Math.sin(Math.PI * 13 / 24) / 2), round(0.5 + Math.cos(Math.PI * 13 / 24) / 2), 'start']);
    // Seven values: four stay and the three between them go first.
    const week = buildScene(resolve({ ...rose!, query: { metrics: ['visitors'], by: ['weekday'] } }, runQuery({ metrics: ['visitors'], by: ['weekday'] }), catalog), { metrics: ['visitors'], by: ['weekday'] }, runQuery({ metrics: ['visitors'], by: ['weekday'] }), catalog);
    expect(week.nodes.filter((n) => n.part === 'rim').map((n) => n.rank ?? 0)).toEqual([0, 1, 0, 1, 0, 1, 0]);
  });
  it('the leader in the sentence, and in the note under the number, is found by comparing rows that came in clock order', () => {
    const { plan, ratio } = run(rose!, 346);
    expect(plan.text).toBe('Visitors: 10.5k in the last 28 days. This is a sum of daily counts, not a unique count. The top hour is 11am.');
    expect((ratio.nodes.find((n) => n.key === 'sub') as TextNode).text).toBe('Top: 11am');
    expect(plan.share).toBe(false);
  });
  it('the labels are the key to the slices: under the `rim` rule\'s need they thin to the ones with no rank, and stay as long as the circle', () => {
    const rule = FIT_RULES.find((r) => r.layout === 'radial' && r.id === 'rim')!;
    expect(rule).toMatchObject({ needs: { inline: 17.25, block: 9 }, hide: ['rim.ranked'] });
    const wide = run(rose!, 346), narrow = run(rose!, 229);
    expect(wide.plan.guides.rim).toBe(true);
    expect(shown(wide)).toMatchObject({ parts: ['radial', 'rim'], hidden: [], rules: [] });
    // They all went once, and left 24 slices with nothing to say which hour was which.
    expect(shown(narrow)).toMatchObject({ parts: ['radial', 'rim'], hidden: ['rim.ranked'], rules: ['rim'] });
    expect(shown(run(rose!, 346, 119))).toMatchObject({ parts: ['radial', 'rim'], hidden: ['rim.ranked'] });
    // They go with the circle, and not before it.
    expect(shown(run(rose!, 100)).parts).toEqual(['radial', 'rim']);
    expect(shown(run(rose!, 71)).parts).toEqual(['number']);
  });
});

describe('a radial bar: a dimension on radius and a metric on angle', () => {
  it('a ring for each row, the first outermost, each swept against the largest, with the whole ring faint behind it', () => {
    const { ratio, result, plan } = run(rings!, 346), segs = arcs(rings!), top = result.rows[0]!.visitors as number;
    expect(expand(rings!).layers).toEqual([{ mark: 'arc', encode: { radius: 'channel', color: 'channel' }, role: 'context' }, { mark: 'arc', encode: { angle: 'visitors', radius: 'channel', color: 'channel' } }]);
    expect(ratio).toMatchObject({ layout: 'radial', aspect: 1, parts: ['radial', 'legend'], rows: ['Search', 'Direct', 'Social', 'AI assistants', 'Email', 'Other'] });
    const behind = segs.slice(0, 6), value = segs.slice(6);
    expect(behind.map((n) => [n.key, n.role, n.a0, n.a1, n.tone, n.opacity])).toEqual(result.rows.map((r) => ['context:arc:' + r.channel, 'context', 0, 1, 'soft', 0.14]));
    expect(value.map((n) => [n.key, n.row, n.role, n.paint, n.a0])).toEqual(result.rows.map((r, j) => ['primary:arc:' + r.channel, r.channel, 'primary', 'series.' + (j + 1), 0]));
    expect(value.map((n) => n.a1)).toEqual(result.rows.map((r) => (r.visitors as number) / top));
    // Six rings share the radius from 0.3 out, and each is parted from the next.
    expect(value.map((n) => round(n.r1))).toEqual([1, 0.883, 0.767, 0.65, 0.533, 0.417]);
    expect(value.every((n, j) => n.r0 === behind[j]!.r0 && n.r1 === behind[j]!.r1 && round(n.r1 - n.r0) === 0.096)).toBe(true);
    expect(plan.share).toBe(false);
    expect(plan.text).toBe('Visitors: 10.5k in the last 28 days. This is a sum of daily counts, not a unique count. The top channel is Search.');
  });
  it('the legend says each ring\'s value, since a ring is no share of a whole, and steps down as a donut\'s does', () => {
    const { ratio } = run(rings!, 346), says = (key: string) => (ratio.nodes.find((n) => n.key === key) as TextNode).text;
    expect([says('legend:Direct'), says('share:Direct'), says('legend-top')]).toEqual(['Direct', '2,949', 'Search 4,318']);
    expect(ratio.nodes.find((n) => n.key === 'swatch:Direct')!.paint).toBe('series.2');
    expect([[346, null], [169, null], [346, 87]].map(([w, h]) => { const f = shown(run(rings!, w!, h)); return f.parts.includes('legend') ? 'full' : f.parts.includes('legend-top') ? 'top' : 'none'; })).toEqual(['full', 'top', 'none']);
  });
  it('against the catalog domain where the metric has one, and in one paint with no legend where nothing is on color', () => {
    const spec: Spec = { spec: 'view/0', query: { metrics: ['signups'], by: ['device'] }, layers: [{ mark: 'arc', encode: { angle: 'signups', radius: 'device' } }] };
    const { ratio, result, plan } = run(spec, 346), segs = ratio.nodes.filter((n): n is ArcNode => n.kind === 'arc');
    expect(segs.map((n) => n.a1)).toEqual(result.rows.map((r) => (r.signups as number) / 500));
    expect(segs.every((n) => n.paint === 'series.1')).toBe(true);
    expect(plan.guides).toEqual({});
    expect(ratio.nodes.some((n) => n.part === 'legend')).toBe(false);
  });
});

describe('a sunburst: detail on an arc split by color', () => {
  it('a segment for each value of the first dimension, from the engine\'s totals by it, and round each its part of a second ring', () => {
    const { ratio, result } = run(sunburst!, 346), segs = arcs(sunburst!), total = result.totals.visitors!, by = result.totalsBy!.device!;
    expect(ratio).toMatchObject({ layout: 'radial', aspect: 1, parts: ['radial', 'legend'], rows: ['Desktop', 'Mobile', 'Tablet'], detail: ['Search', 'Direct', 'Social', 'AI assistants', 'Email', 'Other'] });
    expect(ratio.series).toBeUndefined();
    const first = segs.filter((n) => n.series == null), second = segs.filter((n) => n.series != null);
    expect(first.map((n) => [n.key, n.paint, n.r0, n.r1, n.opacity])).toEqual([['primary:arc:Desktop', 'series.1', 0, 0.6, undefined], ['primary:arc:Mobile', 'series.2', 0, 0.6, undefined], ['primary:arc:Tablet', 'series.3', 0, 0.6, undefined]]);
    const shares = by.map((r) => (r.visitors as number) / total);
    expect(first.map((n) => round(n.a1 - n.a0 + 0.004))).toEqual(shares.map(round));
    // Each arc of the second ring has its segment's row and paint, its own value as its series, and no legend entry.
    expect(second).toHaveLength(18);
    expect(second.slice(0, 2).map((n) => [n.key, n.row, n.series, n.paint, n.opacity, n.r0, n.r1])).toEqual([
      ['primary:arc:Desktop:Search', 'Desktop', 'Search', 'series.1', 0.6, 0.6, 1], ['primary:arc:Desktop:Direct', 'Desktop', 'Direct', 'series.1', 0.6, 0.6, 1]]);
    for (const p of first) {
      const mine = second.filter((n) => n.row === p.row), rows = result.rows.filter((r) => r.device === p.row);
      expect(mine[0]!.a0, p.row).toBe(p.a0);
      expect(mine.every((n) => n.paint === p.paint && n.a1 <= p.a1 + 0.004 + 1e-9), p.row).toBe(true);
      expect(mine.slice(0, 3).map((n) => round(n.a1 - n.a0 + 0.004)), p.row).toEqual(rows.slice(0, 3).map((r) => round((r.visitors as number) / total)));
    }
    expect(ratio.nodes.filter((n) => n.part === 'legend' && n.kind === 'text' && n.font === 'label').map((n) => (n as TextNode).text)).toEqual(['Desktop', 'Mobile', 'Tablet']);
  });
  it('a segment\'s span is the engine\'s, never the sum of the rows received', () => {
    const result = runQuery(sunburst!.query), cut = { ...result, rows: result.rows.filter((r) => r.channel !== 'Search') };
    const of = (r: Result) => buildScene(resolve(sunburst!, r, catalog), sunburst!.query, r, catalog).nodes.filter((n): n is ArcNode => n.kind === 'arc');
    expect(of(cut).filter((n) => n.series == null)).toEqual(of(result).filter((n) => n.series == null));
    // The second ring then stops short of its segment's end, as a circle with a `limit` stops short of closing.
    const short = of(cut).filter((n) => n.row === 'Desktop' && n.series != null), whole = of(result).find((n) => n.key === 'primary:arc:Desktop')!;
    expect(short.map((n) => n.series)).toEqual(['Direct', 'Social', 'AI assistants', 'Email', 'Other']);
    expect(short.at(-1)!.a1).toBeLessThan(whole.a1 - 0.1);
  });
  it('the sentence of a view of shares, and a hole where the layer has an inner radius', () => {
    expect(run(sunburst!, 346).plan.share).toBe(true);
    expect(run(sunburst!, 346).plan.text).toBe('Visitors: 10.5k in the last 28 days. This is a sum of daily counts, not a unique count. The top device is Desktop, at 52%.');
    const holed = run(arc({ angle: 'visitors', color: 'device', detail: 'channel', radius: 0.5 }, ['device', 'channel']), 346);
    expect(holed.ratio.parts).toEqual(['radial', 'hole', 'legend']);
    expect(holed.ratio.nodes.filter((n): n is ArcNode => n.kind === 'arc').slice(0, 2).map((n) => [n.r0, n.r1])).toEqual([[0.5, 0.8], [0.8, 1]]);
  });
});

describe('errors name the fix', () => {
  it('for each new way to be wrong', () => {
    expect(err(arc({ angle: 'visitors', radius: 'visitors' })))
      .toBe('Layer 1 has the metric "visitors" on radius and no dimension on angle, so there is no slice for it to set the reach of. Put a dimension on angle, for a slice each, or a number from 0 up to 1 on radius for the inner radius.');
    expect(err(arc({ angle: 'channel', radius: 'channel' })))
      .toBe('Layer 1 has a dimension on both angle ("channel") and radius ("channel"), and an arc is laid out by one. Keep the dimension on angle and put a metric on radius, for a slice each, or keep it on radius and put a metric on angle, for a ring each.');
    expect(err(arc({ angle: 'channel' })))
      .toBe('Layer 1 has a slice for each "channel" and nothing on radius. Every slice is as wide as the next, so a metric on radius says how far each reaches: put one there. For a share each, put the metric on angle and "channel" on color.');
    expect(err(arc({ angle: 'channel', radius: 0.6 }))).toContain('Layer 1 has a slice for each "channel" and 0.6 on radius.');
    expect(err(arc({ angle: 'channel', radius: 'visitors' }, ['channel'], { sweep: 'half' })))
      .toBe('Layer 1 has sweep: "half" and a slice for each "channel", which goes all the way round. Remove "sweep": it is for a circle divided by color, and for a gauge.');
    expect(err(arc({ angle: 'visitors', radius: 'channel' }, ['channel'], { sweep: 'half' }))).toContain('Layer 1 has sweep: "half" and a ring for each "channel"');
    expect(err(arc({ angle: 'channel', radius: 'visitors', color: 'channel' })))
      .toBe('Layer 1 encodes "channel" on color and has a slice for each "channel", and the slices are drawn in one paint. Remove "color", or set the layer\'s "paint".');
    expect(err(arc({ angle: 'visitors', radius: 'channel', color: 'device' }, ['channel', 'device'])))
      .toBe('Layer 1 has a ring for each "channel" and encodes "device" on color. A ring is painted by its own dimension, for a colour and a legend entry each: encode "channel" on color, or remove it.');
    expect(err(arc({ angle: 0.5, radius: 'channel' })))
      .toBe('Layer 1 has a ring for each "channel" and 0.5 on angle. Put a metric on angle, which each ring\'s arc sweeps to, or leave angle out for the whole ring.');
    expect(err(arc({ angle: 'visitors', radius: 'page' }, ['page'])))
      .toBe('A ring for each "page" makes 8 rings, and a circle has room for 6. Add "limit": 6 to the query, or less.');
    expect(err({ ...arc({ angle: 'channel', radius: 'visitors' }), layers: [{ mark: 'arc', encode: { angle: 'channel', radius: 'visitors' } }, { mark: 'arc', encode: { angle: 'visitors', radius: 'channel' } }] }))
      .toBe('Layer 2 divides the circle again, by "channel", and a circle is divided once. Remove one of the layers that divide it.');
    expect(err(arc({ angle: 'visitors', radius: 1.2 })))
      .toBe('Layer 1 has 1.2 on radius. It takes a number from 0 up to 1, the inner radius as a share of the outer (0.6 makes a donut); a metric, with a dimension on angle, for how far each slice reaches; or a dimension, with a metric on angle, for a ring each.');
  });
  it('for a second ring with nothing to be the ring of', () => {
    const two = ['device', 'channel'];
    expect(err({ ...arc({ angle: 'visitors', detail: 'channel' }, two), layers: [{ mark: 'arc', encode: { angle: 'visitors', detail: 'channel' } }, { mark: 'arc', encode: { angle: 'visitors', color: 'device' } }] }))
      .toBe('Layer 1 encodes "channel" on detail and no dimension on color. A second ring divides the segments of a circle that color has divided: encode the query\'s other dimension on color, or remove "detail".');
    expect(err(arc({ angle: 'device', radius: 'visitors', detail: 'channel' }, two)))
      .toBe('Layer 1 encodes "channel" on detail and has a slice for each "device". A second ring divides the segments of a circle that color has divided: put the metric on angle, "device" on color and "channel" on detail, or remove "detail".');
    const { totalsBy: _totalsBy, ...bare } = runQuery(sunburst!.query);
    expect(err(sunburst!, bare))
      .toBe('Layer 1 divides each "device" by "channel", and a segment\'s span is the engine\'s total for it: this result has no totalsBy. Return it from the query layer, or remove "detail".');
    expect(err(arc({ angle: 'visitors', color: 'device', detail: 'device' }, ['device']))).toContain('a layer is split into series once');
    expect(err({ spec: 'view/0', use: 'sunburst', query: { metrics: ['visitors'], by: ['device'] } })).toBe('The "sunburst" preset needs two dimensions in query.by: the one on the axis, then the one to split by.');
    expect(err({ spec: 'view/0', use: 'rose', query: { metrics: ['visitors'] } })).toBe('The "rose" preset needs a dimension in query.by.');
  });
  it('the schema takes a field on radius, and still no number from 1 up', () => {
    expect(view(arc({ angle: 'channel', radius: 'visitors' })), JSON.stringify(view.errors)).toBe(true);
    expect(view(arc({ angle: 'visitors', radius: 'channel' }))).toBe(true);
    expect(view(arc({ angle: 'visitors', color: 'channel', radius: 1 }))).toBe(false);
    expect(view(arc({ angle: 'visitors', color: 'device', detail: 3 }))).toBe(false);
  });
});

describe('the prose finds the leader by comparing rows, whatever order they came in', () => {
  it('says the same of rows the engine ranked, and the truth of rows it did not', () => {
    const q = { metrics: ['visitors'], by: ['channel'] }, result = runQuery(q), turned = { ...result, rows: result.rows.slice().reverse() };
    for (const share of [true, false]) expect(tldrProse(q, turned, share, catalog)).toBe(tldrProse(q, result, share, catalog));
    expect(tldrProse(q, turned, true, catalog)).toBe('Visitors: 10.5k in the last 28 days. This is a sum of daily counts, not a unique count. The top channel is Search, at 41%.');
  });
  it('names no leader where two rows tie for the most: the first of equals is one of two, not the top', () => {
    const q = { metrics: ['visitors'], by: ['channel'] }, result = runQuery(q), top = result.rows[0]!.visitors;
    const tied = { ...result, rows: result.rows.map((r, i) => (i === 1 ? { ...r, visitors: top } : r)) };
    expect(tldrProse(q, tied, false, catalog)).toBe('Visitors: 10.5k in the last 28 days. This is a sum of daily counts, not a unique count.');
    expect(tldrProse(q, tied, true, catalog)).not.toContain('top');
    // The note under the number names none either, and says what it would say with no leader.
    const spec = { spec: 'view/0', use: 'bar-list', query: q } as Spec, plan = resolve(spec, tied, catalog), note = (r: Result) => buildScene(resolve(spec, r, catalog), q, r, catalog).nodes.find((n) => n.part === 'number' && n.key === 'sub') as { text: string } | undefined;
    expect(note(result)?.text).toBe('Top: Search');
    expect(note(tied)?.text).toBe('Sum of daily counts');
    expect(plan.text).not.toContain('top');
    // Ties below the top are no matter.
    const low = { ...result, rows: result.rows.map((r, i) => (i === 3 ? { ...r, visitors: result.rows[2]!.visitors } : r)) };
    expect(tldrProse(q, low, false, catalog)).toContain('The top channel is Search.');
    // A tie is between two names: the leader's own name in a second row, as rows by day and by name have it, ties nothing.
    const twice = { ...result, rows: [{ ...result.rows[0]! }, ...result.rows] };
    expect(tldrProse(q, twice, false, catalog)).toContain('The top channel is Search.');
  });
});

// String work only, as test/dom-radial.test.ts. What the browser makes of it is checked on the bench.
describe('the radial layout paints the new forms', () => {
  const css = compileFitRules(FIT_RULES.filter((r) => r.layout === 'radial'), { radial: radial.fit! }), fig = '.uav[data-layout="radial"]';
  it('the `rim` rule thins the labels to the ones with no rank and leaves the circle its margin, before the legend steps down', () => {
    for (const need of ['inline-size < calc(17.25em - 0.5px)', 'block-size < calc(9em - 0.5px)'])
      expect(css).toContain('@container uav-view (' + need + ') {\n  ' + fig + ' .uav-rim [data-rank] { display: none; }\n}');
    expect(css).not.toContain('--uav-rim: 0px');
    expect(css.indexOf('inline-size < calc(17.25em - 0.5px)')).toBeLessThan(css.indexOf('inline-size < calc(5.4em - 0.5px)'));
  });
  it('the circle gives up a margin to the labels only where the plan shows them, and has a measured pass to thin them', () => {
    expect(radial.css).toContain('.uav[data-layout="radial"][data-parts~="rim"] .uav-radial { --uav-rim: 1.05em; }');
    expect(radial.css).toContain('.uav[data-layout="radial"]:not([data-parts~="rim"]) .uav-rim { display: none; }');
    expect(typeof radial.measure).toBe('function');
  });
  it('arcs that are no point of their own lie in a layer under the points, and one of a second ring wears the outline when chosen', () => {
    expect(radial.css).toContain('.uav-radial svg { position: absolute; inset: var(--uav-rim, 0px);');
    expect(radial.css).toContain('.uav-radial .uav-under path[data-emphasis="highlighted"][data-focus] {');
  });
});
