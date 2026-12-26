import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONTAINER_RULES, FIT_RULES } from '@unified-analytics/core';
import { compileFitRules, paintVar, token } from '@unified-analytics/dom';
import { GEO_RULES } from '@unified-analytics/geo';
import { geoPainter } from '@unified-analytics/geo/dom';
import { KEYS_CSS } from '../packages/dom/src/keys.ts';
import { LAYOUTS } from '../packages/dom/src/layouts/index.ts';
import { MOTION_CSS } from '../packages/dom/src/motion.ts';
import { FACES, FOCUS, HOVER, NAMED, SELECTED, TOKENS, UNTHEMED } from '../packages/dom/src/tokens.ts';
import { BASE_CSS, FACET_CSS, FALLBACK_CSS, SURFACE_CSS } from '../packages/dom/src/view.ts';
import { ROOT } from '../packages/tokens/src/generate.ts';

// The element depends on core alone, so it and the token package meet only in the names of custom properties.
// This is what holds the two lists to each other.
type Tree = { [key: string]: Tree | unknown };
const leaves = (tree: Tree, path: string[] = []): string[] => Object.entries(tree).flatMap(([key, v]) =>
  key.startsWith('$') ? [] : v && typeof v === 'object' && '$value' in v ? [path.concat(key).join('-')] : leaves(v as Tree, path.concat(key)));
// The light theme's declarations, with each alias into another tier followed to its value. A fluid size is the
// widest end of its clamp, in px.
const declared = new Map([...readFileSync(join(ROOT, 'generated/tokens.css'), 'utf-8').split('\n}')[0]!.matchAll(/^\s*--([a-z0-9-]+): ([^;]+);/gm)].map((m) => [m[1]!, m[2]!]));
const resolve = (value: string): string => {
  const v = value.replace(/var\(--([a-z0-9-]+)\)/g, (_, name: string) => resolve(declared.get(name) ?? 'undefined --' + name));
  const clamp = /^clamp\(.*, ([\d.]+)rem\)$/.exec(v);
  return clamp ? +(+clamp[1]! * 16).toFixed(2) + 'px' : v;
};
const tier = leaves(JSON.parse(readFileSync(join(ROOT, 'config/charts.tokens.json'), 'utf-8')).charts);

const painters = [...Object.values(LAYOUTS).filter((p) => p.layout !== 'geo'), geoPainter];
const compiled = compileFitRules([...FIT_RULES, ...GEO_RULES], Object.fromEntries(painters.map((p) => [p.layout, p.fit ?? {}])));
const css = [BASE_CSS, FALLBACK_CSS, FACET_CSS, MOTION_CSS, KEYS_CSS, ...painters.map((p) => p.css), compiled].join('\n');

