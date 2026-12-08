import { CONTAINER_RULES, DELTA_FULL, EM, FACET_GAP, FACET_LEAST, NOTE_LEAST, NUMBER_FITS, NUMBER_GAP, NUMBER_SHORT, buildScene, customMarks, expand, explain, facetBecause, facets, fallbackOf, fallbackRule, fills, formats, gaveWay, hasOf, resolve, selectedBecause } from '@unified-analytics/core';
import type { Because, Catalog, ContainerRules, Explanation, FitRule, Formats, Layout, Result, SceneNode, Spec, Where } from '@unified-analytics/core';
import { compileFitRules } from './compile.ts';
import { LEGEND_LINE } from './chrome/legend.ts';
import { CHROME_CSS, swatch } from './chrome/index.ts';
import { SWATCH } from './chrome/swatch.ts';
import { X_AXIS_FACE } from './chrome/axes.ts';
import { attr, ensure, keyed, paintVar, text } from './dom.ts';
import { DOTS_CSS } from './dots.ts';
import { PIXELS_CSS, pixels } from './pixels.ts';
import { paintTable } from './table.ts';
import { KEYS_CSS, Keys, hideReadout, readoutOf } from './keys.ts';
import { LAYOUTS, painterOf, registered } from './layouts/index.ts';
import { fitBeside, fitNumber, readNumber } from './measure.ts';
import { rowsRoom } from './layouts/rows.ts';
import { MOTION_CSS, begin, register, settle, still } from './motion.ts';
import { FACES, FOCUS, HUES_CSS, token } from './tokens.ts';
import { DISPLAY_LINE, DRAWN, IN_BOX, NUMBER_SMALL, SHOWN, VISUALLY_HIDDEN, em, lineOf, shortForm, type LayoutPainter } from './layout.ts';

/* <ua-view>: one view, in whatever room it is handed. It plans once per data change, for a container with no
 * limits, builds the ratio scene and paints it. The stylesheet fits it. On resize only the measured pass runs
 * (measure.ts), a frame later, for what a stylesheet cannot see. Where there is no ResizeObserver, or no
 * requestAnimationFrame, the stylesheet stands alone.
 * The host is the `view` container. By default it fills the width and takes its natural height; a surface
 * layout that hands out a box makes it `container-type: size`, and the body fills what is left. */

/** The space before the pulse beside the number, and between it and the number, in em of the view's type. */
const PULSE_MARGIN = [0.15, 0.6] as const;

/* Everything the element owns, in one layer, so a compiled fit rule beats it whatever the specificity. Every painter's
 * styles, the built-in ones' and a custom mark's alike, come in one place in it: after the base, before the chrome. */
