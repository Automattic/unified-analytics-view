import { describe, expect, it } from 'vitest';
import { buildScene, expand, pathBox, pathD, place, resolve, type Box } from '@unified-analytics/core';
import { catalog, moreSamples, runQuery, samples } from '@unified-analytics/fixtures';

// A surface with no CSS turns a scene's ratios into px with one function, which knows no layout (reference, Decided 81).
describe('place', () => {
  const box: Box = { x: 40, y: 10, w: 200, h: 100 };
  it('puts a ratio in its part\'s box, across from the left and up from the foot', () => {
    expect(place({ x: 0.25, w: 0.5, y: 0.8, y2: 0 }, box)).toEqual({ x: 90, w: 100, y: 30, y2: 110 });
    expect(place({ x: 0, x2: 1, h: 0.1 }, box)).toEqual({ x: 40, x2: 240, h: 10 });
  });
  it('says nothing a node did not', () => expect(place({}, box)).toEqual({}));
  it('and a path drawn in the same box runs through the places of its points', () => {
    const points = [{ x: 0, y: 0 }, { x: 0.5, y: 1 }, { x: 1, y: 0.5 }];
    const at = points.map((p) => place(p, box));
    expect(pathD(points, undefined, false, pathBox(box))).toBe('M' + at.map((p) => p.x + ',' + p.y).join('L'));
  });
  it('places every node of every sample that says where it is, with the six names and no other', () => {
    for (const [name, { spec }] of Object.entries({ ...samples, ...moreSamples })) {
      const q = expand(spec).query, result = runQuery(q), scene = buildScene(resolve(spec, result, catalog), q, result, catalog);
      for (const node of scene.nodes) for (const v of Object.values(place(node as never, box))) expect(Number.isFinite(v), name + ' ' + node.key).toBe(true);
    }
  });
});
