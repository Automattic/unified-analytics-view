/* The one interaction of every holder of things to choose: the element's points (keys.ts), a grid's cells
 * (layouts/matrix.ts) and a custom mark's own, a treemap's boxes among them (roveItems in keys.ts). It is version 4's
 * model: one tab stop, nothing chosen on focus. The pointer chooses what it is over and a mouse leaving lets it go.
 * A touch's first press chooses and shows the readout, and the next activates. Focus leaving, or a touch the browser
 * cancels, lets go. Escape lets go of what is chosen, and is taken only then, so the first Escape of a dialog around
 * the view is not swallowed. Enter or Space activates it. What an arrow does is the holder's own: `step`. */

import type { Gesture } from '@unified-analytics/core';

export type How = 'keys' | 'pointer';

/* The states every atom has, in Figma and here (docs/component-states-plan.md), each an attribute on the atom. Every
 * painter and stylesheet names them from here.
 *   interaction  `hover` while the pointer is over its datum, `active` while it presses
 *   focus        its datum has the keyboard's place
 *   selected     the user picked its datum and the host kept it: `ua-select` proposes, the view's `selected` keeps
 *   emphasis     `highlighted` or `dimmed`: brought out or set back by something else, relayed onto it, never inferred
 * The pointer and the keys hold a datum, and every atom of it takes the state: the mark, its rug tick, its region's copy.
 * A state with no look of its own is still written; its look is the stylesheet's. */
export const STATE = { interaction: 'data-interaction', focus: 'data-focus', selected: 'data-selected', emphasis: 'data-emphasis' } as const;
export type Emphasis = 'highlighted' | 'dimmed';

/** The states as selectors, for a stylesheet. Pressing is over it too, so `hover` holds while it is pressed. `held` is
 * either way of holding it. */
export const IS = {
  hover: '[data-interaction]', active: '[data-interaction="active"]', focus: '[data-focus]', held: ':is([data-interaction], [data-focus])',
  selected: '[data-selected]', highlighted: '[data-emphasis="highlighted"]', dimmed: '[data-emphasis="dimmed"]',
} as const;

/** Hold an element by the keys or the pointer, or let it go. */
export function hold(el: Element, how: How | null | undefined): void {
  el.toggleAttribute(STATE.focus, how === 'keys');
  if (how !== 'pointer') el.removeAttribute(STATE.interaction);
  else if (!el.hasAttribute(STATE.interaction)) el.setAttribute(STATE.interaction, 'hover');
}
/** How an element is held, or null where it is not. */
export function heldBy(el: Element): How | null { return el.hasAttribute(STATE.focus) ? 'keys' : el.hasAttribute(STATE.interaction) ? 'pointer' : null; }
/** Bring an element out, set it back, or neither. */
export function emphasise(el: Element, e: Emphasis | null): void {
  if (e == null) el.removeAttribute(STATE.emphasis); else if (el.getAttribute(STATE.emphasis) !== e) el.setAttribute(STATE.emphasis, e);
}

/** Where each arrow key points, across and down the page. A holder whose arrows step in two dimensions reads it. */
export const ARROWS: Record<string, [x: number, y: number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };

/** What a holder tells rove(). `T` is what is chosen: an element, or a row and one series there. */
export interface Roving<T> {
  /** The thing an event's target is in, or null where it is in none. */
  hit(e: Event): T | null;
  /** The thing chosen, or null. */
  chosen(): T | null;
  /** Choose a thing, or none, and say how. Letting go says nothing of how. */
  choose(t: T | null, how?: How): void;
  /** Activate the chosen thing, by a click or by a key. False where nothing is chosen to activate, so Enter and Space
   * go on to the page. `e` is the click or the key, whose modifiers say what the activation is for (gestureOf). */
  activate(how: How, e?: Event): boolean;
  /** Where any other key moves the choice, or null where it is no step. A step that goes nowhere may still take its
   * key with preventDefault(), so the page behind does not scroll. */
  step(e: KeyboardEvent): T | null;
  /** Whether two are one thing. By default, the one value. */
  same?(a: T, b: T): boolean;
  /** Whether a click on `t` is on the chosen thing `at`, and activates it. By default, whether they are the same. */
  under?(t: T, at: T): boolean;
  /** The element with the tab stop: a key pressed on anything else is not the holder's. By default, the one bound. */
  holder?(): Element | null;
  /** Whether focus leaving `el` lets go of what is chosen. By default it does, whatever it leaves. Two holders bound to
   * one element each say their own, or a click that moves focus from one to the other lets go of what it was for. */
  blurs?(el: EventTarget | null): boolean;
}

