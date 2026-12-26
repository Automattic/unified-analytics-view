import { describe, expect, it } from 'vitest';
import { nodePaint, paintVar } from '../packages/dom/src/dom.ts';
import { HUES, HUES_CSS, INK_IN_TEXT, NAMED, TOKENS } from '../packages/dom/src/tokens.ts';

/* A view on a page that sets no token is still told apart by its series (tokens.ts, `named`). What is held here is
 * what can be reckoned with no browser: that each series has a colour of its own, that each holds its contrast on a
 * page of either scheme, and that a token a page does set is still the one read. How it looks is the bench's. */

/** What a paint falls back to with no token: what follows the token's name in its `var()`. */
const fallback = (paint: string) => { const v = paintVar(paint); return v.slice(v.indexOf(',') + 2, -1); };
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** WCAG's relative luminance, and the contrast of two colours. */
const light = (c: number[]) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0);
const contrast = (a: number[], b: number[]) => { const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x) as [number, number]; return (hi + 0.05) / (lo + 0.05); };
/** `color-mix(in srgb, a p%, b)`. */
const mix = (a: number[], p: number, b: number[]) => a.map((v, i) => v * p + b[i]! * (1 - p));
/* A page of each scheme, with the set it is painted from: the canvas and the text on it. A dark canvas is a browser's
 * own, and Chromium's is the one held here. On Safari's, `#1e1e1e`, the first colour is at 2.97 to 1: it is version 4's
 * own blue, which it does not move for a ground, and it is left as it is. */
const PAGES = [{ set: HUES.light, canvas: [255, 255, 255], ink: [0, 0, 0] }, { set: HUES.dark, canvas: [18, 18, 18], ink: [255, 255, 255] }];
const own = (n: number, set = HUES.light) => 'var(--uav-series-' + n + ', ' + set[n - 1] + ')';

