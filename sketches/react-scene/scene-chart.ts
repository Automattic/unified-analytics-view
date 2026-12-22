/* Spike, Dec 16: the "shared core under v4" path from the Charts P2 (a8cchartsp2, Dec 7 post, Lourens's comment of
 * Dec 8). Core owns the plan, the scales, the geometry and the fit rules, and hands over a scene; a React component
 * does nothing but paint that scene in SVG. This is what a v4 LineChart or BarChart would become if it drew core's
 * scene instead of computing its own with visx.
 *
 * What this painter decides, and so what a real one would have to agree with <ua-view> on:
 *   - the boxes of the parts (number on top, y axis left, x axis below, plot the rest), in px from an em;
 *   - how a text's width is guessed (no measuring in React on the server);
 *   - which hidden targets of a fit it honours.
 * Everything else (which parts show at this room, every place, every path, every paint name) is core's.
 *
 * No JSX, so Node can run it with --experimental-strip-types and nothing to build. */
import { createElement as h, type ReactNode } from 'react';
import { CONTAINER_RULES, formats, pathBox, pathD, place, tldrProse, viewAt, type Catalog, type Result, type Spec } from '@unified-analytics/core';
import { paintVar } from '../../packages/dom/src/dom.ts';

export interface SceneChartProps { spec: Spec; result: Result; catalog: Catalog; width: number; height: number; em?: number }

type N = Record<string, any>;
const FONT: Record<string, number> = { display: 2.2, value: 1, tick: 0.8, label: 0.9 };
const textWidth = (s: string, font: string, em: number) => s.length * 0.58 * (FONT[font] ?? 1) * em;

/** Is this node taken away by what the fit rules hid at this room? */
function hiddenBy(n: N, hidden: string[]): boolean {
  return hidden.some((t) =>
    t.startsWith('role:') ? n.role === t.slice(5)
    : t === 'grid' ? String(n.key).startsWith('grid:') && n.paint === 'grid'
    : t.endsWith('.ranked') ? n.rank != null && (t === 'y-tick.ranked' ? n.part === 'y-axis' : n.part === t.slice(0, -7))
    : t === 'x-tick.mid' ? n.part === 'x-axis' && n.rank != null
    : t === 'number.note' ? n.part === 'number' && n.key === 'sub'
    : false);
}

