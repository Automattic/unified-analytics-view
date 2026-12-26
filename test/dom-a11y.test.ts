// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { UaView, defineUaView } from '@unified-analytics/dom';
import { catalog, moreSamples, runQuery, samples } from '@unified-analytics/fixtures';
import { registerPartitionPainter } from '@unified-analytics/partition/dom';
import type { Spec, Where } from '@unified-analytics/core';
import { DOTS_CSS } from '../packages/dom/src/dots.ts';
import { adapt, type ApiResult } from '@unified-analytics/spacefast';
import trends from './fixtures/spacefast/trends.response.json';

// What a view owes a reader who does not see it or does not point at it, where a document with no layout can hold it
// (docs/accessibility-audit.md). This document lays nothing out, so everything in it is given a box: a point with no
// box is no option (keys.ts), and a view would have none.
defineUaView(); registerPartitionPainter();
const box = { left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10, x: 0, y: 0 };
Object.defineProperty(Element.prototype, 'getBoundingClientRect', { configurable: true, value: () => box });
Object.defineProperty(Element.prototype, 'getClientRects', { configurable: true, value: () => [box] });

function drawn(inputs: { spec?: unknown; result?: unknown; catalog?: unknown; rules?: unknown }): Promise<UaView> {
  const view = document.body.appendChild(new UaView());
  return new Promise((done, fail) => {
    const late = setTimeout(() => fail(new Error('the view said nothing in two seconds: state ' + view.getAttribute('state'))), 2000);
    for (const said of ['ua-drawn', 'ua-refused']) view.addEventListener(said, (e) => { if (e.target === view) { clearTimeout(late); done(view); } }, { once: true });
    Object.assign(view, inputs);
  });
}
const again = (view: UaView) => new Promise((r) => view.addEventListener('ua-drawn', r, { once: true }));
const all = { ...samples, ...moreSamples };

describe('what is selected, said', () => {
  it('says the series selected at a point in the point\'s name, where they are not all of them', async () => {
    const spec = all.stacked!.spec as Spec, result = runQuery(spec.query, 'typical'), view = await drawn({ spec, result, catalog });
    const day = result.rows[0]!['date.day'] as string, options = () => [...view.shadowRoot!.querySelectorAll('[data-hits] > [role="option"]')];   // the points, and not the legend's entries, which are options of their own (Decided 88)
    const said = (where: Where | null) => { view.selected = where; return options().map((o) => [o.getAttribute('aria-label')!, o.getAttribute('aria-selected')]); };
    expect(options().length).toBeGreaterThan(1);
    const plain = said(null);
    for (const [name, on] of plain) { expect(name).not.toContain('selected'); expect(on).toBe('false'); }
    // One series at one point: the point is not selected, and says which of its series is.
    const one = said({ 'date.day': day, device: 'Desktop' });
    expect(one[0]).toEqual([plain[0]![0] + '; selected: Desktop', 'false']);
    expect(one.slice(1)).toEqual(plain.slice(1));
    // A whole series: every point says it.
    for (const [name, on] of said({ device: ['Desktop', 'Tablet'] })) { expect(name).toMatch(/; selected: Desktop, Tablet$/); expect(on).toBe('false'); }
    // While a series is chosen in a point the name is that series' own, and says whether that one is selected.
    const holder = view.shadowRoot!.querySelector<HTMLElement>('[data-hits]')!, press = (key: string) => holder.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    press('ArrowRight'); press('ArrowUp');
    expect(options()[0]!.getAttribute('aria-label')).toBe('Sep 8, Desktop: Visitors 217; selected: Desktop');
    press('ArrowUp');
    expect(options()[0]!.getAttribute('aria-label')).toBe('Sep 8, Mobile: Visitors 173');
    press('Escape');
    expect(options()[0]!.getAttribute('aria-label')).toBe(plain[0]![0] + '; selected: Desktop, Tablet');
    // A whole point is selected as an option is, and its name says nothing more.
    expect(said({ 'date.day': day })[0]).toEqual([plain[0]![0], 'true']);
    expect(said(null)).toEqual(plain);
    // Only an option is named: what is not on show is its holder's picture.
    for (const el of holder.querySelectorAll('[role="presentation"]')) expect(el.hasAttribute('aria-label')).toBe(false);
    view.remove();
  });
});

