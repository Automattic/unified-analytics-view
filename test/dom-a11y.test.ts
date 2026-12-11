// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { UaBoard, UaView, defineUaBoard, defineUaView } from '@unified-analytics/dom';
import { boardSamples, catalog, moreSamples, runQuery, samples } from '@unified-analytics/fixtures';
import { registerPartitionPainter } from '@unified-analytics/partition/dom';
import type { Query, Spec, Where } from '@unified-analytics/core';
import { DOTS_CSS } from '../packages/dom/src/dots.ts';

// What a view owes a reader who does not see it or does not point at it, where a document with no layout can hold it
// (docs/accessibility-audit.md). This document lays nothing out, so everything in it is given a box: a point with no
// box is no option (keys.ts), and a view would have none.
defineUaView(); defineUaBoard(); registerPartitionPainter();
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

describe('a view that is handed focus', () => {
  it('puts it on its one tab stop, choosing nothing, or on its figure where it has none, and only while it holds it', async () => {
    const list = await drawn({ spec: all.pages!.spec, result: runQuery(all.pages!.spec.query), catalog });
    list.focus();
    expect(list.shadowRoot!.activeElement!.getAttribute('role')).toBe('listbox');
    expect(list.shadowRoot!.querySelector('[data-focus]')).toBeNull();
    // The number alone is no stop: its figure takes focus, named by the view's title, and is no stop once focus leaves it.
    const number = await drawn({ spec: all.total!.spec, result: runQuery(all.total!.spec.query), catalog });
    number.focus();
    const fig = number.shadowRoot!.querySelector('figure')!;
    expect(number.shadowRoot!.activeElement).toBe(fig);
    expect(fig.getAttribute('aria-label')).toBe('Page views');
    // Focus goes on to the page (and not into another view: happy-dom cannot say a root's activeElement that is in a sibling's).
    const next = document.body.appendChild(document.createElement('button'));
    next.focus();
    await new Promise((r) => setTimeout(r));
    expect(fig.hasAttribute('tabindex')).toBe(false);
    list.remove(); number.remove(); next.remove();
  });
});

describe('a board that hands focus back', () => {
  it('hands it to the view a key names', async () => {
    const el = document.body.appendChild(new UaBoard());
    await new Promise((done) => { el.addEventListener('ua-drawn', done, { once: true }); Object.assign(el, { board: boardSamples.traffic!.board, catalog, run: (q: Query) => runQuery(q) }); });
    // A nested shadow root's activeElement is beyond happy-dom, so where focus went is read off the event it sends.
    const went: string[] = [];
    el.shadowRoot!.addEventListener('focusin', (e) => { const at = e.composedPath()[0] as Element; went.push(at.closest('.uab-card')?.getAttribute('data-key') ?? (at.getRootNode() as ShadowRoot).host.closest('.uab-card')!.getAttribute('data-key')! + ' ' + (at.getAttribute('role') ?? at.localName)); });
    expect(el.focusView('Top pages')).toBe(true);
    expect(el.focusView('Visitors')).toBe(true);
    expect(el.focusView('No such view')).toBe(false);
    expect(went).toEqual(['Top pages listbox', 'Visitors figure']);
    el.remove();
  });
});
