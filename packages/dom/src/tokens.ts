/* The public tokens: every custom property <ua-view> reads from the page it is on, and what each falls back to
 * where the page sets none. The names are @automattic/charts' own, with our prefix for its `--a8c-charts-`
 * (docs/archive/dom-painter-plan.md, 4.1), and more of the same shape where it has none.
 *
 * packages/tokens declares the same names as its charts tier, and its config is the authority for every value: a
 * fallback here is what that config resolves to (a fluid size, the widest end of its clamp), but for the ones in
 * UNTHEMED. test/dom-tokens.test.ts holds the names and the values to it.
 *
 * What is not here is structure: the gaps, gutters and heights that the fit rules' needs are worked out from. A
 * theme that moved those would move what fits. */
export const TOKENS: Record<string, string> = {
  'color-label': 'CanvasText',
  'color-label-secondary': 'GrayText',
  'color-label-axis': 'var(--uav-paint)',
  'color-label-inverse': 'Canvas',
  'color-grid': 'color-mix(in srgb, currentColor 15%, transparent)',
  'color-axis-x': 'GrayText',
  'color-annotation': 'currentColor',
  'color-comparison': 'GrayText',
  'color-trend-up': 'currentColor',
  'color-trend-down': 'currentColor',
  'color-trend-neutral': 'GrayText',
  // Theirs names a direction; these name a judgement, because polarity can make a rise bad.
  'color-delta-good': 'var(--ua-charts-color-trend-up, currentColor)',
  'color-delta-bad': 'var(--ua-charts-color-trend-down, currentColor)',
  'color-live': 'currentColor',
  // The parts a metric's range is divided into behind a row's marks, the least first. Unthemed, three weights of the text's colour.
  'color-band-1': 'color-mix(in srgb, currentColor 26%, transparent)',
  'color-band-2': 'color-mix(in srgb, currentColor 16%, transparent)',
  'color-band-3': 'color-mix(in srgb, currentColor 8%, transparent)',
  'color-background': 'Canvas',
  // The lit cells of a number in dots. With no token they are the colour of the text the number would have been.
  'color-label-screen': 'currentColor',
  'color-tooltip-surface': 'CanvasText',
  'color-tooltip-surface-secondary': 'GrayText',
  'color-focus': 'Highlight',
  'color-hover': 'color-mix(in srgb, currentColor 8%, transparent)',

  'border-radius-bar': '2px',
  'border-radius-cell': '1px',
  'border-radius-swatch': '2px',
  'border-radius-tooltip': '0px',
  // The readout stands above the view. Unthemed, a plain shadow straight down.
  'elevation-tooltip': '0 1px 3px color-mix(in srgb, CanvasText 25%, transparent)',

  // How much of a series not chosen shows while one is (keys.ts).
  'opacity-dim': '50%',

  'stroke-width-line': '1px',
  'stroke-width-rule': '1px',
  'stroke-width-focus': '2px',
  // The frame of what is selected (SELECTED, below).
  'stroke-width-selected': '2px',
  'stroke-width-halo': '1.5px',

  // The face of the axis labels and notes, and of the small numbers. Unthemed, the page's own.
  'font-family-tick': 'inherit',
  'font-family-value': 'inherit',
  // The four faces of a scene's text, and the smaller one the number takes where the larger does not fit. Unthemed, the
  // label is its container's type and the rest are so much of the label: an em here is the view's, never the page's root.
  'font-size-tick': '0.825em',
  'font-size-label': '1em',
  'font-size-value': '0.975em',
  'font-size-display': '2.986em',
  'font-size-display-small': '2.0736em',
  'font-weight-value': '500',
  'font-weight-display': '600',
  'font-weight-heading': '600',
  'letter-spacing-display': '-0.01em',
  // How far apart the number's pixels are drawn: the optical size its face is set at, whatever its size. The face's own
  // runs from 8, where a pixel fills its cell, to 144.
  'font-optical-size-display': '72',

  'motion-duration-entrance': '200ms',
  'motion-easing-entrance': 'cubic-bezier(0, 0, 0.2, 1)',
  'motion-duration-update': '300ms',
  'motion-easing-update': 'cubic-bezier(0.4, 0, 0.2, 1)',
  'motion-duration-exit': '150ms',
  'motion-easing-exit': 'cubic-bezier(0.4, 0, 1, 1)',
  // A line drawing in from its start, when its plot first shows (layouts/cartesian.ts).
  'motion-duration-draw': '1400ms',
  // A character of a number in dots rolling to the next: eight steps, a row each (dots.ts).
  'motion-duration-roll': '384ms',
  // How long the readout waits where it says nothing a reader cannot already see (keys.ts).
  'motion-delay-tooltip': '500ms',
};

/** The fallbacks that differ from the token package on purpose, by the start of their names, each with why. A page
 * that loads no tokens still gets a legible view. */
export const UNTHEMED: Record<string, string> = {
  'color-': 'a system colour or the text\'s own, so an unthemed view follows light and dark',
  'elevation-tooltip': 'the theme\'s shadow is lit by --ua-light, which an unthemed page does not have',
  'font-family-tick': 'the page\'s own face, as Ans Mono is not loaded without the token package',
  'font-family-value': 'the page\'s own face, as Ans Mono is not loaded without the token package',
  'font-size-tick': 'sized for the page\'s own face, which it falls back to; the theme\'s 8px is Ans Mono\'s pixel grid',
  'font-size-value': 'sized for the page\'s own face, which it falls back to; the theme\'s 12px is Ans Mono\'s pixel grid',
  'font-size-label': 'its container\'s own type size, so that a view with no theme is sized by where it lands and not by the page\'s root',
  'font-size-display': 'the upper end of the theme\'s fluid size, as a ratio of the label',
};