const stylesOf = (painters: LayoutPainter[]) => `@layer uav {
/* The view is set in its label face, and every part of it that holds no text of its own inherits that: an em is the
 * size of the view's type, in a fit rule's query (compile.ts) and in every size these stylesheets set. A text says its
 * own face, and a size on it is in that face's em. Where a part in one face must line up with one in another, both
 * take the view's em as a size handed down: --uav-em, a registered length (motion.ts), written em() (layout.ts).
 * ponytail: a block that holds a line of text in a smaller face is as tall as the view's own line unless it is set
 * in that face too, as a map's note is (packages/geo). Look for that first where a line of small text sits low. */
:host { display: block; container: uav-view / inline-size; font-size: ${token('font-size-label')}; line-height: 1.3; text-align: start; text-indent: 0; color: ${paintVar('ink')}; }
${HUES_CSS}
:host([hidden]), [hidden] { display: none !important; }
/* The faces, worked out here and nowhere else. A page's type tokens may be fluid, in cqi, and these are the view's
 * children: the view is their container, so a face is one size across the whole of it. Read inside the plot, which
 * is a container itself, the same token would give another. They are registered as lengths (motion.ts), which is what
 * makes each a size here and not a formula handed down. Where that fails a part reads the token for itself.
 * Unthemed, the label is 1em of the host and the rest so much of it. An em in a token is read here, against the label
 * the host has taken: so a container sizes a view by its own font-size, and a label token given in em (not 1em) would
 * apply twice, once on the host and once here.
 * What follows from a face is written from it: a line of the legend, and the x axis, are as tall as their text needs. */
.uav, .uav-ruler, .uav-error, .uav-facets { ${FACES.map((f) => `--uav-font-${f}: ${token('font-size-' + f)};`).join(' ')} --uav-em: 1em;
  --uav-legend-line: calc(var(--uav-font-label) * ${LEGEND_LINE} / ${DRAWN.label}); --uav-x-axis-block: ${X_AXIS_FACE}; }
.uav { position: relative; box-sizing: border-box; block-size: 100%; margin: 0; display: grid; grid-template: "number" auto "body" minmax(0, 1fr) / minmax(0, 1fr); print-color-adjust: exact; }
/* A bar, a segment, a swatch and a rule are backgrounds. A printer leaves those out unless told, and forced colours
 * repaint them as the page, so both are told to leave a mark its paint. */
.uav-body i { forced-color-adjust: none; }
.uav-prose { ${VISUALLY_HIDDEN} }
/* What the view is for, in its author's words (a spec's description), said before the sentence and never shown: where a view is its sentence, it is the sentence alone. */
.uav-about { ${VISUALLY_HIDDEN} }
/* What is said when the sentence changes under a reader. It stands outside the figure, which is hidden while a view loads. */
.uav-live { ${VISUALLY_HIDDEN} }
.uav-body { grid-area: body; box-sizing: border-box; min-inline-size: 0; block-size: var(--uav-body-block, auto); }
.uav-error { margin: 0; font-size: var(--uav-font-label); overflow-wrap: anywhere; color: ${paintVar('delta.bad')}; }
/* Loading: until the view has an input it has not been handed, or until its turn to paint has come. A plot's natural
 * height in a stack, and the whole of a box it is handed. It comes in only after a moment, so a view that paints at
 * once never shows it, and then breathes on its opacity alone, which asks nothing of the page's style. */
.uav-loading { block-size: ${CONTAINER_RULES.axes.height}em; border-radius: ${token('border-radius-bar')}; background: ${token('color-grid')};
  animation: uav-loading-in .2s .15s both, uav-loading 1.2s .35s ease-in-out infinite alternate; }
${IN_BOX} { .uav-loading { block-size: 100%; } }
@keyframes uav-loading-in { from { opacity: 0; } }
@keyframes uav-loading { to { opacity: .5; } }
@media (prefers-reduced-motion: reduce) { .uav-loading { animation: uav-loading-in .2s .15s both; } }

/* A line's height is a ratio of its face, so it follows a face that a token has moved. */
.uav-f-tick { font-size: var(--uav-font-tick); font-family: ${token('font-family-tick')}; }
.uav-f-label { font-size: var(--uav-font-label); }
.uav-f-value { font-size: var(--uav-font-value); font-family: ${token('font-family-value')}; font-weight: ${token('font-weight-value')}; font-variant-numeric: tabular-nums; }
/* Words set among the marks, a point's name or what a rule stands for, are read as words: in the page's own face,
 * whatever face the axis and the small numbers have. */
.uav-plot :is(.uav-f-tick, .uav-f-value) { font-family: inherit; }
/* Small type in a pixel face is set with every pixel whole: the optical size a browser would pick for it thins them unevenly. */
.uav-f-tick, .uav-f-value { font-optical-sizing: none; }
.uav-f-display { font-size: var(--uav-font-display); line-height: ${lineOf('display', DISPLAY_LINE)}; font-weight: ${token('font-weight-display')}; font-variant-numeric: tabular-nums; letter-spacing: ${token('letter-spacing-display')}; }

/* The number: a value, then a delta and a note, each on its own line. It is in every scene and shows when the
 * plan names it or a fit rule brings it in. */
.uav-number { grid-area: number; display: none; white-space: nowrap; }
.uav[data-parts~="number"] .uav-number { display: block; }
.uav[data-parts~="number"]:not([data-layout="none"]) .uav-number { margin-block-end: ${NUMBER_GAP}em; }
.uav-number > * { color: var(--uav-paint); }
.uav-number > b { display: inline-block; vertical-align: middle; max-inline-size: 100%; }
/* A number in dots is a block, so its screen has the number's whole width to fill. The ruler's is as wide as its glyphs. */
:not(.uav-ruler) > .uav-number > b:has(.uav-glyphs) { display: block; }
/* Beside a pulse it is what the pulse and its margins leave. */
:not(.uav-ruler) > .uav-number > .uav-pulse + b:has(.uav-glyphs) { display: inline-block; inline-size: calc(100% - ${em(SWATCH.pulse + PULSE_MARGIN[0] + PULSE_MARGIN[1])}); }
.uav-number > span { display: block; line-height: ${lineOf('label', 1.35)}; overflow: hidden; text-overflow: ellipsis; }
.uav-number > .uav-f-tick { line-height: ${lineOf('tick', 1.2)}; }
.uav-pulse { vertical-align: middle; margin-inline: ${PULSE_MARGIN[0]}em ${PULSE_MARGIN[1]}em; }
.uav-short { display: none; }
/* What the number's fit rules say at the sizes the measured pass read, as data-fit on the number: its size, its forms, and whether its note fits. */
${shortForm('.uav-number[data-fit~="short"] > .uav-f-display', '.uav-number[data-fit~="delta-short"] > .uav-f-value')}
.uav-number[data-fit~="small"] > .uav-f-display { ${NUMBER_SMALL} }
.uav-number[data-fit~="no-note"] > .uav-f-tick { display: none; }
/* A number the pass has not set carries no data-fit: one beside a bare plot, which its layout sets, or any number
 * where the pass does not run. For that one core's widths for the shorter forms stand in (sizes.ts). */
@container uav-view (inline-size < ${DELTA_FULL}em) { ${shortForm('.uav-number:not([data-fit]) > .uav-f-value')} }
@container uav-view (inline-size < ${NUMBER_SHORT}em) {
  ${shortForm('.uav-number:not([data-fit]) > .uav-f-display')}
  .uav-number:not([data-fit]) > .uav-f-display { ${NUMBER_SMALL} }
}
@container uav-view (inline-size < ${NOTE_LEAST}em) { .uav-number:not([data-fit]) > .uav-f-tick { display: none; } }

/* What the measured pass reads. The room takes the view's width, and its height only when the view was handed a
 * box, so nothing the pass writes can resize it. The ruler holds the number set in each of its forms, clipped to
 * nothing so that it adds no overflow, and outside the figure so that no fit rule reaches it. */
.uav-room { position: absolute; inset-inline: 0; inset-block-start: 0; block-size: 0; visibility: hidden; pointer-events: none; }
${IN_BOX} { .uav-room { block-size: 100%; } }
.uav-ruler { position: absolute; inline-size: 0; block-size: 0; overflow: hidden; visibility: hidden; pointer-events: none; }
.uav-ruler > .uav-number { display: block; position: absolute; inline-size: max-content; }
.uav-ruler > .uav-number > span { inline-size: max-content; }

${painters.map((p) => p.css).join('\n')}
${CHROME_CSS}
${MOTION_CSS}
${KEYS_CSS}
${DOTS_CSS}
${PIXELS_CSS}

/* Only a size container answers a block-size query, so this matches exactly when a layout has handed the view a
 * box. The body then takes the height left over. No attribute on the view. */
${IN_BOX} { .uav-body { block-size: auto; } }

/* The prose alone: the last rung, set by the plan or, when the number itself does not fit, by the number's own fit rule ("number"), which the measured pass applies.
 * It scrolls, unseen, in a box the view was handed, so its row is the box's and its words never paint past it. */
.uav:is([data-layout="prose"], [data-fit="prose"]) > :not(.uav-prose, .uav-room) { display: none !important; }
.uav:is([data-layout="prose"], [data-fit="prose"]) > .uav-prose { ${SHOWN} overflow: hidden; white-space: normal; font-size: var(--uav-font-label); }

/* The same result as a table, in place of the marks. The switch is public: the surface that offers it is outside the shadow root. */
.uav-table { display: none; inline-size: 100%; border-collapse: collapse; font-size: var(--uav-font-tick); font-variant-numeric: tabular-nums; }
.uav-table :is(th, td) { padding: 0.25em 1em 0.25em 0; text-align: start; font-weight: 400; border-block-end: 1px solid ${paintVar('grid')}; }
.uav-table :is(thead th, tfoot td, tfoot th) { font-weight: ${token('font-weight-heading')}; }
.uav-table [data-num] { text-align: end; padding-inline: 1em 0; }
:host([table]) .uav > :not(.uav-table, .uav-prose, .uav-room) { display: none !important; }
:host([table]) .uav { display: block; overflow: auto; }
/* It is a tab stop while it scrolls (#scrolls), and wears the one outline then. */
.uav:focus-visible { ${FOCUS.inside} }
:host([table]) .uav-table { display: table; }
}`;
/** The element's stylesheet with the built-in painters, which is what a view loading or refused adopts. */
export const BASE_CSS = stylesOf(Object.values(LAYOUTS));
// With the painters registered since, worked out again only when one is.
let styled = 0, styles = BASE_CSS;
const allStyles = () => (styled === registered ? styles : ((styled = registered), (styles = stylesOf(Object.values(LAYOUTS)))));

/** The two surface layouts of docs/archive/dom-painter-plan.md section 4.2. The surface owns them; they are here so that a
 * surface which is itself a custom element can adopt them into its shadow root. */
export const SURFACE_CSS = `.ua-stack { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--ua-space-s, 0.75em); }
.ua-row { display: flex; gap: var(--ua-space-s, 0.75em); }
.ua-row > ua-view { flex: 1 1 0; min-inline-size: 0; block-size: 100%; container-type: size; }`;
export function surfaceSheet(): CSSStyleSheet {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(SURFACE_CSS);
  return sheet;
}

