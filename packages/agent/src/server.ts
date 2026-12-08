import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { boardViews, customMarks, registerMark, unregisterMark, type Board, type Catalog, type ContainerRules, type Result, type Spec } from '@unified-analytics/core';
import { catalog as fixtureCatalog, runQuery, scenarios, type Scenario } from '@unified-analytics/fixtures';   // registers the custom marks too
import { registerGeo, type Shapes } from '@unified-analytics/geo';
import { ROOMS, check, describe, type Checked, type Room } from './index.ts';

/* The agent surface as an MCP server, over stdio: three tools, and no library.
 *
 *   describe     what can be said: the schemas, what each mark reads, the guides, the fit rules, the presets.
 *   check_view   a spec read with no browser: the refusal, or what the view says and shows at each room, and why.
 *   draw_view    a spec drawn in a browser by the bench's capture: pictures at a ladder of widths, and what the check found.
 *
 * A view is drawn on the answer and the catalog it is handed. With neither it is drawn on the fixtures' engine, in the
 * data state asked for, which is how an author tries a spec before there is an engine to ask.
 *
 * A client is told to run this file, and needs Node 24 or later, which runs TypeScript as it is:
 *   { "mcpServers": { "ua-view": { "command": "node", "args": ["<this repository>/packages/agent/src/server.ts"] } } }
 * Claude Code 2.1 was connected to it that way on November 24, 2026: it listed the tools and called check_view.
 *
 * ponytail: the protocol is written out here, JSON-RPC 2.0 with a message to a line, for the three methods a server of
 * tools needs. It adds no dependency. If this grows resources or prompts, take the MCP SDK and delete the loop below. */

type Content = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string };
interface Tool { name: string; description: string; inputSchema: object; run(args: Record<string, unknown>): Content[] }
const text = (v: unknown): Content[] => [{ type: 'text', text: typeof v === 'string' ? v : JSON.stringify(v, null, 1) }];

/** A view's answer and catalog: the ones handed over, or the fixtures' in the data state asked for. */
function inputs(args: Record<string, unknown>, spec: Spec): { result: Result; catalog: Catalog } {
  if ((args.result == null) !== (args.catalog == null)) throw new Error('Pass "result" and "catalog" together, as the query layer returned them, or neither, to draw on the fixture engine.');
  if (args.result) return { result: args.result as Result, catalog: args.catalog as Catalog };
  const state = (args.state ?? 'typical') as Scenario;
  if (!scenarios.includes(state)) throw new Error('"state" is ' + JSON.stringify(args.state) + ', and the fixture engine has: ' + scenarios.join(', ') + '.');
  return { result: runQuery(spec.query, state), catalog: fixtureCatalog };
}
const specOf = (args: Record<string, unknown>): Spec => {
  if (!args.spec || typeof args.spec !== 'object') throw new Error('Pass "spec": a view/0 spec, for example { "use": "line", "query": { "metrics": ["visitors"], "by": ["date.day"], "range": "28d" } }.');
  return args.spec as Spec;
};

const VIEW = { type: 'object', description: 'A view/0 spec, or a board/0 board of them. The schema is in `describe`.' };
const DATA = {
  result: { type: 'object', description: 'What the spec\'s query returned: { rows, totals, meta }. Its schema is `result` in `describe`. With `catalog`. Left out, the view is drawn on the fixture engine.' },
  catalog: { type: 'object', description: 'The catalog the query was run against: { metrics, dimensions }. With `result`.' },
  state: { enum: scenarios, description: 'The fixture engine\'s data state, where no result is passed: typical, no-prior (a comparison asked for and none there) or empty.' },
  rules: { type: 'object', description: 'The container\'s rules, as a host hands them to <ua-view> in its `rules` property, and never a spec\'s: "locale" (a BCP 47 tag), "tldrValue": { "above": "instant" | "trend" | "always" } (where the number stands over the marks: "instant" keeps it off a plot along time), "patterns": true (a pattern beside each series\' colour), "definitions": false, "select": false (where the host keeps no selection), "words". Left out, the defaults.' },
  shapes: { type: 'object', description: 'Boundary shapes for a map, as a host registers them with registerGeo(): a GeoJSON FeatureCollection whose features\' ids are the values of the dimension on the map\'s x, drawn as the `geo` mark (and the `choropleth` preset). For other mark names, an object of them by name: { "us-states": {...} }. Coordinates are longitude and latitude, or with "planar": true, x and y on a flat sheet (tiles). Used for this call only. Left out, `geo` is the fixtures\' 123 countries, keyed by ISO 3166-1 alpha-2 codes.' },
};

