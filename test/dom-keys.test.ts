import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildScene, resolve, rowKeys, type Catalog, type Spec } from '@unified-analytics/core';
import { catalog, moreSamples, runQuery, samples, type Scenario } from '@unified-analytics/fixtures';
import { TIP_CSS, centred } from '../packages/dom/src/chrome/tip.ts';
import { Keys, crossMarks, hitNodes, placeReadout, readout, rowsAt, runOf, step, written } from '../packages/dom/src/keys.ts';
import { ofUnbounded } from './helpers.ts';

// Which point a key moves to, what the readout says and where a plot's hit targets lie are plain functions, held
// here with no DOM. Focus, hover and the event are checked in a browser on the bench. What the mouse leaving does
// is held here too, against stand-ins for the few elements it touches.

const of = (sample: string, scenario: Scenario = 'typical') => {
  const spec = samples[sample]!.spec, result = runQuery(spec.query, scenario), q = spec.query;
  const { plan, scene } = ofUnbounded(spec, result);
  return { result, scene, says: result.rows.map((r) => readout(r, q, catalog, plan.layers)) };
};

describe('written', () => {
  const cat = { metrics: { views: { label: 'Page views', unit: 'count' as const, polarity: 'up' as const }, time: { label: 'Engaged time', unit: 'ms' as const, polarity: 'up' as const } }, dimensions: { path: { label: 'Page', type: 'categorical' as const } } };
  const row = { path: '/a', views: 1113, time: 25100, 'views@previous': 999 };
  it('is a row whose words already say every value its readout would', () => {
    expect(written('/a1,11325.1s', row, { metrics: ['views', 'time'], by: ['path'] }, cat, [])).toBe(true);
    expect(written('/a1,113', row, { metrics: ['views', 'time'], by: ['path'] }, cat, [])).toBe(false);
  });
  it('is not one that leaves the period before unsaid', () => {
    expect(written('/a1,113', row, { metrics: ['views'], by: ['path'], compare: 'previous' }, cat, [])).toBe(false);
    expect(written('/a1,113999', row, { metrics: ['views'], by: ['path'], compare: 'previous' }, cat, [])).toBe(true);
  });
});

describe('runOf', () => {
  it('is the run between two rows of the dimension along x, both included, whichever the drag began at', () => {
    const a = { 'date.day': '2026-09-21', visitors: 3 }, b = { 'date.day': '2026-09-27', visitors: 5 };
    expect(runOf('date.day', a, b)).toEqual({ 'date.day': { from: '2026-09-21', to: '2026-09-27' } });
    expect(runOf('date.day', b, a)).toEqual(runOf('date.day', a, b));
    expect(runOf('load_time', { load_time: 7.5 }, { load_time: 1.5 })).toEqual({ load_time: { from: 1.5, to: 7.5 } });
  });
  it('is none where a row is missing, or has no value there', () => {
    expect(runOf('date.day', { 'date.day': '2026-09-21' }, undefined)).toBeNull();
    expect(runOf('date.day', { 'date.day': '2026-09-21' }, { 'date.day': null })).toBeNull();
    expect(runOf(undefined, { a: 1 }, { a: 2 })).toBeNull();
  });
});

describe('step', () => {
  it('moves left and right and stops at the ends, as version 4 does', () => {
    expect(step('ArrowRight', -1, 5)).toBe(0);
    expect(step('ArrowLeft', -1, 5)).toBe(0);
    expect(step('ArrowRight', 2, 5)).toBe(3);
    expect(step('ArrowRight', 4, 5)).toBe(4);
    expect(step('ArrowLeft', 0, 5)).toBe(0);
  });
  it('takes up and down only where the points run down the page', () => {
    expect(step('ArrowDown', 1, 5)).toBeNull();
    expect(step('ArrowDown', 1, 5, true)).toBe(2);
    expect(step('ArrowUp', 1, 5, true)).toBe(0);
  });
  it('goes on with left where the points run from the right, and back with right', () => {
    expect(step('ArrowLeft', 2, 5, false, true)).toBe(3);
    expect(step('ArrowRight', 2, 5, false, true)).toBe(1);
    expect(step('ArrowRight', 0, 5, false, true)).toBe(0);
    expect(step('ArrowDown', 1, 5, true, true)).toBe(2);
  });
  it('leaves every other key, and a view with no points, alone', () => {
    for (const k of ['Tab', 'Home', 'End', 'a']) expect(step(k, 1, 5, true)).toBeNull();
    expect(step('ArrowRight', -1, 0)).toBeNull();
  });
});

