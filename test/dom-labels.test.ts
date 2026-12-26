// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { settleFree, settleLine, settleStack } from '../packages/dom/src/chrome/label.ts';
import { bindWhole, isCut } from '../packages/dom/src/chrome/label.ts';

// The element's half of the rules every label gives way by (core's labels.ts): what the measured pass writes of what
// core settled, read off sizes it is handed. This document lays nothing out, so each label is given its sizes, and how
// it looks is the bench's capture.

/** A label of `width` px, saying `says`, at a ratio `x` along an x axis, as paintAxes makes one. */
function label(words: string, width: number, says = 'name', anchor = 'middle'): HTMLElement {
  const el = document.createElement('span');
  el.textContent = words; el.dataset.says = says; el.dataset.anchor = anchor; el.style.fontSize = '10px';
  Object.defineProperty(el, 'scrollWidth', { configurable: true, get: () => width });
  Object.defineProperty(el, 'getBoundingClientRect', { configurable: true, value: () => ({ left: 0, top: 0, right: width, bottom: 12, width, height: 12, x: 0, y: 0 }) });
  return el;
}

describe('a line of labels', () => {
  it('moves a name near the edge in, cuts one that meets its neighbour, and gives none up', () => {
    const a = label('/pricing', 48), b = label('/blog/analytics-without-cookies', 186), c = label('/about', 36);
    // Three bands of a 200 px axis, in a view that ends where the axis does.
    settleLine([a, b, c], 'inline', (el) => ({ [a.textContent!]: 33, [b.textContent!]: 100, [c.textContent!]: 167 })[el.textContent!]!, [0, 200], 6);
    expect(a.dataset.label).toBeUndefined();
    expect(b.dataset.label).toBe('cut');
    expect(parseFloat(b.style.getPropertyValue('--uav-cut'))).toBeGreaterThan(30);
    expect(parseFloat(b.style.getPropertyValue('--uav-cut'))).toBeLessThan(186);
    expect([a, b, c].some((el) => el.hasAttribute('data-thin'))).toBe(false);
  });
  it('marks a name with no room for its first three characters, and a figure that is not whole', () => {
    const names = ['/pricing', '/blog/launch-notes', '/docs', '2015'].map((w) => label(w, 60));
    settleLine(names, 'inline', (el) => 10 + 20 * names.indexOf(el), [0, 80], 4);
    expect(names.map((el) => el.dataset.label ?? 'whole')).toContain('mark');
    expect(names[3]!.dataset.label === 'cut').toBe(false);
  });
  it('thins ticks and never cuts or marks one', () => {
    const ticks = ['Sep 8', 'Sep 22', 'Oct 5'].map((w) => label(w, 40, 'tick'));
    settleLine(ticks, 'inline', (el) => [0, 60, 120][ticks.indexOf(el)]!, [0, 120], 6);
    expect(ticks.map((el) => el.dataset.label ?? (el.hasAttribute('data-thin') ? 'gone' : 'whole'))).toEqual(['moved', 'gone', 'moved']);
  });
});

describe('a stack of labels', () => {
  it('marks the names at the line ends there is no room for, and gives up none that a marker fits', () => {
    const ends = ['Direct', 'Search', 'Social', 'Email'].map((w) => label(w, 40));
    settleStack(ends, (el) => 20 + ends.indexOf(el), 34);
    expect(ends.filter((el) => el.dataset.label === 'mark').length).toBeGreaterThan(0);
    expect(ends.some((el) => el.hasAttribute('data-thin'))).toBe(false);
    // A marker in a stack is a short line between whole ones: its dots are lifted off its foot, to its middle.
    expect(ends.filter((el) => el.dataset.label === 'mark').every((el) => el.hasAttribute('data-down'))).toBe(true);
    expect(ends.filter((el) => el.dataset.label !== 'mark').some((el) => el.hasAttribute('data-down'))).toBe(false);
  });
});

