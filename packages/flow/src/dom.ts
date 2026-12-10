import { type PathNode, type RectNode, type TextNode } from '@unified-analytics/core';
import { AXES_HEIGHT, FILL, attr, em, ensure, ensureSvg, hits, IS, keyed, LABEL as PLOT_LABEL, cut, prop, registerPainter, settleLine, text, token, type LayoutPainter } from '@unified-analytics/dom';
import { LABEL, NODE } from './index.ts';

/* The `link` mark's half for the DOM: the painter of its layout, for registerPainter().
 *
 * The part is as tall as a plot with axes is, and fills a box it is handed. The ribbons are one stretched SVG between
 * the columns, as a plot's lines are, and a ribbon is a fill, so stretching costs it nothing. The nodes are HTML at
 * the part's two edges, placed by ratios and a fixed width across. The labels lie over the part, each inside its column.
 *
 *   .uav-plot
 *     svg[data-hits]         a ribbon for each row of the result that has one: the list a reader steps through
 *     .uav-nodes             a node for each value, the sources at the left edge and the targets at the right, and
 *                            one that is both in the middle
 *   .uav-labels              a name for each node
 *
 * The keyboard is the element's own (keys.ts), on the list of ribbons: one tab stop, and every arrow steps along the
 * result's rows, which the engine sends source by source. Each ribbon is named by its readout, which says its source,
 * its target and its value, so no flow is told by colour alone. A node is not a stop: its total is in the table, which
 * is the query's own pivot with the engine's totals at its edges.
 * ponytail: a list, not the two columns. Up and down a column's nodes and across into a node's ribbons, with the
 * node's total said, if a reader at the keys needs the totals without the table.
 * Below the room a Sankey needs, the `marks` rule's `fallback` shows the same query as a grid in its place. That is
 * the element's doing (view.ts), and nothing here knows of it. */
const css = `
.uav[data-layout="link"] { --uav-body-block: ${AXES_HEIGHT}; }
.uav[data-layout="link"] .uav-body { display: grid; grid-template: "plot" minmax(0, 1fr) / minmax(0, 1fr); }
.uav[data-layout="link"] .uav-plot svg { inset-inline: ${NODE}em; inline-size: calc(100% - ${2 * NODE}em); }
/* Ribbons lie over one another, and an SVG has no order but its children's, which is the list's. So the chosen one is
 * told by the rest standing back, Dimmed, as every held mark is (keys.ts), as well as by its edge. */
.uav-nodes i { position: absolute; inset-block-start: calc(var(--uav-y) * 100%); block-size: calc(var(--uav-h) * 100%); inset-inline-start: calc(var(--uav-x) * (100% - ${NODE}em)); inline-size: ${NODE}em; ${FILL} }
/* The labels are set from the left whichever way the page reads, as the plot they lie over is. One near the top or the
 * foot stays inside the part, and one the measured pass found no room for keeps its box and is not seen.
 * Each is a plot label (chrome/label.ts) in its node's paint, cut at 45% of the part, where a line end's is cut at 14
 * characters. Its anchor is a column's edge, so it is placed by justify-self, not moved back by ANCHOR. */
.uav[data-layout="link"] .uav-labels { grid-area: plot; display: grid; direction: ltr; pointer-events: none; }
.uav[data-layout="link"] .uav-labels span { inset-block-start: clamp(0.7em, var(--uav-y) * 100%, 100% - 0.7em); translate: 0 calc(-50% + var(--uav-shift, 0px));
  ${PLOT_LABEL} ${cut('45%')} padding-inline: ${em(NODE + LABEL)}; }
.uav[data-layout="link"] .uav-labels span[data-anchor="end"] { justify-self: end; }
/* The page a flow runs through is named across its node, in the middle column, over the ribbons' ends. With it the
 * names at the sides are cut at a quarter of the part, and its own at a fifth, so no two meet across, whatever their heights. */
.uav[data-layout="link"] .uav-labels:has(> [data-anchor="middle"]) > span { ${cut('25%')} }
.uav[data-layout="link"] .uav-labels span[data-anchor="middle"] { justify-self: center; padding-inline: 0; ${cut('20%')} }`;

export const linkPainter: LayoutPainter = {
  layout: 'link',
  css,

  // Names down each column, settled as every stack of labels is (chrome/label.ts): each over its node, and where two
  // would meet the smaller node's is marked, or given up where its marker would meet too. Read from where each stands,
  // less the move the last pass gave it.
  measure(body) {
    const holder = body.querySelector<HTMLElement>('.uav-labels');
    if (!holder) return;
    const top = holder.getBoundingClientRect().top, room = holder.getBoundingClientRect().height;
    for (const side of ['start', 'end']) {
      const labels = Array.from(holder.querySelectorAll<HTMLElement>(':scope > span[data-anchor="' + side + '"]:not([data-exit])')).filter((el) => el.getClientRects().length);
      settleLine(labels, 'block', (el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2 - top - (parseFloat(el.style.getPropertyValue('--uav-shift')) || 0); }, [0, room], 0);
    }
  },

  paint(body, scene) {
    const plot = ensure(body, 'div', 'uav-plot');
    const svg = ensureSvg(plot);
    hits(svg, 'y');
    keyed(svg, scene.nodes.filter((n): n is PathNode => n.part === 'plot' && n.kind === 'path'), () => 'path', (el, n) => { el.setAttribute('d', n.d ?? ''); el.setAttribute('data-fill', ''); });
    // The nodes and their names say again what each ribbon's name says whole.
    const nodes = ensure(plot, 'div', 'uav-nodes'), labels = ensure(body, 'div', 'uav-labels');
    for (const el of [nodes, labels]) el.setAttribute('aria-hidden', 'true');
    keyed(nodes, scene.nodes.filter((n): n is RectNode => n.part === 'plot' && n.kind === 'rect'), () => 'i', (el, n) => { prop(el, '--uav-x', n.x); prop(el, '--uav-y', 1 - (n.y! + n.h!)); prop(el, '--uav-h', n.h); });
    keyed(labels, scene.nodes.filter((n): n is TextNode => n.part === 'labels' && n.kind === 'text'), () => 'span', (el, n) => { text(el, n); prop(el, '--uav-y', 1 - n.y!); el.setAttribute('data-anchor', n.anchor); el.toggleAttribute('data-halo', !!n.halo); });
  },
};

/** Register the `link` mark's painter. */
export const registerLinkPainter = (): void => registerPainter(linkPainter);
