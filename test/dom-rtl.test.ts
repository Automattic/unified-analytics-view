import { afterEach, describe, expect, it, vi } from 'vitest';
import { DOTS_CSS } from '../packages/dom/src/dots.ts';
import { KEYS_CSS } from '../packages/dom/src/keys.ts';
import { CHROME_CSS } from '../packages/dom/src/chrome/index.ts';
import { AXES_CSS } from '../packages/dom/src/chrome/axes.ts';
import { LABEL, LABEL_CSS } from '../packages/dom/src/chrome/label.ts';
import { LEGEND_CSS } from '../packages/dom/src/chrome/legend.ts';
import { matrix } from '../packages/dom/src/layouts/matrix.ts';
import { cartesian } from '../packages/dom/src/layouts/cartesian.ts';
import { radial } from '../packages/dom/src/layouts/radial.ts';
import { rows } from '../packages/dom/src/layouts/rows.ts';
import { readNumber } from '../packages/dom/src/measure.ts';
import { linkPainter } from '../packages/flow/src/dom.ts';
import { partitionPainter } from '../packages/partition/src/dom.ts';

// A page that reads from the right. A plot's whole frame still runs from the left: the plot, its axes and the labels
// at the line ends. The legend, the number and the prose follow the page. String work and one reading of boxes: what
// a browser makes of it is checked there, in both engines.
describe('right to left', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sets the whole frame from the left, where the SVG draws its paths whatever it is told: the body, so the axes keep their sides', () => {
    expect(cartesian.css).toContain('.uav[data-layout="cartesian"] .uav-body, .uav-plot { direction: ltr; }');
    expect(matrix.css).toMatch(/\.uav\[data-layout="matrix"\] \.uav-body \{[^}]*direction: ltr; \}/);
    // So what is placed in them may be moved by a physical translate, and is placed from the start, which is the left.
    expect(cartesian.css).toContain('.uav-bars i { position: absolute; inset-inline-start: calc(var(--uav-x) * 100%);');
    expect(AXES_CSS).toContain('.uav-x-axis [data-anchor="end"] { translate: calc(-100% + var(--uav-shift, 0px)); }');
  });
  it('lets a label in the frame run the way its own words do: every plot label, by what they all share, and the name under the crosshair', () => {
    expect(LABEL).toContain('unicode-bidi: plaintext;');
    // The axes' ticks, the names at the line ends, a rule's words and a point's, a rim's, a Sankey node's and a treemap box's.
    const parts = { axes: AXES_CSS, cartesian: cartesian.css, radial: radial.css, link: linkPainter.css, partition: partitionPainter.css };
    expect(Object.fromEntries(Object.entries(parts).map(([part, css]) => [part, css.split(LABEL).length - 1]))).toEqual({ axes: 2, cartesian: 3, radial: 1, link: 1, partition: 1 });
    expect(KEYS_CSS).toContain('.uav-cross-x { inset-block-start: calc(100% + 0.375em); unicode-bidi: plaintext; }');
  });
  // Which elements hold such a name is the painters' to say, with `dir="auto"` (dom-smoke.test.ts).
  it('stands a name that reads by its own first letter at the start of its line on the page, and keeps its room and its swatch on the page\'s side', () => {
    expect(LABEL_CSS).toContain(':is(.uav, .uav-facets) [dir="auto"] { text-align: -webkit-match-parent; text-align: match-parent; }');
    // A label with a direction of its own would put its padding on that side, and its end where it ends, so the row's says where they are.
    expect(rows.css).toContain('.uav-row > .uav-f-label { grid-column: var(--uav-col, 1); padding: 0 0 0 calc(var(--uav-em) * 0.6); }');
    expect(rows.css).toContain('.uav-row > .uav-f-label[data-anchor="end"] { text-align: right; }');
    expect(rows.css).toContain('.uav-row:dir(rtl) > .uav-f-label { padding: 0 calc(var(--uav-em) * 0.6) 0 0; }');
    expect(rows.css).toContain('.uav-row:dir(rtl) > .uav-f-label[data-anchor="end"] { text-align: left; }');
    // An entry with its swatch before its name is the page's, and it is the name in it that is cut, at its own end.
    expect(LEGEND_CSS).toContain('.uav-legend:not([data-names]) span, .uav-legend-top span, .uav-legend bdi { overflow: hidden; text-overflow: ellipsis; }');
  });
  it('hands every key the page\'s direction back in a rule, so that a page that turns is followed with nothing painted again', () => {
    expect(CHROME_CSS).toContain(':is(.uav-legend, .uav-legend-top, .uav-ramp, .uav-size, .uav-unit-key):dir(rtl) { direction: rtl; }');
  });
  it('leaves the rows to the page, and states a direction nowhere else', () => {
    expect((cartesian.css + rows.css + KEYS_CSS).match(/direction: ltr/g)).toHaveLength(1);
    // A row's track reads from the page's start, so a mark on it is set back by half its width and not moved there.
    expect(rows.css).not.toMatch(/\.uav-row[^{]*\{[^}]*translate/);
    expect(rows.css).toContain('[data-mark="dot"] { inset-block: calc(50% - 0.225em); inline-size: 0.45em; border-radius: 50%; inset-inline-start: calc(calc(var(--uav-row-gap) + var(--uav-x) * (100% - 2 * var(--uav-row-gap))) - 0.225em); }');
  });
  it('runs a circle clockwise and a number from its first character, whichever way the page reads', () => {
    expect(radial.css).toMatch(/\.uav-radial svg \{[^}]*direction: ltr;/);
    expect(DOTS_CSS).toMatch(/\.uav-glyphs \{[^}]*direction: ltr;/);
  });

  it('stands the number where its line starts, at the right of its screen, and counts the unlit cells from there so that each lies under a lit one', () => {
    expect(DOTS_CSS).toContain('.uav-glyph-run:dir(rtl) { justify-content: flex-end; }');
    expect(DOTS_CSS).toContain('.uav-number:has(> b .uav-glyphs):dir(rtl)::before { inset-inline: auto 0; }');
  });

  // The ruler's number: 60 wide after a pulse and its margins, 20 in all, on a line 200 wide that its delta fills.
  it('reads the number from where its line starts, so it is as wide read from the right as from the left', () => {
    const box = (left: number, width: number) => ({ left, right: left + width, width, top: 0, bottom: 40, height: 40 });
    const ruler = (value: ReturnType<typeof box>) => [{ dataset: { fit: '' }, getBoundingClientRect: () => box(0, 200),
      querySelector: (sel: string) => (sel.endsWith('uav-f-display') ? { getBoundingClientRect: () => value } : null) }] as unknown as HTMLElement[];
    vi.stubGlobal('getComputedStyle', () => ({ direction: 'ltr' }));
    expect(readNumber(ruler(box(20, 60))).forms).toEqual([{ fit: '', inline: 100, block: 40 }]);
    vi.stubGlobal('getComputedStyle', () => ({ direction: 'rtl' }));
    expect(readNumber(ruler(box(120, 60))).forms).toEqual([{ fit: '', inline: 100, block: 40 }]);
  });
});
