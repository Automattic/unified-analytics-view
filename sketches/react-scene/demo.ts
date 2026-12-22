/* Renders the spike's React painter for a line, bars with a target, and the plain bar preset, at a ladder of rooms,
 * to demo.html. Run: node --experimental-strip-types demo.ts */
import { writeFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { catalog, runQuery, samples } from '@unified-analytics/fixtures';
import type { Spec } from '@unified-analytics/core';
import { SceneChart, decided } from './scene-chart.ts';

const specs: [string, Spec][] = [
  ['LineChart (preset line, with comparison)', samples.trend!.spec],
  ['BarChart written as layers, with a target rule', samples.layers!.spec],
  ['BarChart (preset bar)', { spec: 'view/0', title: 'Page views by day', use: 'bar', query: { metrics: ['pageviews'], by: ['date.day'], range: '28d' } } as Spec],
];
const rooms: [number, number][] = [[480, 260], [320, 200], [200, 120], [120, 80], [80, 60]];
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
let body = '';
for (const [label, spec] of specs) {
  const result = runQuery(spec.query);
  body += `<h2>${esc(label)}</h2><pre class="spec">${esc(JSON.stringify(spec))}</pre><div class="row">`;
  for (const [w, hgt] of rooms) {
    const svg = renderToStaticMarkup(h(SceneChart, { spec, result, catalog, width: w, height: hgt }));
    const d = decided(spec, result, catalog, w, hgt);
    body += `<figure><div class="box" style="width:${w}px;height:${hgt}px">${svg}</div><figcaption>${w}×${hgt}<br>parts: ${d.parts.join(', ')}<br>rules: ${esc(d.rules.join(', ') || 'none')}</figcaption></figure>`;
  }
  body += '</div>';
}
writeFileSync(new URL('./demo.html', import.meta.url), `<!doctype html><meta charset="utf-8"><title>Spike: core scene drawn in React</title>
<style>
:root { color-scheme: light dark; --ua-charts-color-series-1: #3858e9; }
body { font: 14px/1.4 system-ui, sans-serif; margin: 2rem; max-width: 80rem; }
.row { display: flex; flex-wrap: wrap; gap: 1.5rem; align-items: flex-start; }
.box { outline: 1px dashed color-mix(in srgb, currentColor 25%, transparent); }
figure { margin: 0; } figcaption { font-size: 11px; color: GrayText; margin-top: .4rem; max-width: 20rem; }
pre.spec { font-size: 11px; white-space: pre-wrap; color: GrayText; }
</style>
<h1>Spike: one spec, core's scene, painted by React</h1>
<p>Each picture is a React component (<code>SceneChart</code>, about 90 lines) painting the scene that <code>@unified-analytics/core</code> builds for the spec. Which parts show at each size comes from core's fit rules, the same ones <code>&lt;ua-view&gt;</code> compiles to container queries. No visx, no d3 in the painter.</p>
${body}`);
console.log('wrote demo.html');