describe('a view with no theme', () => {
  it('has each of six series in a colour of its own, and a set of them for a light page and for a dark one', () => {
    for (const set of [HUES.light, HUES.dark]) {
      expect(set).toHaveLength(6);
      expect(new Set(set).size).toBe(6);
      for (const hue of set) expect(hue).toMatch(/^#[0-9a-f]{6}$/);
    }
    // A paint falls back to the element's own property, which the host sets by the page's scheme, and then to the light value.
    expect([1, 2, 3, 4, 5, 6].map((n) => fallback('series.' + n))).toEqual([1, 2, 3, 4, 5, 6].map((n) => own(n)));
  });
  it('says the sets once on the host: the light one, and both where a browser can choose by the page\'s scheme', () => {
    const [plain, both] = HUES_CSS.split('@supports');
    HUES.light.forEach((hue, i) => {
      expect(plain).toContain('--uav-series-' + (i + 1) + ': ' + hue + ';');
      expect(both).toContain('--uav-series-' + (i + 1) + ': light-dark(' + hue + ', ' + HUES.dark[i] + ');');
    });
    expect(both).toMatch(/^ \(color: light-dark\(#000, #fff\)\) \{ :host \{/);
  });
  it('holds every colour at 3 to 1 against the page it is for', () => {
    for (const page of PAGES) for (const hue of page.set) expect(contrast(rgb(hue), page.canvas), hue + ' on the page').toBeGreaterThanOrEqual(3);
  });
  it('sets text in a series\' colour toward the text\'s own, to 4.5 to 1 on either page', () => {
    expect(nodePaint({ paint: 'series.3', kind: 'text' })).toBe('var(--ua-charts-color-series-3-text, var(--ua-charts-color-series-3, color-mix(in srgb, ' + own(3) + ' ' + (100 - INK_IN_TEXT) + '%, currentColor)))');
    for (const page of PAGES) for (const hue of page.set) expect(contrast(mix(rgb(hue), 1 - INK_IN_TEXT / 100, page.ink), page.canvas), hue + ' as text').toBeGreaterThanOrEqual(4.5);
  });
  it('has a sequential ramp of ten steps of one hue, each heavier than the last, and no value in none of them', () => {
    const steps = Array.from({ length: 10 }, (_, i) => fallback('seq.' + (i + 1)));
    const weights = steps.map((s) => +/^color-mix\(in srgb, var\(--uav-series-1, #[0-9a-f]{6}\) (\d+)%, transparent\)$/.exec(s)![1]!);
    expect(weights).toEqual([...weights].sort((a, b) => a - b));
    expect(new Set(weights).size).toBe(10);
    expect(weights[9]).toBe(100);
    // The least is still a mark: a quarter of its hue, and twice the weight of a cell with no value.
    expect(weights[0]).toBeGreaterThanOrEqual(25);
    expect(weights[0]).toBeGreaterThanOrEqual(2 * +/ (\d+)%, transparent/.exec(fallback('seq.none'))![1]!);
    // Nothing is not a little: a cell with no value is the text's colour, faint, and never a step of the hue.
    expect(fallback('seq.none')).toMatch(/^color-mix\(in srgb, currentColor \d+%, transparent\)$/);
  });
  it('has a diverging ramp of two hues about a middle with none, heaviest at its ends', () => {
    const steps = Array.from({ length: 9 }, (_, i) => fallback('div.' + (i + 1)));
    expect(new Set(steps).size).toBe(9);
    expect(steps[4]).toMatch(/currentColor/);
    const [below, above] = [steps.slice(0, 4), steps.slice(5)];
    for (const s of below) expect(s).toContain(own(1));
    for (const s of above) expect(s).toContain(own(4));
    const weight = (s: string) => +/ (\d+)%, transparent/.exec(s)![1]!;
    expect(below.map(weight)).toEqual([...below.map(weight)].sort((a, b) => b - a));
    expect(above.map(weight)).toEqual([...above.map(weight)].sort((a, b) => a - b));
    expect(weight(below[0]!)).toBe(100); expect(weight(above[3]!)).toBe(100);
    // The middle is the quietest: lighter than the least step of either arm, and heavier than a cell with no value.
    expect(weight(steps[4]!)).toBeLessThan(Math.min(weight(below[3]!), weight(above[0]!)));
    expect(weight(steps[4]!)).toBeGreaterThan(weight(fallback('seq.none')));
  });
  it('still reads the token first, so a page that sets one has its own colour', () => {
    for (const paint of ['series.1', 'series.4', 'seq.3', 'seq.none', 'div.7']) {
      const v = paintVar(paint), name = v.slice(4, v.indexOf(','));
      expect(v.startsWith('var(--ua-charts-color-')).toBe(true);
      expect(NAMED.test(name.replace('--ua-charts-', ''))).toBe(true);
    }
    expect(nodePaint({ paint: 'series.2', kind: 'rect', tone: 'soft', opacity: 0.2 })).toBe('color-mix(in srgb, var(--ua-charts-color-series-2-soft, color-mix(in srgb, var(--ua-charts-color-series-2, ' + own(2) + ') 28.57%, transparent)) 70%, transparent)');
  });
  it('leaves a paint it has no colour for in the text\'s own: a seventh series, a name a spec made up', () => {
    expect(fallback('series.7')).toBe('currentColor');
    expect(fallback('brand')).toBe('currentColor');
  });
  it('gives a paint named after a token of the table that token\'s fallback: a treemap\'s label on its box', () => {
    expect(paintVar('background')).toBe('var(--ua-charts-color-background, Canvas)');
    expect(paintVar('label.axis')).toBe('var(--ua-charts-color-label-axis, var(--ua-charts-color-label-secondary, GrayText))');
    // None falls back to the paint of the node it is on: a node's paint is `--uav-paint`, which would then read itself, and that is no value.
    expect(Object.entries(TOKENS).filter(([, v]) => v.includes('--uav-paint'))).toEqual([]);
  });
});
