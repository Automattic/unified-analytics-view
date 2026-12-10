import { describe, expect, it } from 'vitest';
import { PRESETS, declutter, customMarks, customPresets, expand, explain, facets, resolve, type Catalog, type PathNode, type Result, type Spec, type TextNode } from '@unified-analytics/core';
import { compileFitRules } from '@unified-analytics/dom';
import { catalog, moreSamples, runQuery, scenarios } from '@unified-analytics/fixtures';
import { LINK_RULES } from '@unified-analytics/flow';
import { linkPainter } from '@unified-analytics/flow/dom';
import { errOf as err, rects, run, shown, validView as view, strays } from './helpers.ts';

// Step 8 of docs/archive/uncommon-coverage-plan.md: the `link` mark, a custom mark the fixtures register, and the Sankey of one
// step it draws. It is held to a sweep, facts and golden scenes of its own.
const sankey = moreSamples.sankey!.spec;
const ribbons = (ratio: { nodes: unknown[] }) => (ratio.nodes as PathNode[]).filter((n) => n.part === 'plot' && n.kind === 'path');
const labels = (ratio: { nodes: unknown[] }) => (ratio.nodes as TextNode[]).filter((n) => n.part === 'labels');
const layered = (encode: Record<string, string | number>, query = sankey.query): Spec => ({ query, layers: [{ mark: 'link', encode }] });
const GAP = 0.02, ROOM = 1 - GAP * 5;      // six sources, so five gaps: what is left of the plot's height is the nodes'

describe('the sweep', () => {
  it('sankey: unique keys, no NaN, at every room parts the scene has, and every node inside the box', () => {
    for (const sc of scenarios) for (const h of [null, 300, 160, 100, 60, 40]) for (const w of [54, 80, 120, 170, 250, 290, 346, 500, 700]) {
      const at = [sc, w, h].join(' '), { plan, ratio, fit } = run(sankey, w, h, sc);
      const all = ratio.nodes.map((n) => n.key);
      expect(new Set(all).size, 'duplicate keys: ' + at).toBe(all.length);
      expect(JSON.stringify(ratio, (_, v) => (typeof v === 'number' && isNaN(v) ? 'NaN' : v)), 'NaN: ' + at).not.toMatch(/NaN/);
      expect(strays(fit, ratio), 'parts with nothing in them: ' + at).toEqual([]);
      if (plan.layout !== 'link') continue;
      for (const n of rects(ratio)) expect(n.y! >= 0 && n.h! > 0 && n.y! + n.h! <= 1 + 1e-9 && (n.x === 0 || n.x === 1), 'node: ' + at + ' ' + n.key).toBe(true);
    }
  });
  it('one spec is a Sankey with room for its names, and under it the grid of the same pairs: then the number', () => {
    expect(view(sankey), JSON.stringify(view.errors)).toBe(true);
    for (const sc of scenarios) {
      // The layout of the view that shows, the parts of it that do, and what it gave way from.
      const at = (w: number, h: number | null = null) => { const { plan, fit, gave } = run(sankey, w, h, sc); return [plan.layout, fit.parts.join(' '), gave.join('; ')]; };
      if (sc === 'empty') { expect([346, 250, 120].map((w) => at(w))).toEqual([['notice', 'notice', ''], ['notice', 'notice', ''], ['notice', 'number', '']]); continue; }
      expect(at(700)).toEqual(['link', 'plot labels', '']);
      expect(at(346)).toEqual(['link', 'plot labels', '']);       // dashboard width
      // A node's name is the key to it, so the names never go while the ribbons stay: short of their room the view is the grid.
      expect(at(320)).toEqual(['link', 'plot labels', '']);
      expect(at(346, 140)).toEqual(['link', 'plot labels', '']);
      expect(at(319)).toEqual(['matrix', 'y-axis plot x-axis ramp', 'link']);
      expect(at(346, 139)[0]).toBe('matrix');
      expect(at(250)).toEqual(['matrix', 'y-axis plot x-axis ramp', 'link']);      // sidebar width
      expect(at(346, 119)[0]).toBe('matrix');
      // And the grid steps down by its own rules: its ramp to a strip, and under its marks' need the number alone.
      expect(at(120)).toEqual(['matrix', 'number', 'link']);
      expect(shown(run(sankey, 120, null, sc))).toMatchObject({ set: { ramp: 'strip' }, rules: ['ramp', 'marks'] });
    }
  });
  it('the grid it becomes is the heatmap of the same query, to the node, with the sources down the side and the targets across', () => {
    const grid: Spec = { spec: 'view/0', title: sankey.title, use: 'heatmap', query: sankey.query };
    for (const [w, h] of [[250, null], [170, null], [346, 100], [80, null]] as [number, number | null][]) {
      const fell = run(sankey, w, h), own = run(grid, w, h);
      expect([fell.ratio, fell.fit], w + ' ' + h).toEqual([own.ratio, own.fit]);
      expect([fell.plan.preset, fell.gave]).toEqual(['heatmap', ['link']]);
    }
    const { ratio, result } = run(sankey, 250);
    expect(ratio.ys).toEqual(result.totalsBy!.channel!.map((r) => r.channel));
    expect(ratio.rows).toEqual(result.totalsBy!.landing!.map((r) => r.landing));
  });
});

