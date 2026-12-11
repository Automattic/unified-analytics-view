import { BOARD_GAP, BOARD_LEAST, BOARD_PAD, BOARD_TITLE_GAP, BOARD_TITLE_LINE, boardSelect, boardViews } from '@unified-analytics/core';
import type { Board, BoardView, Catalog, ContainerRules, Proposal, Query, Result, Spec } from '@unified-analytics/core';
import { paintVar } from './dom.ts';
import { token } from './tokens.ts';
import { defineUaView, type UaView } from './view.ts';

/* <ua-board>: a board, drawn whole (reference, Decided 99). It is handed a board, a catalog and the function that runs a
 * query, and needs nothing else to draw: it asks core for the views (`boardViews`), runs each one's query, and draws
 * each in a card of its own, with its title over it. It keeps the board: a selection a view proposes is folded in
 * (`boardSelect`), the views whose query that changes are asked again, and every view is told what to mark.
 *
 * Its spec says no layout, and the element has one by default, from the room it lands in, as a view's look is from
 * its container: the cards wrap where one would have under BOARD_LEAST, the cards of a line share it, and a view along
 * time takes a line to itself (core's `boardWide`). `boardRooms` in core is the same sum for a surface with no CSS. A
 * host that lays the cards out otherwise styles `::part(cards)` and `::part(card)`, which are the flex container and
 * its items; a card says whether it is wide as `data-wide`, and its key as `data-key`. A control of the host's for
 * one view, a switch or a lock, is a child of the board with the view's key as its `slot`: it stands in that card, after
 * the title, and the card is positioned, so a lock may lie over the whole of it.
 *
 * Nothing in it fetches. The function a host hands it is how its views' queries are answered: a call to an API, a
 * message to a frame's parent, or answers the host already has, looked up by the view's key. */

/** How a board's views are answered: the query a view asks, with the view it is for (its key, which is its title, and
 * the spec it draws). An answer, or a promise of one. A promise that is refused puts its message in the view's card. */
export type Run = (query: Query, view: { key: string; spec: Spec }) => Result | Promise<Result>;
/** What `ua-change` says: the board after a view's proposal is folded in, the proposal, and the key of the view that made it. */
export interface BoardChange { board: Board; proposal: Proposal; view: string }

/* Everything the element owns, in one layer, so a host's rule beats it whatever the specificity. Each card is a part,
 * and so is its title: they are the board's to place and a host's to restyle. The card's edge is drawn inside it, and
 * takes no room, so the room `boardRooms` gives a view is the one it has here. The views are set in their own type
 * (view.ts): the board's em is its page's, which every size here is of. */
export const BOARD_CSS = `@layer uab {
:host { display: block; color: ${paintVar('ink')}; }
:host([hidden]), [hidden] { display: none !important; }
/* The label face, worked out once where the board is its children's container, as a view works out its faces (view.ts). */
.uab, .uab-error { --uav-em: 1em; --uav-font-label: ${token('font-size-label')}; }
.uab { display: flex; flex-wrap: wrap; gap: ${BOARD_GAP}em; }
.uab-card { position: relative; box-sizing: border-box; flex: 1 1 min(100%, ${BOARD_LEAST}em); min-inline-size: 0; margin: 0; padding: ${BOARD_PAD}em;
  display: grid; grid-template-rows: auto auto; align-content: start; gap: ${BOARD_TITLE_GAP}em;
  border-radius: ${token('border-radius-card')}; background: ${token('color-card')}; box-shadow: inset 0 0 0 1px ${token('color-card-border')}; }
.uab-card[data-wide] { flex-basis: 100%; }
/* The card's head: its title, and after it whatever the host put in the card's slot, at the end of the line and under
 * the title where the line is too short for both. */
.uab-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: ${BOARD_TITLE_GAP / 2}em ${BOARD_TITLE_GAP}em; min-inline-size: 0; }
.uab-title { flex: 1 1 auto; min-inline-size: 0; margin: 0; font-size: var(--uav-font-label); line-height: ${BOARD_TITLE_LINE}; font-weight: ${token('font-weight-heading')}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.uab-card > ua-view { min-inline-size: 0; }
.uab-error, .uab-card-error { margin: 0; font-size: var(--uav-font-label); overflow-wrap: anywhere; color: ${paintVar('delta.bad')}; }
}`;

