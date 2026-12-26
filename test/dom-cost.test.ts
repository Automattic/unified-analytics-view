// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { catalog, moreSamples, runQuery, samples } from '@unified-analytics/fixtures';
import { buildScene, expand, resolve } from '@unified-analytics/core';
import { crossMarks, rowsAt } from '../packages/dom/src/keys.ts';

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