describe('a range that starts inside a bucket, said', () => {
  // The first bucket's rows are incomplete as the last one's are, which is how Spacefast's API answers for 30 days.
  const began = (name: string, time: string) => {
    const spec = all[name]!.spec as Spec, typical = runQuery(spec.query, 'typical'), first = typical.rows.map((r) => String(r[time])).sort()[0];
    return { spec, catalog, result: { ...typical, rows: typical.rows.map((r) => (r[time] === first ? { ...r, partial: true } : r)) } };
  };
  const options = (view: UaView) => [...view.shadowRoot!.querySelectorAll('[data-hits] > [role="option"]')].map((o) => o.getAttribute('aria-label')!);
  const press = (view: UaView, ...keys: string[]) => keys.forEach((key) => view.shadowRoot!.querySelector('[data-hits]')!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })));
  it('is partial at its first point and so far at its last, in the point\'s name and under the crosshair', async () => {
    const view = await drawn(began('trend', 'date.day')), names = options(view), cross = () => [...view.shadowRoot!.querySelectorAll('.uav-cross-y')].map((el) => el.textContent);
    expect([names[0], names[1], names.at(-1)]).toEqual(['Sep 8: Visitors 416 partial, previous period 370', expect.not.stringMatching(/partial|so far/), 'Oct 5: Visitors 175 so far, previous period 405']);
    press(view, 'ArrowRight');
    expect(cross()).toContain('416 partial');
    expect(cross()).toContain('370');                                      // the period before is whole there
    view.remove();
  });
  it('is so of an answer Spacefast\'s API gave for 30 days, which starts inside a day and ends in one still filling', async () => {
    const { query, result, catalog } = adapt(trends.data.results.find((a) => a.id === 'traffic') as unknown as ApiResult);
    const view = await drawn({ spec: { spec: 'view/0', use: 'line', query }, result, catalog }), names = options(view);
    expect([names[0], names.at(-1)]).toEqual(['Sep 7: Page views 108 partial; Visitors 83 partial; Bot traffic 10 partial', 'Oct 7: Page views 337 so far; Visitors 209 so far; Bot traffic 30 so far']);
    expect(names.slice(1, -1).join()).not.toMatch(/partial|so far/);
    view.remove();
  });
  it('is said the same of a point of several series, and of one series chosen there', async () => {
    const view = await drawn(began('stacked', 'date.day')), root = view.shadowRoot!;
    expect(options(view)[0]).toBe('Sep 8: Visitors 416 partial (Desktop 217, Mobile 173, Tablet 26)');
    expect(options(view).at(-1)).toMatch(/^Oct 5: Visitors \d+ so far \(/);
    press(view, 'ArrowRight');
    expect(root.querySelector('.uav-readout')!.textContent).toContain('Sep 8: Visitors 416 partial');
    press(view, 'ArrowUp');
    expect(options(view)[0]).toBe('Sep 8, Desktop: Visitors 217 partial');
    expect(root.querySelector('.uav-readout')!.textContent).toContain('217 partial');
    view.remove();
  });
  it('is said the same of a cell of a grid', async () => {
    const view = await drawn(began('calendar', 'date.week')), cells = [...view.shadowRoot!.querySelectorAll('[role="gridcell"]')].map((c) => c.getAttribute('aria-label')!);
    expect(cells.filter((c) => c.endsWith(' partial')).length).toBeGreaterThan(0);
    expect(cells.filter((c) => c.endsWith(' so far'))).toEqual([]);
    view.remove();
  });
});

describe('a view whose host keeps no selection', () => {
  it('says of nothing whether it is selected, and proposes nothing when a point or a row is activated', async () => {
    for (const name of ['trend', 'pages']) {
      const spec = all[name]!.spec as Spec, view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog, rules: { select: false } }), root = view.shadowRoot!;
      let said = 0;
      view.addEventListener('ua-select', () => said++);
      const options = [...root.querySelectorAll('.uav-body [role="option"]')];
      expect(options.length).toBeGreaterThan(2);
      expect(options.filter((o) => o.hasAttribute('aria-selected'))).toEqual([]);
      const holder = root.querySelector<HTMLElement>('.uav-body [tabindex="0"]')!, press = (key: string) => holder.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      press('ArrowDown'); press('ArrowRight'); press('Enter'); press(' ');
      expect(holder.querySelector('[data-focus]')).not.toBeNull();       // the keys still step, and focus is drawn
      expect(said).toBe(0);
      // And a filter a host sets all the same marks nothing, since nothing would say it to assistive technology.
      const dim = spec.query.by![0]!, value = options[1]!.getAttribute('data-row')!;
      view.selected = { [dim]: value };
      expect(root.querySelectorAll('[data-selected]').length).toBe(0);
      view.remove();
    }
  });
});