const sheets = new WeakMap<Document, CSSStyleSheet>();
function sheetFor(doc: Document): CSSStyleSheet {
  let s = sheets.get(doc);
  if (!s) { s = new (doc.defaultView ?? globalThis).CSSStyleSheet(); s.replaceSync(BOARD_CSS); sheets.set(doc, s); }
  return s;
}

const INPUTS = ['board', 'catalog', 'rules'] as const;
type Input = (typeof INPUTS)[number];
const SHAPE: Record<Input, string> = { board: 'an object with "views"', catalog: 'an object with "metrics" and "dimensions"', rules: 'an object like CONTAINER_RULES' };
const how = (name: Input) => 'Set the ' + name + ' property, or put <script type="application/json" data-for="' + name + '"> inside the element.';
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** One view's card: what it was last asked, and whether an answer to that is still to come. */
interface Card { el: HTMLElement; title: HTMLElement; view: UaView; error: HTMLElement; asked: string; turn: number; waiting: boolean; failed: boolean }

const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

export class UaBoard extends Base {
  // The table switch is every view's: a host cannot reach the views inside, so the board hands it on.
  static observedAttributes = ['table'];
  #given: Partial<Record<Input, unknown>> = {};
  #run: Run | undefined;
  // Bumped when the function that answers changes: every view's answer is then asked again. Nothing else that is
  // handed to the board changes an answer: a new catalog or new rules are handed on to the views as they stand.
  #epoch = 0;
  // The catalog and the rules of the last draw, which an answer that comes later is drawn with.
  #catalog: Catalog | null = null; #rules: Partial<ContainerRules> | undefined;
  #queued = false;
  #root: ShadowRoot; #grid: HTMLElement; #error: HTMLElement;
  #cards = new Map<string, Card>();
  #children = new MutationObserver(() => this.#queue());

  constructor() {
    super();
    this.#root = this.attachShadow({ mode: 'open' });
    this.#root.adoptedStyleSheets = [sheetFor(this.ownerDocument)];
    this.#error = this.#root.appendChild(this.ownerDocument.createElement('p'));
    this.#error.className = 'uab-error'; this.#error.setAttribute('role', 'alert'); this.#error.hidden = true;
    this.#grid = this.#root.appendChild(this.ownerDocument.createElement('div'));
    this.#grid.className = 'uab'; this.#grid.setAttribute('part', 'cards'); this.#grid.setAttribute('role', 'group');
    // A view proposes; the board keeps. What a view proposes is the board's to fold, so it goes no further than the
    // board: a host hears what it came to as `ua-change`, and may take it over there.
    this.#root.addEventListener('ua-select', (e) => { e.stopPropagation(); this.#select(e as CustomEvent); });
    // A view says when it is drawn, and the board says when they all are: once, as one thing. `ua-activate` goes on out.
    for (const said of ['ua-drawn', 'ua-refused']) this.#root.addEventListener(said, (e) => { e.stopPropagation(); this.#settle(); });
  }