/** A colour a scene names that the table does not: `series.2` is `color-series-2`, a sequential step `color-seq-4`
 * and a diverging one `color-div-5`. A series and a sequential step have a tint (`-soft`) and a series a step for
 * text (`-text`). They fall back to `currentColor`. */
export const NAMED = /^color-(series-\d+(-text|-soft)?|seq-(\d+|none)(-soft)?|div-\d+)$/;

/** `var()` for a public token, with its fallback. One part of a view may fall back to another value: a row's bar is rounder. */
export function token(name: string, fallback: string | undefined = TOKENS[name]): string {
  if (fallback == null) throw new Error('<ua-view> has no token "' + name + '". Add it to TOKENS in packages/dom/src/tokens.ts, with the value it falls back to.');
  return 'var(--ua-charts-' + name + ', ' + fallback + ')';
}

/* One outline for what the keyboard has: the holder with its focus, and the mark an arrow key chose in it. Every
 * layout draws it from here, so it is one width and one colour wherever it is. Only where it sits differs, and that
 * is by what the thing is, never by which layout it is in. */
const WIDTH = token('stroke-width-focus'), COLOR = token('color-focus');
export const FOCUS = {
  width: WIDTH, color: COLOR,
  /** Inside the box: a holder and a row are clipped at their edge by whatever holds them. */
  inside: `outline: ${WIDTH} solid ${COLOR}; outline-offset: calc(-1 * ${WIDTH});`,
  /** A pixel clear of the box: a bar, a segment, a cell or a dot stands free, and may be too small to hold it. */
  around: `outline: ${WIDTH} solid ${COLOR}; outline-offset: 1px;`,
  /** A shape in an SVG, which an outline would draw a box about: its own edge, at the same width on screen. */
  stroke: `stroke: ${COLOR}; stroke-width: ${WIDTH}; vector-effect: non-scaling-stroke;`,
};

/* What the pointer is over, or a touch chose, is never said with the keyboard's outline: a reader who tabs to a view
 * must be able to tell where focus is from where the mouse was left. A held mark is told by the rest standing back,
 * Dimmed (keys.ts; reference, Decided 89), so nothing here is drawn round one. What is left is for what has no paint
 * to bring out: a tint behind a row, which is a line of text, and a hairline in the label's colour about a place with
 * no mark on it, or as its edge. The rule at a point of a line has the same width. */
export const HOVER = {
  width: token('stroke-width-rule'), color: token('color-label'),
  row: `background: ${token('color-hover')}; border-radius: ${token('border-radius-bar')};`,
  around: `outline: ${token('stroke-width-rule')} solid ${token('color-label')};`,
  stroke: `stroke: ${token('color-label')}; stroke-width: ${token('stroke-width-rule')}; vector-effect: non-scaling-stroke;`,
};

/* What the reader picked and the host kept is framed: a line in the label's colour, as the pointer's hairline is, and
 * at a width of its own, which is the heavier. It stays, and there may be many, so it is the atom's own edge and never
 * past it where atoms lie edge to edge. It is one treatment, and where it sits is by what the thing is, never by which
 * layout it is in. It is drawn with nothing that focus or the pointer draws with, so an atom wears it with either
 * (keys.ts). Nothing else changes: what is not selected is not set back (docs/component-states-plan.md). */
const FRAME = token('stroke-width-selected');
/* Which way an inset shadow is moved to lie along one side of its box, across and down. */
const SIDES = { top: [0, 1], bottom: [0, -1], left: [1, 0], right: [-1, 0] } as const;
export const SELECTED = {
  width: FRAME, color: token('color-label'),
  /** Round a mark that stands free and may be small, a bar of a plot or a dot: outside its edge, so it keeps its paint. */
  around: `box-shadow: 0 0 0 ${FRAME} ${token('color-label')};`,
  /** Inside the edge of a box that lies against the next or against the view's own edge: a cell, a segment, a swatch,
   * and the share of a plot that a point of a line has. */
  inside: `box-shadow: inset 0 0 0 ${FRAME} ${token('color-label')};`,
  /** The same on some sides only: a box in a run of selected ones gives up the side it has against the next. */
  sides: (...which: (keyof typeof SIDES)[]): string => 'box-shadow: ' + which.map((s) => `inset calc(${SIDES[s][0]} * ${FRAME}) calc(${SIDES[s][1]} * ${FRAME}) 0 ${token('color-label')}`).join(', ') + ';',
  /** The same, as a box of its own over what the atom holds: a row's bar and text, the boxes inside a treemap's box.
   * For `::after` of an atom that is positioned: the last thing in it, so over the rest. A border, which forced colours
   * keep where they drop a shadow. */
  over: `content: ""; position: absolute; inset: 0; pointer-events: none; border: ${FRAME} solid ${token('color-label')}; border-radius: inherit;`,
  /** A shape in an SVG: its own edge. */
  stroke: `stroke: ${token('color-label')}; stroke-width: ${FRAME}; vector-effect: non-scaling-stroke;`,
};

/** The faces, as lengths the element works out once for the whole view (view.ts) and every part of it reads. */
export const FACES = ['tick', 'label', 'value', 'display', 'display-small'] as const;