describe('the table', () => {
  it('is a tab stop while it is wider or taller than its box, so the keys can scroll it, and no longer', async () => {
    const spec = all.heatmap!.spec as Spec, view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog }), fig = view.shadowRoot!.querySelector<HTMLElement>('.uav')!;
    let wide = 500;
    Object.defineProperty(fig, 'scrollWidth', { configurable: true, get: () => wide });
    Object.defineProperty(fig, 'clientWidth', { configurable: true, get: () => 300 });
    expect(fig.hasAttribute('tabindex')).toBe(false);                       // the marks are showing, and scroll nothing
    let said = again(view); view.toggleAttribute('table', true); await said;
    expect(fig.getAttribute('tabindex')).toBe('0');
    wide = 300; said = again(view); view.result = runQuery(spec.query, 'typical'); await said;
    expect(fig.hasAttribute('tabindex')).toBe(false);
    wide = 500; said = again(view); view.toggleAttribute('table', false); await said;
    expect(fig.hasAttribute('tabindex')).toBe(false);
    view.remove();
  });
  it('keeps the stop while the keyboard is on it, though the table no longer scrolls, and gives it up when focus leaves', async () => {
    const spec = all.heatmap!.spec as Spec, view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog }), fig = view.shadowRoot!.querySelector<HTMLElement>('.uav')!;
    let wide = 500;
    Object.defineProperty(fig, 'scrollWidth', { configurable: true, get: () => wide });
    Object.defineProperty(fig, 'clientWidth', { configurable: true, get: () => 300 });
    let said = again(view); view.toggleAttribute('table', true); await said;
    fig.focus();
    expect(view.shadowRoot!.activeElement).toBe(fig);
    wide = 300; said = again(view); view.result = runQuery(spec.query, 'typical'); await said;
    expect(fig.getAttribute('tabindex')).toBe('0');
    expect(view.shadowRoot!.activeElement).toBe(fig);
    fig.blur(); await new Promise((r) => setTimeout(r));
    expect(fig.hasAttribute('tabindex')).toBe(false);
    view.remove();
  });
  it('is a tab stop as soon as it is drawn, in a view that was its sentence alone until its table was asked for', async () => {
    const spec = all.heatmap!.spec as Spec, view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog }), fig = view.shadowRoot!.querySelector<HTMLElement>('.uav')!;
    // Under the prose the table has no box, and so nothing to scroll: it has one once the pass has taken the prose off.
    Object.defineProperty(fig, 'scrollWidth', { configurable: true, get: () => (fig.getAttribute('data-fit') === 'prose' ? 300 : 500) });
    Object.defineProperty(fig, 'clientWidth', { configurable: true, get: () => 300 });
    fig.setAttribute('data-fit', 'prose');
    const said = again(view); view.toggleAttribute('table', true); await said;
    expect(fig.getAttribute('tabindex')).toBe('0');
    view.remove();
  });
});

describe('a treemap\'s table', () => {
  it('has no heading with nothing in it: a treemap\'s foot is blank under its second dimension', async () => {
    const spec = all.treemap!.spec as Spec, view = await drawn({ spec, result: runQuery(spec.query, 'typical'), catalog });
    const said = again(view); view.toggleAttribute('table', true); await said;
    const heads = [...view.shadowRoot!.querySelectorAll('.uav-table th')];
    expect(heads.length).toBeGreaterThan(3);
    expect(heads.filter((h) => !h.textContent)).toEqual([]);
    expect(view.shadowRoot!.querySelectorAll('.uav-table tfoot td').length).toBe(1 + spec.query.metrics.length);
    view.remove();
  });
});

describe('under forced colours', () => {
  const forced = DOTS_CSS.split('@media (forced-colors: active) {')[1]!;
  it('shows a number in dots as its words wherever it stands, a circle\'s middle among them, and no screen behind them', () => {
    // The middle of a circle sets its screen with a selector of two classes, which the rule that takes the screen away must match.
    expect(DOTS_CSS).toContain('.uav-hole .uav-glyphs { display: inline-flex;');
    expect(forced).toContain('.uav-glyphs, .uav-hole .uav-glyphs { display: none; }');
    // The unlit cells are a tint of the text's colour, and forced colours draw a tint whole.
    expect(forced).toContain('.uav-glyphs::before, .uav-number:has(> b .uav-glyphs)::before { content: none; }');
    expect(forced).toContain('.uav-glyphs-text {');
  });
});
