import { describe, expect, it } from 'vitest';
import { buildScene, pathD, resolve, type PathNode } from '@unified-analytics/core';
import { catalog, moreSamples, runQuery, samples } from '@unified-analytics/fixtures';
import { MOTION_CSS, mix, paired, resample, type XV } from '../packages/dom/src/motion.ts';

// A path's morph is points in and a string out, so it is held here with no DOM. That it runs, and what a
// stylesheet moves, is checked in a browser on the bench.

function paths(range: string, scenario: 'typical' | 'no-prior' = 'typical'): PathNode[] {
  const spec = { ...samples.trend!.spec, query: { ...samples.trend!.spec.query, range } }, result = runQuery(spec.query, scenario);
  return buildScene(resolve(spec, result, catalog), spec.query, result, catalog).nodes.filter((n): n is PathNode => n.kind === 'path');
}

describe('resample and mix', () => {
  const [, , line] = paths('28d'), [, , week] = paths('7d');

  it('leaves a set alone when the rows are the same, so a morph starts and ends on the two drawn shapes', () => {
    // With no previous period the comparison layer goes. Core's keys name the layer, so the primary line keeps its own.
    const to = paths('28d', 'no-prior').find((n) => n.role === 'primary')!;
    expect(to.key).toBe(line!.key);
    const ends = paired(line!.points, to);
    expect(ends).toEqual([line!.points, to.points]);
    expect(mix(...ends, 0)).toEqual(line!.points);
    expect(mix(...ends, 1)).toEqual(to.points);
  });

  it('reads a shape at places it has no point for, and holds its ends past them', () => {
    const from = resample(line!.points, week!.points);
    expect(from.map((p) => p.x)).toEqual(week!.points.map((p) => p.x));
    expect(from[0]!.y).toBe(line!.points[0]!.y);
    const lo = Math.min(...line!.points.map((p) => p.y)), hi = Math.max(...line!.points.map((p) => p.y));
    from.forEach((p) => { expect(p.y).toBeGreaterThanOrEqual(lo); expect(p.y).toBeLessThanOrEqual(hi); });
    expect(resample([], week!.points).every((p) => p.y === 0)).toBe(true);
    expect(resample([{ x: 0.2, y: 0.5 }, { x: 0.4, y: 0.7 }], [{ x: 0, y: 0 }, { x: 0.3, y: 0 }, { x: 1, y: 0 }]).map((p) => p.y)).toEqual([0.5, 0.6, 0.7]);
  });

  it('is half way at a half, across as well as up', () => {
    expect(mix([{ x: 0, y: 0.2 }], [{ x: 0.5, y: 0.6 }], 0.5)).toEqual([{ x: 0.25, y: 0.4 }]);
  });
  it('goes straight to its place about a centre and not round to it, as the dot and the name there do', () => {
    // From the top of the rim to its right-hand side: half way is the middle of the chord, inside the rim.
    const [half] = mix([{ x: 0, y: 1 }], [{ x: 0.25, y: 1 }], 0.5, true);
    expect([half!.x, half!.y]).toEqual([expect.closeTo(0.125, 9), expect.closeTo(Math.SQRT1_2, 9)]);
  });
});

