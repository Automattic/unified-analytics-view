import { describe, expect, it, vi } from 'vitest';
import { register } from '../packages/dom/src/motion.ts';
import { PIXELS_CSS, pixels } from '../packages/dom/src/pixels.ts';
import { TOKENS } from '../packages/dom/src/tokens.ts';
import { BASE_CSS } from '../packages/dom/src/view.ts';

describe('guides on whole px', () => {
  it('sets a grid line of 1 px on a whole px, and moves a tick\'s label by whole px', () => {
    expect(BASE_CSS).toContain(PIXELS_CSS);
    expect(PIXELS_CSS).toContain('.uav-line { inset-block-start: round(calc((1 - var(--uav-t)) * 100%), 1px); }');
    expect(PIXELS_CSS).toContain('.uav-grid .uav-line { block-size: 1px; }');
    expect(PIXELS_CSS).toContain(':is(.uav-y-axis, .uav-y-axis-2) span { inset-block-start: round(calc((1 - var(--uav-t)) * 100%), 1px); translate: 0 round(calc(-50% + var(--uav-shift, 0px)), 1px); }');
    expect(PIXELS_CSS).toContain('.uav-x-axis span { inset-inline-start: round(calc(var(--uav-x) * 100%), 1px); translate: round(calc(-50% + var(--uav-shift, 0px)), 1px); }');
    // A label that stands from its start or to its end still does, moved by what the measured pass settled (chrome/label.ts).
    expect(PIXELS_CSS).toContain('.uav-x-axis [data-anchor="start"] { translate: round(var(--uav-shift, 0px), 1px); }');
    expect(PIXELS_CSS).toContain('.uav-x-axis [data-anchor="end"] { translate: round(calc(-100% + var(--uav-shift, 0px)), 1px); }');
  });
  // A box of a view with a style of its own, and a figure of some of them, whose plot stands at `top` where it is not moved.
  const box = (was = 0) => { const props = new Map<string, string>(was ? [['--uav-my', was + 'px']] : []); return { props, style: { getPropertyValue: (n: string) => props.get(n) ?? '', setProperty: (n: string, v: string) => void (v ? props.set(n, v) : props.delete(n)) } }; };
  type Box = ReturnType<typeof box>;
  const y = (b: Box) => parseFloat(b.props.get('--uav-my') ?? '0');
  const figure = (top: number, plot: Box, ...axes: Box[]) => {
    const at = Object.assign(plot, { getBoundingClientRect: () => ({ left: 0, top: top + y(plot) }) });
    return { querySelector: () => at, querySelectorAll: () => [at, ...axes], ownerDocument: { defaultView: { devicePixelRatio: 2 } } } as unknown as HTMLElement;
  };
  it('moves the plot and its axes together, by what the element finds is left over', () => {
    expect(PIXELS_CSS).toContain(':is(.uav-plot, .uav-y-axis, .uav-y-axis-2, .uav-x-axis, .uav-labels) { translate: var(--uav-mx, 0px) var(--uav-my, 0px); }');
    const plot = box(), axis = box();
    pixels(figure(1005.9, plot, axis));
    expect([plot, axis].map(y)).toEqual([0.1, 0.1]);
    // Moved already and still where it was, the plot is left as it is, and an axis that has come since stands with it.
    const late = box();
    pixels(figure(1005.9, plot, axis, late));
    expect([plot, axis, late].map(y)).toEqual([0.1, 0.1, 0.1]);
  });
  it('writes that on the boxes it moves and not on the figure, which would hand it down to every mark', () => {
    // The figure these are handed has no style to write on. In a browser each property is registered as one that does not inherit.
    const registered: { name: string; inherits: boolean }[] = [];
    vi.stubGlobal('CSS', { registerProperty: (p: { name: string; inherits: boolean }) => void registered.push(p) });
    try { register(); } finally { vi.unstubAllGlobals(); }
    expect(registered.filter((p) => /^--uav-m[xy]$/.test(p.name))).toEqual(['--uav-mx', '--uav-my'].map((name) => ({ name, syntax: '<length>', inherits: false, initialValue: '0px' })));
  });
  it('sets a plot that lies half way between two device px on the one before it, every time, whatever it was moved by before', () => {
    // The plot stands at `top`, already moved by `was`, on a screen of two device px to one.
    const moved = (top: number, was = 0) => { const plot = box(was); pixels(figure(top, plot)); return y(plot); };
    // 1005.75 is half way between two device px. Read back after an earlier move it is a hair to one side or the other,
    // and plain rounding would send those two apart by a whole device px: that was a view drawn a px off from one load to the next.
    expect(moved(1005.75)).toBe(-0.25);
    expect(moved(1005.75 + 3e-6, -0.234)).toBe(-0.25);
    expect(moved(1005.75 - 3e-6, -0.234)).toBe(-0.25);
    expect(moved(1005.75 + 3e-6, 0.25)).toBe(-0.25);
    // Anywhere else it goes to the nearer one, and a plot on a device px is left where it is.
    expect(moved(1005.6)).toBeCloseTo(-0.1, 9);
    expect(moved(1005.9)).toBeCloseTo(0.1, 9);
    expect(moved(1005.5)).toBe(0);
  });
  it('leaves the marks as vector: there is no square to draw them in', () => {
    expect(Object.keys(TOKENS)).not.toContain('size-pixel');
    expect(BASE_CSS).not.toMatch(/canvas|image-rendering|data-px/);
  });
});