describe('readout', () => {
  it('says the dimension value, the metric, and the comparison when the row has one', () => {
    const { says } = of('trend');
    expect(says[0]).toBe('Sep 8: Visitors 416, previous period 370');
    expect(says).toHaveLength(28);
  });
  it('marks the unfinished day, in core\'s words', () => {
    const { result, says } = of('trend');
    expect(result.rows[27]!.partial).toBe(true);
    expect(says[27]).toBe('Oct 5: Visitors 175 so far, previous period 405');
    expect(says.filter((s) => s.includes('so far'))).toHaveLength(1);
  });
  it('leaves the comparison out when there is no prior period', () => {
    const { says } = of('trend', 'no-prior');
    for (const s of says) expect(s).toMatch(/^[A-Z][a-z]{2} \d+: Visitors [\d,]+( so far)?$/);
  });
  it('reads a ranked list and a share the same way', () => {
    expect(of('pages').says[0]).toMatch(/^\/.*: Page views [\d,]+$/);
    expect(of('mix').says[0]).toMatch(/^\w+: Visitors [\d,]+$/);
  });
});

// A line is read against the axes, so at a point of one the readout is a crosshair, and these are what it says on them.
describe('crossMarks', () => {
  const marks = (sample: string, scenario: Scenario = 'typical') => {
    const spec = samples[sample]!.spec, result = runQuery(spec.query, scenario), plan = resolve(spec, result, catalog);
    const scene = buildScene(plan, spec.query, result, catalog), { rows, split } = rowsAt(scene, spec.query, result);
    return { scene, result, at: crossMarks(scene, plan.layers, rows, catalog, split) };
  };
  it('says a line\'s value at each of its rows, where the scene set it, and the comparison\'s after it', () => {
    const { scene, result, at } = marks('trend'), line = scene.nodes.find((n) => n.kind === 'path' && n.key === 'primary:line');
    expect([...at.keys()]).toEqual(scene.rows);
    const first = at.get(scene.rows![0]!)!, row = result.rows[0]!, own = first.find((m) => m.role === 'primary')!;
    expect(first.map((m) => m.role).sort()).toEqual(['comparison', 'primary']);
    expect(own.text).toBe(String(row.visitors));
    expect(own.t).toBe(line!.kind === 'path' ? line!.points[0]!.y : NaN);
    expect(first.find((m) => m.role === 'comparison')!.text).toBe(String(row['visitors@previous']));
    expect(first.every((m) => m.side === 0)).toBe(true);
  });
  it('says the unfinished day once, in core\'s words, though two paths meet the day before it', () => {
    const { scene, at } = marks('trend'), last = at.get(scene.rows!.at(-1)!)!, before = at.get(scene.rows!.at(-2)!)!;
    expect(last.find((m) => m.role === 'primary')!.text).toMatch(/ so far$/);
    expect(before.filter((m) => m.role === 'primary')).toHaveLength(1);
  });
  it('says each unfinished day where a range ends on more than one: every dot of the line is the line\'s', () => {
    const spec = samples.trend!.spec, typical = runQuery(spec.query, 'typical'), result = { ...typical, rows: typical.rows.map((r, i, all) => (i === all.length - 2 ? { ...r, partial: true } : r)) };
    const plan = resolve(spec, result, catalog), scene = buildScene(plan, spec.query, result, catalog), { rows, split } = rowsAt(scene, spec.query, result);
    const at = crossMarks(scene, plan.layers, rows, catalog, split);
    expect(scene.rows!.slice(-2).map((k) => at.get(k)!.filter((m) => m.role === 'primary').map((m) => / so far$/.test(m.text)))).toEqual([[true], [true]]);
  });
  it('has no comparison where there is no prior period, and nothing for a view that is not a plot of lines', () => {
    expect(marks('trend', 'no-prior').at.get(marks('trend', 'no-prior').scene.rows![0]!)!.map((m) => m.role)).toEqual(['primary']);
    for (const sample of ['pages', 'mix']) expect(marks(sample).at.size).toBe(0);
  });
});