/** What an activation is for, by the modifiers held with the click or the key: Shift extends a run from the last
 * pick, Cmd or Ctrl adds the datum to those picked or takes it out, and with neither it is picked alone. Version 4
 * reads Enter and Space whatever is held with them, so these take nothing of its from the keyboard. */
export function gestureOf(e?: Event): Gesture {
  const m = (e ?? {}) as Partial<Pick<MouseEvent, 'shiftKey' | 'metaKey' | 'ctrlKey'>>;
  return m.shiftKey ? 'extend' : m.metaKey || m.ctrlKey ? 'toggle' : 'pick';
}

/** Whether a pointer chose by pressing, a touch or a pen on the glass, so the press that follows activates. A mouse,
 * or a pen held over the glass, chooses by hovering. */
export function pressed(e: PointerEvent): boolean { return e.pointerType === 'touch' || (e.pointerType === 'pen' && e.buttons > 0); }
/** Whether a pointer leaving lets its point go: a mouse, or a pen that was hovering. A touch, or a pen whose press has
 * not yet clicked, leaves as it lifts, before the click it chose for. */
export function hovers(e: PointerEvent, fresh: boolean): boolean { return e.pointerType === 'mouse' || (e.pointerType === 'pen' && !fresh); }

/** Bind the interaction to `on`, once: it listens there, so `on` must outlive every paint, and nothing is bound per thing. */
export function rove<T>(on: HTMLElement, r: Roving<T>): void {
  const same = r.same ?? Object.is, under = r.under ?? same, holds = (t: T) => { const at = r.chosen(); return at != null && same(t, at); };
  // A touch that has only just chosen a thing shows its readout. The next one activates it.
  let fresh = false;
  on.addEventListener('pointerover', (e) => {
    const t = r.hit(e);
    if (t == null) return;
    fresh = pressed(e) && !holds(t);
    r.choose(t, 'pointer');
  });
  // As version 4: the thing goes with the mouse, focus or none, and the next arrow starts from nothing. A touch has
  // no leaving to speak of.
  on.addEventListener('pointerleave', (e) => { if (hovers(e, fresh)) r.choose(null); });
  // What the pointer holds is Active while it presses, and Hover again when it lifts.
  const press = (to: 'active' | 'hover') => on.querySelectorAll(IS.hover).forEach((el) => el.setAttribute(STATE.interaction, to));
  on.addEventListener('pointerdown', () => press('active'));
  on.addEventListener('pointerup', () => press('hover'));
  // A touch that turns into a scroll chose its thing on the way down. The browser cancels it, and it lets go.
  on.addEventListener('pointercancel', () => r.choose(null));
  on.addEventListener('focusout', (e) => { if (!r.blurs || r.blurs(e.target)) r.choose(null); });
  on.addEventListener('click', (e) => {
    const t = r.hit(e), at = r.chosen();
    if (t == null || at == null || !under(t, at)) return;
    if (fresh) fresh = false; else r.activate('pointer', e);
  });
  on.addEventListener('keydown', (e) => {
    if (e.target !== (r.holder ? r.holder() : on)) return;
    if (e.key === 'Escape') { if (r.chosen() != null) { e.preventDefault(); r.choose(null); } return; }
    if (e.key === 'Enter' || e.key === ' ') { if (r.activate('keys', e)) e.preventDefault(); return; }
    const t = r.step(e);
    if (t == null) return;
    e.preventDefault();
    r.choose(t, 'keys');
  });
}
