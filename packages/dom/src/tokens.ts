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

  // Corners. Unthemed, so much of the view's own em (--uav-em, view.ts), as the theme's are of the page's rem: 2px, 1px
  // and 4px where the type is 16px.
  'border-radius-bar': 'calc(var(--uav-em) * 0.125)',
  'border-radius-cell': 'calc(var(--uav-em) * 0.0625)',
  'border-radius-swatch': 'calc(var(--uav-em) * 0.125)',
  'border-radius-tooltip': 'calc(var(--uav-em) * 0.25)',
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
  'color-': 'a system colour or the text\'s own, so an unthemed view follows light and dark (the series are apart: HUES)',
  'border-radius-': 'a share of the view\'s own em, where the theme\'s is of the page\'s rem: a container\'s type sizes a view, never the page\'s root',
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
 * text (`-text`). What each falls back to is `named`. */
export const NAMED = /^color-(series-\d+(-text|-soft)?|seq-(\d+|none)(-soft)?|div-\d+)$/;

/* What a view is told apart by on a page that sets no token: the colours `@automattic/charts` paints with where a
 * page sets it none (version 4.19.0, read December 7, 2026). It has one colour of its own, the blue the WordPress
 * admin falls back to, and makes each one after from it, to stand apart from every earlier one with full colour vision
 * and under deuteranopia and protanopia, and to hold 3 to 1 against the ground. So the colours after the first are a
 * set for each ground, and these are its first six on white and on a dark page (`#1e1e1e`), copied as values: nothing
 * here depends on that package. The first is its own on both. Colour is still never the only cue (chrome/pattern.ts),
 * and a theme sets every one of them. test/dom-unthemed.test.ts holds the contrast, and that a token set is the one
 * read. */
export const HUES = {
  light: ['#3858e9', '#5aa61b', '#7d8df2', '#9e0148', '#83218a', '#f64e91'],
  dark: ['#3858e9', '#6ec91e', '#7a97fb', '#cd1755', '#be258d', '#ff6e97'],
};
/* Which set it is follows the page's `color-scheme`, as the system colours of the other fallbacks do. `light-dark()`
 * says that, and is newer than the rest of what the element asks of a browser: so the colours are properties of the
 * element's own, said once on the host, the light set first and both where the browser can choose. A paint falls back
 * to the property, and past it to the light value, for a node that is painted outside a view. */
const own = (n: number) => '--uav-series-' + n;
export const HUES_CSS = `:host { ${HUES.light.map((hue, i) => own(i + 1) + ': ' + hue + ';').join(' ')} }
@supports (color: light-dark(#000, #fff)) { :host { ${HUES.light.map((hue, i) => own(i + 1) + ': light-dark(' + hue + ', ' + HUES.dark[i] + ');').join(' ')} } }`;
const hue = (n: number) => 'var(' + own(n) + ', ' + HUES.light[n - 1] + ')';
/** How much of text in a series' hue is the text's own colour, in percent: what takes it from a mark's 3 to 1 to text's 4.5. */
export const INK_IN_TEXT = 40;
const weight = (colour: string, percent: number) => 'color-mix(in srgb, ' + colour + ' ' + percent + '%, transparent)';
/* A ramp's steps, unthemed, are weights of a hue over the page, so the heaviest is the furthest from it in either
 * scheme. A sequential ramp is the first hue. A diverging one is the first and the fourth, a blue and a red, about a
 * middle of no hue. They are weights over whatever is behind them, as the bands and the grid are, and not mixed with a
 * ground the element would have to guess: so a step drawn over another mark is not quite its swatch. The least step is
 * a quarter of its hue, over twice the weight of a cell with no value, and is still faint: a ramp's low end is near
 * the page. A diverging ramp's middle is lighter than the least step of either arm, so a value at nothing is the
 * quietest and not the loudest. */
const SEQ_LEAST = 25, NONE = 10, DIV_WEIGHTS = [100, 78, 56, 36], DIV_MIDDLE = 20, BELOW = 1, ABOVE = 4;
/** What a colour a scene names falls back to with no token: `name` is the token's, `color-series-2`. A name with no
 * colour of its own here, a seventh series and a spec's own paint among them, is the text's. */
