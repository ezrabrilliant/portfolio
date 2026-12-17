import type { Monitor, Rect } from "./measure";

/**
 * What the Window view scene sees, for the panel, the screen map and the marker: WindowScene writes it every frame and
 * the UI reads it in its own animation frame, so nothing re-renders per frame. All in px on the monitor.
 */
export interface WindowFeed {
  /** The scene has run a frame: everything below is real. */
  live: boolean;
  mon: Monitor;
  /** Where the window really is on the monitor (its content area). */
  target: Rect;
  /** Where the picture shows it: `target`, eased. */
  shown: Rect;
  posKnown: boolean;
  zoomOff: boolean;
  fills: boolean;
  /** Ezra's head. */
  ezra: { x: number; y: number };
  /** Each island's middle and reach (1.25 × its radius), refreshed when the monitor changes. */
  islands: Array<{ id: string; x: number; y: number; r: number }>;
}

const rect = (): Rect => ({ x: 0, y: 0, w: 0, h: 0 });

/** The one feed. */
export const windowFeed: WindowFeed = {
  live: false, mon: { key: "", ...rect() }, target: rect(), shown: rect(), posKnown: false, zoomOff: false, fills: false,
  ezra: { x: 0, y: 0 }, islands: [],
};

/** Back to nothing live, as Window view closes: the next opening starts from a clean feed. */
export function resetFeed(): void {
  Object.assign(windowFeed, {
    live: false, mon: { key: "", ...rect() }, target: rect(), shown: rect(), posKnown: false, zoomOff: false, fills: false,
    ezra: { x: 0, y: 0 }, islands: [],
  });
}