/** Boundary shapes handed to a tool, by the mark name each is drawn as. Refused, with the fix, where they are not shapes. */
export function shapesOf(given: unknown): Record<string, Shapes> {
  if (given == null) return {};
  const isSet = (v: unknown): v is Shapes => !!v && typeof v === 'object' && (v as Shapes).type === 'FeatureCollection' && Array.isArray((v as Shapes).features);
  if (typeof given !== 'object' || Array.isArray(given) || !Object.keys(given).length) throw new Error('"shapes" is a GeoJSON FeatureCollection, drawn as the geo mark, or an object of them by mark name. Pass { "type": "FeatureCollection", "features": [...] }.');
  // One set is known by what GeoJSON says of itself; anything else is sets by name.
  const one = 'type' in given || 'features' in given, named = (one ? { geo: given } : given) as Record<string, unknown>;
  for (const [name, set] of Object.entries(named)) if (!isSet(set)) throw new Error('"shapes"' + (one ? '' : '.' + name) + ' is not a GeoJSON FeatureCollection: it needs "type": "FeatureCollection" and a "features" array, each feature with an "id" that is a value of the map\'s dimension.');
  return named as Record<string, Shapes>;
}
/** Run `f` with the shapes registered as the marks they are named for, and the marks as they were after it: one that
 * was there before is put back, and one that was not is taken out. */
export function withShapes<T>(shapes: Record<string, Shapes>, f: () => T): T {
  const before = Object.keys(shapes).map((name) => [name, customMarks().get(name)] as const);
  try {
    for (const [name, set] of Object.entries(shapes)) registerGeo(set, { name });
    return f();
  } finally { for (const [name, mark] of before) if (mark) registerMark(name, mark); else unregisterMark(name); }
}
/** What a refusal can be done about here: where the shapes are the wrong ones, they are this tool's to take. */
const hinted = (c: Checked, args: Record<string, unknown>): Checked => (!c.ok && args.shapes == null && /boundary shape/.test(c.error) ? { ...c, error: c.error + ' Here, pass the shapes as "shapes": a GeoJSON FeatureCollection whose ids are those values.' } : c);

/** The widths draw_view returns a picture of: a sidebar's, a tile's and a cell's. */
const PICTURED = ['480', '250', '120'];
/** What draw_view says before each picture: its width first, which is how a picture is told from the next. */
export const pictureName = (width: string, theme: string, height: string) => width + ' px wide, ' + theme + ', ' + (height === 'natural' ? 'at its natural height' : height + ' px tall');

/** Where the bench is: the capture and the check are its, and are run as it runs them. */
const BENCH = new URL('../../../apps/bench/', import.meta.url).pathname;

