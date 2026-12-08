import { spawn } from 'node:child_process';
import Ajv from 'ajv';
import { describe as group, expect, it } from 'vitest';
import { EM, FACET_GAP, FACET_NAME_GAP, FACET_NAME_LINE, FIELDS, FIT_RULES, PRESETS, READS, boardViews, facetColumns, facets, resolve, rulesOver, type Spec } from '@unified-analytics/core';
import { ROOMS, check, describe } from '@unified-analytics/agent';
import { boardSamples, catalog, facetSamples, moreSamples, runQuery, samples, scenarios } from '@unified-analytics/fixtures';
import { TOOLS, handle, pictureName } from '../packages/agent/src/server.ts';
import { err } from './helpers.ts';

/* The agent surface (docs/focus-plan.md, step 7): what an author outside this repository is handed. It wraps core and
 * adds no rule, so what is held here is that it says what core says: the tables whole, and resolve()'s own refusals. */
const trend = samples.trend!.spec, on = (spec: Spec) => ({ spec, result: runQuery(spec.query), catalog });

group('describe: what can be said, as data', () => {
  const said = describe(catalog);
  it('is core\'s own tables, the four schemas and the catalog it was handed', () => {
    expect([said.reads, said.fields, said.fit, said.em, said.presets.library, said.catalog]).toEqual([READS, FIELDS, FIT_RULES, EM, PRESETS, catalog]);
    expect(Object.keys(said.schemas)).toEqual(['view', 'result', 'catalog', 'board', 'scene']);
    expect(Object.keys(said.presets.registered)).toEqual(['choropleth', 'sankey', 'treemap', 'pair-list']);
    expect(said.customMarks.geo).toMatchObject({ reads: { x: ['dimension'], color: ['metric'], size: ['metric'] }, fields: ['paint'] });
    expect(JSON.parse(JSON.stringify(said))).toEqual(said);            // all of it is data
  });
});

group('the result schema: what an engine returns, which an author writing an engine reads', () => {
  const valid = new Ajv({ allowUnionTypes: true, strict: false }).compile(describe().schemas.result);
  it('takes every answer the fixture engine gives, in every data state, a facet\'s and a board\'s views\' among them', () => {
    const specs = [...Object.values({ ...samples, ...moreSamples, ...facetSamples }).map((s) => s.spec), ...Object.values(boardSamples).flatMap((b) => boardViews(b.board, catalog).map((v) => v.spec))];
    for (const state of scenarios) for (const spec of specs) {
      const result = runQuery(spec.query, state);
      expect(valid(result), JSON.stringify(spec.query) + ' ' + state + ': ' + JSON.stringify(valid.errors)).toBe(true);
      if (spec.facet != null) for (const f of facets(spec, result, catalog)) expect(valid(f.result), JSON.stringify(valid.errors)).toBe(true);
    }
  });
  it('and refuses an answer that is not one: no totals, a total that is not a number, rows that are not a list', () => {
    const { result } = on(trend), { totals: _totals, ...partial } = result;
    for (const bad of [partial, { ...result, totals: { visitors: '10k' } }, { ...result, rows: {} }, { ...result, meta: { notes: [] } }]) expect(valid(bad)).toBe(false);
  });
});