describe('the public tokens', () => {
  it('are all declared by the token package\'s charts tier, which declares nothing the element cannot read', () => {
    expect(Object.keys(TOKENS).filter((name) => !tier.includes(name))).toEqual([]);
    expect(tier.filter((name) => !Object.hasOwn(TOKENS, name) && !NAMED.test(name))).toEqual([]);
  });
  it('are the only properties of the page\'s that a stylesheet of the element reads', () => {
    const read = [...new Set([...css.matchAll(/--ua-charts-([a-z0-9-]+)/g)].map((m) => m[1]!))];
    // The first series' colour is the one a scene's name for a paint that a stylesheet reads: a plot with no key to
    // its colours is drawn in it.
    expect(read.filter((name) => !Object.hasOwn(TOKENS, name))).toEqual(['color-series-1', 'color-series-1-soft']);
    expect(read.filter((name) => !Object.hasOwn(TOKENS, name) && !NAMED.test(name))).toEqual([]);
    // Each is read with a fallback, so a page that loads no tokens still gets a view.
    expect(css.match(/var\(--ua-charts-[a-z0-9-]+\)/g)).toBeNull();
  });
  it('fall back to what the token package gives them, but for the ones that differ on purpose', () => {
    const own = (name: string) => Object.keys(UNTHEMED).some((start) => name.startsWith(start));
    const drift = Object.entries(TOKENS).filter(([name, value]) => !own(name) && resolve('var(--ua-charts-' + name + ')') !== value);
    expect(drift.map(([name, value]) => `${name}: ${value}, the token package ${resolve('var(--ua-charts-' + name + ')')}`)).toEqual([]);
    expect(Object.keys(UNTHEMED).filter((start) => !Object.keys(TOKENS).some((name) => name.startsWith(start)))).toEqual([]);
  });
  it('fall back to no size in rem, nor do the surface layouts: a container\'s type sizes a view, never the page\'s root (Decided 82)', () => {
    expect(Object.entries(TOKENS).filter(([, value]) => /\drem\b/.test(value))).toEqual([]);
    expect(SURFACE_CSS).not.toMatch(/\drem\b/);
  });
  it('fall back to the value in the table, or to the one a part gives in its place', () => {
    expect(token('border-radius-bar')).toBe('var(--ua-charts-border-radius-bar, calc(var(--uav-em) * 0.125))');
    expect(token('border-radius-bar', '3px')).toBe('var(--ua-charts-border-radius-bar, 3px)');
    expect(() => token('border-radius-pill')).toThrow(/Add it to TOKENS/);
  });
  it('fall back to one value wherever a stylesheet reads them: a bar is as round with no theme in a list as in a plot', () => {
    const count = (s: string) => css.split(s).length - 1;
    expect(Object.keys(TOKENS).filter((name) => count('var(--ua-charts-' + name + ', ') !== count(token(name)))).toEqual([]);
  });
  it('are what a scene\'s paint tokens read, by the table or by name', () => {
    expect(paintVar('ink.muted')).toBe('var(--ua-charts-color-label-secondary, GrayText)');
    expect(paintVar('delta.bad')).toBe('var(--ua-charts-color-delta-bad, var(--ua-charts-color-trend-down, currentColor))');
    for (const paint of ['series.2', 'seq.10', 'seq.none', 'div.5']) expect(NAMED.test(paintVar(paint).slice(16, paintVar(paint).indexOf(',')))).toBe(true);
  });
});

describe('a rule that looks past a :has()', () => {
  // Chromium keeps the subjects of all such rules together. When anything a :has() asks after changes, a row pointed
  // at, a mark selected, it styles again every element in the view that is any of them. So a subject says what it is,
  // by a class or an attribute: a bare tag is every element of it, and a long list has thousands of spans.
  const parted = (s: string, at: RegExp) => { let depth = 0; const out = ['']; for (const c of s) { if (c === '(' || c === '[') depth++; else if (c === ')' || c === ']') depth--; if (!depth && at.test(c)) out.push(''); else out[out.length - 1] += c; } return out.map((part) => part.trim()).filter(Boolean); };
  const selectors = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{};]+)\{/g)].map((m) => m[1]!.trim()).filter((s) => !s.startsWith('@')).flatMap((s) => parted(s, /,/));
  const past = selectors.map((s) => ({ s, compounds: parted(s, /[\s>+~]/) })).filter(({ compounds }) => compounds.slice(0, -1).some((c) => c.includes(':has(')));

  it('has a subject with a class or an attribute, and never a bare tag', () => {
    expect(past.length).toBeGreaterThan(3);
    expect(past.filter(({ compounds }) => !/[.[]/.test(compounds.at(-1)!)).map(({ s }) => s)).toEqual([]);
  });
});