/* A layout whose rule names a `fallback` is painted twice: by this view, and as that preset by a view of its own
 * beside the figure, handed the same query, result, catalog and rules. That one is its own container, with its own
 * rules, keyboard and measured pass. The compiled rule shows one of the two, so nothing runs on resize. The table is
 * the same query's either way, so it is this view's. */
export const FALLBACK_CSS = `@layer uav {
/* A view that stands inside this one, the one it gives way to or a facet's, takes this view's em and not one of its
 * own: a label token that is fluid would be read there against this view's width, and the same list would be set
 * smaller as a fallback than it is alone. A rule from outside a view is heard over the view's own. A facet's views
 * are the same rule in FACET_CSS, the one sheet a facet adopts. */
.uav-fallback { font-size: inherit; display: none; }
${IN_BOX} { .uav-fallback { block-size: 100%; container-type: size; } }
:host([table]) .uav { display: block !important; }
:host([table]) .uav-fallback { display: none !important; }
}`;
/* A spec with a `facet` is a small board (reference, Decided 26 and 45). This view then draws nothing of its own: it
 * holds a view for each value, in a grid that wraps where one would have less than FACET_LEAST. Each is its own
 * container, with its own rules, keyboard and measured pass, so nothing runs on resize. A view paints no title, so
 * the name of its value stands over each. In a box the rows share its height, and each view is handed its part. */
export const FACET_CSS = `@layer uav {
.uav-facets { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, ${FACET_LEAST}em), 1fr)); gap: ${FACET_GAP}em; }
.uav-facet { display: grid; grid-template-rows: auto minmax(0, 1fr); gap: 0.3em; min-inline-size: 0; }
.uav-facet-name { font-size: var(--uav-font-label); color: ${paintVar('ink.muted')}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* Each view takes this one's em, as a fallback does (FALLBACK_CSS). */
.uav-facet-view { font-size: inherit; }
${IN_BOX} { .uav-facets { block-size: 100%; grid-auto-rows: minmax(0, 1fr); } .uav-facet-view { block-size: 100%; container-type: size; } }
}`;
// One sheet per text and per document: a constructed sheet cannot be adopted outside the document it was made for,
// and a view may be put into another one (a preview frame, a window opened from the page).
const sheets = new WeakMap<Document, Map<string, CSSStyleSheet>>();
function sheet(doc: Document, css: string): CSSStyleSheet {
  let own = sheets.get(doc);
  if (!own) sheets.set(doc, own = new Map());
  let s = own.get(css);
  if (!s) { s = new (doc.defaultView ?? globalThis).CSSStyleSheet(); s.replaceSync(css); own.set(css, s); }
  return s;
}

const INPUTS = ['spec', 'result', 'catalog', 'rules'] as const;
type Input = (typeof INPUTS)[number];
const SHAPE: Record<Input, string> = {
  spec: 'an object with a "query"', result: 'an object with "rows", "totals" and "meta"',
  catalog: 'an object with "metrics" and "dimensions"', rules: 'an object like CONTAINER_RULES',
};
const how = (name: Input) => 'Set the ' + name + ' property, or put <script type="application/json" data-for="' + name + '"> inside the element.';
/** What a view is handed. `rules` is the context's, and optional. */
export interface Inputs { spec?: Spec; result?: Result; catalog?: Catalog; rules?: Partial<ContainerRules> }
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/* The input is checked here because resolve() trusts its catalog and result, and its failures would not name a fix. */
export function check(spec: Spec, result: Result, catalog: Catalog): void {
  if (!isObject(spec.query)) throw new Error('The spec has no "query". Add one, for example { "metrics": ["visitors"], "by": ["date.day"] }.');
  // A list written as a bare value is the slip hand-written JSON makes, and core's failure for it names no fix.
  for (const [name, v] of [['query.metrics', spec.query.metrics], ['query.by', spec.query.by], ['layers', spec.layers]] as const)
    if (v != null && !Array.isArray(v)) throw new Error('The spec gives "' + name + '" as ' + JSON.stringify(v) + '. It is a list: write ' + JSON.stringify([v]) + '.');
  if (!Array.isArray(result.rows) || !isObject(result.totals) || !isObject(result.meta)) throw new Error('The result needs "rows" (an array), "totals" and "meta". Pass what the query returned, whole.');
  if (!isObject(catalog.metrics) || !isObject(catalog.dimensions)) throw new Error('The catalog needs "metrics" and "dimensions". Pass the catalog the query was run against.');
  const q = spec.query;
  (q.metrics || []).forEach((m) => { if (!Object.hasOwn(catalog.metrics, m)) throw new Error('The catalog has no metric "' + m + '". It has: ' + (Object.keys(catalog.metrics).join(', ') || 'none') + '. Pass the catalog the query was run against.'); });
  (q.by || []).forEach((d) => { if (!Object.hasOwn(catalog.dimensions, d)) throw new Error('The catalog has no dimension "' + d + '". It has: ' + (Object.keys(catalog.dimensions).join(', ') || 'none') + '. Pass the catalog the query was run against.'); });
  // A spec set a task before its result is painted against the last one, as rows of dashes. Every row answers the same
  // query, so the first one tells. A result with no rows is a valid answer, and its totals still name the metrics.
  // Companions are not asked for: `metric@previous` is rightly missing where there is no prior period.
  const row = result.rows[0], lacks = (has: object, f: string, where: string) => {
    if (!Object.hasOwn(has, f)) throw new Error('The result does not carry the query\'s "' + f + '" field: its ' + where + ' ' + (Object.keys(has).join(', ') || 'nothing') + '. Pass what this spec\'s query returned, and where both change set them at once: view.inputs = { spec, result }.');
  };
  if (isObject(row)) for (const f of [...(q.by || []), ...(q.metrics || [])]) lacks(row, f, 'rows have');
  (q.metrics || []).forEach((m) => lacks(result.totals, m, 'totals have'));
}

/* A context's rule set over the defaults, one level down as well: one that gives only a row's height keeps the default gap. */
export function rulesOver(given: Partial<ContainerRules> = {}): ContainerRules {
  const d = CONTAINER_RULES;
  return { ...d, ...given, axes: { ...d.axes, ...given.axes }, bare: { ...d.bare, ...given.bare }, rows: { ...d.rows, ...given.rows }, tldrValue: { ...d.tldrValue, ...given.tldrValue } };
}

/** A language tag a view can speak here, or nothing: none, an empty one, which a page writes for "unknown", and one
 * this machine has no data for are no language to speak, and the view is in English. */
export function spoken(tag: string | null | undefined): string | undefined {
  try { return tag && Intl.NumberFormat.supportedLocalesOf(tag).length ? tag : undefined; } catch { return undefined; }
}
/** The language of the page where an element stands: the nearest `lang` at or above it, through any shadow root it is
 * in, as the page's own text is read. The machine's language is never asked.
 * ponytail: read when the view is painted. A page that changes the `lang` of something above a view sets an input
 * again, or the view's own `lang`, which is watched. */
