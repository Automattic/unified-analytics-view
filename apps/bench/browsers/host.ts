import * as core from '@unified-analytics/core';
import { UaView, defineUaView, surfaceSheet } from '@unified-analytics/dom';
import { catalog, facetSamples, moreSamples, runQuery, samples, type Scenario } from '@unified-analytics/fixtures';
import { registerLinkPainter } from '@unified-analytics/flow/dom';
import { registerGeoPainters } from '@unified-analytics/geo/dom';
import { registerPartitionPainter } from '@unified-analytics/partition/dom';

/* The script of a host that is not the bench: it registers the element and shows a sample where a test asks for one. It
 * runs in the browser, as one built file, and a test reaches it as `host`. */
defineUaView(); registerGeoPainters(); registerLinkPainter(); registerPartitionPainter();
document.adoptedStyleSheets.push(surfaceSheet());

const all = { ...samples, ...moreSamples, ...facetSamples };
export interface Room { width?: number; height?: number | null; scenario?: Scenario }

// A host watches the size of what it holds. What a view writes after it is resized must not come back here in the frame
// it is written in, or the page is told of a loop.
const watch = new ResizeObserver(() => {});

/** Show a sample in a frame of its own: a box where it is given a height, and else as tall as it asks to be. */
function show(name: string, { width = 480, height, scenario = 'typical' }: Room = {}): UaView {
  const frame = document.createElement('div'), view = document.createElement('ua-view') as UaView, { spec } = all[name]!;
  frame.className = height ? 'ua-row' : 'ua-stack';
  frame.style.inlineSize = width + 'px'; if (height) frame.style.blockSize = height + 'px';
  Object.assign(view, { spec, catalog, result: runQuery(spec.query, scenario) });
  frame.append(view); document.body.append(frame);
  watch.observe(frame); watch.observe(view);
  return view;
}
/** The views the page itself holds, and not the ones inside them, by the sample each shows. */
const shown = new Map<string, UaView>();
/** Every sample, and nothing else on the page. */
function showAll(room: Room = {}): void {
  document.body.replaceChildren(); document.body.classList.toggle('boxes', !!room.height); shown.clear();
  for (const name of Object.keys(all)) shown.set(name, show(name, room));
}
/** Hand every view another width, or another answer to the query it has. */
function resize(width: number): void { for (const v of shown.values()) v.parentElement!.style.inlineSize = width + 'px'; }
function answer(scenario: Scenario): void { for (const v of shown.values()) v.result = runQuery(v.spec!.query, scenario); }

const frames = async (n: number) => { while (n--) await new Promise(requestAnimationFrame); };
/** Every view under `root`, those inside another among them: a facet's, and the one a view gives way to. */
const views = (root: ParentNode): UaView[] => [...root.querySelectorAll<UaView>('ua-view')].flatMap((v) => [v, ...views(v.shadowRoot!)]);
/** Wait until every view says it is drawn. */
async function drawn(): Promise<void> { while (!views(document).every((v) => v.getAttribute('state') === 'drawn')) await frames(1); }
/** What plays in a view. The box of one that waits for its data fades in for every reader, and is no motion. */
const plays = (view: UaView) => view.shadowRoot!.getAnimations().filter((a) => !(a.effect as KeyframeEffect).target!.matches('.uav-loading'));
/** What of a view is on its way: a mark that is moving or leaving, a digit that rolls, a transition. The change's arrow
 * beats for as long as it is there, so it is on its way nowhere. */
const moves = (view: UaView) => !!view.shadowRoot!.querySelector('[data-moving], [data-exit], [data-roll]') || plays(view).some((a) => a.effect!.getComputedTiming().endTime !== Infinity);
/** The samples in which anything moves, a beat among it. */
const moving = () => [...shown].filter(([, view]) => [view, ...views(view.shadowRoot!)].some((v) => moves(v) || plays(v).length)).map(([name]) => name);
/** Wait until every view is drawn with the page's faces and nothing in one is on its way: a room that changed is read
 * in the frame after, and a change of data moves its marks for a while. */
async function settled(): Promise<void> {
  await drawn(); await document.fonts.ready; await frames(5);
  while (views(document).some(moves)) await frames(2);
  await drawn();
}

/** How a view stands: every box in it, from the view's own corner, and what the measured pass wrote on it. */
function look(view: UaView): Record<string, string> {
  const out: Record<string, string> = {}, home = view.getBoundingClientRect();
  const read = (root: ParentNode, within: string) => {
    const count: Record<string, number> = {};
    for (const el of root.querySelectorAll<HTMLElement>('.uav, .uav *')) {
      // What is never seen, what is a view of its own, the number's arrow, which beats, and the holder of what is drawn under the marks, which may be empty.
      if (!el.getClientRects().length || el.localName === 'ua-view' || el.closest('.uav-room, .uav-trend') || el.matches('.uav-ground')) continue;
      const kind = el.getAttribute('class') || el.localName, name = within + (el.dataset?.key ?? kind + ' ' + (count[kind] = (count[kind] ?? 0) + 1)), r = el.getBoundingClientRect();
      out[name] = JSON.stringify([r.left - home.left, r.top - home.top, r.width, r.height].map((n) => +n.toFixed(2)).concat(['data-fit', 'data-held', 'data-label', 'data-thin'].map((a) => el.getAttribute(a)) as never[]));
    }
    for (const v of root.querySelectorAll<UaView>('ua-view')) if (v.getClientRects().length) read(v.shadowRoot!, within + v.className + ' > ');
  };
  read(view.shadowRoot!, '');
  return out;
}
const looks = () => new Map([...shown].map(([name, v]) => [name, look(v)]));
/** What differs between two looks of a view by more than a box's rounding, in words, the first of each view's. */
function differs(was: Map<string, Record<string, string>>, now: Map<string, Record<string, string>>): string[] {
  const same = (a?: string, b?: string) => a === b || (!!a && !!b && (JSON.parse(a) as unknown[]).every((x, i) => { const y = (JSON.parse(b) as unknown[])[i]; return typeof x === 'number' ? Math.abs(x - (y as number)) < 0.3 : x === y; }));
  return [...was].flatMap(([name, a]) => { const b = now.get(name)!, keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !same(a[k], b[k])); return keys.length ? [`${name}: ${keys.length} parts, first "${keys[0]}", ${a[keys[0]!] ?? 'absent'} and then ${b[keys[0]!] ?? 'absent'}`] : []; });
}

const host = { core, UaView, catalog, runQuery, names: Object.keys(all), watch, show, showAll, shown, resize, answer, frames, drawn, moving, settled, looks, differs };
export type Host = typeof host;
declare global { interface Window { host: Host } var host: Host }
window.host = host;