describe('hitNodes', () => {
  it.each(['trend', 'layers'])('gives %s one target per row, tiling the plot, each holding its own x', (sample) => {
    const { scene } = of(sample), hits = hitNodes(scene);
    expect(hits.map((h) => h.row)).toEqual(scene.rows);
    expect(new Set(hits.map((h) => h.key)).size).toBe(hits.length);
    expect(hits[0]!.x).toBe(0);
    hits.forEach((h, i) => {
      expect(h.x! + h.w!).toBeCloseTo(hits[i + 1]?.x ?? 1, 9);
      expect(h.c).toBeGreaterThanOrEqual(0); expect(h.c).toBeLessThanOrEqual(1);
    });
  });
  it('puts a line\'s first and last points at the edges of their targets', () => {
    const hits = hitNodes(of('trend').scene);
    expect(hits[0]!.c).toBe(0);
    expect(hits[hits.length - 1]!.c).toBe(1);
  });
});

describe('row keys', () => {
  // A result may hold numbers where a dimension's values go. A painter writes them into data-row, and the keyboard
  // and hover find a row by that attribute, so the scene's keys are strings whatever the result held.
  it('are strings for a dimension whose values are numbers, in every layout', () => {
    const hours: Catalog = { metrics: { hits: { label: 'Hits', unit: 'count', polarity: 'none' } }, dimensions: { hour: { label: 'Hour', type: 'categorical' } } };
    const result = { rows: [{ hour: 9, hits: 12 }, { hour: 10, hits: 30 }, { hour: 11, hits: 7 }], totals: { hits: 49 }, meta: { range: '28d', compare: null, notes: [] } };
    const query = { metrics: ['hits'], by: ['hour'] }, bars: Spec = { query, layers: [{ mark: 'bar', encode: { x: 'hour', y: 'hits' } }] };
    for (const spec of [bars, { query, use: 'bar-list' }, { query, use: 'share-bar' }] as Spec[]) {
      const scene = buildScene(resolve(spec, result, hours), spec.query, result, hours);
      expect(scene.rows, scene.layout).toEqual(['9', '10', '11']);
      expect(scene.nodes.filter((n) => n.row != null).every((n) => typeof n.row === 'string'), scene.layout).toBe(true);
    }
    expect(hitNodes(buildScene(resolve(bars, result, hours), query, result, hours)).map((h) => h.row)).toEqual(['9', '10', '11']);
  });
});

// A row with no value along a time or a quantity has no point (core's standsBy), so a scene's points are fewer than the
// result's rows. Each point is still its own row, wherever in the result the one with no place is.
describe('a row with no place', () => {
  const answer = (spec: Spec) => structuredClone(runQuery(spec.query));
  it.each([['histogram', 'load_time'], ['trend', 'date.day'], ['scatter', 'visitors']] as const)('leaves every other point of %s its own row', (name, f) => {
    const spec = { ...samples, ...moreSamples }[name]!.spec, d = spec.query.by![0]!;
    for (const i of [0, 3]) {
      const result = answer(spec);
      result.rows[i]![f] = null;
      const { scene } = ofUnbounded(spec, result), at = rowsAt(scene, spec.query, result);
      expect(scene.rows).toHaveLength(result.rows.length - 1);
      expect(at.rows.map(([r]) => String(r![d]))).toEqual(scene.rows);
      expect(at.rows.flat()).not.toContain(result.rows[i]);
    }
  });
  it.each([[['date.day', 'device']], [['device', 'date.day']]])('leaves every other point of a split plot its own rows, by %s', (by) => {
    const spec = { ...moreSamples.series!.spec, query: { ...moreSamples.series!.spec.query, by } }, result = answer(spec);
    result.rows[0]!['date.day'] = null;
    const { scene } = ofUnbounded(spec, result), at = rowsAt(scene, spec.query, result);
    expect([at.x, at.split]).toEqual(['date.day', 'device']);
    at.rows.forEach((rows, i) => expect(rows.length > 0 && rows.every((r) => r['date.day'] === scene.rows![i])).toBe(true));
    expect(at.rows.flat()).toHaveLength(result.rows.length - 1);
  });
});

