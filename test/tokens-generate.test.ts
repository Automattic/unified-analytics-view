import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrast } from '@adobe/leonardo-contrast-colors';
import { buildCSS, contrastRatio, primitives, ROOT } from '../packages/tokens/src/generate.ts';

const generated = (name: string) => readFileSync(join(ROOT, 'generated', name), 'utf-8');

describe('token output', () => {
  // Style Dictionary throws on an alias that points at nothing, so building is also the check on the mapping.
  it('is what the config generates: rerun the generate script if this fails', async () => {
    for (const [name, tree] of Object.entries(await primitives())) expect(JSON.parse(generated(`${name}.tokens.json`))).toEqual(tree);
    expect(await buildCSS()).toBe(generated('tokens.css'));
  });

  it('aliases the common tier to the ramps, per theme where the step differs', () => {
    const [light, dark] = generated('tokens.css').split('@media');
    expect(light).toContain('--ua-color-muted: var(--ua-color-neutral-300);');
    expect(dark).toContain('--ua-color-muted: var(--ua-color-neutral-500);');
    // A surface is one name in the common tier; the surface set holds its value per theme.
    expect(light).toContain('--ua-surface-card: var(--ua-color-neutral-100);');
    expect(dark).toContain('--ua-surface-card: var(--ua-color-neutral-300);');
    expect(dark).toContain('--ua-color-card: var(--ua-surface-card);');
    // The sequential ramp is named by step number; no data is a neutral of its own, not the lowest step.
    // A chart's colours name one step in both themes: the primitives are what differ.
    for (const theme of [light, dark]) {
      for (const n of [1, 5, 10]) expect(theme).toContain(`--ua-color-seq-${n}: var(--ua-color-seq-${n * 100});`);
      // The first series' constant is Spacefast's brand green, a value of its own: the marker's lime is another.
      expect(theme).toContain('--ua-color-constant-chartreuse: #1efe57;'); expect(theme).toContain('--ua-color-constant-lime: #d8f24b;');
      expect(theme).toContain('--ua-color-constant-grass: #45d289;');
    }
    // Step 100 of the sequential ramp is the end nearest the page: the brand green in light, indigo in dark.
    expect(light).toContain('--ua-color-seq-100: #1efe57;'); expect(dark).toContain('--ua-color-seq-100: #3c3764;');
    expect(light).toContain('--ua-color-seq-none: var(--ua-color-neutral-400);');
    expect(dark).toContain('--ua-color-seq-none: var(--ua-color-neutral-500);');
    expect(light).toContain('--ua-spacing-4: var(--ua-space-s);');
    expect(dark).not.toContain('--ua-spacing-4');
  });

  // The readout is the page turned over: its surface is the step of the neutral ramp that text has and its words the
  // step a page has, as an unthemed view's are CanvasText and Canvas, so it turns with light and dark. Each is a step of
  // the ramp, and none is the token of another role: a surface is no text's token and a text no background's (David,
  // December 7, 2026). No constant paints it, the marker's lime least of all.
  it('paints the readout in steps of the neutral ramp, the text\'s step under the page\'s, and in no token of another role', () => {
    const [light, dark] = generated('tokens.css').split('@media');
    for (const theme of [light, dark]) {
      expect(theme).toContain('--ua-charts-color-tooltip-surface: var(--ua-color-neutral-1000);');
      expect(theme).toContain('--ua-charts-color-label-inverse: var(--ua-color-neutral-200);');
    }
    expect(light).toContain('--ua-charts-color-tooltip-surface-secondary: var(--ua-color-neutral-700);');
    expect(dark).toContain('--ua-charts-color-tooltip-surface-secondary: var(--ua-color-neutral-800);');
    // The steps are the ones the roles they are read against have, so the look is the one David chose.
    for (const theme of [light, dark]) expect(theme).toContain('--ua-color-foreground: var(--ua-color-neutral-1000);');
    expect(light).toContain('--ua-surface-page: var(--ua-color-neutral-200);');
    // Its corners are rounded as Spacefast's Stats rounds them: a step of the radius scale, between xs and sm, which is ours.
    expect(light).toContain('--ua-radius-xs-sm: 0.25rem;');
    expect(light).toContain('--ua-charts-border-radius-tooltip: var(--ua-radius-xs-sm);');
    for (const line of generated('tokens.css').split('\n').filter((l) => /--ua-charts-color-(tooltip|label-inverse)/.test(l))) expect(line).not.toMatch(/--ua-color-(constant|white|black)/);
  });

  // The sequential ramp is chosen by hand, so what is held here is its order: a cell is read as more or less by how light it is.
  // A qualitative ramp has the three steps a chart needs and no more, each at its contrast against the theme's page.
  // A step chosen by hand (config/qualitative.json) is the value given, and is held to the same contrast, but for the
  // one that is under it on purpose: the first series' tint in light is Spacefast's own, its brand green at 40% over
  // white, at 1.09 to 1. That ramp's fourth step is the readout's, and in dark it is the constant.
  it('makes qualitative ramps of a tint, a mark and a text step, at 1.35, 3 and 5 to 1, and takes a step chosen by hand as it is given', () => {
    const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
    const hand = JSON.parse(readFileSync(join(ROOT, 'config/qualitative.json'), 'utf-8')).steps as Record<string, Record<string, Record<string, string>>>;
    for (const [theme, page] of [['light', '#f7f5ef'], ['dark', '#0c0c0c']] as const) {
      const color = JSON.parse(generated(`color.${theme}.tokens.json`)).color;
      for (const hue of ['chartreuse', 'grass', 'teal', 'steel', 'rose', 'orange']) {
        const chosen = hand[hue]?.[theme] ?? {};
        expect(Object.keys(color['qual-' + hue])).toEqual([...new Set(['100', '200', '300', ...Object.keys(chosen)])]);
        for (const [step, hex] of Object.entries(chosen)) expect(color['qual-' + hue][step].$value.hex, `${theme} ${hue} ${step}`).toBe(hex);
        [1.35, 3, 5].forEach((ratio, i) => { if (`${theme} ${hue} ${ratio}` !== 'light chartreuse 1.35') expect(Math.abs(contrast(rgb(color['qual-' + hue][(i + 1) * 100].$value.hex), rgb(page))), `${theme} ${hue} ${ratio}`).toBeGreaterThan(ratio - 0.15); });
      }
    }
    expect(hand.chartreuse!.dark!['400']).toBe(JSON.parse(readFileSync(join(ROOT, 'config/base.tokens.json'), 'utf-8')).color.constant.chartreuse.$value.hex);
  });

  // A mark is its hue's constant wherever that holds the contrast, and the ramp's step where it does not.
  it('paints a mark with its constant where that clears 3 to 1 on every surface, and its text where that clears 4.5', () => {
    const [light, dark] = ['light', 'dark'].map((theme) => JSON.parse(generated(`color.${theme}.tokens.json`)).mark);
    const of = (mark: Record<string, { $value: string }>, name: string) => mark[name]!.$value;
    // Chartreuse is too light for a light page and steel too dark for a dark one. Rose holds a mark's contrast in both, and text's in neither.
    expect([of(light, 'chartreuse'), of(dark, 'chartreuse'), of(dark, 'chartreuse-text')]).toEqual(['{color.qual-chartreuse.200}', '{color.constant.chartreuse}', '{color.constant.chartreuse}']);
    expect([of(light, 'steel'), of(light, 'steel-text'), of(dark, 'steel')]).toEqual(['{color.constant.steel}', '{color.constant.steel}', '{color.qual-steel.200}']);
    expect([of(light, 'rose'), of(light, 'rose-text'), of(dark, 'rose'), of(dark, 'rose-text')]).toEqual(['{color.constant.rose}', '{color.qual-rose.300}', '{color.constant.rose}', '{color.qual-rose.300}']);
    // A tint is the ramp's in both.
    for (const mark of [light, dark]) expect(of(mark, 'grass-soft')).toBe('{color.qual-grass.100}');
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21);
  });

  it('has a sequential ramp of ten steps, each lighter than the last', () => {
    const seq = JSON.parse(generated('color.dark.tokens.json')).color.seq;
    const steps = Array.from({ length: 10 }, (_, i) => seq[(i + 1) * 100].$value.hex as string);
    expect(steps).toEqual(JSON.parse(readFileSync(join(ROOT, 'config/sequential.json'), 'utf-8')).steps);
    const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
    expect(steps[0]).toBe('#3c3764'); expect(steps[9]).toBe('#1efe57');
    // Leonardo's contrast is above 1 where the first colour is the lighter of the two.
    steps.slice(1).forEach((step, i) => expect(Math.abs(contrast(rgb(step), rgb(steps[i]!))), step).toBeGreaterThan(1.1));
    steps.slice(1).forEach((step, i) => expect(seq[(i + 2) * 100].$value.components[1], step).toBeGreaterThan(seq[(i + 1) * 100].$value.components[1]));
  });

  // The diverging ramp: two arms of four steps and a neutral between them. What is held is what a reader needs: each
  // step is told from the next, zero from no value, and a step is as far from zero in lightness as its opposite.
  it('has a diverging ramp of nine steps about a neutral, each told from the next and the middle from no value, in both themes', () => {
    const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
    const apart = (a: string, b: string) => { const c = Math.abs(contrast(rgb(a), rgb(b))); return c < 1 ? 1 / c : c; };
    for (const theme of ['light', 'dark'] as const) {
      const color = JSON.parse(generated(`color.${theme}.tokens.json`)).color, hex = (ramp: string, step: number) => color[ramp][step].$value.hex as string;
      const div = [400, 300, 200, 100].map((s) => hex('div-below', s)).concat(hex('neutral', 600), [100, 200, 300, 400].map((s) => hex('div-above', s)));
      div.slice(1).forEach((step, i) => expect(apart(step, div[i]!), `${theme} div.${i + 1} and div.${i + 2}`).toBeGreaterThan(1.4));
      // seq.none is neutral.400 in light and neutral.500 in dark (common.tokens.json and common.dark).
      expect(apart(div[4]!, hex('neutral', theme === 'light' ? 400 : 500)), theme + ' zero and no value').toBeGreaterThan(1.6);
      [0, 1, 2, 3].forEach((i) => expect(apart(div[i]!, div[8 - i]!), `${theme} div.${i + 1} and div.${9 - i}`).toBeLessThan(1.02));
    }
    const css = generated('tokens.css');
    for (const [n, to] of [[1, 'div-below-400'], [4, 'div-below-100'], [5, 'neutral-600'], [6, 'div-above-100'], [9, 'div-above-400']] as const) expect(css).toContain(`--ua-color-div-${n}: var(--ua-color-${to});`);
    expect(css).toContain('--ua-charts-color-div-5: var(--ua-color-div-5);');
  });
});

