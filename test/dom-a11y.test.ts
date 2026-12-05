// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { UaView, defineUaView } from '@unified-analytics/dom';
import { catalog, moreSamples, runQuery, samples } from '@unified-analytics/fixtures';
import { registerPartitionPainter } from '@unified-analytics/partition/dom';
import type { Spec, Where } from '@unified-analytics/core';
import { DOTS_CSS } from '../packages/dom/src/dots.ts';

// What a view owes a reader who does not see it or does not point at it, where a document with no layout can hold it
// (docs/accessibility-audit.md). This document lays nothing out, so everything in it is given a box: a point with no
// box is no option (keys.ts), and a view would have none.
defineUaView(); registerPartitionPainter();
const box = { left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10, x: 0, y: 0 };
Object.defineProperty(Element.prototype, 'getBoundingClientRect', { configurable: true, value: () => box });
Object.defineProperty(Element.prototype, 'getClientRects', { configurable: true, value: () => [box] });

function drawn(inputs: { spec?: unknown; result?: unknown; catalog?: unknown }): Promise<UaView> {
  const view = document.body.appendChild(new UaView());
  return new Promise((done, fail) => {
    const late = setTimeout(() => fail(new Error('the view said nothing in two seconds: state ' + view.getAttribute('state'))), 2000);
    for (const said of ['ua-drawn', 'ua-refused']) view.addEventListener(said, (e) => { if (e.target === view) { clearTimeout(late); done(view); } }, { once: true });
    Object.assign(view, inputs);
  });
}
const again = (view: UaView) => new Promise((r) => view.addEventListener('ua-drawn', r, { once: true }));
const all = { ...samples, ...moreSamples };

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