describe('a line whose rows change', () => {
  const at = (row: string | null, x: number, y: number): XV => ({ ...(row != null && { row }), x, y });
  const told = (ps: XV[]) => ps.map((p) => [p.row ?? null, +p.x.toFixed(6), +p.y.toFixed(6)]);
  const ends = (from: XV[], points: PathNode['points'], part: PathNode['part'] = 'plot') => paired(from, { part, points }).map(told);
  const every = { ...samples, ...moreSamples };

  // The dots, bars and labels of a row go from its old place to its new one by a transition on where they are. So the
  // line passes through each row both shapes have at every moment, and not only once it is there.
  it.each(Object.keys(every))('passes through its own rows all the way, as the marks beside it do: %s', (name) => {
    const drawn = (range: string) => {
      const { spec } = every[name]!, query = { ...spec.query, range }, result = runQuery(query, 'typical');
      return buildScene(resolve({ ...spec, query }, result, catalog), query, result, catalog).nodes.filter((n): n is PathNode => n.kind === 'path' && n.points.length > 0);
    };
    const next = new Map(drawn('7d').map((n) => [n.key, n]));
    for (const { key, points } of drawn('28d')) {
      const n = next.get(key);
      if (!n) continue;
      const [from, to] = paired(points, n), half = told(mix(from, to, 0.5));
      expect(to.length).toBe(from.length);
      points.forEach((p, i) => {
        const t = n.points.find((o, j) => o.row != null && o.row === p.row && (points.length !== n.points.length || i === j));
        // A list's rows take their new places at once, and so do the points of a line down them.
        if (t) expect(half).toContainEqual(told([at(p.row!, n.part === 'track' ? t.x : (p.x + t.x) / 2, (p.y + t.y) / 2)])[0]);
      });
    }
  });

  const four = [at('mon', 0, 0.2), at('tue', 0.25, 0.4), at('wed', 0.5, 0.6), at('thu', 1, 0.8)];
  it('slides along with its scale: what comes or goes does it past the side of the plot, at its own value', () => {
    // From four days to the last two: a day is four times as wide, and the first two are three widths and two off to the left.
    const two = [at('wed', 0, 0.3), at('thu', 1, 0.4)] as PathNode['points'];
    expect(ends(four, two)).toEqual([told(four), [['mon', -1, 0.2], ['tue', -0.5, 0.4], ['wed', 0, 0.3], ['thu', 1, 0.4]]]);
    // And back: the same places, the other way.
    expect(ends(two, four as PathNode['points'])).toEqual([[['mon', -1, 0.2], ['tue', -0.5, 0.4], ['wed', 0, 0.3], ['thu', 1, 0.4]], told(four)]);
  });
  it('takes a row that comes or goes between two that stay from the line, or into it', () => {
    const three = [at('mon', 0, 0.2), at('tue', 0.4, 0.6), at('thu', 1, 0.8)] as PathNode['points'];
    expect(ends(four, three)[1]).toEqual([['mon', 0, 0.2], ['tue', 0.4, 0.6], ['wed', 0.6, 0.666667], ['thu', 1, 0.8]]);
    expect(ends(three, four as PathNode['points'])[0]).toEqual([['mon', 0, 0.2], ['tue', 0.4, 0.6], ['wed', 0.6, 0.666667], ['thu', 1, 0.8]]);
  });
  it('is the rows\' own down a list: each takes its new place at once, and only its value moves', () => {
    // Two rows change places, and a third comes in between them: it is read off the line the others make.
    const from = [at('/a', 0.25, 0.9), at('/b', 0.75, 0.3)], to = [at('/b', 0.2, 0.5), at('/c', 0.5, 0.4), at('/a', 0.8, 0.1)] as PathNode['points'];
    expect(ends(from, to, 'track')).toEqual([[[null, 0.2, 0.3], [null, 0.5, 0.6], [null, 0.8, 0.9]], told(to)]);
  });
  it('opens and closes at the rows that stay where there is no scale to slide along: about a centre, and between two metrics', () => {
    const from = [at('mon', 0.1, 0.5), at('tue', 0.3, 0.6), at('wed', 0.5, 0.7), at('sun', 0.9, 0.9)], to = [at('mon', 0.2, 0.4), at('new', 0.4, 0.3), at('sun', 0.7, 0.8), at('later', 0.8, 0.1)] as PathNode['points'];
    // What comes is out of the row before it, and what goes onto the row after, so neither end has a stretch that doubles back.
    for (const part of ['radial', 'points'] as const) expect(ends(from, to, part)).toEqual([
      [['mon', 0.1, 0.5], ['mon', 0.1, 0.5], ['tue', 0.3, 0.6], ['wed', 0.5, 0.7], ['sun', 0.9, 0.9], ['sun', 0.9, 0.9]],
      [['mon', 0.2, 0.4], ['new', 0.4, 0.3], ['tue', 0.7, 0.8], ['wed', 0.7, 0.8], ['sun', 0.7, 0.8], ['later', 0.8, 0.1]]]);
    // A plot whose shapes have one row in common has no scale to read either, nor one whose rows changed order.
    expect(ends(four, [at('thu', 0.5, 0.5)] as PathNode['points'])[1]).toEqual([['mon', 0.5, 0.5], ['tue', 0.5, 0.5], ['wed', 0.5, 0.5], ['thu', 0.5, 0.5]]);
    expect(ends([at('/a', 0.25, 0.9), at('/b', 0.75, 0.3)], [at('/b', 0.25, 0.4), at('/a', 0.75, 0.8)] as PathNode['points'])).toEqual([[['/b', 0.75, 0.3], ['/a', 0.25, 0.9]], [['/b', 0.25, 0.4], ['/a', 0.75, 0.8]]]);
  });
  it('has nothing to follow with no row in common: a line is read at its new places, and one in no order along x goes point for point', () => {
    const to = [at('jan', 0, 0.1), at('feb', 0.5, 0.1), at('mar', 1, 0.1)] as PathNode['points'];
    expect(ends(four, to)[0]).toEqual([[null, 0, 0.2], [null, 0.5, 0.6], [null, 1, 0.8]]);
    expect(ends(four.slice(0, 2), to, 'points')[0]).toEqual([['mon', 0, 0.2], ['tue', 0.25, 0.4], ['tue', 0.25, 0.4]]);
    expect(ends([], to, 'points')[0]).toEqual(told(to));
  });
  it('knows the end of an area\'s piece, where two lines cross and no row is, as the first or the last', () => {
    const piece = (x: number, w: number) => [at(null, x, 0.5), at('tue', x + w, 0.7), at(null, x + 2 * w, 0.5)];
    expect(ends(piece(0.2, 0.1), piece(0.4, 0.2) as PathNode['points'])).toEqual([told(piece(0.2, 0.1)), told(piece(0.4, 0.2))]);
  });
  it('goes on from where it is when the data changes again on the way', () => {
    const half = mix(...paired(four, { part: 'plot', points: [at('wed', 0, 0.3), at('thu', 1, 0.4)] as PathNode['points'] }), 0.5);
    expect(paired(half, { part: 'plot', points: four as PathNode['points'] })).toEqual([half, four]);
  });
});