describe('golden scenes', () => {
  it('sankey', () => expect(run(sankey, 346).ratio).toMatchSnapshot());
  // With room, at the least room its names have, and under it, where it is the grid.
  it('sankey, at each room', () => expect(([[346, null], [320, null], [250, null]] as [number, number | null][]).map(([w, h]) => { const r = run(sankey, w, h); return [w, h, r.plan.layout, r.gave, shown(r)]; })).toMatchSnapshot());
  it('through a page', () => expect(run(moreSamples.through!.spec, 346).ratio).toMatchSnapshot());
});

describe('the fixture: page views through a page (Decided 98)', () => {
  const spec = moreSamples.through!.spec, { ratio, result, plan } = run(spec, 500);
  it('answers the pairs that come to the page or leave it, and says so; its total is the page\'s own', () => {
    expect(result.meta.through).toEqual({ page: '/pricing' });
    expect(result.rows.every((r) => r.came_from === '/pricing' || r.page === '/pricing')).toBe(true);
    expect(result.totals.pageviews).toBe(result.totalsBy!.page!.find((r) => r.page === '/pricing')!.pageviews);
  });
  it('draws the page between where its visitors came from and where they went next, and a page on both sides as a node on each', () => {
    expect(rects(ratio).filter((n) => n.x === 0.5).map((n) => n.key)).toEqual(['node:page:/pricing']);
    // The home page led to it and it led back there: two nodes, one at each side, and no loop through the middle.
    expect(rects(ratio).filter((n) => n.key.endsWith(':/')).map((n) => [n.key, n.x])).toEqual([['node:came_from:/', 0], ['node:page:/', 1]]);
  });
  it('says what it runs through after its sentence, and why in explain', () => {
    expect(plan.text).toMatch(/ Through page \/pricing\.$/);
    // The page is never where its own visitors came from: the top is the largest of the others, in the sentence and the number's note.
    expect(plan.text).toMatch(/The top referrer is Search\./);
    expect(ratio.nodes.find((n) => n.key === 'sub')).toMatchObject({ text: 'Top: Search' });
    expect(explain(spec, result, catalog).entries.find((e) => e.from === 'query.through')!.what).toBe('a flow through page /pricing');
  });
  it('is refused where the answer is not of it, or it names no dimension of by, and the error names the fix', () => {
    const at = (s: Spec, r: Result = result) => err(() => resolve(s, r, catalog));
    expect(at(spec, { ...result, meta: { ...result.meta, through: undefined } })).toMatch(/^The query runs through \{"page":"\/pricing"\}, and the answer says it is of every pair, with no "through" in its meta\..*make query\.through the same\.$/);
    expect(at({ ...spec, query: { ...spec.query, through: { channel: 'Search' } } })).toMatch(/one of the two dimensions in query\.by, the source and the target\. Name "came_from" or "page" there\.$/);
    expect(at({ ...spec, query: { ...spec.query, through: { page: '/pricing', came_from: '/' } } })).toMatch(/a flow runs through one value of one dimension\./);
  });
  it('a facet of it is refused, since a facet would take one of its two dimensions', () => {
    expect(err(() => facets({ ...spec, facet: 'page' }, result, catalog))).toBe('The spec\'s "facet" is "page", and its query runs through {"page":"/pricing"}: a flow through one value has its two dimensions, the source and the target, and a facet would take one. Remove "facet", or "through".');
  });
  it('a Sankey with no "through" has no middle, whatever values its two sides share', () => {
    expect(rects(run(sankey, 500).ratio).every((n) => n.x === 0 || n.x === 1)).toBe(true);
  });
});

