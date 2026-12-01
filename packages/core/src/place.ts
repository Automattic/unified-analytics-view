import type { PathBox } from './path.ts';

/* For a surface with no CSS: a canvas, a PDF, a native view. A scene says where a node is in ratios of its part's box
 * (reference, section 11 and Decided 51), and the element leaves the sum to the browser. A surface that has pixels and
 * no stylesheet does it here. This knows no layout and no kind of node: which box a part has, at what room, is the
 * surface's to say, with fitTo for which parts show. */

/** A part's box on a surface, in px from the surface's top left: where it starts, and how large it is. */
export interface Box { x: number; y: number; w: number; h: number }
/** Where a thing is, in a scene's one vocabulary: a node, or a point of a path. */
export interface At { x?: number; y?: number; x2?: number; y2?: number; w?: number; h?: number }

/** Where a node is in px, in the names it had in ratios: `x` and `x2` across from the surface's left, `y` and `y2` down
 * from its top, though a scene counts them up from the foot of the box, and `w` and `h` as lengths. What a node does
 * not say is not said. What a place means for a kind of node (a bar's `y` is where it reaches, a glyph's its middle) is
 * the node's own, as the scene's types say it.
 * ponytail: `x` counts from the box's left. A part that mirrors with the page (reference, section 12, Direction) is
 * mirrored by its surface: `box.x + box.w - (x - box.x)`. Take a direction here when a surface that reads from the
 * right is built. */
export function place(at: At, box: Box): At {
  const { x: across, y: down } = pathBox(box);
  return {
    ...(at.x != null && { x: across({ x: at.x }) }), ...(at.y != null && { y: down(at.y) }),
    ...(at.x2 != null && { x2: across({ x: at.x2 }) }), ...(at.y2 != null && { y2: down(at.y2) }),
    ...(at.w != null && { w: at.w * box.w }), ...(at.h != null && { h: at.h * box.h }),
  };
}

/** The same box for a path: `pathD(node.points, node.curve, node.fill, pathBox(box))` is the path in px. An arc takes
 * its radius, `arcD(node, radius)`, and is moved to the middle of its box. */
export function pathBox(box: Box): PathBox<{ x: number }> {
  // Up from the foot, as a difference of two lengths: a height times (1 - v) is a digit off where v is 0.8.
  return { x: (p) => box.x + p.x * box.w, y: (v) => box.y + box.h - v * box.h };
}