export const TOOLS: Tool[] = [
  { name: 'describe',
    description: 'What a view can say, as data: the JSON Schemas (view, result, catalog, board, scene), where result is what an engine returns for a query, the channels and fields each mark reads in each layout, which encoding each guide is read off, the fit rules by which a view gives way when room is short, and the presets. Read it before writing a spec or an engine. `sections` picks some of it.',
    inputSchema: { type: 'object', properties: { sections: { type: 'array', items: { enum: ['schemas', 'reads', 'needs', 'fields', 'customMarks', 'guides', 'fit', 'presets', 'catalog'] } }, catalog: DATA.catalog, fixtures: { type: 'boolean', description: 'Include the fixture catalog: the metrics and dimensions a spec may name when it is drawn on the fixture engine.' } } },
    run: (args) => {
      const all = describe((args.catalog as Catalog | undefined) ?? (args.fixtures ? fixtureCatalog : undefined)) as Record<string, unknown>, only = args.sections as string[] | undefined;
      return text(only ? Object.fromEntries(only.map((s) => [s, all[s]])) : all);
    } },
  { name: 'check_view',
    description: 'Read a spec with no browser. A spec that is refused comes back with the reason, which names the fix. One that is drawn comes back with its sentence, its layout and where in the spec each part comes from, and at each room the parts that show, what a fit rule hides or changes there, and the lever that would change it. It measures nothing: use draw_view to see it.',
    inputSchema: { type: 'object', required: ['spec'], properties: { spec: VIEW, ...DATA, rooms: { type: 'array', description: 'The rooms to read it at, in px. Left out: a sidebar (346 wide), a tile (250 by 100) and a cell (120 by 60). A facet\'s views are each read at the cell they have of the room, which comes back as `cell`.', items: { type: 'object', required: ['inline'], properties: { inline: { type: 'number' }, block: { type: 'number' }, em: { type: 'number', description: 'The size of the view\'s type in px, its label face, where a theme sets one. A need of the view follows it.' } } } } } },
    run: (args) => {
      const spec = specOf(args), rooms = (args.rooms as Room[] | undefined) ?? ROOMS, rules = args.rules as Partial<ContainerRules> | undefined;
      return withShapes(shapesOf(args.shapes), () => {
        // A board is its views, each on the board's shared query: every one is checked, under its title.
        if ((spec as { spec?: string }).spec === 'board/0') {
          if (args.result) throw new Error('A board\'s views each have an answer of their own, so one "result" is not theirs. Check each view with its own, or leave "result" and "catalog" out to read them on the fixture engine.');
          const out: Record<string, Checked> = {};
          for (const v of boardViews(spec as unknown as Board, fixtureCatalog)) out[v.key] = hinted(check({ spec: v.spec, ...inputs(args, v.spec), rooms, rules }), args);
          return text(out);
        }
        return text(hinted(check({ spec, ...inputs(args, spec), rooms, rules }), args));
      });
    } },
  { name: 'draw_view',
    description: 'Draw a spec in a browser, as <ua-view> draws it, at a ladder of widths from 480 px to 40 px. Returns pictures of three of them, 480, 250 and 120 px wide, each named before it, where every frame and every part is saved, and what the check found: a part cut or reaching past its frame, parts that cross, a part that shows where its fit rule says it should not. A facet\'s parts are measured in each of its views, named "<part>@<value>", and held to all of that but its fit rules, which check_view reads at each view\'s cell. Slow: it starts a browser.',
    inputSchema: { type: 'object', required: ['spec'], properties: { spec: VIEW, ...DATA, theme: { enum: ['light', 'dark'] }, height: { type: 'number', description: 'A height in px to hand the view. Left out, it takes its natural height.' } } },
    run: (args) => {
      const spec = specOf(args), given = inputs(args, spec), rules = args.rules as Partial<ContainerRules> | undefined, shapes = shapesOf(args.shapes);
      if (!existsSync(BENCH + 'capture.ts')) throw new Error('The bench is not beside this package, and it is what draws: run this server from a checkout of the repository, or use check_view.');
      const refusal = withShapes(shapes, () => hinted(check({ spec, ...given, rules }), args));
      if (!refusal.ok) return text(refusal);                                // refused before a browser is started
      const file = join(mkdtempSync(join(tmpdir(), 'ua-view-')), 'view.json');
      writeFileSync(file, JSON.stringify({ spec, ...(args.result != null && given), ...(rules && { rules }), ...(Object.keys(shapes).length && { shapes }) }));
      const theme = (args.theme ?? 'light') as string, height = args.height == null ? 'natural' : String(args.height);
      const ran = execFileSync('node', ['capture.ts', 'spec=' + file, 'themes=' + theme, 'heights=' + height, 'scenario=' + (args.state ?? 'typical')], { cwd: BENCH, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      const at = /frames in (\S+)/.exec(ran)?.[1];
      if (!at) throw new Error('The capture ran and named no folder: ' + ran.slice(-200));
      execFileSync('node', ['check.ts', 'capture=' + at], { cwd: BENCH, stdio: 'ignore' });
      const { records } = JSON.parse(readFileSync(at + 'capture.json', 'utf8')) as { records: { width: string; frame: string; measure: { width: number; height: number; parts: Record<string, unknown> } }[] };
      const findings = JSON.parse(readFileSync(at + 'check.json', 'utf8')) as { check: string; part: string; width: string; detail: string }[];
      const shown = PICTURED.flatMap((w) => records.filter((r) => r.width === w));
      return [
        ...text({ folder: at, frames: records.map((r) => ({ width: r.width, size: r.measure.width + ' × ' + r.measure.height, parts: Object.keys(r.measure.parts), picture: at + r.frame })), findings: findings.map((f) => ({ check: f.check, part: f.part, width: f.width, detail: f.detail })) }),
        // Each picture is named before it, by its width: a client that keeps them in order of arrival still knows which is which.
        ...shown.flatMap((r): Content[] => [...text(pictureName(r.width, theme, height) + ': ' + at + r.frame), { type: 'image', data: readFileSync(at + r.frame).toString('base64'), mimeType: 'image/png' }]),
      ];
    } },
];

/** The versions of the protocol this speaks. A client that asks for one of them gets it, and any other gets the last. */
const VERSIONS = ['2024-11-05', '2025-03-26', '2025-06-18'];
interface Message { jsonrpc: '2.0'; id?: number | string; method?: string; params?: Record<string, unknown> }

/** Answer one message. A notification has no id and gets no answer. */
export function handle(m: Message): object | undefined {
  const reply = (result: object) => ({ jsonrpc: '2.0', id: m.id, result }), fail = (code: number, message: string) => ({ jsonrpc: '2.0', id: m.id, error: { code, message } });
  if (m.id === undefined) return undefined;
  if (m.method === 'initialize') return reply({ protocolVersion: VERSIONS.includes(m.params?.protocolVersion as string) ? m.params!.protocolVersion : VERSIONS.at(-1), capabilities: { tools: {} }, serverInfo: { name: 'ua-view', version: '0.0.0' } });
  if (m.method === 'ping') return reply({});
  if (m.method === 'tools/list') return reply({ tools: TOOLS.map(({ run: _run, ...tool }) => tool) });
  if (m.method === 'tools/call') {
    const tool = TOOLS.find((t) => t.name === m.params?.name);
    if (!tool) return fail(-32602, 'No tool called ' + JSON.stringify(m.params?.name) + '. There are: ' + TOOLS.map((t) => t.name).join(', ') + '.');
    // What a tool cannot do with what it was handed is an answer, with its fix, and not a fault of the protocol.
    try { return reply({ content: tool.run((m.params!.arguments as Record<string, unknown>) ?? {}) }); } catch (e) { return reply({ content: text((e as Error).message), isError: true }); }
  }
  return fail(-32601, 'This server answers initialize, ping, tools/list and tools/call, and not ' + JSON.stringify(m.method) + '.');
}

// Run as a program, it speaks over stdio: a message to a line, each way.
if (import.meta.main) {
  createInterface({ input: process.stdin }).on('line', (line) => {
    if (!line.trim()) return;
    let answer: object | undefined;
    try { answer = handle(JSON.parse(line) as Message); } catch { answer = { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'That line is not JSON. Send one JSON-RPC message to a line.' } }; }
    if (answer) process.stdout.write(JSON.stringify(answer) + '\n');
  });
}