describe('an alias keeps its meaning', () => {
  // Two rules of David's (December 7, 2026), held over the two hand-written tiers.
  const config = (name: string) => JSON.parse(readFileSync(join(ROOT, 'config', name + '.tokens.json'), 'utf-8')) as Record<string, unknown>;
  const aliases = (tree: unknown, path: string[] = [], out: Record<string, string> = {}): Record<string, string> => {
    for (const [key, value] of Object.entries((tree ?? {}) as Record<string, unknown>)) {
      if (key.startsWith('$') || typeof value !== 'object' || value === null) continue;
      const v = (value as { $value?: unknown }).$value;
      if (typeof v === 'string' && /^\{[^{}]+\}$/.test(v)) out[[...path, key].join('.')] = v.slice(1, -1);
      else if (v === undefined) aliases(value, [...path, key], out);
    }
    return out;
  };
  const light = { ...aliases(config('common')), ...aliases(config('charts')) }, dark = { ...aliases(config('common.dark')), ...aliases(config('charts.dark')) };

  it('light and dark may sit on different steps, and never on different ramps', () => {
    // A ramp is what an alias names but for its step: color.neutral of color.neutral.700.
    const ramp = (alias: string) => alias.replace(/\.[^.]+$/, '');
    // Spacefast's own, taken as they are: its white, which is no step of a ramp, where light has the neutral ramp's end.
    const SPACEFASTS = ['color.primary', 'color.primary-text', 'color.btn-primary-from', 'color.on-ink'];
    const crossed = Object.keys(dark).filter((name) => light[name] !== undefined && ramp(light[name]!) !== ramp(dark[name]!) && !SPACEFASTS.includes(name));
    expect(crossed.map((name) => `${name}: ${light[name]} in light, ${dark[name]} in dark`)).toEqual([]);
  });
  it('a surface is no text\'s token, a text no surface\'s, and a ring neither', () => {
    // What a token is for, by its name: the words on something, or the something. One may alias a step of a ramp, or a
    // token of its own kind, and never one of the other kind.
    const text = (name: string) => /(^|\.)(foreground|label)(-|$)|-foreground(-|$)|-text$/.test(name.replace(/^(charts\.)?color\./, ''));
    const surface = (name: string) => /(^|\.)(background|card|popover|muted|accent|secondary|primary|raised|sidebar|well|surface)$|tooltip-surface|^surface\./.test(name.replace(/^(charts\.)?color\./, '').replace(/^(?=page|card|raised|screen)/, ''));
    const wrong = Object.entries({ ...light, ...Object.fromEntries(Object.entries(dark).map(([name, alias]) => [name + ' (dark)', alias])) })
      .filter(([name, alias]) => { const n = name.replace(' (dark)', ''); return (surface(n) && text(alias)) || (text(n) && surface(alias)) || (n === 'color.ring' && (text(alias) || surface(alias))); });
    expect(wrong.map(([name, alias]) => `${name} is ${alias}`)).toEqual([]);
  });
});