export function SceneChart({ spec, result, catalog, width, height, em = 14 }: SceneChartProps): ReactNode {
  // The one call a React host makes into core: everything below reads what it gives.
  const at = viewAt(spec, result, catalog, { view: { inline: width, block: height } }, CONTAINER_RULES);
  const { scene, fit, plan } = at;
  const shows = new Set(fit.parts);
  const nodes = (scene.nodes as N[]).filter((n) => shows.has(n.part) && !hiddenBy(n, fit.hidden));

  // The boxes of the parts, in px. This is the painter's own and is what a shared painter spec would have to fix.
  const numberNodes = nodes.filter((n) => n.part === 'number');
  const numberH = numberNodes.reduce((s, n) => s + (n.font === 'display' && fit.set.number === 'small' ? 1.4 : FONT[n.font] ?? 1) * em * 1.25, 0);
  const yTicks = nodes.filter((n) => n.part === 'y-axis');
  const gutter = yTicks.length ? Math.max(...yTicks.map((n) => textWidth(n.text, n.font, em))) + 0.5 * em : 0;
  const xAxisH = nodes.some((n) => n.part === 'x-axis') ? 1.6 * em : 0;
  const top = numberH + (numberH && shows.has('plot') ? 0.5 * em : 0);
  const plot = { x: gutter, y: top + 0.4 * em, w: Math.max(0, width - gutter - 2), h: Math.max(0, height - top - xAxisH - 0.4 * em) };
  const P = pathBox(plot);

  const out: ReactNode[] = [];
  // The number, stacked.
  let y = 0;
  // The number's own forms are switches the fit sets (`number: small`, `delta: short`): the painter reads them, it
  // does not decide them.
  const small = fit.set.number === 'small', short = fit.set.delta === 'short';
  for (const n of numberNodes) {
    const size = (n.font === 'display' && small ? 1.4 : FONT[n.font] ?? 1) * em; y += size;
    const said = (n.key === 'delta' && short) || textWidth(n.text, n.font, em) > width ? n.short ?? n.text : n.text;
    out.push(h('text', { key: n.key, x: 0, y, fontSize: size, fontWeight: n.font === 'display' ? 600 : 400, fill: paintVar(n.paint) }, said));
    y += size * 0.25;
  }
  if (shows.has('plot') && plot.h > 0) {
    for (const n of nodes) {
      if (n.part === 'plot' && n.kind === 'line') {
        const a = place({ x: n.x ?? 0, y: n.y, x2: n.x2 ?? 1, y2: n.y2 ?? n.y }, plot);
        out.push(h('line', { key: n.key, x1: a.x, y1: a.y, x2: a.x2, y2: a.y2, stroke: paintVar(n.paint), strokeWidth: n.width ?? 1, strokeDasharray: n.dash }));
      } else if (n.part === 'plot' && n.kind === 'rect') {
        const a = place({ x: n.x, y: n.y, y2: n.y2 ?? 0, w: n.w }, plot);
        out.push(h('rect', { key: n.key, x: a.x, y: Math.min(a.y!, a.y2!), width: a.w, height: Math.abs(a.y2! - a.y!), fill: paintVar(n.paint), opacity: n.opacity ?? 1, rx: 2 }));
      } else if (n.part === 'plot' && n.kind === 'path' && n.points?.length) {
        const d = pathD(n.points, n.curve, n.fill, P);
        if (d) out.push(h('path', { key: n.key, d, fill: n.fill ? paintVar(n.paint) : 'none', fillOpacity: n.fill ? 0.25 : undefined, stroke: n.fill ? 'none' : paintVar(n.paint), strokeWidth: n.width ?? 2, strokeDasharray: n.dash ?? undefined }));
      } else if (n.part === 'plot' && n.kind === 'circle') {
        const a = place({ x: n.x, y: n.y }, plot);
        out.push(h('circle', { key: n.key, cx: a.x, cy: a.y, r: 2 + (n.size ?? 1), fill: paintVar(n.paint) }));
      } else if (n.part === 'plot' && n.kind === 'text') {
        const a = place({ x: n.x ?? 1, y: n.y }, plot);
        out.push(h('text', { key: n.key, x: a.x, y: a.y! - 0.3 * em, textAnchor: n.anchor, fontSize: FONT[n.font]! * em, fill: paintVar(n.paint), paintOrder: n.halo ? 'stroke' : undefined, stroke: n.halo ? 'Canvas' : undefined, strokeWidth: n.halo ? 3 : undefined }, n.text));
      } else if (n.part === 'y-axis') {
        const a = place({ y: n.y }, plot);
        out.push(h('text', { key: n.key, x: gutter - 0.4 * em, y: a.y, textAnchor: 'end', dominantBaseline: 'middle', fontSize: FONT[n.font]! * em, fill: paintVar(n.paint) }, n.text));
      } else if (n.part === 'x-axis') {
        const a = place({ x: n.x ?? 0 }, plot);
        out.push(h('text', { key: n.key, x: a.x, y: plot.y + plot.h + 1.2 * em, textAnchor: n.anchor, fontSize: FONT[n.font]! * em, fill: paintVar(n.paint) }, n.text));
      }
    }
  }
  // The sentence is the accessible name, as on <ua-view>: core says it, the painter only hands it on.
  const name = tldrProse(spec.query, result, false, catalog, formats((plan as N).locale));
  return h('svg', { width, height, viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': name, style: { overflow: 'visible', fontFamily: 'system-ui, sans-serif' } }, ...out);
}

/** What core decided at this room, for the demo page to print beside the picture. */
export function decided(spec: Spec, result: Result, catalog: Catalog, width: number, height: number) {
  const { fit, gave } = viewAt(spec, result, catalog, { view: { inline: width, block: height } }, CONTAINER_RULES);
  return { parts: fit.parts, hidden: fit.hidden, rules: fit.held.map((r) => r.rule.id), ...(gave && { gave }) };
}