// A host that hands over labels where it had ids sends two rows of one value. Each is still a row: it has a key, a
// mark, a place and a point of its own, and what is written on it is the value, not the key.
describe('two rows of one value', () => {
  const sources: Catalog = { metrics: { v: { label: 'Visitors', unit: 'count', polarity: 'up' } }, dimensions: { src: { label: 'Source', type: 'categorical' }, dev: { label: 'Device', type: 'categorical' } } };
  const meta = { range: '28d', compare: null, notes: [] }, query = { metrics: ['v'], by: ['src'] };
  const result = { rows: [{ src: 'Google', v: 50 }, { src: 'Google', v: 30 }, { src: 'Bing', v: 20 }, { src: 'Duck', v: 10 }], totals: { v: 110 }, meta };
  const specs: Record<string, Spec> = {
    bars: { query, layers: [{ mark: 'bar', encode: { x: 'src', y: 'v' } }] }, line: { query, layers: [{ mark: 'line', encode: { x: 'src', y: 'v' } }] },
    list: { query, use: 'bar-list' }, band: { query, use: 'share-bar' }, donut: { query, use: 'donut' },
  };
  const sceneOf = (spec: Spec, res: typeof result) => { const plan = resolve(spec, res, sources); return { plan, scene: buildScene(plan, spec.query, res, sources) }; };

  it('counts the second (`Google#2`), and leaves a value said once as it is', () => {
    expect([...rowKeys(result.rows, 'src').values()]).toEqual(['Google', 'Google#2', 'Bing', 'Duck']);
    // A value that is already another's key does not take it.
    expect([...rowKeys([{ s: 'a' }, { s: 'a' }, { s: 'a#2' }, { s: 'a' }], 's').values()]).toEqual(['a', 'a#2', 'a#2#2', 'a#3']);
  });
  it.each(Object.keys(specs))('gives each row of %s a key, a point and a readout of its own', (name) => {
    const spec = specs[name]!, { plan, scene } = sceneOf(spec, result), keys = scene.nodes.map((n) => n.key);
    expect(scene.rows).toEqual(['Google', 'Google#2', 'Bing', 'Duck']);
    expect(new Set(keys).size, 'duplicate keys').toBe(keys.length);
    // The point of each row holds that row and no other, so its name, its readout and the event it sends are its own.
    const at = rowsAt(scene, spec.query, result);
    expect(at.rows).toEqual(result.rows.map((r) => [r]));
    expect(at.rows.map((rs) => readout(rs[0]!, spec.query, sources, plan.layers))).toEqual(['Google: Visitors 50', 'Google: Visitors 30', 'Bing: Visitors 20', 'Duck: Visitors 10']);
    // A row with no value says so in words, as a grid's empty cell does.
    expect(readout({ ...result.rows[0]!, v: null }, spec.query, sources, plan.layers)).toBe('Google: No data');
    // One with no value now and one before still says the period before.
    expect(readout({ ...result.rows[0]!, v: null, 'v@previous': 40 }, { ...spec.query, compare: 'previous' }, sources, plan.layers)).toBe('Google: Visitors –, previous period 40');
    // Each has its own mark, and nothing written says the key.
    for (const row of scene.rows!) expect(scene.nodes.some((n) => n.row === row && n.kind !== 'text' && n.layer === 'data') || scene.nodes.some((n) => n.kind === 'path' && n.points.some((p) => p.row === row)), row).toBe(true);
    expect(scene.nodes.filter((n) => n.kind === 'text' && n.text.includes('#'))).toEqual([]);
    if (scene.layout === 'cartesian') expect(hitNodes(scene).map((h) => h.row)).toEqual(scene.rows);
  });
  it('tells the rows of a split plot apart by their series, and repeats only a pair said twice', () => {
    const q = { metrics: ['v'], by: ['src', 'dev'] }, spec: Spec = { query: q, use: 'stacked-bar' };
    const rows = [['A', 'Desktop', 5], ['A', 'Desktop', 7], ['A', 'Mobile', 3], ['B', 'Desktop', 8], ['B', 'Mobile', 2]].map(([src, dev, v]) => ({ src, dev, v })) as typeof result.rows;
    const res = { rows, totals: { v: 25 }, totalsBy: { src: [{ src: 'A', v: 15 }, { src: 'B', v: 10 }], dev: [{ dev: 'Desktop', v: 20 }, { dev: 'Mobile', v: 5 }] }, meta };
    const { scene } = sceneOf(spec, res), keys = scene.nodes.map((n) => n.key);
    expect(scene.rows).toEqual(['A', 'A#2', 'B']);
    expect(new Set(keys).size, 'duplicate keys').toBe(keys.length);
    expect(rowsAt(scene, q, res).rows).toEqual([[rows[0], rows[2]], [rows[1]], [rows[3], rows[4]]]);
    expect(scene.nodes.filter((n) => n.part === 'x-axis' && n.kind === 'text').map((n) => n.kind === 'text' && n.text)).toEqual(['A', 'A', 'B']);
  });
  it('finds the dimension along x by all of its values, though the other shares one and the first row has no name', () => {
    const q = { metrics: ['v'], by: ['src', 'dev'] }, spec: Spec = { query: q, use: 'grouped-bar' };
    const rows = [[null, 'Other', 5], [null, 'Mobile', 3], ['Other', 'Other', 8], ['Other', 'Mobile', 2], ['Search', 'Mobile', 4]].map(([src, dev, v]) => ({ src, dev, v })) as unknown as typeof result.rows;
    const res = { rows, totals: { v: 22 }, totalsBy: { src: [{ src: null, v: 8 }, { src: 'Other', v: 10 }, { src: 'Search', v: 4 }], dev: [{ dev: 'Other', v: 13 }, { dev: 'Mobile', v: 9 }] }, meta } as unknown as typeof result;
    for (const by of [['src', 'dev'], ['dev', 'src']]) {
      const { scene } = sceneOf({ ...spec, layers: [{ mark: 'bar', encode: { x: 'src', y: 'v', color: 'dev' } }], use: undefined, query: { ...q, by } } as Spec, res), at = rowsAt(scene, { ...q, by }, res);
      expect(scene.rows).toEqual(['null', 'Other', 'Search']);
      expect([at.x, at.split]).toEqual(['src', 'dev']);
      expect(at.rows).toEqual([[rows[0], rows[1]], [rows[2], rows[3]], [rows[4]]]);
    }
  });
  it('changes nothing where no value is said twice', () => {
    for (const { spec } of Object.values(samples)) {
      const res = runQuery(spec.query), scene = buildScene(resolve(spec, res, catalog), spec.query, res, catalog);
      expect(scene.nodes.filter((n) => /#\d+$/.test(n.row ?? ''))).toEqual([]);
    }
  });
});

describe('the mouse leaving', () => {
  // Just enough of an element for Keys: attributes, a box, and a parent.
  const el = (extra: object = {}) => {
    const attrs = new Map<string, string>();
    return Object.assign(new EventTarget(), {
      getAttribute: (k: string) => attrs.get(k) ?? null, setAttribute: (k: string, v: string) => void attrs.set(k, v), removeAttribute: (k: string) => void attrs.delete(k),
      hasAttribute: (k: string) => attrs.has(k), toggleAttribute: (k: string, on: boolean) => void (on ? attrs.set(k, '') : attrs.delete(k)),
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 }), getClientRects: () => [1],
      style: { setProperty() {}, getPropertyValue: () => '' }, offsetWidth: 10, offsetHeight: 10, hidden: false, textContent: '',
    }, extra);
  };
  // The way the holder of the points reads, which is what its stylesheet set: a plot's from the left, whatever the page.
  let direction = 'ltr';
  afterEach(() => { direction = 'ltr'; vi.unstubAllGlobals(); });
  const view = (focused: boolean, hovered = false) => {
    vi.stubGlobal('getComputedStyle', () => ({ direction }));
    const tip = el({ classList: { contains: () => true, add: () => {} } }), fig = el({ querySelector: () => tip, children: [tip] }), host = el();
    // The body stands in for the holder of the points as well, so an event sent to it is one on the holder.
    const points: ReturnType<typeof el>[] = [], body = el({ dataset: { hits: 'x' }, children: points, matches: (sel: string) => (sel === ':hover' ? hovered : focused), querySelector: () => body, querySelectorAll: () => points, closest: () => points[1] });
    for (const row of ['a', 'b', 'c']) { const p = el({ parentElement: body }); p.setAttribute('data-row', row); points.push(p); }
    const keys = new Keys(host as unknown as HTMLElement, fig as unknown as HTMLElement, body as unknown as HTMLElement);
    const paint = () => keys.paint({ rows: ['a', 'b', 'c'] } as never, { metrics: [], by: ['letter'] } as never, { rows: [{ letter: 'a' }, { letter: 'b' }, { letter: 'c' }] } as never, { metrics: {}, dimensions: { letter: { label: 'Letter', type: 'categorical' } } } as never, []);
    paint();
    let activated = 0; host.addEventListener('ua-activate', () => activated++);
    const send = (type: string, init: object) => body.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), init));
    return { tip, host, send, paint, keys, body, points, activated: () => activated, chosen: () => points.filter((p) => p.hasAttribute('data-interaction') || p.hasAttribute('data-focus')).map((p) => p.getAttribute('data-row')) };
  };

  it.each([false, true])('clears the chosen point and the readout, as version 4 does (view focused: %s)', (focused) => {
    const v = view(focused);
    v.send('pointerover', { pointerType: 'mouse' });
    expect(v.chosen()).toEqual(['b']); expect(v.tip.hidden).toBe(false);
    v.send('pointerleave', { pointerType: 'mouse' });
    expect(v.chosen()).toEqual([]); expect(v.tip.hidden).toBe(true);
    // The next arrow starts from the first point, as from nothing.
    v.send('keydown', { key: 'ArrowRight' });
    expect(v.chosen()).toEqual(['a']);
  });
  it('proposes the activated point as the selection, as the filter it is, marks it Selected once the host keeps it, through a paint, and proposes letting it go on a second activation', () => {
    const v = view(true), proposed: unknown[] = [], marked = () => v.points.filter((p) => p.hasAttribute('data-selected')).map((p) => p.getAttribute('data-row'));
    v.send('keydown', { key: 'ArrowRight' });
    v.host.addEventListener('ua-select', (e) => proposed.push((e as CustomEvent).detail));
    v.send('keydown', { key: 'Enter' });
    expect(proposed).toEqual([{ key: 'a', where: { letter: 'a' }, how: 'pick' }]);
    v.keys.select({ letter: 'a' }); v.paint();
    expect(marked()).toEqual(['a']);
    // Escape lets go of focus, never of the selection.
    v.send('keydown', { key: 'Escape' });
    expect(v.points[0]!.hasAttribute('data-selected')).toBe(true);
    // A second activation proposes the same datum: letting it go is the host's fold, not the view's.
    v.send('keydown', { key: 'ArrowRight' }); v.send('keydown', { key: 'Enter' });
    expect(proposed[1]).toEqual({ key: 'a', where: { letter: 'a' }, how: 'pick' });
    // What is held with the key or the click says what the activation is for.
    v.send('keydown', { key: 'ArrowRight' }); v.send('keydown', { key: 'Enter', metaKey: true }); v.send('keydown', { key: ' ', shiftKey: true });
    expect(proposed.slice(2)).toEqual([{ key: 'b', where: { letter: 'b' }, how: 'toggle' }, { key: 'b', where: { letter: 'b' }, how: 'extend' }]);
    // A filter is of values, so it marks every point whose row holds it: a list of them, and none for a dimension the rows lack.
    v.keys.select({ letter: ['a', 'c'] }); expect(marked()).toEqual(['a', 'c']);
    // And it is said to assistive technology, of every thing that can be chosen: whether it is selected.
    expect(v.points.map((p) => p.getAttribute('aria-selected'))).toEqual(['true', 'false', 'true']);
    v.keys.select({ other: 'a' }); expect(marked()).toEqual([]);
    v.keys.select(null); expect(marked()).toEqual([]);
  });
  it('marks by what an atom stands for: a mark at a point of a series, a point, and a series whole', () => {
    const v = view(true), atoms = [['a', 's'], ['a', 't'], ['b', 's'], ['b', 't'], ['a', null], [null, 's']].map(([row, series]) => { const a = el({ parentElement: v.body }); if (row) a.setAttribute('data-row', row); if (series) a.setAttribute('data-series', series); return a; });
    v.points.splice(0, v.points.length, ...atoms);
    const rows = ['a', 'b'].flatMap((letter) => ['s', 't'].map((kind) => ({ letter, kind })));
    v.keys.paint({ rows: ['a', 'b'], series: ['s', 't'], nodes: [] } as never, { metrics: [], by: ['letter', 'kind'] } as never, { rows } as never, { metrics: {}, dimensions: { letter: { label: 'Letter', type: 'categorical' }, kind: { label: 'Kind', type: 'categorical' } } } as never, []);
    const marked = () => atoms.filter((a) => a.hasAttribute('data-selected')).map((a) => [a.getAttribute('data-row'), a.getAttribute('data-series')].join(':'));
    v.keys.select({ kind: 's' }); expect(marked()).toEqual(['a:s', 'b:s', ':s']);                // the series: its marks and what stands for it whole, and no point
    v.keys.select({ letter: 'a' }); expect(marked()).toEqual(['a:s', 'a:t', 'a:']);              // the point: every mark at it
    v.keys.select({ letter: 'a', kind: 't' }); expect(marked()).toEqual(['a:t']);                // one mark
  });
  it('keeps a point the mouse still holds through a paint, and the click that follows activates it', () => {
    // New data under a resting mouse sends no pointerover: the element under it was kept.
    const v = view(false, true);
    v.send('pointerover', { pointerType: 'mouse' }); v.paint();
    expect(v.chosen()).toEqual(['b']); expect(v.tip.hidden).toBe(false);
    v.send('click', {});
    expect(v.activated()).toBe(1);
    // With the mouse gone and no focus, a paint lets the point go, as before.
    const gone = view(false, false);
    gone.send('pointerover', { pointerType: 'mouse' }); gone.paint();
    expect(gone.chosen()).toEqual([]);
  });
  it('activates the chosen row on a click whether or not it has a point on show, and by a key only where it has', () => {
    // A legend's entry or a map's region is the row's as well, and a row with no cell or symbol on show has one.
    const v = view(true, true);
    v.points[1]!.getClientRects = () => [];
    v.send('pointerover', { pointerType: 'mouse' }); v.send('click', {});
    expect(v.activated()).toBe(1);
    v.send('keydown', { key: 'Enter' });
    expect(v.activated()).toBe(1);
  });
  it('leaves the readout to a view with no points of its own, as a treemap that keeps its box shows it', () => {
    const tip = el({ classList: { contains: () => true, add: () => {} } }), fig = el({ querySelector: () => tip, children: [tip] });
    const body = el({ matches: () => false, querySelector: () => null, querySelectorAll: () => [] });
    const keys = new Keys(el() as unknown as HTMLElement, fig as unknown as HTMLElement, body as unknown as HTMLElement);
    tip.hidden = false;
    keys.paint({ rows: [] } as never, { metrics: [], by: [] } as never, { rows: [] } as never, { metrics: {}, dimensions: {} } as never, []);
    expect(tip.hidden).toBe(false);
  });
  it('steps the way the arrow points where the holder reads from the right, as a band does on such a page', () => {
    const v = view(true);
    direction = 'rtl';
    v.send('keydown', { key: 'ArrowLeft' }); v.send('keydown', { key: 'ArrowLeft' });
    expect(v.chosen()).toEqual(['b']);
    v.send('keydown', { key: 'ArrowRight' });
    expect(v.chosen()).toEqual(['a']);
    direction = 'ltr';
    v.send('keydown', { key: 'ArrowRight' });
    expect(v.chosen()).toEqual(['b']);
  });
  it('leaves a point chosen by touch alone', () => {
    const v = view(false);
    v.send('pointerover', { pointerType: 'touch' }); v.send('pointerleave', { pointerType: 'touch' });
    expect(v.chosen()).toEqual(['b']);
  });
  it('lets a hovering pen go as a mouse, and keeps a pressed one for its click, as a touch', () => {
    const hover = view(false);
    hover.send('pointerover', { pointerType: 'pen', buttons: 0 }); hover.send('pointerleave', { pointerType: 'pen' });
    expect(hover.chosen()).toEqual([]);
    const press = view(false);
    press.send('pointerover', { pointerType: 'pen', buttons: 1 }); press.send('pointerleave', { pointerType: 'pen' });
    expect(press.chosen()).toEqual(['b']);
    press.send('click', {});
    expect(press.activated()).toBe(0);                                    // the first press only chose it
  });
  it('makes options of the points on show alone, and no tab stop of a list with none', () => {
    const v = view(false), past = { left: 0, top: 120, right: 100, bottom: 140, width: 100, height: 20 };
    v.points[2]!.getBoundingClientRect = () => past;                   // cut off by a height limit
    v.keys.name();
    expect(v.points.map((p) => p.getAttribute('role'))).toEqual(['option', 'option', 'presentation']);
    expect(v.points[2]!.getAttribute('id')).toBe(null);
    expect(v.body.getAttribute('tabindex')).toBe('0');
    for (const p of v.points) p.getBoundingClientRect = () => past;
    v.keys.name();
    expect(v.body.getAttribute('tabindex')).toBe(null);
  });
});