describe('labels standing free', () => {
  it('marks a name that would meet one kept, and gives up a value', () => {
    const a = label('Launch day', 60), b = label('Press', 40), c = label('1,204', 30, 'value'), d = label('1,180', 30, 'value');
    const boxes = new Map([[a, { x: 0, y: 0, w: 60, h: 12, rank: 0 }], [b, { x: 50, y: 0, w: 40, h: 12, rank: 1 }], [c, { x: 120, y: 0, w: 30, h: 12, rank: 1 }], [d, { x: 130, y: 0, w: 30, h: 12, rank: 2 }]]);
    const gone = settleFree([a, b, c, d], (el) => boxes.get(el)!, 2);
    expect(gone).toEqual([false, false, false, true]);
    expect(b.dataset.label).toBe('mark');
  });
});

describe('a label cut short', () => {
  it('is said whole where the pointer is over it, and not where it is whole', () => {
    const body = document.createElement('div'), cut = label('/blog/analytics-without-cookies', 186), whole = label('/about', 36);
    cut.dataset.label = 'cut';
    body.append(cut, whole); document.body.append(body);
    bindWhole(body);
    cut.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
    expect(body.querySelector('.uav-whole')?.textContent).toBe('/blog/analytics-without-cookies');
    whole.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
    expect(body.querySelector('.uav-whole')).toBeNull();
    body.remove();
  });
  it('gives the chip up to its row\'s readout, where that is up and says it, and keeps it for words the readout has not', () => {
    const div = (cls: string, ...inside: HTMLElement[]) => { const el = document.createElement('div'); el.className = cls; el.append(...inside); return el; };
    const name = label('/blog/analytics-without-cookies', 186), leaves = label('0 0 1 1 2 3 3 4', 90), tick = label('/blog/analytics-without-cookies', 186), readout = div('uav-readout');
    for (const el of [name, leaves, tick]) el.dataset.label = 'cut';
    const body = div('uav-body', div('uav-row', name, leaves), div('uav-x-axis', tick)), fig = div('uav', body, readout), chip = (el: HTMLElement) => { el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); return body.querySelector('.uav-whole')?.textContent; };
    document.body.append(fig); bindWhole(body);
    readout.textContent = name.textContent + ': Page views 455';
    expect(chip(name)).toBeUndefined();
    expect(chip(leaves)).toBe(leaves.textContent);
    // A label on an axis stands apart from its point, where the readout is: it keeps its own chip.
    expect(chip(tick)).toBe(tick.textContent);
    readout.hidden = true;
    expect(chip(name)).toBe(name.textContent);
    fig.remove();
  });
  it('is one whose words run past its box by less than a px as well, which its scroll width does not say', () => {
    const el = label('/blog/analytics-without-cookies', 187), range = Range.prototype.getBoundingClientRect;
    Object.defineProperty(el, 'clientWidth', { configurable: true, get: () => 187 });
    let right = 187;
    Range.prototype.getBoundingClientRect = () => ({ left: 0, right, width: right }) as DOMRect;
    document.body.append(el);
    try {
      expect(isCut(el)).toBe(false);
      right = 187.4;
      expect(isCut(el)).toBe(false);                                       // it runs on past its box, and nothing cuts it there
      el.style.textOverflow = 'ellipsis';
      expect(isCut(el)).toBe(true);
      right = 187;
      expect(isCut(el)).toBe(false);
    } finally { Range.prototype.getBoundingClientRect = range; el.remove(); }
  });
  it('is none with no words to cut, such as the legend entry of a series whose name is empty', () => {
    // A range over nothing is a box of nothing at the page's corner, which is off to the left of any label.
    const el = label('', 40);
    el.style.textOverflow = 'ellipsis'; Object.defineProperty(el, 'clientWidth', { configurable: true, get: () => 40 });
    Object.defineProperty(el, 'getBoundingClientRect', { configurable: true, value: () => ({ left: 120, right: 160, width: 40 }) });
    document.body.append(el);
    expect(isCut(el)).toBe(false);
    el.remove();
  });
});
