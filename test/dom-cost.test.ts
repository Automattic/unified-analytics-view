// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { catalog, moreSamples, runQuery, samples } from '@unified-analytics/fixtures';
import { buildScene, expand, resolve } from '@unified-analytics/core';
import { crossMarks, rowsAt } from '../packages/dom/src/keys.ts';
import { resample } from '../packages/dom/src/motion.ts';

// What a view does once and what it leaves alone, which is what one of thousands of rows or points costs. Nothing here
// is timed: each test counts what is built, written or put in the document, or holds a short way to what the long way
// round would say. This document lays nothing out, so a test that needs sizes hands them out.

describe('a row held after another', () => {
  it('says the same of one row asked for alone, which is how the pointer asks, in every sample', () => {
    let said = 0;
    for (const { spec } of [...Object.values(samples), ...Object.values(moreSamples)]) {
      const q = expand(spec).query, result = runQuery(q), plan = resolve(spec, result, catalog), scene = buildScene(plan, q, result, catalog), { rows, split } = rowsAt(scene, q, result);
      const all = crossMarks(scene, plan.layers, rows, catalog, split);
      for (const row of scene.rows ?? []) { const own = crossMarks(scene, plan.layers, rows, catalog, split, undefined, row); expect([...own]).toEqual(all.has(row) ? [[row, all.get(row)]] : []); said += own.size; }
    }
    expect(said).toBeGreaterThan(100);
  });
});

describe('a line that takes its new shape', () => {
  it('reads the old shape where a search from its start would, asked in any order and with two points at one x', () => {
    // The first point at an x or past it, said plainly. The points are drawn from a few places, so that many share one.
    const plain = (from: { x: number; y: number }[], x: number) => {
      const i = from.findIndex((p) => p.x >= x), a = from[i - 1], b = from[i] ?? from[from.length - 1]!;
      return !a || b.x <= x ? b.y : a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x);
    };
    let seed = 7;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647, points = (n: number) => Array.from({ length: n }, () => ({ x: Math.round(next() * 40) / 40, y: next() }));
    for (let n = 1; n <= 60; n++) {
      const from = points(n).sort((a, b) => a.x - b.x), to = [{ x: 0, y: 0 }, ...points(30), { x: 1, y: 0 }];
      expect(resample(from, to).map((p) => p.y)).toEqual(to.map((p) => plain(from, p.x)));
    }
  });
});