describe('the tooltip chip', () => {
  afterEach(() => vi.unstubAllGlobals());
  // The readout in the top layer, already shown, 30 px tall, over a view whose box runs from 100 px to 300 px down a
  // screen 800 px tall: where its top is set for a point at `top` to `bottom`.
  const placed = (top: number, bottom: number) => {
    vi.stubGlobal('document', { documentElement: { clientWidth: 1000, clientHeight: 800 } });
    const set = new Map<string, string>(), rect = (t: number, b: number) => () => ({ left: 0, right: 200, width: 200, top: t, bottom: b, height: b - t });
    const tip = { hidden: true, isConnected: true, hasAttribute: (k: string) => k === 'popover', matches: (s: string) => s === ':popover-open', offsetWidth: 80, offsetHeight: 30, style: { setProperty: (k: string, v: string) => void set.set(k, v) } };
    const fig = { getBoundingClientRect: rect(100, 300) }, point = { getBoundingClientRect: rect(top, bottom), style: { getPropertyValue: () => '' } };
    placeReadout(tip as never, fig as never, point as never);
    return parseFloat(set.get('top')!);
  };
  it('stands above its point where that is inside the view, and never over what the host set round the view', () => {
    expect(placed(200, 220)).toBe(168);
    // A point near the top of the view: above it is the host's own, a card's title, so the readout goes under the point.
    expect(placed(110, 130)).toBe(132);
    // A plot's point is a column its height. With no room above or below it inside the view, the readout stands over the view's top.
    expect(placed(100, 300)).toBe(100);
    expect(placed(110, 290)).toBe(100);
  });
  it('is centred on its point, inside its room, and at its start where it is wider', () => {
    expect(centred(50, 20, 0, 100)).toBe(40);
    expect(centred(5, 20, 0, 100)).toBe(0);
    expect(centred(95, 20, 0, 100)).toBe(80);
    expect(centred(50, 200, -10, 100)).toBe(-10);
  });
  it('is set closer and kept to one line on an axis, and on the secondary surface in that tone', () => {
    expect(TIP_CSS).toContain('.uav-tip[data-anchor="axis"] { padding: 0.125em 0.625em; white-space: nowrap; }');
    expect(TIP_CSS).toContain('.uav-tip[data-tone="secondary"] { background: var(--ua-charts-color-tooltip-surface-secondary');
  });
});
