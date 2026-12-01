import { describe, expect, it } from 'vitest';
import { SPLIT_PLAIN } from '../packages/dom/src/chrome/legend.ts';
import { FILL, PATTERNS, PATTERN_CSS, wears } from '../packages/dom/src/chrome/pattern.ts';
import { patternOf } from '../packages/dom/src/dom.ts';
import { LAYOUTS } from '../packages/dom/src/layouts/index.ts';
import { BASE_CSS } from '../packages/dom/src/view.ts';
import { moreSamples, samples } from '@unified-analytics/fixtures';
import { ofUnbounded } from './helpers.ts';

// Never colour alone (reference, section 14 and Decided 76): what <ua-view> has for it where it is strings and plain
// functions. That a pattern is drawn, and reads in a grey copy, is looked at on the bench's capture (patterns=on).

const scene = (name: string) => ofUnbounded({ ...samples, ...moreSamples }[name]!.spec).scene;

describe('a pattern beside a series\' colour', () => {
  it('hangs on the paint a node names: every series after the first, and no tint', () => {
    expect(['series.1', 'series.2', 'series.6', 'ink', 'seq.2', 'compare'].map((paint) => patternOf({ paint }))).toEqual([undefined, '2', '6', undefined, undefined, undefined]);
    expect(patternOf({ paint: 'series.2', tone: 'soft' })).toBeUndefined();
  });
  it('is one for each series the palette has after the first, and no two are alike', () => {
    expect(Object.keys(PATTERNS)).toEqual(['2', '3', '4', '5', '6']);
    expect(new Set(Object.values(PATTERNS).map((p) => p.fill)).size).toBe(5);
    expect(new Set(Object.values(PATTERNS).map((p) => p.dash.join(' '))).size).toBe(5);
    // A dash is drawn and not by turns, so it has an even count of lengths, and none is the dotted tail of a line not yet whole.
    for (const p of Object.values(PATTERNS)) { expect(p.dash.length % 2).toBe(0); expect(Math.max(...p.dash)).toBeGreaterThanOrEqual(0.6); }
  });
  it('is sized in em, and its lines are a rule\'s width', () => {
    const own = PATTERN_CSS.replace(/var\(--ua-charts-[a-z0-9-]+, [^()]*\)/g, 'token');
    // But for nothing, and the half px that softens a dot's edge.
    expect([...new Set(own.match(/[0-9.]+px/g))].filter((px) => px !== '0px' && px !== '0.5px')).toEqual([]);
    expect(PATTERN_CSS).toContain('--uav-pattern-dash: 0.6em 0.3em;');
  });
  it('shows where the container asks, and unasked where the reader\'s settings do', () => {
    const [asked, unasked] = PATTERN_CSS.split('@media (forced-colors: active), (prefers-contrast: more) {');
    for (const n of Object.keys(PATTERNS)) {
      expect(asked).toContain(`.uav[data-patterns] [data-pattern="${n}"] { --uav-pattern-fill: ${PATTERNS[n]!.fill};`);
      expect(unasked).toContain(`.uav [data-pattern="${n}"] { --uav-pattern-fill: ${PATTERNS[n]!.fill};`);
    }
    // Nothing outside the two sets a pattern, so a view that is neither is as it was.
    expect(BASE_CSS.match(/--uav-pattern-fill: (?!none)/g)!.length).toBe(2 * (Object.keys(PATTERNS).length + 1));
  });
  it('is what a fill and a line of the element\'s own layouts are drawn with', () => {
    const css = (layout: string) => LAYOUTS[layout]!.css;
    for (const [layout, mark] of [['cartesian', '.uav-bars i'], ['band', '.uav-band i'], ['rows', '.uav-row > i']] as const) expect(css(layout)).toMatch(new RegExp(mark.replace('.', '\\.') + ' \\{[^}]*' + FILL.replace(/[()]/g, '\\$&')));
    expect(FILL).toBe('background: var(--uav-pattern-fill, none) var(--uav-paint);');
    expect(BASE_CSS).toContain('background: var(--uav-pattern-fill, none) var(--uav-swatch, var(--uav-paint));');
    for (const layout of ['cartesian', 'radial']) expect(css(layout)).toContain('stroke-dasharray: var(--uav-pattern-dash, none);');
  });
  it('goes with the colour where a rule draws every series in one paint', () => {
    expect(SPLIT_PLAIN['[data-legend]:not([data-tone])']).toContain('--uav-pattern-fill: none !important; --uav-pattern-dash: none !important;');
  });
  it('is in the key as it is in the marks: a fill\'s pattern, a line\'s dash, and none where the marks are dots', () => {
    expect([...wears(scene('stacked'))]).toEqual([['series.1', 'fill'], ['series.2', 'fill'], ['series.3', 'fill']]);
    expect([...wears(scene('series'))]).toEqual([['series.1', 'line'], ['series.2', 'line'], ['series.3', 'line']]);
    // Bars and a line over them: each series' key is its own mark's.
    expect([...wears(scene('dual'))]).toEqual([['series.1', 'fill'], ['series.2', 'line']]);
    // A line with a tint under it is a line: the tint marks nothing.
    expect(wears(scene('trend')).get('series.1')).toBe('line');
    expect(wears(scene('parliament')).size).toBe(0);
  });
});
