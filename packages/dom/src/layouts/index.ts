import type { TextNode } from '@unified-analytics/core';
import { keyed, prop, text } from '../dom.ts';
import { em, type LayoutPainter } from '../layout.ts';
import { band } from './band.ts';
import { cartesian } from './cartesian.ts';
import { radial } from './radial.ts';
import { matrix } from './matrix.ts';
import { PAD, rows } from './rows.ts';

// The empty state: one quiet line, as tall as a list's row and set where a row's name would start, so it takes no more
// room than one row would and lines up with the lists beside it. A view handed a box keeps the box, and the line stands
// in the middle of it.
const notice: LayoutPainter = {
  layout: 'notice',
  css: `
.uav[data-layout="notice"] .uav-body { display: grid; }
.uav-notice { align-self: center; justify-self: start; display: flex; align-items: center; min-block-size: var(--uav-notice-block);
  padding-inline: ${em(PAD)}; color: var(--uav-paint); }`,
  fit: { notice: { '.uav-body': 'display: none;' } },      // the room goes with the line
  paint(body, scene, rules) {
    prop(body, '--uav-notice-block', em(rules.rows.rowHeight));
    keyed(body, scene.nodes.filter((n): n is TextNode => n.part === 'notice' && n.kind === 'text'), () => 'div', (el, n) => { el.classList.add('uav-notice'); text(el, n); });
  },
};

/** One painter per layout. `none` and `prose` have no body, so the element paints them alone. */
export const LAYOUTS: Record<string, LayoutPainter> = { cartesian, rows, band, radial, matrix, notice };

/** Register the painter of a custom mark: the DOM's half of it. A custom mark is a layout of its own under its own
 * name (core's marks.ts), so `painter.layout` is the name the mark was registered under there. */
export function registerPainter(painter: LayoutPainter): void {
  LAYOUTS[painter.layout] = painter; registered++;
}
/** How many painters have been registered, so the element works its stylesheet out again only when one is. */
export let registered = 0;

/** The painter of a layout, or none for the two that have no body. Any other with none is a custom mark whose DOM
 * half was never registered: it would paint nothing and say nothing, so it is an error. */
export function painterOf(layout: string): LayoutPainter | undefined {
  const painter = LAYOUTS[layout];
  if (!painter && layout !== 'none' && layout !== 'prose') throw new Error('No painter is registered for the "' + layout + '" layout. Call registerPainter({ layout: "' + layout + '", css, paint }) before the view paints.');
  return painter;
}
