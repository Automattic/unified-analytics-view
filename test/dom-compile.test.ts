import { afterEach, describe, expect, it, vi } from 'vitest';
import { CONTAINER_RULES, FIT_RULES, arranged, queried, type FitRule, type Spec } from '@unified-analytics/core';
import { UaView, check as checked, compileFitRules, defineUaView } from '@unified-analytics/dom';
import { catalog, moreSamples, runQuery, samples, scenarios } from '@unified-analytics/fixtures';
import { GEO_RULES } from '@unified-analytics/geo';
import { geoPainter } from '@unified-analytics/geo/dom';
import { LAYOUTS, painterOf } from '../packages/dom/src/layouts/index.ts';
import { BASE_CSS, FALLBACK_CSS, check, rulesOver } from '../packages/dom/src/view.ts';

// The compiler is string work, so it is held here with no DOM. What the browser makes of the CSS is checked on the bench.
const only = (layout: string, id: string) => FIT_RULES.filter((r) => r.layout === layout && r.id === id);
/** The rules a container query can ask: every one but those whose need is the content's own. */
const ASKED = FIT_RULES.filter(queried);

describe('compileFitRules', () => {
  // The view is set in its label face and its plot inherits that, so an em in a query on either is the size of the
  // view's type. Core's fitTo() is the same reading with no browser.
  it('asks every need in em, of the view and of its plot, so that it follows the type', () => {
    for (const r of ASKED) for (const [axis, px] of Object.entries(r.needs)) {
      const css = compileFitRules([r]);
      expect(css, r.layout + ' ' + r.id).toContain('@container uav-' + r.container + ' (' + axis + '-size < ' + 'calc(' + +px.toFixed(4) + 'em - 0.5px)) {');
    }
  });
  it('writes one @container block per need, never an "or" across both axes', () => {
    const css = compileFitRules(only('cartesian', 'axes'));
    expect(css).toBe([
      '/* cartesian axes */',
      '@container uav-view (inline-size < calc(21em - 0.5px)) {',
      '  .uav[data-layout="cartesian"] :is(.uav-x-axis, .uav-y-axis, .uav-y-axis-2, .uav-grid, [data-axis="2"], .uav-size) { display: none; }',
      '  .uav[data-layout="cartesian"] .uav-number { display: block; }',
      '  .uav[data-layout="cartesian"] { --uav-arrange: side; --uav-dots: one; }',
      '}',
      '/* cartesian axes */',
      '@container uav-view (block-size < calc(9em - 0.5px)) {',
      '  .uav[data-layout="cartesian"] :is(.uav-x-axis, .uav-y-axis, .uav-y-axis-2, .uav-grid, [data-axis="2"], .uav-size) { display: none; }',
      '  .uav[data-layout="cartesian"] .uav-number { display: block; }',
      '  .uav[data-layout="cartesian"] { --uav-arrange: side; --uav-dots: one; }',
      '}',
    ].join('\n'));
    expect(compileFitRules(FIT_RULES)).not.toMatch(/\bor\b/);
  });

  it('maps roles to data-role, on the plot container', () => {
    expect(compileFitRules(only('cartesian', 'secondary'))).toContain(
      '@container uav-plot (block-size < calc(6.75em - 0.5px)) {\n  .uav[data-layout="cartesian"] :is([data-role="comparison"], [data-role="reference"], [data-role="context"]) { display: none; }\n}');
  });

  it('maps the middle tick to the ranked x label, and a rule to a bare figure', () => {
    expect(compileFitRules(only('cartesian', 'mid-tick'))).toBe(
      '/* cartesian mid-tick */\n@container uav-view (inline-size < calc(28.5em - 0.5px)) {\n  .uav[data-layout="cartesian"] .uav-x-axis [data-rank] { display: none; }\n}');
  });

  it('writes a set with nothing hidden, as the key to sizes has', () => {
    expect(compileFitRules(only('cartesian', 'size'))).toBe(['inline-size < calc(24em', 'block-size < calc(12em'].map((need) =>
      '/* cartesian size */\n@container uav-view (' + need + ' - 0.5px)) {\n  .uav[data-layout="cartesian"] { --uav-size-key: most; }\n}').join('\n'));
  });

  it('adds what a layout says changes with a rule, under the same condition', () => {
    const css = compileFitRules(only('cartesian', 'marks'), { cartesian: { marks: { '': 'grid-template: none;', '.uav-body': 'display: none;' } } });
    const fig = '.uav[data-layout="cartesian"]';
    expect(css.split('\n').slice(0, 6)).toEqual([
      '/* cartesian marks */', '@container uav-view (inline-size < calc(11.4em - 0.5px)) {',
      '  ' + fig + ' :is(.uav-plot, .uav-points, .uav-point-labels, .uav-x-axis, .uav-y-axis, .uav-y-axis-2, .uav-labels, .uav-legend, .uav-ramp, .uav-size, .uav-unit-key) { display: none; }', '  ' + fig + ' .uav-number { display: block; }',
      '  ' + fig + ' { grid-template: none; }', '  ' + fig + ' .uav-body { display: none; }',
    ]);
  });

  // A page may name a container of its own "view" or "plot". Ours are `uav-view` and `uav-plot`, so its does not answer our queries.
  it('names its containers uav-view and uav-plot wherever one is declared or queried', () => {
    const painters = [...Object.values(LAYOUTS).filter((p) => p.layout !== 'geo'), geoPainter];
    const compiled = compileFitRules([...FIT_RULES, ...GEO_RULES], Object.fromEntries(painters.map((p) => [p.layout, p.fit ?? {}])));
    const css = [BASE_CSS, FALLBACK_CSS, ...painters.map((p) => p.css), compiled].join('\n');
    expect(css).toContain(':host { display: block; container: uav-view / inline-size;');
    expect(css).toContain('container: uav-plot / size;');
    expect(compiled).toContain('@container uav-plot (');
    expect(css.match(/@container (?!uav-(view|plot) \()[^{]*/g)).toBeNull();
    expect(css.match(/container(-name)?:\s*(?!\s|uav-(view|plot)\b)[^;]*/g)).toBeNull();
  });
  it('handles every default rule a query can ask, in order, one block per need', () => {
    const css = compileFitRules(FIT_RULES);
    const needs = ASKED.reduce((n, r) => n + Object.keys(r.needs).length, 0);
    expect(css.match(/@container /g)).toHaveLength(needs);
    expect(css.match(/\/\* (\w+ [\w-]+) \*\//g)!.filter((c, i, a) => c !== a[i - 1])).toEqual(FIT_RULES.filter((r) => queried(r) || arranged(r)).map((r) => '/* ' + (r.layout ?? r.mark) + ' ' + r.id + ' */'));
    for (const r of ASKED) for (const part of r.show ?? []) expect(css).toContain('.uav-' + part + ' { display: block; }');
  });
  // A need that is the content's own is no number of em, and no query holds one: the number's rules are applied by the
  // measured pass, which hands core what the ruler read, and a list's whole rows by the list's own stylesheet.
  // A rule of the number with its marks is the content's too, and yet takes parts and sets switches as a layout's rule
  // does. No query can ask it, so it answers to a word: the figure names the rules that hold, as the pass reads them off fitTo().
  it('compiles a rule of the number with its marks to answer to the figure\'s word that it holds, and to no query', () => {
    const own = FIT_RULES.filter(arranged), css = compileFitRules(own, { cartesian: { beside: { '': 'grid-template: none;', '.uav-number': 'margin: 0;' } } });
    expect(own.map((r) => r.id)).toEqual(['beside', 'under']);
    expect(css).not.toContain('@container');
    expect(css.split('\n')).toEqual([
      '/* cartesian beside */',
      '.uav[data-layout="cartesian"][data-held~="beside"] { --uav-arrange: over; grid-template: none; }',
      '.uav[data-layout="cartesian"][data-held~="beside"] .uav-number { margin: 0; }',
      '/* cartesian under */',
      expect.stringMatching(/^\.uav\[data-layout="cartesian"\]\[data-held~="under"\] :is\(\.uav-plot, .*\) \{ display: none; \}$/),
      '.uav[data-layout="cartesian"][data-held~="under"] .uav-number { display: block; }',
    ]);
  });
  it('passes over a rule whose need is the content\'s own: the number\'s, a list\'s whole rows and what stands under them', () => {
    const own = FIT_RULES.filter((r) => !queried(r));
    expect(own.map((r) => r.id)).toEqual(['beside', 'under', 'value', 'short', 'delta', 'note', 'number', 'others', 'whole-rows']);
    expect(compileFitRules(own.filter((r) => !arranged(r)))).toBe('');
    expect(compileFitRules(FIT_RULES)).not.toMatch(/uav-rows \(|data-layout="none"|uav-prose/);
  });

  it('refuses a name that would escape its selector, and says what a name is', () => {
    const bad: FitRule = { id: 'x', layout: 'cartesian', container: 'view', needs: { inline: 100 }, hide: ['plot } :host { display: none'] };
    expect(() => compileFitRules([bad])).toThrow(/not a name\. Use letters, digits/);
    expect(() => compileFitRules([{ ...bad, hide: [], needs: { inline: '1px) or (x' as unknown as number } }])).toThrow(/as a number of em/);
  });

  it('a rule of no layout is its mark\'s in whatever layout draws it, and one of neither is refused', () => {
    const forDots: FitRule = { id: 'dots', mark: 'dot', container: 'view', needs: { inline: 15 }, hide: ['legend'] };
    expect(compileFitRules([forDots])).toBe('/* dot dots */\n@container uav-view (inline-size < calc(15em - 0.5px)) {\n  .uav:where([data-marks~="dot"]) .uav-legend { display: none; }\n}');
    expect(() => compileFitRules([{ ...forDots, mark: undefined }])).toThrow('Fit rule "dots" names no layout. Give "layout", or "mark" for a rule that is its mark\'s in whatever layout draws it.');
  });

  it('says how to write a list given as a bare value, and a rule with no needs', () => {
    const axes = FIT_RULES[0]!;
    expect(() => compileFitRules([{ ...axes, hide: 'x-axis' as unknown as string[] }])).toThrow(/gives "hide" as "x-axis"\. It is a list: write \["x-axis"\]/);
    expect(() => compileFitRules([{ ...axes, needs: undefined as unknown as FitRule['needs'] }])).toThrow(/has no "needs"\. Give the room its part needs/);
  });
});

// The element's own checks are plain functions, so they are held here too. The element itself is checked on the bench.
describe('defining <ua-view>', () => {
  afterEach(() => vi.unstubAllGlobals());
  const page = (defined: unknown) => { const define = vi.fn(), warn = vi.fn(); vi.stubGlobal('customElements', { get: () => defined, define }); vi.stubGlobal('console', { ...console, warn }); return { define, warn }; };
  it('says so where another copy of the library has defined it, and names the fix: nothing else would tell a page it has two', () => {
    const { define, warn } = page(class Other {});
    defineUaView();
    expect(define).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toMatch(/<ua-view> is already defined on this page by another copy of this library.*Load one copy: have every bundle take "@unified-analytics\/dom" from the same place\./);
  });
  it('is quiet where this copy has defined it already: defining twice is defining once', () => {
    const { define, warn } = page(UaView);
    defineUaView();
    expect(define).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
  it('and a host can check a view\'s inputs itself: the package gives the element\'s own check', () => {
    expect(checked).toBe(check);
  });
});

describe('what <ua-view> checks before it paints', () => {
  const trend = samples.trend!.spec, result = runQuery(trend.query);
  it('says how to write a list that a spec gives as a bare value', () => {
    expect(() => check(trend, result, catalog)).not.toThrow();
    expect(() => check({ ...trend, query: { ...trend.query, by: 'date.day' } } as unknown as Spec, result, catalog)).toThrow(/"query\.by" as "date\.day"\. It is a list/);
    expect(() => check({ ...trend, query: { ...trend.query, metrics: 'visitors' } } as unknown as Spec, result, catalog)).toThrow(/"query\.metrics" as "visitors"/);
  });
  it('takes only the catalog\'s own names for a metric or a dimension', () => {
    expect(() => check({ query: { metrics: ['constructor'] } }, result, catalog)).toThrow(/no metric "constructor"\. It has: visitors, pageviews, present/);
    expect(() => check({ ...trend, query: { ...trend.query, by: ['toString'] } }, result, catalog)).toThrow(/no dimension "toString"/);
  });
  it('takes a result that answers the query, and says which field one that does not is missing', () => {
    const pages = samples.pages!.spec, all = { ...samples, ...moreSamples };
    // Nothing the fixtures answer is turned away, in any data state: no rows, no prior period, a companion left out.
    for (const s of scenarios) for (const [name, { spec }] of Object.entries(all)) expect(() => check(spec, runQuery(spec.query, s), catalog), name + ', ' + s).not.toThrow();
    const none = { ...result, rows: [] };
    const table: [Spec, typeof result, RegExp | null][] = [
      [trend, result, null],
      [trend, none, null],
      [trend, runQuery(trend.query, 'no-prior'), null],
      [pages, result, /does not carry the query's "page" field: its rows have date\.day, partial, visitors, visitors@previous\. Pass what this spec's query returned.*view\.inputs = \{ spec, result \}/],
      [{ query: { ...trend.query, metrics: ['pageviews'] } }, result, /does not carry the query's "pageviews" field: its rows have/],
      [{ query: { ...trend.query, metrics: ['pageviews'] } }, none, /does not carry the query's "pageviews" field: its totals have visitors/],
    ];
    for (const [spec, given, error] of table) { const run = expect(() => check(spec, given, catalog)); if (error) run.toThrow(error); else run.not.toThrow(); }
  });
  it('says how to register the painter a custom mark has none of, and asks none of the layouts with no body', () => {
    expect(() => painterOf('blob')).toThrow('No painter is registered for the "blob" layout. Call registerPainter({ layout: "blob", css, paint }) before the view paints.');
    expect(painterOf('cartesian')).toBe(LAYOUTS.cartesian);
    for (const layout of ['none', 'prose']) expect(painterOf(layout), layout).toBeUndefined();
  });
  it('lays a context\'s rules over the defaults one level down, so a size it leaves out is still the default', () => {
    expect(rulesOver({ rows: { rowHeight: 20 } } as never).rows).toEqual({ rowHeight: 20, gap: CONTAINER_RULES.rows.gap });
    expect(rulesOver({ axes: {} } as never).axes).toEqual(CONTAINER_RULES.axes);
    expect(rulesOver({ bare: null } as never).bare).toEqual(CONTAINER_RULES.bare);
    expect(rulesOver()).toEqual(CONTAINER_RULES);
  });
});
