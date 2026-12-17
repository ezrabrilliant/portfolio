import { COPY } from "./copy";
import type { Rect } from "./measure";

/** Ezra counts as in view until he is this far (px) outside it, so the tag does not flicker at the edge. */
export const MARKER_PAD = 10;
/** The tag keeps this far (px) from the window's edges. */
export const MARKER_MARGIN = 12;
/** Clear space (px) kept around a panel the tag steps away from, and how far past it the tag steps. */
const GAP = 6, STEP = 8;

/** Hidden, or shown at (`x`, `y`) with this text and an arrow turned `angle` radians (0 points right, clockwise positive). */
export type MarkerPlace = { shown: false } | { shown: true; text: string; x: number; y: number; angle: number };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Where the tag that points at Ezra goes when he is outside this window. Everything is in the window's own pixels,
 * from its top left corner: `ezra` (where he stands), `others` (the other windows' rectangles), `avoid` (the panel,
 * the map and the like) and `size` (the tag's own size). The tag sits on the edge nearest to him, on the line from
 * the middle of the window to him, steps clear of anything in `avoid`, and `angle` is the direction its arrow points.
 */
export function placeMarker(o: {
  ezra: { x: number; y: number };
  view: { w: number; h: number };
  size: { w: number; h: number };
  others: Rect[];
  avoid: Array<{ left: number; top: number; right: number; bottom: number }>;
}): MarkerPlace {
  const { ezra, view, size } = o;
  const inside = ezra.x > -MARKER_PAD && ezra.x < view.w + MARKER_PAD && ezra.y > -MARKER_PAD && ezra.y < view.h + MARKER_PAD;
  if (inside) return { shown: false };

  const other = o.others.some((r) => ezra.x > r.x && ezra.x < r.x + r.w && ezra.y > r.y && ezra.y < r.y + r.h);
  const dx = ezra.x - view.w / 2, dy = ezra.y - view.h / 2;
  const hx = view.w / 2 - size.w / 2 - MARKER_MARGIN, hy = view.h / 2 - size.h / 2 - MARKER_MARGIN;
  // how far along the line to him the tag's centre gets before it touches a margin (guarded against a zero offset)
  const k = Math.min(hx / Math.max(1e-3, Math.abs(dx)), hy / Math.max(1e-3, Math.abs(dy)));
  const x = clamp(view.w / 2 + dx * k - size.w / 2, MARKER_MARGIN, view.w - size.w - MARKER_MARGIN);
  let y = clamp(view.h / 2 + dy * k - size.h / 2, MARKER_MARGIN, view.h - size.h - MARKER_MARGIN);
  for (const b of o.avoid) {
    if (x < b.right + GAP && x + size.w > b.left - GAP && y < b.bottom + GAP && y + size.h > b.top - GAP) {
      const below = b.bottom + STEP, above = b.top - size.h - STEP;
      if (below + size.h <= view.h - MARKER_MARGIN && (above < MARKER_MARGIN || Math.abs(below - y) <= Math.abs(above - y))) y = below;
      else if (above >= MARKER_MARGIN) y = above;
    }
  }
  return { shown: true, text: other ? COPY.markerOther : COPY.marker, x, y, angle: Math.atan2(dy, dx) };
}