  /** The board: views and the part of the query they share (`board/0`). A property wins over the JSON in a child script. */
  get board(): Board | undefined { return this.#given.board as Board | undefined; }
  set board(v: Board | undefined) { this.#given.board = v ?? undefined; this.#queue(); }
  get catalog(): Catalog | undefined { return this.#given.catalog as Catalog | undefined; }
  set catalog(v: Catalog | undefined) { this.#given.catalog = v ?? undefined; this.#queue(); }
  /** The rules of the context the board is in, handed to every view. */
  get rules(): Partial<ContainerRules> | undefined { return this.#given.rules as Partial<ContainerRules> | undefined; }
  set rules(v: Partial<ContainerRules> | undefined) { this.#given.rules = v ?? undefined; this.#queue(); }
  /** The function that answers each view's query. Until it is set the board waits, as a view waits for its result. */
  get run(): Run | undefined { return this.#run; }
  set run(v: Run | undefined) { this.#run = typeof v === 'function' ? v : undefined; this.#epoch++; this.#queue(); }

  connectedCallback(): void {
    // A property set before the element was defined sits on the instance and hides the accessor.
    for (const name of [...INPUTS, 'run'] as const) if (Object.hasOwn(this, name)) { const v = this[name]; delete this[name]; (this as Record<typeof name, unknown>)[name] = v; }
    this.#children.observe(this, { childList: true, characterData: true, subtree: true });
    this.#queue();
  }
  disconnectedCallback(): void { this.#children.disconnect(); }
  attributeChangedCallback(): void { for (const { view } of this.#cards.values()) view.toggleAttribute('table', this.hasAttribute('table')); }

  #queue(): void {
    if (this.#queued || !this.isConnected) return;
    this.#queued = true;
    this.removeAttribute('state');                                          // what it shows is no longer what it was handed
    // A board taken out of the page before its turn asks nothing: connectedCallback queues it again.
    queueMicrotask(() => { this.#queued = false; if (this.isConnected) this.#draw(); });
  }

  #input(name: Input, required: boolean): unknown {
    let v = this.#given[name];
    if (v === undefined) {
      const script = this.querySelector(':scope > script[type="application/json"][data-for="' + name + '"]');
      if (script) try { v = JSON.parse(script.textContent || ''); } catch (e) {
        throw new Error('The JSON in <script data-for="' + name + '"> does not parse (' + (e as Error).message + '). Correct it, or set the ' + name + ' property.');
      }
    }
    if (v === undefined) return required ? null : undefined;
    if (!isObject(v)) throw new Error('The board\'s ' + name + ' must be ' + SHAPE[name] + '. ' + how(name));
    return v;
  }

  /** Lay out a card for each view, in the board's order, and ask again for each one whose query has changed. */
  #draw(): void {
    let board: Board | null, catalog: Catalog | null, rules: Partial<ContainerRules> | undefined, views: BoardView[];
    try {
      board = this.#input('board', true) as Board | null; catalog = this.#input('catalog', true) as Catalog | null;
      rules = this.#input('rules', false) as Partial<ContainerRules> | undefined;
      // An input still to come: the board waits, and a board already drawn stays as it was until it comes.
      if (!board || !catalog || !this.#run) { this.setAttribute('state', 'loading'); return; }
      views = boardViews(board, catalog);
    } catch (e) {
      // A board no surface could draw: it says what is wrong where it would have drawn, and names the fix.
      this.#error.textContent = (e as Error).message; this.#error.hidden = false; this.#grid.hidden = true;
      this.setAttribute('state', 'refused');
      this.dispatchEvent(new CustomEvent('ua-refused', { bubbles: true, composed: true, detail: { message: this.#error.textContent } }));
      return;
    }
    this.#error.hidden = true; this.#grid.hidden = false;
    // A new catalog or new rules reach a view that has its answer at once, and one still waiting with its answer.
    const handed = catalog !== this.#catalog || JSON.stringify(rules) !== JSON.stringify(this.#rules);
    this.#catalog = catalog; this.#rules = rules;
    if (board.title) this.#grid.setAttribute('aria-label', board.title); else this.#grid.removeAttribute('aria-label');
    const els = views.map((v) => {
      const card = this.#cards.get(v.key) ?? this.#card(v.key);
      card.el.toggleAttribute('data-wide', v.wide);
      card.title.textContent = v.key;
      // The spec, the catalog and the rules go in with the answer, so no view is drawn from the answer to its last query.
      const asked = this.#epoch + ' ' + JSON.stringify(v.spec);
      if (card.asked !== asked) this.#ask(card, v);
      else if (handed && !card.waiting && card.view.result) Object.assign(card.view, { catalog, rules });
      card.view.selected = v.selected;
      return card.el;
    });
    const keep = new Set(views.map((v) => v.key));
    for (const [key, card] of this.#cards) if (!keep.has(key)) { card.el.remove(); this.#cards.delete(key); }
    if (els.length !== this.#grid.children.length || els.some((c, i) => this.#grid.children[i] !== c)) this.#grid.replaceChildren(...els);
    this.#settle();
  }

  #card(key: string): Card {
    const doc = this.ownerDocument;
    const el = doc.createElement('section'), head = doc.createElement('div'), title = doc.createElement('h2'), slot = doc.createElement('slot'), error = doc.createElement('p');
    // The card is not named by its title: the view in it is, with the same words (its spec's title), and a reader would hear them twice.
    el.className = 'uab-card'; el.setAttribute('part', 'card'); el.dataset.key = key;
    head.className = 'uab-head'; head.setAttribute('part', 'head');
    title.className = 'uab-title'; title.setAttribute('part', 'title');
    // A host's own control for this view, a switch or a lock, is a child of the board's with the view's key for its slot
    // (Decided 99). It is the host's markup, styled by the host, and says nothing to the spec.
    slot.name = key;
    error.className = 'uab-card-error'; error.setAttribute('role', 'alert'); error.hidden = true;
    // Made by name and not by class, so a view is whatever this page defined as <ua-view> (defineUaView).
    const view = doc.createElement('ua-view') as UaView;
    view.toggleAttribute('table', this.hasAttribute('table'));
    head.append(title, slot);
    el.append(head, view, error);
    const card: Card = { el, title, view, error, asked: '', turn: 0, waiting: false, failed: false };
    this.#cards.set(key, card);
    return card;
  }

  /** Run one view's query. An answer to a query the view no longer asks is dropped: only the last one asked is drawn. */
  #ask(card: Card, v: BoardView): void {
    const turn = ++card.turn, run = this.#run!;
    card.asked = this.#epoch + ' ' + JSON.stringify(v.spec); card.waiting = true; card.failed = false;
    new Promise<Result>((done) => done(run(v.spec.query, { key: v.key, spec: v.spec }))).then((result) => {
      if (turn !== card.turn) return;
      // No answer at all is the host's slip, and is said where the view would be: a view handed none would wait for ever.
      if (!result || typeof result !== 'object') throw new Error('The view "' + v.key + '" has no answer: run() gave ' + (result === null ? 'null' : typeof result) + ' for its query. Return the result of the query it is handed, or a promise of one.');
      card.waiting = false; card.error.hidden = true; card.view.hidden = false;
      // Rules the board no longer has are taken from the view too: an input left out of `inputs` keeps what it had.
      const catalog = this.#catalog!, rules = this.#rules;
      card.view.inputs = { spec: v.spec, result, catalog, ...(rules && { rules }) };
      if (!rules) card.view.rules = undefined;
    }).catch((e: unknown) => {
      if (turn !== card.turn) return;
      // The host's own words for what went wrong, in the card, where the view would have been.
      card.waiting = false; card.failed = true; card.view.hidden = true;
      card.error.textContent = e instanceof Error ? e.message : String(e); card.error.hidden = false;
      // So that the query is asked again on the next draw, as a view asks again for an input it was refused.
      card.asked = '';
      this.#settle();
    });
  }

  /** A view's proposal, folded into the board. The host hears what it comes to first, and may keep it from being taken:
   * a host that keeps the board itself calls preventDefault() and sets the board it makes of it. */
  #select(e: CustomEvent): void {
    const board = this.board ?? (this.#input('board', false) as Board | undefined), catalog = this.#input('catalog', false) as Catalog | undefined;
    if (!board || !catalog) return;
    const { where, how } = e.detail as Proposal, proposal: Proposal = { where, ...(how && { how }) };
    const path = e.composedPath(), view = [...this.#cards].find(([, c]) => path.includes(c.view))?.[0] ?? '';
    const next = boardSelect(board, proposal, catalog);
    const change = new CustomEvent<BoardChange>('ua-change', { bubbles: true, composed: true, cancelable: true, detail: { board: next, proposal, view } });
    if (this.dispatchEvent(change)) this.board = next;
  }

  /** Where the board stands, as its `state` attribute: `drawn` once every view has an answer and is drawn or refused,
   * or its card says why it has none; `loading` while an input is still to come; `refused` for a board no surface
   * could draw. It is absent while a view is being asked. `ua-drawn` says the first as it happens, once for the board. */
  /** Focus the view a key names, as a host hands a reader back to where they were: when a filter they set from that
   * view is let go, say. The view's own focus() says where in it (UaView.focus). Whether the board has a view by that key. */
  focusView(key: string, options?: FocusOptions): boolean {
    const card = this.#cards.get(key);
    if (!card?.el.isConnected) return false;
    card.view.focus(options);
    return true;
  }

  #settle(): void {
    if (this.#queued || this.hasAttribute('state') || !this.#cards.size || this.#grid.hidden) return;
    for (const c of this.#cards.values()) if (!c.failed && (c.waiting || !/^(drawn|refused)$/.test(c.view.getAttribute('state') ?? ''))) return;
    this.setAttribute('state', 'drawn');
    this.dispatchEvent(new CustomEvent('ua-drawn', { bubbles: true, composed: true }));
  }
}

/** Define <ua-board>, and <ua-view> with it, once. Called by the page, as defineUaView() is. */
export function defineUaBoard(): void {
  defineUaView();
  const defined = customElements.get('ua-board');
  if (defined === UaBoard) return;
  if (defined) { console.warn('defineUaBoard(): <ua-board> is already defined on this page by another copy of this library, so this copy defines nothing. Load one copy: have every bundle take "@unified-analytics/dom" from the same place.'); return; }
  customElements.define('ua-board', UaBoard);
}