describe('steps over bins', () => {
  const steps = (range: string) => { const spec = { ...moreSamples.density!.spec, query: { ...moreSamples.density!.spec.query, range } }, result = runQuery(spec.query); return buildScene(resolve(spec, result, catalog), spec.query, result, catalog).nodes.filter((n): n is PathNode => n.kind === 'path'); };
  it('a path is flat across each point\'s width and upright between two, with no curve: the bins\' own edges', () => {
    expect(pathD([{ x: 0.25, y: 0.5, w: 0.5 }, { x: 0.75, y: 1, w: 0.5 }], 'step')).toBe('M0,50L50,50L50,0L100,0');
    expect(pathD([{ x: 0.25, y: 0.5, w: 0.5 }, { x: 0.75, y: 1, w: 0.5 }], 'step', true)).toBe('M0,50L50,50L50,0L100,0L100,100L50,100L50,100L0,100Z');
    // A bin apart from the one before it is joined to it across the gap, at no height of its own.
    expect(pathD([{ x: 0.1, y: 0.5, w: 0.2 }, { x: 0.9, y: 1, w: 0.2 }], 'step')).toBe('M0,50L20,50L80,0L100,0');
  });
  it('a morph keeps every step as wide as the new shape has it, so each frame is steps and the last is the scene\'s own path', () => {
    const [, from] = steps('28d'), [, to] = steps('7d');
    expect([from!.curve, to!.curve]).toEqual(['step', 'step']);
    const half = mix(...paired(from!.points, to!), 0.5);
    expect(half.map((p) => p.w)).toEqual(to!.points.map((p) => p.w));
    expect(pathD(half, to!.curve)).toMatch(/^M[\d.]+,[\d.]+(L[\d.]+,[\d.]+){31}$/);
    expect(pathD(mix(...paired(from!.points, to!), 1), to!.curve)).toBe(to!.d);
  });
});

describe('a slice that comes', () => {
  it('is as strong from the first as it will be, and no stronger: a child\'s and a ring\'s own opacity', () => {
    expect(MOTION_CSS).toContain('.uav-radial > svg > [data-row] { opacity: var(--uav-o, 1) !important; --uav-p: 0 !important; }');
  });
});

describe('a change\'s arrow', () => {
  it('is parted from its number by a margin of its own, and leaves the spaces between the words of its line alone', () => {
    // Tightening the line's word spacing by what suits a fixed-width face ran the words of any other face together.
    expect(MOTION_CSS).not.toContain('word-spacing');
    expect(MOTION_CSS).toMatch(/\.uav-trend \{[^}]*margin-inline-end: 0\.5ch;/);
  });
});