export function named(name: string): string {
  const [, ramp, step] = /^color-(series|seq|div)-(\d+|none)$/.exec(name) ?? [], n = Number(step);
  if (ramp === 'series') return n >= 1 && n <= HUES.light.length ? hue(n) : 'currentColor';
  // Nothing is not a little: a cell with no value is the text's colour, faint, and never a step of the hue.
  if (ramp === 'seq') return step === 'none' ? weight('currentColor', NONE) : n >= 1 && n <= 10 ? weight(hue(BELOW), Math.round(SEQ_LEAST + (n - 1) * (100 - SEQ_LEAST) / 9)) : 'currentColor';
  if (ramp === 'div' && n >= 1 && n <= 9) return n === 5 ? weight('currentColor', DIV_MIDDLE) : n < 5 ? weight(hue(BELOW), DIV_WEIGHTS[n - 1]!) : weight(hue(ABOVE), DIV_WEIGHTS[9 - n]!);
  return 'currentColor';
}
/** What text in a named colour falls back to: a hue set toward the text's own colour, which is toward black on a light
 * page and toward white on a dark one, and so further from the page on either. */
export function namedText(name: string): string {
  const fallback = named(name);
  return fallback.startsWith('var(--uav-series-') ? 'color-mix(in srgb, ' + fallback + ' ' + (100 - INK_IN_TEXT) + '%, currentColor)' : fallback;
}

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
export const SELECTED = {
  width: FRAME, color: token('color-label'),
  /** Round a mark that stands free and may be small, a bar of a plot or a dot: outside its edge, so it keeps its paint. */
  around: `box-shadow: 0 0 0 ${FRAME} ${token('color-label')};`,
  /** Inside the edge of a box that lies against the next or against the view's own edge: a cell, a segment, a swatch. */
  inside: `box-shadow: inset 0 0 0 ${FRAME} ${token('color-label')};`,
  /** The frame as a border's value, for a box that is drawn for the frame alone: the line that stands at a point of a
   * line, and the sides of the box about a run of them (keys.ts). A border, which forced colours keep. */
  edge: `${FRAME} solid ${token('color-label')}`,
  /** The same, as a box of its own over what the atom holds: a row's bar and text, the boxes inside a treemap's box.
   * For `::after` of an atom that is positioned: the last thing in it, so over the rest. A border, which forced colours
   * keep where they drop a shadow. */
  over: `content: ""; position: absolute; inset: 0; pointer-events: none; border: ${FRAME} solid ${token('color-label')}; border-radius: inherit;`,
  /** A shape in an SVG: its own edge. */
  stroke: `stroke: ${token('color-label')}; stroke-width: ${FRAME}; vector-effect: non-scaling-stroke;`,
};

/* Where a ramp says every value by a fill, a place with no value is an outline with nothing in it. Nothing is not a
 * little: a faint fill beside the ramp's faint low end was read as its least step, most of all with no hue to tell the
 * two apart. The line is the axis's colour set toward the ground. It is whole and not seen through, so it is one line
 * where two regions share it. Core says which place it is: `seq.none`, on the layer `data` (dom.ts, `data-none`). What
 * only stands for no value, the land under symbols and the cells a whole leaves over, keeps that paint as its fill. A
 * rule that draws every mark in one paint draws these in it too (SPLIT_PLAIN, by `--uav-plain`). */
const OUTLINE = `color-mix(in srgb, ${token('color-axis-x')} 40%, ${token('color-background')})`;
export const NO_VALUE = {
  /** A box: a cell, a bar, a dot, a swatch. Inside its edge, so it is as large as one with a fill. */
  box: `background: var(--uav-plain, none); box-shadow: inset 0 0 0 ${token('stroke-width-rule')} var(--uav-plain, ${OUTLINE});`,
  /** A shape in an SVG: its own edge. It is still there to be pointed at. */
  stroke: `fill: transparent; stroke: ${OUTLINE};`,
};

/** The faces, as lengths the element works out once for the whole view (view.ts) and every part of it reads. */
export const FACES = ['tick', 'label', 'value', 'display', 'display-small'] as const;