export function langOf(el: Element): string | undefined {
  for (let at: Element | null = el; at;) {
    const held = at.closest('[lang]');
    if (held) return spoken(held.getAttribute('lang'));
    const root = at.getRootNode();
    at = root instanceof ShadowRoot ? root.host : null;
  }
  return undefined;
}

function paintNumber(el: HTMLElement, nodes: SceneNode[]): void {
  keyed(el, nodes, (n) => (n.kind === 'circle' ? 'i' : n.kind === 'text' && n.font === 'display' ? 'b' : 'span'), (c, n) => {
    if (n.kind === 'text') { text(c, n); (c as HTMLElement).title = n.note ?? ''; } else { c.classList.add('uav-pulse'); swatch(c, 'pulse circle'); }      // what the number counts, when it is pointed at
  });
}

/** Milliseconds a slice of painting and measuring aims at, before the page is handed a frame (UaView.#flush). Left room
 * in a frame, the lines drawing in on screen keep near the display's rate while the views below are still coming. */
const SLICE = 10;

/** An input the view has not been handed yet: it loads, where any other refusal is an error. */
class Missing extends Error {}

// Importing this where there is no document, as a test or a server template does, must not throw.
const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

export class UaView extends Base {
  // The table switch changes what shows and resizes neither the room nor the ruler, so no observer follows it: the view paints again.
  static observedAttributes = ['table', 'lang'];
  #given: Partial<Record<Input, unknown>> = {};
  #queued = false;
  // Whether an input changed since the last paint. A view that is only moved in the page paints again, and nothing in it moves.
  #changed = false;
  #layout: Layout | null = null;
  #root: ShadowRoot; #fig: HTMLElement; #prose: HTMLElement; #about: HTMLElement; #sentence: HTMLElement; #facetAbout: HTMLElement | null = null; #live: HTMLElement; #said: string | null = null; #number: HTMLElement; #body: HTMLElement; #table: HTMLTableElement; #error: HTMLElement; #loading: HTMLElement;
  // The timer that says, in the console, which input a view still waits for when it has waited long.
  #late = 0;
  #room: HTMLElement; #ruler: HTMLElement[]; #seen = '';
  // The fit rules the view was last painted with: the number's own among them are read at each room (#measure).
  #fits: FitRule[] = [];
  // And what they are asked of where the number stands with its marks: the scene, and the marks its layers hold.
  #drawn: { scene: Parameters<typeof fitBeside>[0]; marks: string[] } | null = null;
  #keys: Keys;
  #fallback: UaView | null = null;
  // The grid of a facet's views, while the spec has a facet.
  #board: HTMLElement | null = null;
  #frame = 0;
  /** What the views this one is the fallback of gave up, set by the view that holds it. A fallback that leads back to one of them is an error. */
  via: string[] = [];
  // The one observer of the measured pass. It watches the room and the ruler, whose sizes nothing it writes can change,
  // and everything the view stands in (connectedCallback), since a view is moved by what is round it and nothing says
  // that a box has moved: what grows above it changes the size of something it stands in, and that is said.
  // It only asks for a frame. A write in its callback can resize something the page observes, and the browser then
  // reports a "ResizeObserver loop" error to the page's window. So a view that crosses a threshold paints one frame
  // in the old state. However many callbacks come before the frame, it reads once, then, and writes once.
  #sizes = globalThis.ResizeObserver && typeof requestAnimationFrame === 'function'
    ? new ResizeObserver(() => { this.#frame ||= requestAnimationFrame(() => { this.#frame = 0; this.#measure(false); }); }) : null;
  // Markup can arrive after the element does, when a parser is still streaming its children.
  #children = new MutationObserver(() => { this.#changed = true; this.#queue(); });

  constructor() {
    super();
    this.#root = this.attachShadow({ mode: 'open' });
    this.#fig = ensure(this.#root as unknown as Element, 'figure', 'uav');
    this.#prose = ensure(this.#fig, 'figcaption', 'uav-prose');
    this.#prose.id = 'prose'; this.#fig.setAttribute('aria-describedby', 'prose');
    this.#about = ensure(this.#prose, 'span', 'uav-about'); this.#sentence = ensure(this.#prose, 'span', 'uav-sentence');
    // A live region: a view drawn again with new data is not focused again, so nothing else would say that its sentence changed.
    this.#live = ensure(this.#root as unknown as Element, 'div', 'uav-live');
    this.#live.setAttribute('aria-live', 'polite'); this.#live.setAttribute('aria-atomic', 'true');
    this.#number = ensure(this.#fig, 'div', 'uav-number');
    this.#body = ensure(this.#fig, 'div', 'uav-body');
    this.#table = ensure(this.#fig, 'table', 'uav-table');
    this.#keys = new Keys(this, this.#fig, this.#body);
    // A figure kept as a tab stop only because the keyboard was on it (#scrolls) gives the stop up as focus leaves it.
    this.#fig.addEventListener('focusout', (e) => { if (e.target === this.#fig) queueMicrotask(() => this.#scrolls()); });
    this.#error = ensure(this.#root as unknown as Element, 'p', 'uav-error');
    this.#error.setAttribute('role', 'alert'); this.#error.hidden = true;
    // Loading until the first paint: the base sheet is adopted now so the placeholder is drawn before the view is.
    this.#loading = ensure(this.#root as unknown as Element, 'div', 'uav-loading');
    this.#loading.setAttribute('role', 'status'); this.#loading.setAttribute('aria-label', formats().say('loading'));
    this.#fig.hidden = true;
    this.#root.adoptedStyleSheets = [sheet(this.ownerDocument, BASE_CSS)];
    this.#room = ensure(this.#fig, 'div', 'uav-room');
    const ruler = ensure(this.#root as unknown as Element, 'div', 'uav-ruler');
    ruler.setAttribute('aria-hidden', 'true');
    this.#ruler = NUMBER_FITS.map((fit) => { const el = ruler.appendChild(document.createElement('div')); el.className = 'uav-number'; el.dataset.fit = fit; return el; });
  }

  /** The view spec. A property wins over the JSON in a child script. */
  get spec(): Spec | undefined { return this.#given.spec as Spec | undefined; }
  set spec(v: Spec | undefined) { this.#set('spec', v); }
  /** What the spec's query returned. */
  get result(): Result | undefined { return this.#given.result as Result | undefined; }
  set result(v: Result | undefined) { this.#set('result', v); }
  get catalog(): Catalog | undefined { return this.#given.catalog as Catalog | undefined; }
  set catalog(v: Catalog | undefined) { this.#set('catalog', v); }
  /** The rule set of the context this container is in. Missing fields fall back to CONTAINER_RULES. */
  get rules(): Partial<ContainerRules> | undefined { return this.#given.rules as Partial<ContainerRules> | undefined; }
  set rules(v: Partial<ContainerRules> | undefined) { this.#set('rules', v); }
  /** The inputs, as many as are named, set at once: a spec and its result that reach the view in one step are never
   * painted one without the other. An input left out keeps what it had. */
  get inputs(): Inputs { return { ...this.#given } as Inputs; }
  set inputs(v: Inputs) { for (const name of INPUTS) if (Object.hasOwn(v ?? {}, name)) this.#set(name, v[name]); }
  /** What the host keeps selected, or null: a filter, as a query's `where` is one. The view proposes one with
   * `ua-select` when the user activates a datum (its `detail.where`), and marks every atom whose rows all hold the one
   * set here. It is no input: setting it paints nothing again, and it filters nothing, which is the query's to do. */
  get selected(): Where | null { return this.#selected; }
  set selected(v: Where | null) { this.#selected = v ?? null; this.#keys.select(this.#selected); for (const view of this.#views()) view.selected = this.#selected; }
  #selected: Where | null = null;

  /** Why the view looks as it does at the size it has now, in the words of its spec: core's explain() for this room,
   * with what the number takes and the room a list's rows have as they were read here, what it marks of the selection
   * the host set on it, and after them what the measured pass decided here, which no rule says. An invalid spec is
   * one entry, its error.
   * ponytail: core's default fit rules, as the plan is explained; a context's own `rules.fit` is not read here yet. */
  explain(): Explanation {
    const { spec, result, catalog } = this;
    if (!spec || !result || !catalog) return { layout: 'none', entries: [{ what: 'not drawn', from: 'inputs', why: 'it waits for ' + (['spec', 'result', 'catalog'] as const).filter((k) => !this[k]).join(', ') }] };
    // A facet is explained by its first view, which knows its own room, after what is said of them all.
    const [first] = this.#views();
    if (first) { const e = first.explain(); return { ...e, entries: [facetBecause(spec, catalog, this.#board!.children.length, first.spec?.title ?? ''), ...e.entries] }; }
    // A view that has given way to its fallback has no box of its own: the room is the one the fallback stands in.
    const box = (this.#fallback && !this.#room.getClientRects().length ? this.#fallback.#room : this.#room).getBoundingClientRect();
    const plot = this.#body.querySelector(':scope > :is(.uav-plot, .uav-radial)')?.getBoundingClientRect();
    let e: Explanation;
    // A need is in em, so it is read at this view's type, as the stylesheet reads it: the figure is set in it, and a fallback inherits it.
    const em = parseFloat(getComputedStyle(this.#fig).fontSize) || undefined, rows = box.height ? rowsRoom(this.#body) : null;
    try { e = explain(spec, result, catalog, { inline: box.width, block: box.height || null, plot: plot?.width ? { inline: plot.width, block: plot.height } : null, ...(em && { em }), number: readNumber(this.#ruler), ...(rows != null && { rows: { inline: box.width, block: rows } }) }); }
    catch (err) { return { layout: 'none', entries: [{ what: 'not drawn', from: 'spec', why: (err as Error).message }] }; }
    // What is selected is the host's and no plan knows it, so it is said here: after the layout and the filter, which it is read beside.
    const marked = selectedBecause(this.#selected, spec.query.by ?? [], catalog), at = e.entries.findIndex((b) => b.from === 'query.where') + 1 || 1;
    return { ...e, entries: [...e.entries.slice(0, at), ...(marked ? [marked] : []), ...e.entries.slice(at), ...this.#measured(e)] };
  }

  /* What the measured pass decided, read off what it wrote: labels given up or cut short. The number's form and the
   * prose rung are its fit rules', and core's explain() has said them. Beside its marks the number is its layout's
   * to set, and the pass only sees that it has not outgrown the room: that one is said here. */
  #measured(e: Explanation): Because[] {
    const out: Because[] = [], from = (part: string) => e.entries.find((b) => b.part === part)?.from ?? 'the layout';
    if (this.#fig.dataset.fit === 'prose') return e.entries.some((b) => b.what === 'shown as its sentence') ? [] : [{ what: 'shown as its sentence', from: 'query.metrics[0]', why: 'measured: the number beside its marks is wider or taller than the room' }];
    // Labels by the part they are in: the parts the explanation names, which have a class of their name.
    // A label is its innermost part's: one in a part that stands inside another (a plot's labels, a circle's rim) is said once.
    const parts = new Map([...new Set(e.entries.map((b) => b.part).filter((p): p is string => !!p))].map((p) => [p, this.#fig.querySelector<HTMLElement>('.uav-' + p)]));
    for (const [p, el] of parts) {
      if (!el?.getClientRects().length) continue;
      const within = [...parts.values()].filter((q): q is HTMLElement => !!q && q !== el && el.contains(q));
      const labels = [...el.querySelectorAll<HTMLElement>('span, b, text')].filter((n) => n.getClientRects().length && !within.some((q) => q.contains(n))), thin = labels.filter((n) => n.hasAttribute('data-thin')).length;
      const cut = labels.filter((n) => getComputedStyle(n).textOverflow === 'ellipsis' && n.scrollWidth > n.clientWidth + 1).length;
      if (thin) out.push({ part: p, what: thin + ' of ' + labels.length + ' labels given up', from: from(p), why: 'measured: they would meet the labels beside them' });
      if (cut) out.push({ part: p, what: cut + ' labels cut short', from: from(p), why: 'measured: they are longer than the room they are given' });
    }
    return out;
  }

  connectedCallback(): void {
    // A property set before the element was defined sits on the instance and hides the accessor.
    for (const name of INPUTS) if (Object.hasOwn(this, name)) { const v = this[name]; delete this[name]; this.#set(name, v); }
    if (Object.hasOwn(this, 'inputs')) { const v = this.inputs; delete (this as Partial<UaView>).inputs; this.inputs = v; }
    if (Object.hasOwn(this, 'selected')) { const v = this.selected; delete (this as Partial<UaView>).selected; this.selected = v; }
    this.#children.observe(this, { childList: true, characterData: true, subtree: true });
    // The table too: it can outgrow its box with nothing else changing size, and then it scrolls (#scrolls).
    for (const el of [this.#room, ...this.#ruler, this.#table]) this.#sizes?.observe(el);
    // And what it stands in, out through any shadow root, to the document's root: when one of those changes size the
    // view may have moved, and its plot is set on whole px again where it now is (pixels.ts). The pass reads the
    // room too and stops there where that is as it was.
    const out = (el: Element): Element | null => el.parentElement ?? (el.getRootNode() as Partial<ShadowRoot>).host ?? null;
    for (let el = out(this); el; el = out(el)) this.#sizes?.observe(el);
    this.#queue();
  }
  disconnectedCallback(): void {
    this.#children.disconnect(); this.#sizes?.disconnect(); clearTimeout(this.#late);
    if (this.#frame) { cancelAnimationFrame(this.#frame); this.#frame = 0; }
    // A readout left showing listens for a scroll on the window, and would hold the view there until one came.
    hideReadout(readoutOf(this.#fig));
  }
  // No input changed, so nothing moves. The paint builds or drops the table, and the measured pass that follows it reads what now shows.
  attributeChangedCallback(): void { this.#queue(); }

  #set(name: Input, v: unknown): void { this.#given[name] = v ?? undefined; this.#changed = true; this.#queue(); }
  // Inputs set one after another paint once. And the views queued in one turn paint together: every one paints, and
  // then every one is measured. A view measured as it paints has the page laid out again before the next has written,
  // so a page of many views was styled and laid out once for each, which was most of the time they took to come.
  // And a turn takes about a slice, then hands the page a frame: the views still due show their placeholder, and come
  // in the frames after, in the order they were queued. Each slice paints before it measures, so none is shown unfitted.
  // The measuring cannot stop halfway, so a slice is not timed as it goes: it takes as many views as the slices before
  // it found fit, painting and measuring together. Every slice also pays for one layout of the page whatever it holds,
  // so the count is steered, not worked out per view: more after a slice under the mark, fewer after one over it.
  static #due = new Set<UaView>();
  static #next = 0;
  static #take = 4;
  static #flush(): void {
    UaView.#next = 0;
    // A view painted here can queue another, as one that gives way does its fallback: it is painted in the next slice.
    while (UaView.#due.size) {
      const start = performance.now(), slice = [...UaView.#due].slice(0, Math.round(UaView.#take)), painted: UaView[] = [];
      for (const v of slice) {
        UaView.#due.delete(v); v.#queued = false;
        if (v.isConnected && v.#render()) painted.push(v);
      }
      for (const v of painted) v.#finish();
      const took = performance.now() - start;
      UaView.#take = Math.max(1, Math.min(256, UaView.#take * (took < SLICE ? 1.5 : SLICE / took)));
      if (UaView.#due.size && typeof requestAnimationFrame === 'function') { UaView.#next = requestAnimationFrame(() => UaView.#flush()); return; }
    }
  }
  #queue(): void {
    if (this.#queued || !this.isConnected) return;
    this.#queued = true;
    this.removeAttribute('state');                                          // what it shows is no longer what it was handed
    if (!UaView.#due.size && !UaView.#next) queueMicrotask(() => UaView.#flush());
    UaView.#due.add(this);
  }

  /** Where the view stands with what it was handed, for a host or a test to wait on, as the `state` attribute:
   * `drawn`, painted and fitted; `refused`, saying what is wrong in place of the view; `loading`, an input still to
   * come. It is absent from the moment an input changes until the view has caught up. `ua-drawn` and `ua-refused` say
   * the first two as they happen, and both bubble: a refusal carries what is wrong as `detail.message`, for a host
   * that shows it in its own way and hides the view's (`ua-view[state="refused"]`). A facet is drawn once its views are made: each says its own. */
  #state(state: 'drawn' | 'refused' | 'loading', message?: string): void {
    this.setAttribute('state', state);
    if (state !== 'loading') this.dispatchEvent(new CustomEvent('ua-' + state, { bubbles: true, composed: true, ...(message != null && { detail: { message } }) }));
  }

  #input(name: Input, required: boolean): unknown {
    let v = this.#given[name];
    if (v === undefined) {
      const script = this.querySelector(':scope > script[type="application/json"][data-for="' + name + '"]');
      if (script) try { v = JSON.parse(script.textContent || ''); } catch (e) {
        throw new Error('The JSON in <script data-for="' + name + '"> does not parse (' + (e as Error).message + '). Correct it, or set the ' + name + ' property.');
      }
    }
    if (v === undefined) { if (required) throw new Missing('This view has no ' + name + '. ' + how(name)); return undefined; }
    if (!isObject(v)) throw new Error('The ' + name + ' must be ' + SHAPE[name] + '. ' + how(name));
    return v;
  }

  /** Write what the inputs make, reading no size: whether it painted, and so is to be measured. */
  #render(): boolean {
    const changed = this.#changed;
    this.#changed = false;
    let painting = false;
    try {
      const spec = this.#input('spec', true) as Spec, result = this.#input('result', true) as Result, catalog = this.#input('catalog', true) as Catalog;
      // The language is the container's where it says one (`rules.locale`), and else the page's own, where the view stands.
      const given = rulesOver(this.#input('rules', false) as Partial<ContainerRules> | undefined), lang = given.locale ?? langOf(this);
      const rules = lang == null ? given : { ...given, locale: lang };
      check(spec, result, catalog);
      if (!Array.isArray(rules.fit)) throw new Error('The rules need "fit", an array of fit rules. Leave it out to use the defaults.');
      if (rules.patterns != null && typeof rules.patterns !== 'boolean') throw new Error('The rules give "patterns" as ' + JSON.stringify(rules.patterns) + '. It is true or false: write true to show a pattern beside each series\' colour, or leave it out.');
      if (rules.definitions != null && typeof rules.definitions !== 'boolean') throw new Error('The rules give "definitions" as ' + JSON.stringify(rules.definitions) + '. It is true or false: write false for column headers that wear no mark of their definitions, or leave it out.');
      if (spec.facet != null) return this.#facets(spec, result, catalog, rules);
      this.#board?.remove(); this.#board = null;
      // Every painter's extras and rules, the built-in ones' and those registered since this module loaded, for custom
      // marks. A custom mark's rules are its own, as core holds them (marks.ts); a painter's `rules` stand in where no
      // mark of its name gives any.
      const doc = this.ownerDocument, all = Object.values(LAYOUTS);
      const fits = [...rules.fit, ...all.flatMap((p) => customMarks().get(p.layout)?.rules ?? [])];
      const fit = sheet(doc, compileFitRules(fits, Object.fromEntries(all.map((p) => [p.layout, p.fit ?? {}]))));
      const plan = resolve(spec, result, catalog, rules);
      const scene = buildScene(plan, spec.query, result, catalog), fig = this.#fig;

      painting = true; this.#fits = fits; this.#drawn = { scene, marks: plan.layers.map((l) => l.mark) };
      this.#root.adoptedStyleSheets = [sheet(doc, allStyles()), sheet(doc, FALLBACK_CSS), fit];
      fig.dataset.layout = scene.layout; fig.dataset.parts = scene.parts.join(' '); fig.dataset.has = hasOf(scene).join(' ');
      fig.dataset.marks = [...new Set(plan.layers.map((l) => l.mark))].join(' ');
      // Patterns beside colour are the container's to ask for. The stylesheet shows them unasked where the reader's settings do (chrome/pattern.ts).
      fig.toggleAttribute('data-patterns', rules.patterns === true);
      fig.toggleAttribute('data-definitions', rules.definitions !== false);
      if (spec.title) fig.setAttribute('aria-label', spec.title); else fig.removeAttribute('aria-label');
      // The plot's natural heights are the context's, read by the stylesheet. The painter hard-codes neither.
      fig.style.setProperty('--uav-axes-height', rules.axes.height + 'em'); fig.style.setProperty('--uav-bare-height', rules.bare.height + 'em');
      begin(fig, changed && this.#layout === scene.layout);
      // The figure is described by both: what it is for, where its author said, and then what it holds.
      this.#about.textContent = spec.description ? spec.description + ' ' : ''; this.#sentence.textContent = plan.text;
      // The first sentence is the view's description, and is read with it. One that takes its place is said, once.
      if (this.#said != null && this.#said !== plan.text) this.#live.textContent = plan.text;
      this.#said = plan.text;
      for (const el of [this.#number, ...this.#ruler]) paintNumber(el, scene.nodes.filter((n) => n.part === 'number'));
      if (this.#layout !== scene.layout) { this.#body.replaceChildren(); this.#body.removeAttribute('data-scale'); this.#layout = scene.layout; }
      const painter = painterOf(scene.layout), data = { layers: plan.layers, query: expand(spec).query, result, catalog, formats: formats(plan.locale, plan.words), ...(plan.readout && { readout: plan.readout }) };
      painter?.paint(this.#body, scene, rules, data);
      // Only while it shows: nothing reads a hidden table, and it is a row per row of the result.
      if (!this.hasAttribute('table')) this.#table.replaceChildren();
      else if (painter?.table) painter.table(this.#table, spec.title, scene, data); else paintTable(this.#table, spec.title, data.query, result, catalog, plan.layers, data.formats, plan.readout);
      this.#keys.paint(scene, expand(spec).query, result, catalog, plan.layers, data.formats, plan.readout);
      // The rule this view gives way under, if one is for what it holds and its query can fill the rule's preset: as fitTo() asks.
      const can = (use: string) => fills(use, data.query), swap = fallbackRule(fits, scene.layout, this.via, { marks: plan.layers.map((l) => l.mark), fills: can }), { layers: _layers, ...rest } = spec;
      if (swap) {
        const beside = this.#fallback ??= this.#root.appendChild(Object.assign(document.createElement(this.localName) as UaView, { className: 'uav-fallback' }));
        beside.setAttribute('data-rule', swap.id);                            // the compiled rule shows the one that is its own
        Object.assign(beside, { via: this.via.concat(gaveWay(swap, scene.layout)), spec: { ...rest, use: fallbackOf(swap, scene.layout, can) }, result, catalog, rules });
      }
      else { this.#fallback?.remove(); this.#fallback = null; }
      fig.hidden = false; this.#error.hidden = true; this.#loading.hidden = true; clearTimeout(this.#late);
      return true;
    } catch (e) { this.#fail(e, painting); return false; }
  }

  /** The view's formatters before it has a plan: its container's locale and words where the rules are there to read, and else the page's language. */
  #words(): Formats {
    try { const r = this.#input('rules', false) as Partial<ContainerRules> | undefined; return formats(r?.locale ?? langOf(this), r?.words); } catch { return formats(); }
  }

  #views(): UaView[] { return [...(this.#board?.querySelectorAll<UaView>(':scope > .uav-facet > .uav-facet-view') ?? [])]; }
  /** A facet: a view of its own for each value, kept by its value where it was there before. Nothing of this view's is
   * painted, so nothing of it is measured. The table is each view's own, and what is selected is marked in them all. */
  #facets(spec: Spec, result: Result, catalog: Catalog, rules: ContainerRules): boolean {
    const views = facets(spec, result, catalog, rules), doc = this.ownerDocument;
    this.#root.adoptedStyleSheets = [sheet(doc, BASE_CSS), sheet(doc, FACET_CSS)];
    const board = this.#board ??= this.#root.appendChild(Object.assign(doc.createElement('div'), { className: 'uav-facets' }));
    board.setAttribute('role', 'group');
    if (spec.title) board.setAttribute('aria-label', spec.title); else board.removeAttribute('aria-label');
    // What the views are for is said of the group, once: each view's own description is its sentence alone (core's `facets`).
    this.#facetAbout ??= Object.assign(this.#root.appendChild(doc.createElement('div')), { className: 'uav-about', id: 'about' });
    this.#facetAbout.textContent = spec.description ?? '';
    if (spec.description) board.setAttribute('aria-describedby', 'about'); else board.removeAttribute('aria-describedby');
    const had = new Map([...board.children].map((c) => [(c as HTMLElement).dataset.key, c as HTMLElement]));
    const cells = views.map((v) => {
      let cell = had.get(v.key);
      if (!cell) {
        cell = Object.assign(doc.createElement('div'), { className: 'uav-facet' }); cell.dataset.key = v.key;
        const name = Object.assign(doc.createElement('div'), { className: 'uav-facet-name' });
        name.setAttribute('aria-hidden', 'true');                             // the view under it is labelled with the same words
        cell.append(name, Object.assign(doc.createElement(this.localName), { className: 'uav-facet-view' }));
      }
      cell.firstElementChild!.textContent = v.label;
      const view = cell.lastElementChild as UaView;
      view.toggleAttribute('table', this.hasAttribute('table'));
      Object.assign(view, { spec: v.spec, result: v.result, catalog, rules, selected: this.#selected });
      return cell;
    });
    if (cells.length !== board.children.length || cells.some((c, i) => board.children[i] !== c)) board.replaceChildren(...cells);
    this.#fallback?.remove(); this.#fallback = null;
    this.#fig.hidden = true; this.#layout = null; this.#error.hidden = true; this.#loading.hidden = true; clearTimeout(this.#late);
    this.#state('drawn');
    return false;
  }

  /** After every view queued with this one has painted: what reads sizes. */
  #finish(): void {
    try {
      settle(this.#fig);
      // At once, not a frame later: new data is never shown unfitted. This is not an observer's callback, so nothing
      // it writes is reported as a loop. A frame already asked for reads the same sizes after it and writes nothing.
      // The measured pass sets the plot on whole pixels and names the options; with no observer that is done here.
      if (this.#sizes) this.#measure(true); else { pixels(this.#fig); this.#keys.name(); this.#scrolls(); }
      // What would play as it loads is ended before a frame starts it where no one sees it: always in the ruler, whose
      // copies of the number are never shown, and everywhere in a view painted out of sight, which comes in drawn.
      const box = this.getBoundingClientRect(), win = this.ownerDocument.defaultView;
      if (win && (box.bottom < 0 || box.top > win.innerHeight || box.right < 0 || box.left > win.innerWidth)) still(this.#root);
      else for (const copy of this.#ruler) still(copy);
      this.#state('drawn');
    } catch (e) { this.#fail(e, true); }
  }

  #fail(e: unknown, painting: boolean): void {
    // A parser still on the page has not handed over every child, so a missing or half-written one is not yet a mistake.
    const doc = this.ownerDocument;
    if (doc.readyState === 'loading') { doc.addEventListener('DOMContentLoaded', () => this.#queue(), { once: true }); return; }
    // An input that has not come is one on its way, as a result is while its query runs: the view is loading, and a
    // view already drawn stays drawn until it comes. One that never comes is said in the console, with its fix.
    // ponytail: "long" is ten seconds, fixed; a host whose queries take longer is warned about a fetch still running.
    if (e instanceof Missing) {
      this.#loading.setAttribute('aria-label', this.#words().say('loading'));
      this.#loading.hidden = !!this.#board || (this.#layout != null && !this.#fig.hidden); this.#error.hidden = true;   // a facet's views stay up too
      clearTimeout(this.#late);
      this.#late = window.setTimeout(() => console.warn('<ua-view> is still waiting. ' + e.message, this), 10000);
      this.#state('loading');
      return;
    }
    this.#loading.hidden = true;
    // Never out of a lifecycle callback: the view says what is wrong where it would have drawn.
    // Inputs refused before anything was written leave the last view whole: it stays drawn, with what is wrong under it.
    const kept = !painting && this.#layout != null && !this.#fig.hidden;
    if (!kept) { this.#root.adoptedStyleSheets = [sheet(doc, BASE_CSS)]; this.#fallback?.remove(); this.#fallback = null; this.#board?.remove(); this.#board = null; }
    this.#error.textContent = e instanceof Error ? e.message : String(e);
    this.#fig.hidden = !kept; this.#error.hidden = false;
    this.#state('refused', this.#error.textContent ?? '');
  }

  /* The measured pass: after each paint, and in the frame after the room or the ruler changes size. It reads sizes
   * and writes data-fit, on the number for its size and forms and on the figure for the prose rung, then hands the
   * body to its layout. Nothing it reads depends on what it writes, so one run settles it. What the number's data-fit
   * is at those sizes is the fit rules' to say (fitNumber): the pass reads, and decides nothing of it. */
  #measure(painted: boolean): void {
    pixels(this.#fig);
    const box = this.#room.getBoundingClientRect(), room = { inline: box.width, block: box.height || null }, sizes = readNumber(this.#ruler);
    const seen = JSON.stringify([room, sizes]);
    // Whether the table scrolls is its own size against the room's, and its type can grow while the room stands.
    if (!painted && seen === this.#seen) { this.#scrolls(); return; }
    this.#seen = seen;
    const fig = this.#fig, number = this.#number, body = this.#body;
    // Whether the number shows, and where, is the stylesheet's to say, and under the prose it has no box to read.
    // ponytail: so a view that is prose is laid out twice in a run. Keep both in the flow, hidden, if that ever costs.
    fig.removeAttribute('data-fit'); fig.removeAttribute('data-held');
    const note = number.querySelector<HTMLElement>(':scope > .uav-f-tick');
    if (note) note.hidden = false;
    let fit: string | null = null, prose = false;
    if (number.getClientRects().length) {
      const beside = body.getClientRects().length > 0 && body.offsetTop < number.offsetTop + number.offsetHeight;
      // The room and the ruler are read in the page's px, and a type size in the element's own: under a transform the
      // two differ, and a need in em is asked in the px the room is in.
      const scale = this.#room.offsetWidth ? box.width / this.#room.offsetWidth : 1;
      // Beside the marks, whether they keep their share of the view is a rule's to say, and what becomes of them where
      // they do not (core's `arranged`): the figure names the rules that hold, and the stylesheet compiled from them
      // answers. The number is then no longer beside its marks, and takes the form its own rules say.
      const held = beside && this.#drawn ? fitBeside(this.#drawn.scene, this.#drawn.marks, { view: room, number: sizes, em: (parseFloat(getComputedStyle(fig).fontSize) || EM) * scale }, this.#fits) : null;
      // The plot has moved, so it is set on whole px again where it now stands.
      if (held) { fig.setAttribute('data-held', held.held.join(' ')); fit = held.number; prose = fit == null; pixels(fig); }
      else if (beside) {
        // Beside the marks the layout's own rules set the number, so it is measured as it stands. A note that
        // makes it taller than the box is given up before the number is, as fitNumber does for a number alone.
        // It is read as the room is, in the page's px: offsetWidth is in the element's own, and under a transform the two differ.
        number.removeAttribute('data-fit');
        const size = () => number.getBoundingClientRect(), tall = () => room.block != null && size().height > room.block;
        if (note && tall()) note.hidden = true;
        prose = size().width > room.inline || tall();
      } else { fit = fitNumber(room, sizes, this.#fits); prose = fit == null; }
    }
    attr(number, 'data-fit', fit);
    // A number still wider than its screen in the form it stands in is one the pointer runs past (dots.ts).
    // The run's own box, and not what scrolls: the last slot's spare column hangs past the run and is no part of the number.
    for (const screen of number.querySelectorAll('.uav-glyphs')) screen.toggleAttribute('data-over', (screen.firstElementChild?.getBoundingClientRect().width ?? 0) > screen.getBoundingClientRect().width + 0.5);
    if (prose) fig.setAttribute('data-fit', 'prose'); else if (this.#layout) LAYOUTS[this.#layout]?.measure?.(body, room);
    // What the pass took away is no longer an option.
    this.#keys.name();
    // After what the pass wrote, and not before: a view that was its prose alone has its table only once that is taken off.
    this.#scrolls();
  }
  /** A table wider or taller than the box the view has scrolls in it, and what scrolls must take the keyboard, or only
   * a pointer can read the rest of it: the figure is a tab stop for as long as it scrolls, and no longer. But a stop
   * the keyboard is on is not taken from under it, when new data fits or the box grows: a reader would be put back at
   * the top of the page. It goes when focus leaves (the constructor listens). */
  #scrolls(): void {
    const fig = this.#fig, scrolls = this.hasAttribute('table') && (fig.scrollWidth > fig.clientWidth || fig.scrollHeight > fig.clientHeight);
    if (scrolls || this.#root.activeElement !== fig) attr(fig, 'tabindex', scrolls ? 0 : null);
  }
}

/** Define <ua-view>, once. Called by the page, not at import, so a page can be ready for it first.
 * A page has one <ua-view>. Where another copy of this library has defined it already, this copy defines nothing, and
 * every view on the page is drawn by that one, whatever its version: it says so, since nothing else would.
 * ponytail: it warns and does not throw, so a module evaluated again as it is edited does not take its page down, and
 * it says nothing of versions, since the packages have none yet. A version on the element, when one is published. */
export function defineUaView(): void {
  const defined = customElements.get('ua-view');
  if (defined === UaView) return;
  if (defined) { console.warn('defineUaView(): <ua-view> is already defined on this page by another copy of this library, so this copy defines nothing and its views are drawn by that one, whatever its version. Load one copy: have every bundle take "@unified-analytics/dom" from the same place.'); return; }
  register();
  customElements.define('ua-view', UaView);
}