describe('the fixture: visitors from channel to landing', () => {
  it('answers with a row for each pair, source by source, and the engine\'s total for each value of both', () => {
    const { rows, totals, totalsBy } = runQuery(sankey.query);
    expect([rows.length, totalsBy!.channel!.length, totalsBy!.landing!.length]).toEqual([30, 6, 5]);
    expect(rows.slice(0, 2).map((r) => [r.channel, r.landing])).toEqual([['Search', 'Home'], ['Search', 'Blog']]);
    for (const t of totalsBy!.channel!) expect(rows.filter((r) => r.channel === t.channel).reduce((s, r) => s + (r.visitors as number), 0), String(t.channel)).toBe(t.visitors);
    expect(Math.abs(totalsBy!.channel!.reduce((s, r) => s + (r.visitors as number), 0) - totals.visitors!)).toBeLessThanOrEqual(6);
    expect(runQuery(sankey.query, 'no-prior')).toEqual(runQuery(sankey.query));
    expect(runQuery(sankey.query, 'empty')).toMatchObject({ rows: [], totalsBy: { channel: [], landing: [] }, meta: { empty: true } });
  });
});

describe('link: two columns of nodes and a ribbon for each row', () => {
  const { ratio, result, plan } = run(sankey, 346), total = result.totals.visitors!;
  it('is a custom mark, laid out under its own name, with its preset registered beside it', () => {
    expect(customMarks().has('link')).toBe(true);
    expect([plan.layout, ratio.layout, plan.preset]).toEqual(['link', 'link', 'sankey']);
    expect(customPresets().has('sankey')).toBe(true);
    expect(PRESETS).not.toHaveProperty('sankey');
    expect(expand(sankey).layers).toEqual([{ mark: 'link', encode: { x: 'channel', y: 'landing', size: 'visitors' } }]);
    const written: Spec = { ...sankey, use: undefined, layers: expand(sankey).layers };
    for (const w of [346, 300, 250, 120]) { const a = run(sankey, w), b = run(written, w); expect([a.ratio, a.fit, a.gave], String(w)).toEqual([b.ratio, b.fit, b.gave]); }
    expect(err(() => expand({ ...sankey, query: { metrics: ['visitors'], by: ['channel'] } }))).toBe('The "sankey" preset needs two dimensions in query.by: the one on the axis, then the one to split by.');
  });
  it('a node for each value, in the engine\'s order, as tall as the engine\'s total for it and never a sum of the rows', () => {
    const nodes = rects(ratio);
    expect(nodes.map((n) => n.key)).toEqual([...result.totalsBy!.channel!.map((r) => 'node:channel:' + r.channel), ...result.totalsBy!.landing!.map((r) => 'node:landing:' + r.landing)]);
    for (const [d, x] of [['channel', 0], ['landing', 1]] as const) {
      let y = 0;
      for (const t of result.totalsBy![d]!) {
        const n = nodes.find((r) => r.key === 'node:' + d + ':' + t[d])!;
        // A node stands on its foot, from the bottom: `y` here runs down from the top, so the foot is what is left under it.
        expect([n.x, n.y, n.h].map((v) => +v!.toFixed(9)), n.key).toEqual([x, +Math.max(0, 1 - (y + n.h!)).toFixed(9), +((t.visitors as number) / total * ROOM).toFixed(9)]);
        y += n.h! + GAP;
      }
    }
    // The rows a view receives may stop short of the whole. The nodes do not change with them.
    const fewer = { ...result, rows: result.rows.slice(0, 7) };
    expect(rects(run(sankey, 346, null, 'typical', { result: fewer }).ratio)).toEqual(nodes);
    expect(ribbons(run(sankey, 346, null, 'typical', { result: fewer }).ratio).length).toBe(7);
  });
  it('a ribbon for each row, as wide at each end as the row\'s share of the node it meets, lying in the other column\'s order', () => {
    const paths = ribbons(ratio), nodes = rects(ratio);
    expect(paths.map((n) => n.key)).toEqual(result.rows.map((r) => 'primary:link:' + r.channel + ':' + r.landing));
    expect(ratio.rows).toEqual(result.rows.map((r) => r.channel + ':' + r.landing));
    expect(paths.every((n) => n.row === n.key.slice('primary:link:'.length) && n.fill && n.layer === 'data' && n.role === 'primary')).toBe(true);
    const ends = (n: PathNode) => { const [a, , , c, d, , , b] = [...n.d!.matchAll(/[\d.]+,([\d.]+)/g)].map((m) => +m[1]!); return { y0: a!, w0: b! - a!, y1: c!, w1: d! - c! }; };
    result.rows.forEach((r, i) => {
      const s = nodes.find((n) => n.key === 'node:channel:' + r.channel)!, t = nodes.find((n) => n.key === 'node:landing:' + r.landing)!, e = ends(paths[i]!);
      const of = (d: 'channel' | 'landing') => result.totalsBy![d]!.find((x) => x[d] === r[d])!.visitors as number;
      expect(e.w0, paths[i]!.key).toBeCloseTo((r.visitors as number) / of('channel') * s.h! * 100, 1);
      expect(e.w1, paths[i]!.key).toBeCloseTo((r.visitors as number) / of('landing') * t.h! * 100, 1);
    });
    // The first source's ribbons fill its node from the top, one under the other, in the targets' order.
    const first = paths.slice(0, 5).map(ends);
    expect(first[0]!.y0).toBe(0);
    first.slice(1).forEach((e, i) => expect(e.y0).toBeCloseTo(first[i]!.y0 + first[i]!.w0, 1));
    expect(first[4]!.y0 + first[4]!.w0).toBeCloseTo(nodes[0]!.h! * 100, 1);
  });
  it('a pair with no value, or a value of zero, draws no ribbon, and is still a row of the result', () => {
    const holed = { ...result, rows: result.rows.map((r, i) => (i === 1 ? { ...r, visitors: null } : i === 2 ? { ...r, visitors: 0 } : r)) }, scene = run(sankey, 346, null, 'typical', { result: holed }).ratio;
    expect(ribbons(scene).length).toBe(28);
    expect(scene.nodes.some((n) => n.key === 'primary:link:Search:Blog' || n.key === 'primary:link:Search:Docs')).toBe(false);
    expect(scene.rows!.slice(0, 3)).toEqual(['Search:Home', 'Search:Blog', 'Search:Docs']);
    expect(rects(scene)).toEqual(rects(ratio));
  });
  it('a pair the result says twice has a key and a ribbon for each', () => {
    const twice = { ...result, rows: [...result.rows, { ...result.rows[0]!, visitors: 5 }] }, scene = run(sankey, 346, null, 'typical', { result: twice }).ratio;
    expect(scene.rows!.slice(-1)).toEqual(['Search#2:Home']);
    expect(new Set(scene.nodes.map((n) => n.key)).size).toBe(scene.nodes.length);
  });
  it('paint follows the source: a series colour for each, its ribbons in that colour as a tint, and a neutral target. Never a colour', () => {
    const order = result.totalsBy!.channel!.map((r) => r.channel);
    for (const n of rects(ratio)) expect(n.paint, n.key).toBe(n.x ? 'ink.muted' : 'series.' + (order.indexOf(n.key.slice('node:channel:'.length)) + 1));
    for (const n of ribbons(ratio)) expect([n.paint, n.tone], n.key).toEqual(['series.' + (order.indexOf(n.row!.split(':')[0]!) + 1), 'soft']);
    expect(ratio.nodes.every((n) => /^(series\.[1-6]|ink(\.muted)?)$/.test(n.paint))).toBe(true);
    expect(JSON.stringify(ratio)).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(/i);
  });
  it('with a limit the totals still cover what it left out, so a column stops short of the foot and a node of its ribbons', () => {
    const spec: Spec = { ...sankey, query: { ...sankey.query, limit: 3 } }, { ratio: cut, result: r } = run(spec, 346);
    expect([r.totalsBy!.channel!.length, r.totalsBy!.landing!.length, r.rows.length]).toEqual([3, 3, 9]);
    const last = rects(cut).filter((n) => n.x === 0).pop()!;
    expect(last.y! + last.h!).toBeLessThan(0.9);
    expect(rects(cut).find((n) => n.key === 'node:channel:Search')!.h).toBeCloseTo((r.totalsBy!.channel![0]!.visitors as number) / r.totals.visitors! * (1 - GAP * 2), 9);
  });
  it('where the engine gives no total the plot is as tall as the taller column, and no value is made of that', () => {
    const none = { ...result, totals: { visitors: null } }, scene = run(sankey, 346, null, 'typical', { result: none }).ratio, left = rects(scene).filter((n) => n.x === 0);
    expect(left.reduce((s, n) => s + n.h!, 0)).toBeCloseTo(ROOM, 9);
    expect(ribbons(scene).length).toBe(30);
  });
  it('a label for each node, ranked by its size, for a surface to thin by: core\'s declutter in one dimension', () => {
    expect(labels(ratio).map((n) => [n.text, n.x, n.anchor, n.rank])).toEqual([
      ['Search', 0, 'start', 1], ['Direct', 0, 'start', 2], ['Social', 0, 'start', 3], ['AI assistants', 0, 'start', 4], ['Email', 0, 'start', 5], ['Other', 0, 'start', 6],
      ['Home', 1, 'end', 1], ['Blog', 1, 'end', 2], ['Docs', 1, 'end', 3], ['Pricing', 1, 'end', 4], ['Changelog', 1, 'end', 5]]);
    // A column's labels a line of 14 apart about their middles, by rank.
    expect(declutter([10, 20, 34, 40].map((at, i) => ({ x: 0, w: 1, y: at - 7, h: 14, rank: [2, 1, 3, 4][i] })), 0)).toEqual([true, false, false, true]);
  });
});

