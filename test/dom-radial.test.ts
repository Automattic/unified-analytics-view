import { describe, expect, it } from 'vitest';
import { FIT_RULES, buildScene, resolve, type ArcNode, type Layer, type Query } from '@unified-analytics/core';
import { SPLIT_PLAIN, compileFitRules } from '@unified-analytics/dom';
import { catalog, runQuery } from '@unified-analytics/fixtures';
import { LAYOUTS } from '../packages/dom/src/layouts/index.ts';
import { radial, turned } from '../packages/dom/src/layouts/radial.ts';

// String work only, as in dom-band.test.ts. What the browser makes of it is checked on the bench.
const fig = (_was?: string) => '.uav[data-layout="radial"]';
const css = compileFitRules(FIT_RULES.filter((r) => r.layout === 'radial'), { radial: radial.fit! });

describe('the radial layout', () => {
  it('draws what the plot draws about a centre over the arcs, and gives a place with no slice its share of the circle to be pointed at', () => {
    // The paths are the plot's, drawn by the plot's painter (points.ts) in an SVG of their own: a line is a stroke and an area a fill, and neither takes the pointer.
    expect(radial.css).toContain('.uav-radial .uav-round path { fill: none; stroke: var(--uav-paint);');
    expect(radial.css).toContain('.uav-radial .uav-round path[data-fill] { fill: var(--uav-paint); stroke: none; }');
    // A dot is in the part's box as a seat is, inside the rim's margin, and only a seat is a target.
    expect(radial.css).toContain('.uav-radial > .uav-dots { inset: var(--uav-rim, 0px); }');
    expect(radial.css).toContain('.uav-radial > .uav-dots i:not([data-unit]) { pointer-events: none; }');
    expect(radial.css).toContain('.uav-radial svg path[data-bare] { fill: transparent; stroke: none; }');
  });
  it('is registered, holds its shape, and is the plot container the hole rule asks about', () => {
    expect(LAYOUTS.radial).toBe(radial);
    expect(radial.css).toContain('aspect-ratio: var(--uav-aspect, 1); container: uav-plot / inline-size;');
    expect(css).toContain('@container uav-plot (inline-size < calc(9em - 0.5px)) {\n  .uav[data-layout="radial"] .uav-hole { display: none; }\n}');
  });
  it('steps the legend down as the band does, then to arcs of one colour, then to the number alone, in that order', () => {
    expect(css).toContain(['@container uav-view (inline-size < calc(12.75em - 0.5px)) {', '  ' + fig('guides') + ' .uav-legend { display: none; }',
      '  ' + fig('guides') + ' .uav-legend-top { display: block; }', '  ' + fig('guides') + ' .uav-legend-top { max-block-size: none; }', '}'].join('\n'));
    // The rule that takes the legend takes the colours it was the key to: what it painted is the first series' colour.
    expect(css).toContain(['@container uav-view (block-size < calc(6.6em - 0.5px)) {', '  ' + fig('guides') + ' :is(.uav-legend, .uav-legend-top) { display: none; }', '  ' + fig('guides') + ' { --uav-split: plain; }',
      ...Object.entries(SPLIT_PLAIN).map(([sel, decl]) => '  ' + fig('guides') + ' ' + sel + ' { ' + decl + ' }'), '}'].join('\n'));
    const alone = ['  ' + fig('marks') + ' :is(.uav-radial, .uav-hole, .uav-rim, .uav-legend, .uav-legend-top, .uav-unit-key) { display: none; }', '  ' + fig('marks') + ' .uav-number { display: block; }',
      '  ' + fig('marks') + ' { grid-template: "number" auto / minmax(0, 1fr); }', '  ' + fig('marks') + ' .uav-body { display: none; }', '  ' + fig('marks') + ' .uav-number { align-self: start; margin: 0; }', '}'].join('\n');
    expect(css).toContain('@container uav-view (inline-size < calc(5.4em - 0.5px)) {\n' + alone);
    expect(css).toContain('@container uav-view (block-size < calc(4.8em - 0.5px)) {\n' + alone);
    const at = ['inline-size < calc(12.75em - 0.5px)', 'block-size < calc(6.6em - 0.5px)', 'inline-size < calc(9em - 0.5px)', 'inline-size < calc(5.4em - 0.5px)'].map((s) => css.indexOf(s));
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });
});