describe('sizes', () => {
  // A size is in em, of the view's type or of the face it stands by, or in a unit of its container: a view set in
  // larger type is larger throughout, and gives way sooner. What is in px is what a px is for.
  it('are in px only where a px is what is meant: a stroke, a hairline, nothing, and what a number\'s dots fall back to', () => {
    // A token's fallback is the token's own (TOKENS): a stroke's width, a radius, a shadow.
    const own = css.replace(/var\(--ua-charts-[a-z0-9-]+, (?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, 'token');
    const px = [...new Set([...own.matchAll(/[0-9.]+px/g)].map((m) => m[0]))].sort((x, y) => parseFloat(x) - parseFloat(y));
    // Nothing (0px), the hair that tips a comparison one way (0.01px), the half px a query is read under, a hairline,
    // and the cell of a number set in dots where an engine cannot round its em to a px (dots.ts). A custom mark's painter is held to the same by
    // its own constants: a treemap keeps a hairline between its boxes, and nothing else, in px.
    expect(px).toEqual(['0px', '0.01px', '0.5px', '1px', '4px']);
    const where = (v: string) => [...new Set([...own.matchAll(new RegExp('([a-z-]+): [^;{}]*?(?<![0-9.])' + v + '[^;{}]*', 'g'))].map((m) => m[1]!))].sort();
    expect(where('4px')).toEqual(['--uav-u']);
  });
  it('are of the view\'s own em where one face must line up with another', () => {
    // A registered length, set where the view's face is and handed down as a size (motion.ts): a cell's padding under a
    // header in another face, a swatch beside text of any size, a dot under its label.
    expect(BASE_CSS).toContain('--uav-em: 1em;');
    expect(css).toContain('padding-inline: calc(var(--uav-em) * 0.6);');
  });
});

describe('the focus outline', () => {
  // The holder that has focus and the mark chosen in it wear one outline, in every layout. Only where it sits differs.
  it('and the pointer\'s hairline are the only outlines any stylesheet of the element draws', () => {
    const drawn = [...new Set([...css.matchAll(/outline: ([^;]+);/g)].map((m) => m[1]!))];
    expect(drawn.sort()).toEqual(['none', 'var(--ua-charts-stroke-width-focus, 2px) solid var(--ua-charts-color-focus, Highlight)', 'var(--ua-charts-stroke-width-rule, 1px) solid var(--ua-charts-color-label, CanvasText)']);
    // And three places for them: a pixel clear of a mark, inside a box, and a pixel clear of the frame of a mark that is selected.
    expect([...new Set([...css.matchAll(/outline-offset: ([^;]+);/g)].map((m) => m[1]!))].sort()).toEqual(['1px', 'calc(-1 * var(--ua-charts-stroke-width-focus, 2px))', 'calc(var(--ua-charts-stroke-width-selected, 2px) + 1px)']);
  });
  it('is on every holder that takes focus, and on the mark the keys chose in each kind of holder', () => {
    expect(css).toContain(`:is([data-hits], .uav-cells):focus-visible { ${FOCUS.inside} }`);
    // A list's rows and a row's bar are painted over an outline of the box that holds them, so there it is a box of its own, on top.
    expect(css).toContain('.uav-rows::after, .uav-row::after { content: ""; position: absolute; inset: 0; pointer-events: none; border-radius: inherit; }');
    expect(css).toContain(`.uav-rows:focus-visible::after, .uav-row[data-focus]::after { ${FOCUS.inside} }`);
    expect(css).toContain('.uav-rows { position: relative;');
    expect(css).toContain(`:is(.uav-bars, .uav-dots, .uav-points, .uav-band, .uav-cells) [data-focus] { ${FOCUS.around} }`);
    // An arc and a region are shapes, so the outline is the shape's own edge, at the same width and colour.
    expect(css).toContain(`svg[data-hits] path[data-focus] { ${FOCUS.stroke} }`);
    expect(css).toContain(`.uav[data-layout="geo"] .uav-plot path[data-focus] { ${FOCUS.stroke} }`);
    expect(css).toContain(`.uav[data-layout="geo"] .uav-plot:has(.uav-regions:focus-visible) { ${FOCUS.inside} }`);
  });
  // A reader who tabs to a view must be able to tell where focus is from where the mouse was left.
  it('is never what the pointer\'s mark wears: that is told by the rest standing back, and a row by a tint', () => {
    expect(css).toContain(`.uav-row[data-interaction] { ${HOVER.row} }`);
    // Nothing is drawn round the pointer's mark, in any layout or custom mark: no rule for Hover alone draws an outline
    // or an edge, but on a place with no paint of its own to bring out.
    const drawn = [...css.replace(/\/\*[^]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1]!.includes('[data-interaction]') && !m[1]!.includes('[data-focus]') && /outline:|stroke:/.test(m[2]!)).map((m) => m[1]!.trim());
    expect([...new Set(drawn)].sort()).toEqual(['.uav-points i[data-bare][data-interaction]', '.uav-radial svg path[data-bare][data-interaction]']);
    // The rest stand back by one rule, and the change takes a moment unless the reader asks for less motion.
    expect(css).toContain('.uav-body [data-emphasis="dimmed"] { opacity: calc(var(--uav-o, 1) * var(--ua-charts-opacity-dim, 50%)) !important; }');
    expect(css).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\s*\.uav:not\(\[data-moving\]\) \.uav-body :is\(i, path, \[role="gridcell"\], \[role="treeitem"\]\) \{ transition: opacity /);
    for (const part of Object.values(HOVER)) expect(part).not.toContain('focus');
    // Every rule that draws either names how the mark was chosen: Focus or Hover. One that named both would draw for both.
    expect(css.match(/:is\(\[data-interaction\], \[data-focus\]\) \{ (outline|stroke|background):/g)).toBeNull();
  });
});

describe('the frame of what is selected', () => {
  // A stylesheet's rules, as the selector of each and what it declares.
  const rulesOf = (sheet: string) => [...sheet.replace(/\/\*[^]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1]!.trim(), says: m[2]! }));
  const rules = rulesOf(css), own = rulesOf(KEYS_CSS.slice(KEYS_CSS.indexOf('/* Selected:')));
  it('is drawn only where the state is, so a view with nothing selected is as it was', () => {
    // Every rule written for the state, and every rule anywhere that reads the frame's width, asks for the state in each of its selectors.
    expect(own.length).toBeGreaterThan(10);
    for (const r of [...own, ...rules.filter((r) => r.says.includes('--ua-charts-stroke-width-selected'))]) for (const one of r.selector.split(/,(?![^(]*\))/)) expect(one).toContain('[data-selected]');
  });
  // Emphasis is relayed onto an atom and never inferred from another (docs/component-states-plan.md).
  it('sets nothing back: no rule is for an atom that is not selected, and none of the state\'s changes an opacity', () => {
    // The one `:not` of the state is for a selected thing inside a selected thing, which is framed once.
    expect(rules.filter((r) => r.selector.replaceAll(':not([data-selected] *)', '').includes(':not([data-selected]')).map((r) => r.selector)).toEqual([]);
    expect(rules.filter((r) => r.selector.includes('[data-selected]') && r.says.includes('opacity')).map((r) => r.selector)).toEqual([]);
  });
  it('is said once, by what a thing is and never by its layout', () => {
    expect(rules.filter((r) => r.selector.includes('[data-selected]') && r.selector.includes('data-layout')).map((r) => r.selector)).toEqual([]);
    for (const p of painters) expect(p.css).not.toContain('data-selected');
    // Round a mark that stands free, inside a box that lies against the next, over what a row or a box holds, and as a shape's edge.
    expect(KEYS_CSS).toContain(`:is(.uav-bars, .uav-dots, .uav-points) [data-selected] { ${SELECTED.around}`);
    expect(KEYS_CSS).toContain(`.uav-band > [data-selected], [role="gridcell"][data-selected], .uav-swatch[data-selected], .uav-swatch-before[data-selected]::before { ${SELECTED.inside} }`);
    // A point of a line is a line where its value stands, and a run of them a frame from the first line to the last.
    expect(KEYS_CSS).toContain(`.uav-hits > [data-selected]::after { content: ""; position: absolute; inset-block: 0; box-sizing: border-box; pointer-events: none;\n  inset-inline-start: calc(var(--uav-c) * 100% - ${SELECTED.width} / 2); inline-size: 0; border-inline-start: ${SELECTED.edge}; }`);
    expect(KEYS_CSS).toContain(`.uav-row[data-selected]::after { border: ${SELECTED.edge}; }`);
    expect(KEYS_CSS).toContain(`[role="treeitem"][data-selected]:not([data-selected] *)::after { ${SELECTED.over} }`);
    expect(KEYS_CSS).toContain(`:is([data-hits], .uav-over) > path[data-selected] { ${SELECTED.stroke} }`);
  });
  // A list's rows are subgrids of the view's columns. Safari lays out again, on its own, a row whose boxes change, and
  // sizes that row's columns by its own text: its numbers leave their columns and its bar shrinks. So the box a row's
  // frame or focus is drawn on, and the list's, is there whatever the row's state, and a state only paints it.
  it('gives a row of a list, and the list, no box that comes and goes with a state', () => {
    const boxed = rules.filter((r) => /\.uav-rows?\b[^,]*::after/.test(r.selector) && /\bcontent:/.test(r.says));
    expect(boxed.length).toBeGreaterThan(0);
    for (const r of boxed) for (const one of r.selector.split(/,(?![^(]*\))/)) if (/\.uav-rows?\b/.test(one)) expect(one).not.toMatch(/\[data-(selected|focus|interaction|emphasis)\]|:focus|:hover/);
  });
  // An atom may be selected and held at once, so the frame is drawn with nothing that focus or the pointer's hairline is drawn with.
  it('is no outline and no tint, in the label\'s colour at a width of its own, and is worn with focus or the pointer', () => {
    for (const part of [SELECTED.around, SELECTED.inside, SELECTED.over, SELECTED.edge]) {
      expect(part).not.toMatch(/outline|background/);
      expect(part).toContain('var(--ua-charts-stroke-width-selected, 2px)'); expect(part).toContain('var(--ua-charts-color-label, CanvasText)');
    }
    expect(SELECTED.stroke).toBe('stroke: var(--ua-charts-color-label, CanvasText); stroke-width: var(--ua-charts-stroke-width-selected, 2px); vector-effect: non-scaling-stroke;');
    // Focus and the hairline stand a pixel clear of the frame round a free mark, and a row's frame steps in to leave focus the edge.
    expect(KEYS_CSS).toContain(`:is(.uav-bars, .uav-dots, .uav-points) [data-selected]:is([data-interaction], [data-focus]) { outline-offset: calc(${SELECTED.width} + 1px); }`);
    expect(KEYS_CSS).toContain(`:is(.uav-row, [role="treeitem"])[data-selected][data-focus]::after { inset: calc(${FOCUS.width} + 1px); }`);
  });
});

describe('the readout', () => {
  // A row that says its value has said what the readout would. A mark read against an axis has said no number.
  it('waits to appear only where a row says its own value', () => {
    expect(css).toContain('.uav:has(.uav-row > .uav-f-value) > .uav-readout { transition: visibility 0s var(--ua-charts-motion-delay-tooltip, 500ms); }');
    expect(css).toContain('@starting-style { .uav:has(.uav-row > .uav-f-value) > .uav-readout { visibility: hidden; } }');
    expect(new Set(css.match(/[^\n}]*\.uav-readout \{ transition:/g)).size).toBe(1);
  });
});

describe('the faces', () => {
  // A face is worked out once, on the children of the view, so that cqi in a fluid token is the view's width
  // wherever the face is read. Inside the plot, which is a container itself, the token would give another size.
  it('are each set from their token where the view is their container, and read from there', () => {
    for (const face of FACES) expect(BASE_CSS).toContain(`--uav-font-${face}: var(--ua-charts-font-size-${face}, ${TOKENS['font-size-' + face]});`);
    expect(BASE_CSS).toContain('.uav, .uav-ruler, .uav-error, .uav-facets { --uav-font-tick:');
    // But for the view itself, which is set in its label face: it is the container its fit rules ask, and an em there
    // is the size a need follows. Its children's faces are not there to be read.
    expect(css.match(/font-size: [^;]*--ua-charts-[^;]*/g)).toEqual(['font-size: var(--ua-charts-font-size-label, ' + TOKENS['font-size-label'] + ')']);
    expect(BASE_CSS).toContain(':host { display: block; container: uav-view / inline-size; font-size: var(--ua-charts-font-size-label, ');
  });
  it('are the only sizes text is set in, but for the number in a donut\'s hole, which follows its circle', () => {
    const sized = [...new Set([...css.matchAll(/font-size: ([^;]+);/g)].map((m) => m[1]!))].filter((v) => !/^var\(--uav-font-[a-z-]+\)$/.test(v) && !v.includes('--ua-charts-font-size-label'));
    // A view inside another is set in that one's face (view.ts), and the hole's least is in the view's em.
    expect(sized).toEqual(['clamp(1.05em, 18cqi, var(--uav-font-display-small))', 'inherit']);
  });
  it('carry their line with them: no line of text is a height in px', () => {
    expect(css.match(/line-height: [^;]*px/g)).toBeNull();
  });
});