describe('link through a page: the value query.through names is a column of its own (Decided 98)', () => {
  // Where a page's visitors came from, and where they went next, from referrer pairs alone: no session is needed.
  const through: Catalog = { metrics: { pageviews: { label: 'Page views', unit: 'count', polarity: 'up' } },
    dimensions: { came_from: { label: 'Came from', type: 'categorical' }, page: { label: 'Page', type: 'categorical' } } };
  const pairs = [['Search', '/pricing', 50], ['/', '/pricing', 30], ['/blog', '/pricing', 20], ['/pricing', '/signup', 40], ['/pricing', '/docs', 25]];
  const result: Result = { rows: pairs.map(([came_from, page, pageviews]) => ({ came_from, page, pageviews })), totals: { pageviews: 165 },
    totalsBy: { came_from: [['Search', 50], ['/', 30], ['/blog', 20], ['/pricing', 65]].map(([came_from, pageviews]) => ({ came_from, pageviews })),
      page: [['/pricing', 100], ['/signup', 40], ['/docs', 25]].map(([page, pageviews]) => ({ page, pageviews })) },
    meta: { range: '28d', compare: null, notes: [], through: { page: '/pricing' } } };
  const spec: Spec = { query: { metrics: ['pageviews'], by: ['came_from', 'page'], range: '28d', through: { page: '/pricing' } }, layers: [{ mark: 'link', encode: { x: 'came_from', y: 'page', size: 'pageviews' } }] };
  const { ratio } = run(spec, 500, null, 'typical', { result, catalog: through });
  const at = (key: string) => rects(ratio).find((n) => n.key === key)!;
  it('stands between the two, one node, as tall as the larger of its totals as a target and as a source', () => {
    expect(rects(ratio).map((n) => [n.key, n.x])).toEqual([['node:came_from:Search', 0], ['node:came_from:/', 0], ['node:came_from:/blog', 0], ['node:page:/pricing', 0.5], ['node:page:/signup', 1], ['node:page:/docs', 1]]);
    expect(at('node:page:/pricing').h! / at('node:came_from:Search').h!).toBeCloseTo(100 / 50, 9);
  });
  it('the ribbons in run to its left side and fill it, and the ribbons out leave its right side, each a share of its total there', () => {
    const into = ribbons(ratio).filter((n) => n.row!.endsWith(':/pricing')), out = ribbons(ratio).filter((n) => !n.row!.endsWith(':/pricing'));
    expect(into.every((n) => /^M0,/.test(n.d!) && / 50,[\d.]+L50,/.test(n.d!))).toBe(true);
    expect(out.every((n) => /^M50,/.test(n.d!) && / 100,[\d.]+L100,/.test(n.d!))).toBe(true);
    // The deeper end of each, at the middle: the ribbons in come to the node's depth, and the ribbons out to 65 of its 100.
    // An end at the middle is from `a` to `b` there: the last two points of a ribbon in, the first and last of one out.
    const across = (n: PathNode) => { const [, a, b] = n.d!.match(n.d!.startsWith('M50,') ? /^M50,([\d.]+)C.* 50,([\d.]+)Z$/ : / 50,([\d.]+)L50,([\d.]+)/)!; return Math.abs(+b! - +a!); };
    const h = at('node:page:/pricing').h! * 100, sum = (ns: PathNode[]) => ns.reduce((s, n) => s + across(n), 0);
    expect(sum(into)).toBeCloseTo(h, 0);
    expect(sum(out)).toBeCloseTo(h * 0.65, 0);
  });
  it('names the page over its node, centred, and the others at their columns\' edges', () => {
    expect(labels(ratio).map((n) => [n.key, n.anchor])).toEqual([['label:came_from:Search', 'start'], ['label:came_from:/', 'start'], ['label:came_from:/blog', 'start'], ['label:page:/pricing', 'middle'], ['label:page:/signup', 'end'], ['label:page:/docs', 'end']]);
  });
});