describe('a circle whose rows change', () => {
  const HAIR = 0.004;                                                       // core's, between one slice and the next
  const drawn = (layers: Layer[], channel?: string[]) => {
    const query: Query = { metrics: ['visitors'], by: ['channel'], range: '28d', ...(channel && { where: { channel } }) }, result = runQuery(query, 'typical');
    return buildScene(resolve({ spec: 'view/0', layers, query }, result, catalog), query, result, catalog).nodes.filter((n): n is ArcNode => n.kind === 'arc');
  };
  /** The arcs `p` of the way from one answer to the other, where the longer of the two has every row of the shorter. */
  const between = (from: ArcNode[], to: ArcNode[], p: number, rings = false) => {
    const all = from.length > to.length ? from : to, of = (ns: ArcNode[], key: string) => ns.find((n) => n.key === key);
    const go = (a: number, b: number) => a + (b - a) * p;
    return turned(all.map(({ key }) => ({ was: of(from, key), is: of(to, key) })), rings).map(([a, b]) => ({ a0: go(a.a0, b.a0), a1: go(a.a1, b.a1), r0: go(a.r0, b.r0), r1: go(a.r1, b.r1) }));
  };
  const moments = [0, 0.1, 0.35, 0.5, 0.8, 1], some = [['Search', 'Direct', 'Social'], ['Direct', 'Email'], ['Social', 'Other'], ['Search']];

  it.each([['the slices of a whole', { mark: 'arc', encode: { angle: 'visitors', color: 'channel', radius: 0.6 } }], ['slices of one width', { mark: 'arc', encode: { angle: 'channel', radius: 'visitors' } }]] as [string, Layer][])('is whole at every moment, whichever come or go: %s', (_, layer) => {
    const whole = drawn([layer]);
    for (const channel of some) for (const [from, to] of [[whole, drawn([layer], channel)], [drawn([layer], channel), whole]] as const) for (const p of moments) {
      let end = 0;
      for (const n of between(from, to, p)) {
        expect(n.a0 - end).toBeGreaterThan(-1e-9);                          // over none before it
        expect(n.a0 - end).toBeLessThan(HAIR + 1e-9);                       // and with no hole between
        end = n.a1;
      }
      expect(end).toBeGreaterThan(1 - HAIR - 1e-9);
    }
  });
  it('is as many rings as there are at every moment, one inside the next: a ring closes at a radius and not at an angle', () => {
    const layer: Layer = { mark: 'arc', encode: { radius: 'channel', angle: 'visitors' } }, whole = drawn([layer]), most = Math.max(...whole.slice(1).map((n, i) => whole[i]!.r0 - n.r1), 0.1);
    for (const channel of some) for (const [from, to] of [[whole, drawn([layer], channel)], [drawn([layer], channel), whole]] as const) for (const p of moments) {
      let edge = 1;
      for (const n of between(from, to, p, true)) { expect(edge - n.r1).toBeGreaterThan(-1e-9); expect(edge - n.r1).toBeLessThan(most); edge = n.r0; }
    }
    // Which way round it reached is its own: it does not sweep to its neighbour's end.
    const gone = whole.find((n) => n.row === 'Direct')!, [, to] = turned(whole.map((n) => ({ was: n, is: n === gone ? undefined : n })), true)[whole.indexOf(gone)]!;
    expect([to.a0, to.a1, to.r1 - to.r0]).toEqual([gone.a0, gone.a1, 0]);
  });
  it('opens a ring at a radius where another goes, and not at the angle that one reached', () => {
    const arc = (r0: number, r1: number, a1: number) => ({ a0: 0, a1, r0, r1 }), rim = arc(0.6, 1, 1);
    const [, gone, come] = turned([{ was: rim, is: rim }, { was: arc(0.2, 0.55, 0.9) }, { is: arc(0.2, 0.55, 0.4) }], true);
    // The one that goes is pushed out against the rim's ring, by the one that comes from the middle.
    expect(gone).toEqual([arc(0.2, 0.55, 0.9), arc(0.6, 0.6, 0.9)]);
    expect(come).toEqual([arc(0.2, 0.2, 0.4), arc(0.2, 0.55, 0.4)]);
  });
  it('closes the last slice of all at its own start', () => {
    expect(turned([{ was: { a0: 0.2, a1: 0.6, r0: 0, r1: 1 } }])[0]![1]).toEqual({ a0: 0.2, a1: 0.2, r0: 0, r1: 1 });
  });
});
