import type { Rect } from "./measure";

/** The "Your screen" map's size in the panel, in CSS px. */
export const MAP_W = 220, MAP_H = 124;

/** How many map px a monitor px is: the whole monitor fits the box (the map by default). 0 for a monitor of no size. */
export function mapScale(mon: { w: number; h: number }, box: { w: number; h: number } = { w: MAP_W, h: MAP_H }): number {
  if (!(mon.w > 0 && mon.h > 0)) return 0;
  return Math.min(box.w / mon.w, box.h / mon.h);
}

/** A rectangle on the monitor, scaled onto the map. */
export function toMap(k: number, r: Rect): Rect {
  return { x: r.x * k, y: r.y * k, w: r.w * k, h: r.h * k };
}

/** What the map draws each frame, all in px on the monitor (from its corner): the panel's frame loop hands it over. */
export interface MapFrame {
  mon: { w: number; h: number };
  islands: ReadonlyArray<{ x: number; y: number; r: number }>;
  /** This window. */
  self: Rect;
  /** The other windows on the same monitor. */
  peers: Rect[];
  ezra: { x: number; y: number };
}

/** The map's handle: the panel's frame loop draws through it, so nothing re-renders per frame. */
export interface MapHandle { draw(f: MapFrame): void }