describe('prose and errors', () => {
  it('says what any view says: the number, and the leader of the first dimension. A custom mark needs no sentence of its own', () => {
    expect(run(sankey, 346).plan.text).toBe('Visitors: 10.5k in the last 28 days. This is a sum of daily counts, not a unique count. The top channel is Search.');
    expect(run(sankey, 250).plan.text).toBe('Visitors: 10.5k in the last 28 days. This is a sum of daily counts, not a unique count. The top channel is Search.');
    expect(run(sankey, 346, null, 'empty').plan.text).toBe('Visitors: nothing recorded in the last 28 days.');
  });
  it('errors name the fix: a wrong encoding, no totals from the engine, too many sources, a second layer, and x2', () => {
    const result = runQuery(sankey.query), at = (spec: Spec, r: Result = result) => err(() => resolve(spec, r, catalog));
    expect(at(layered({ x: 'channel', y: 'visitors', size: 'visitors' }))).toBe('The query is by "landing", and no layer encodes it, so its rows would be drawn over each other. Encode it on color, for a colour and a legend entry each, or on detail, for a series each in one paint, or remove it from query.by.');
    expect(at({ ...layered({ x: 'channel', y: 'landing', color: 'visitors' }) })).toBe('A "link" layer needs the metric each ribbon is as wide as on size, and this one has undefined there. Encode one of the query\'s metrics: visitors.');
    expect(at({ query: sankey.query, layers: [{ mark: 'link', encode: { x: 'channel', color: 'landing', size: 'visitors' } }] })).toBe('A "link" layer runs from the values of one dimension to the values of another, the source on x and the target on y, and this one has "channel" on x and undefined on y. Encode "channel" on x and "landing" on y.');
    const one = { metrics: ['visitors'], by: ['channel'] };
    expect(at(layered({ x: 'channel', size: 'visitors' }, one), runQuery(one))).toBe('A "link" layer runs from the values of one dimension to the values of another, the source on x and the target on y, and this one has "channel" on x and undefined on y. Make query.by two dimensions, the source and then the target, and encode the first on x and the second on y.');
    expect(at(sankey, { ...result, totalsBy: undefined })).toBe('A "link" layer makes each node as tall as the engine\'s total for its value, and this result has no totalsBy for "channel". Return it from the query layer: a row for each value of "channel", holding its total of "visitors".');
    expect(at(sankey, { ...result, totalsBy: { channel: result.totalsBy!.channel! } })).toMatch(/no totalsBy for "landing"/);
    const many: Spec = { ...sankey, query: { ...sankey.query, by: ['weekday', 'landing'] } };
    expect(at(many, runQuery(many.query))).toBe('Running from "weekday" makes 7 sources, and there are 6 series colours. Add "limit": 6 to the query, or less.');
    expect(at({ ...many, query: { ...many.query, limit: 6 } }, runQuery({ ...many.query, limit: 6 }))).toBeUndefined();
    const enc = { x: 'channel', y: 'landing', size: 'visitors' };
    expect(at({ query: sankey.query, layers: [{ mark: 'link', encode: enc }, { mark: 'link', encode: enc }] })).toBe('A Sankey draws one "link" layer, and this view has 2. Keep one, with the source on x, the target on y and the metric on size.');
    expect(at({ query: sankey.query, layers: [{ mark: 'link', encode: enc }, { mark: 'bar', encode: { x: 'channel', y: 'visitors', color: 'landing' } }] })).toMatch(/^The "link" mark is laid out by its own code, and layer 2 is a "bar"/);
    // The plan gave the target x2. Core keeps that for a mark that runs from one value to another, and says so.
    expect(at(layered({ x: 'channel', x2: 'landing', size: 'visitors' }))).toBe('Layer 1 is a "link" with "x2", and only a bar, a rule or an area runs from one value to another. Use one of those, or remove "x2".');
  });
});

describe('the painter\'s half, as strings', () => {
  it('is the layout of the mark\'s name, whose rules are the mark\'s alone, and reads no colour but a node\'s paint', () => {
    expect(linkPainter.layout).toBe('link');
    expect(linkPainter.css).toContain('.uav[data-layout="link"] .uav-plot svg { inset-inline: 0.6em; inline-size: calc(100% - 1.2em); }');
    expect(linkPainter.css).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(/i);
  });
  it('its one rule compiles to the swap for the grid, by width and by height, and nothing takes the names alone', () => {
    const css = compileFitRules(LINK_RULES);
    expect(css).not.toContain('.uav-labels');
    expect(css).toContain('@container uav-view (inline-size < calc(24em - 0.5px)) {\n  .uav[data-layout="link"]:has(~ .uav-fallback[data-rule="marks"]) { display: none; }\n  .uav[data-layout="link"] ~ .uav-fallback[data-rule="marks"] { display: block; }');
    expect(css).toContain('@container uav-view (block-size < calc(10.5em - 0.5px))');
    expect(LINK_RULES.map((r) => [r.id, r.fallback])).toEqual([['marks', 'heatmap']]);
  });
});