group('check: a spec read with no browser', () => {
  it('says where bar layers in one list are drawn over one another, which it does not refuse', () => {
    const spec: Spec = { spec: 'view/0', query: { metrics: ['visitors', 'pageviews'], by: ['page'], range: '28d' },
      layers: [{ mark: 'bar', encode: { x: 'visitors', y: 'page' } }, { mark: 'bar', encode: { x: 'pageviews', y: 'page' } }, { mark: 'text', encode: { y: 'page', text: 'page' } }] };
    const c = check(on(spec));
    if (!c.ok) throw new Error(c.error);
    expect(c.views[0]!.made.find((b) => b.what === 'drawn over one another')?.why).toMatch(/"pageviews" is painted over "visitors"/);
  });
  it('every sample is drawn: a sentence, a layout, where each part comes from, and at each room what shows and why', () => {
    for (const [name, { spec }] of Object.entries({ ...samples, ...moreSamples })) {
      const c = check(on(spec));
      if (!c.ok) throw new Error(name + ': ' + c.error);
      const [view] = c.views;
      expect([c.views.length, view!.rooms.map((r) => r.room)], name).toEqual([1, ROOMS]);
      expect(view!.sentence.length, name).toBeGreaterThan(0);
      for (const r of view!.rooms) expect(r.parts.length + r.gave.length, name + ' shows something at ' + r.room.inline).toBeGreaterThan(0);
      for (const b of view!.rooms.flatMap((r) => r.because)) expect(b.why, name).toMatch(/^rule "/);
    }
  });
  it('says what would change a rule\'s verdict: the room, which is the surface\'s to give', () => {
    const c = check({ ...on(trend), rooms: [{ inline: 250 }] });
    expect(c.ok && c.views[0]!.rooms[0]).toMatchObject({ parts: ['number', 'plot'], set: { arrange: 'side' } });
    expect(c.ok && c.views[0]!.rooms[0]!.because.find((b) => b.part === 'x-axis')).toMatchObject({ what: 'hidden', rule: 'axes', lever: 'give the view 280 px wide' });
    // A room may say the size of its type, and a need of the view follows it: 280 px at the default is 210 at a 10 px label.
    const small = check({ ...on(trend), rooms: [{ inline: 250, em: 10 }] });
    expect(small.ok && small.views[0]!.rooms[0]!.parts).toContain('x-axis');
  });
  it('a spec that is refused comes back with the message resolve() gives', () => {
    for (const spec of [{ ...trend, use: 'no-such-preset' }, { query: { metrics: ['visitors'], by: ['channel'] } }, { query: trend.query, layers: [{ mark: 'line', encode: { x: 'date.day', y: 'visitors', size: 'visitors' } }] }] as Spec[])
      expect(check(on(spec))).toEqual({ ok: false, error: err(spec) });
  });
  it('and what only the schema refuses is refused too, once core has had its say: a value of the wrong kind, which core reads past', () => {
    expect(check(on({ ...trend, width: 346 } as Spec))).toEqual({ ok: false, error: err({ ...trend, width: 346 } as Spec) });
    const titled = { ...trend, title: 5 } as unknown as Spec;
    expect(err(titled)).toBeUndefined();
    expect(check(on(titled))).toEqual({ ok: false, error: 'spec.title must be string.' });
  });
  it('says what the view is for, where its author did, beside what the view says of its data', () => {
    const c = check(on({ ...trend, description: 'How many people came, day by day.' }));
    expect(c).toMatchObject({ ok: true, description: 'How many people came, day by day.' });
    expect(c.ok && c.views[0]!.sentence).toBe(check(on(trend)).ok && (check(on(trend)) as { views: { sentence: string }[] }).views[0]!.sentence);
    expect('description' in check(on(trend))).toBe(false);
  });
  it('a spec with a facet is each of its views, under its value, each read at the cell it has of the room', () => {
    const spec = facetSamples.multiples!.spec, c = check({ ...on(spec), rooms: [{ inline: 480 }, { inline: 480, block: 400 }, { inline: 200 }] });
    if (!c.ok) throw new Error(c.error);
    expect(c.views.length).toBeGreaterThan(1);
    expect(c.views.every((v) => typeof v.key === 'string' && v.rooms.length === 3)).toBe(true);
    // Two columns of 15em fit in 480 px at the default em, so each view has half of it less the gap between them; in a
    // box each has its row's height less the line its name takes; and a room too narrow for two is one column.
    const [wide, boxed, narrow] = c.views[0]!.rooms, columns = facetColumns(480, c.views.length), lines = Math.ceil(c.views.length / columns);
    expect(columns).toBe(2);
    expect(wide!.cell!.inline).toBeCloseTo((480 - FACET_GAP * EM) / 2, 1);
    expect(boxed!.cell!.block).toBeCloseTo((400 - FACET_GAP * EM * (lines - 1)) / lines - (FACET_NAME_LINE + FACET_NAME_GAP) * EM, 1);
    expect(narrow!.cell).toEqual({ inline: 200 });
    // What shows is what that view shows at its cell, and not at the whole room: at 480 a view of 232 has no room for its axes.
    const first = facets(spec, runQuery(spec.query), catalog)[0]!, alone = check({ spec: first.spec, result: first.result, catalog, rooms: [{ inline: wide!.cell!.inline }] });
    expect(alone.ok && alone.views[0]!.rooms[0]!.parts).toEqual(wide!.parts);
    expect(wide!.parts).not.toContain('x-axis');
  });
  it('a result that is not a whole answer is refused with what it lacks and what that is, before anything reads it', () => {
    const { result } = on(trend), { totals: _t, ...noTotals } = result, { meta: _m, ...noMeta } = result;
    expect(check({ spec: trend, result: noTotals as never, catalog })).toEqual({ ok: false, error: expect.stringMatching(/^The result has no "totals", and it needs it: the engine's total for each of the query's metrics, by name, and null where a metric has none/) });
    expect(check({ spec: trend, result: noMeta as never, catalog })).toEqual({ ok: false, error: expect.stringMatching(/^The result has no "meta", and it needs it: what the answer is of, as \{ "compare": null, "notes": \[\] \}/) });
    expect(check({ spec: trend, result: { ...result, rows: {} } as never, catalog })).toEqual({ ok: false, error: expect.stringMatching(/^The result gives "rows" as \{\}, and it needs it: an array of rows/) });
    expect(check({ spec: { query: { ...trend.query, metrics: ['pageviews'] } }, result, catalog })).toEqual({ ok: false, error: expect.stringMatching(/does not carry the query's "pageviews" field: its rows have .*Pass what this spec's query returned\.$/) });
  });
  it('reads a view under a container\'s rules, as a host hands them to the element: its language, where its number stands', () => {
    const plain = check({ ...on(trend), rooms: [{ inline: 346 }] }), ruled = check({ ...on(trend), rooms: [{ inline: 346 }], rules: { locale: 'de', tldrValue: { above: 'instant' } } });
    if (!plain.ok || !ruled.ok) throw new Error('not drawn');
    expect(plain.views[0]!.rooms[0]!.parts).toContain('number');
    expect(ruled.views[0]!.rooms[0]!.parts).not.toContain('number');
    expect(ruled.views[0]!.sentence).toBe(resolve(trend, on(trend).result, catalog, rulesOver({ locale: 'de' })).text);
    expect(ruled.views[0]!.sentence).not.toBe(plain.views[0]!.sentence);
    // And rules the element would refuse are refused here, with the same words.
    expect(check({ ...on(trend), rules: { patterns: 'yes' } as never })).toEqual({ ok: false, error: 'The rules give "patterns" as "yes". It is true or false: write true to show a pattern beside each series\' colour, or leave it out.' });
    expect(check({ ...on(trend), rules: { select: 'no' } as never })).toEqual({ ok: false, error: 'The rules give "select" as "no". It is true or false: write false where the host keeps no selection, or leave it out.' });
    expect(check({ ...on(trend), rules: { tldrValue: { above: 'never' } } as never })).toMatchObject({ ok: false, error: expect.stringMatching(/^The rules give "tldrValue.above" as "never"\. It is one of: instant, trend, always\./) });
    expect(check({ ...on(trend), rules: 'de' as never })).toMatchObject({ ok: false, error: expect.stringMatching(/^The rules are an object, as a host hands <ua-view> them .* and they are given as "de"\. Leave them out for the defaults\.$/) });
    expect(check({ ...on(trend), rules: null as never })).toEqual(check(on(trend)));
  });
});

group('the server: three tools over JSON-RPC', () => {
  const call = (name: string, args: object) => (handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) as { result: { content: { type: string; text: string }[]; isError?: boolean } }).result;
  it('says who it is in the version it was asked for, and lists its tools with a schema each', () => {
    expect(handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } })).toMatchObject({ id: 1, result: { protocolVersion: '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'ua-view' } } });
    expect(handle({ jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: '1999-01-01' } })).toMatchObject({ result: { protocolVersion: '2025-06-18' } });
    const listed = (handle({ jsonrpc: '2.0', id: 3, method: 'tools/list' }) as { result: { tools: { name: string; inputSchema: object }[] } }).result.tools;
    expect(listed.map((t) => t.name)).toEqual(['describe', 'check_view', 'draw_view']);
    expect(listed.every((t) => 'inputSchema' in t && !('run' in t))).toBe(true);
    expect(handle({ jsonrpc: '2.0', method: 'notifications/initialized' })).toBeUndefined();
    expect(handle({ jsonrpc: '2.0', id: 4, method: 'resources/list' })).toMatchObject({ error: { code: -32601 } });
  });
  it('check_view reads a spec on the fixture engine where no answer is passed, and on its own where one is', () => {
    const fixtures = JSON.parse(call('check_view', { spec: trend }).content[0]!.text), own = JSON.parse(call('check_view', on(trend)).content[0]!.text);
    expect(fixtures).toEqual(JSON.parse(JSON.stringify(check(on(trend)))));
    expect(own).toEqual(fixtures);
    expect(JSON.parse(call('check_view', { spec: trend, state: 'empty' }).content[0]!.text).views[0].sentence).toBe('Visitors: nothing recorded in the last 28 days.');
    expect(JSON.parse(call('check_view', { spec: { ...trend, use: 'nope' } }).content[0]!.text)).toEqual({ ok: false, error: err({ ...trend, use: 'nope' }) });
  });
  it('check_view reads a board as its views, each under its title', () => {
    const board = Object.values(boardSamples)[0]!.board, out = JSON.parse(call('check_view', { spec: board }).content[0]!.text);
    expect(Object.keys(out)).toEqual(board.views.map((v) => v.title));
    expect(Object.values(out).every((c) => (c as { ok: boolean }).ok)).toBe(true);
  });
  it('what a tool cannot do with what it was handed is an answer that names the fix', () => {
    expect(call('check_view', {})).toMatchObject({ isError: true, content: [{ text: expect.stringMatching(/^Pass "spec": a view\/0 spec, for example /) }] });
    expect(call('check_view', { spec: trend, result: runQuery(trend.query) })).toMatchObject({ isError: true, content: [{ text: expect.stringMatching(/^Pass "result" and "catalog" together/) }] });
    expect(call('check_view', { spec: trend, state: 'busy' })).toMatchObject({ isError: true, content: [{ text: '"state" is "busy", and the fixture engine has: typical, no-prior, empty.' }] });
    expect(handle({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'paint_view' } })).toMatchObject({ error: { message: 'No tool called "paint_view". There are: describe, check_view, draw_view.' } });
  });
  it('check_view takes a container\'s rules, as check does', () => {
    const rules = { locale: 'de', tldrValue: { above: 'instant' } };
    expect(JSON.parse(call('check_view', { spec: trend, rules }).content[0]!.text)).toEqual(JSON.parse(JSON.stringify(check({ ...on(trend), rules: rules as never }))));
  });
  it('check_view and draw_view take a map\'s boundary shapes, for that call alone, and a refusal for the wrong shapes says to pass them', () => {
    // Two square states on a flat sheet, and an engine's answer by state: no fixture country is one of them.
    const square = (id: string, x: number) => ({ type: 'Feature', id, properties: { name: id }, geometry: { type: 'Polygon', coordinates: [[[x, 0], [x + 1, 0], [x + 1, 1], [x, 1], [x, 0]]] } });
    const shapes = { type: 'FeatureCollection', planar: true, features: [square('OR', 0), square('WA', 1)] };
    const states = { metrics: { rate: { label: 'Rate', unit: 'count', polarity: 'none' } }, dimensions: { state: { label: 'State', type: 'categorical' } } };
    const spec = { use: 'choropleth', query: { metrics: ['rate'], by: ['state'] } }, result = { rows: [{ state: 'OR', rate: 0.8 }, { state: 'WA', rate: 0.7 }], totals: { rate: null }, meta: { compare: null, notes: [] } };
    const refused = JSON.parse(call('check_view', { spec, result, catalog: states }).content[0]!.text);
    expect(refused).toMatchObject({ ok: false, error: expect.stringMatching(/is the id of a boundary shape.* Here, pass the shapes as "shapes": a GeoJSON FeatureCollection whose ids are those values\.$/) });
    const drawn = JSON.parse(call('check_view', { spec, result, catalog: states, shapes }).content[0]!.text);
    expect(drawn).toMatchObject({ ok: true, views: [{ layout: 'geo' }] });
    // The same shapes under a name of their own, and the fixtures' countries are `geo` again after either call.
    expect(JSON.parse(call('check_view', { spec: { query: spec.query, layers: [{ mark: 'states', encode: { x: 'state', color: 'rate' } }] }, result, catalog: states, shapes: { states: shapes } }).content[0]!.text)).toMatchObject({ ok: true, views: [{ layout: 'states' }] });
    // A name the server had no mark for is gone again after the call: a spec that names it later is refused.
    expect(JSON.parse(call('check_view', { spec: { query: spec.query, layers: [{ mark: 'states', encode: { x: 'state', color: 'rate' } }] }, result, catalog: states }).content[0]!.text)).toMatchObject({ ok: false });
    const map = moreSamples.map!.spec;
    expect(check(on(map))).toMatchObject({ ok: true, views: [{ layout: 'geo' }] });
    expect(call('check_view', { spec, shapes: [] })).toMatchObject({ isError: true, content: [{ text: expect.stringMatching(/^"shapes" is a GeoJSON FeatureCollection, drawn as the geo mark, or an object of them by mark name/) }] });
    expect(call('check_view', { spec, shapes: { type: 'Feature' } })).toMatchObject({ isError: true, content: [{ text: expect.stringMatching(/^"shapes" is not a GeoJSON FeatureCollection/) }] });
    expect(call('draw_view', { spec, result, catalog: states, shapes: { states: [] } })).toMatchObject({ isError: true, content: [{ text: expect.stringMatching(/^"shapes"\.states is not a GeoJSON FeatureCollection/) }] });
  });
  it('draw_view names each picture by its width, before it', () => {
    expect(pictureName('480', 'light', 'natural')).toBe('480 px wide, light, at its natural height');
    expect(pictureName('250', 'dark', '100')).toBe('250 px wide, dark, 100 px tall');
  });
  it('describe gives the sections asked for', () => {
    expect(Object.keys(JSON.parse(call('describe', { sections: ['reads', 'catalog'], fixtures: true }).content[0]!.text))).toEqual(['reads', 'catalog']);
    expect(TOOLS.every((t) => t.description.length > 40)).toBe(true);
  });
  it('speaks over stdio, a message to a line', async () => {
    const child = spawn(process.execPath, [new URL('../packages/agent/src/server.ts', import.meta.url).pathname], { stdio: ['pipe', 'pipe', 'inherit'] });
    const lines: string[] = await new Promise((done, fail) => {
      let out = '';
      child.stdout.on('data', (d) => { out += d; const got = out.split('\n').filter(Boolean); if (got.length === 2) { child.kill(); done(got); } });
      child.on('error', fail);
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }) + '\n' + JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n' + JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }) + '\n');
    });
    expect(lines.map((l) => JSON.parse(l).id)).toEqual([1, 2]);
    expect(JSON.parse(lines[1]!).result.tools).toHaveLength(3);
  }, 20000);
});
