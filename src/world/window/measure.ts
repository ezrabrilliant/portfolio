import type { WindowDebug } from "./debug";

/** A rectangle in px: its top left corner and its size. */
export interface Rect { x: number; y: number; w: number; h: number }
/** A monitor in screen pixels. `key` changes when the window moves to another monitor (or the monitor changes). */
export interface Monitor extends Rect { key: string }

/** The numbers the browser reports about a window and its screen, read in one go. */
export interface WindowSample {
  screenX: number; screenY: number;
  outerWidth: number; outerHeight: number;
  innerWidth: number; innerHeight: number;
  availLeft: number; availTop: number;
  screenWidth: number; screenHeight: number;
}

/** What a window shows: the monitor it is on, its content rectangle on that monitor, and what is known about both. */
export interface View {
  mon: Monitor;
  /** The content area, relative to the monitor's corner. */
  rect: Rect;
  /** False while the browser may be reporting a position it does not really know. */
  posKnown: boolean;
  /** The page zoom is probably not 100%, so side-by-side windows will not line up. */
  zoomOff: boolean;
  /** The window nearly fills the monitor, so there is nothing to drag it across. */
  fills: boolean;
}

/** How fast a window's rectangle eases towards where it really is, per second (the preview's 30). */
export const EASE_RATE = 30;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** `availLeft` and `availTop` are not standard: Safari lacks them, and a missing one means the primary monitor's corner. */
type ScreenWithOrigin = Screen & { availLeft?: number; availTop?: number };

/** Read the window and its screen. */
export function sampleWindow(w: Window): WindowSample {
  const screen: ScreenWithOrigin = w.screen;
  return {
    screenX: w.screenX, screenY: w.screenY,
    outerWidth: w.outerWidth, outerHeight: w.outerHeight,
    innerWidth: w.innerWidth, innerHeight: w.innerHeight,
    availLeft: screen.availLeft ?? 0, availTop: screen.availTop ?? 0,
    screenWidth: screen.width, screenHeight: screen.height,
  };
}

/** The monitor the window is on. */
export function monitorOf(s: WindowSample): Monitor {
  return { key: `${s.availLeft},${s.availTop},${s.screenWidth}x${s.screenHeight}`, x: s.availLeft, y: s.availTop, w: s.screenWidth, h: s.screenHeight };
}

/**
 * The window's content area, relative to the monitor's corner. The browser reports the outer frame, so the border
 * (the side frame, at most 10 px) and the bar (title and tabs, at most 140 px) are worked out from what is left over
 * between the outer and the inner size.
 */
export function contentRect(s: WindowSample, mon: Monitor): Rect {
  const border = clamp((s.outerWidth - s.innerWidth) / 2, 0, 10);
  const bar = clamp(s.outerHeight - s.innerHeight - border, 0, 140);
  return { x: s.screenX + border - mon.x, y: s.screenY + bar - mon.y, w: s.innerWidth, h: s.innerHeight };
}

/** At any page zoom but 100% the outer frame and the inner size stop agreeing. A docked DevTools panel looks the same. */
export function zoomLooksOff(s: WindowSample): boolean {
  return Math.abs(s.outerWidth - s.innerWidth) > 24;
}

/** True when there is hardly any screen left to drag the window across. */
export function nearlyFills(r: Rect, mon: Rect): boolean {
  return r.w > 0.9 * mon.w && r.h > 0.8 * mon.h;
}

/**
 * Work out what this window shows. `watch` remembers, across calls, that a real position has been seen:
 * some browsers report `screenX` and `screenY` as 0 whatever the window does, and a window can also really start at
 * (0, 0), so (0, 0) counts as unknown until a non-zero position shows otherwise, and then as known for good (a window
 * that nearly fills the screen counts as known only while it does). While it is unknown the whole archipelago is fitted
 * inside the window.
 * The debug overrides replace the monitor and the rectangle for headless checks.
 */
export function readView(s: WindowSample, watch: { known: boolean }, debug: WindowDebug): View {
  const measured = monitorOf(s);
  // only a non-zero position is proof, so only it is remembered; a window that nearly fills the screen is at (0, 0)
  // whatever the browser can see, and counts as known only while it does
  if (s.screenX !== 0 || s.screenY !== 0) watch.known = true;
  const known = watch.known || nearlyFills(contentRect(s, measured), measured);

  let mon: Monitor = measured;
  let rect = contentRect(s, measured);
  if (!known) {
    mon = { key: `window ${s.innerWidth}x${s.innerHeight}`, x: 0, y: 0, w: s.innerWidth, h: s.innerHeight };
    rect = { x: 0, y: 0, w: s.innerWidth, h: s.innerHeight };
  }
  if (debug.screen) mon = { key: `debug ${debug.screen.w}x${debug.screen.h}`, x: 0, y: 0, w: debug.screen.w, h: debug.screen.h };
  if (debug.at) rect = { ...debug.at };

  return {
    mon, rect,
    posKnown: known || debug.at !== null,
    zoomOff: debug.at === null && debug.screen === null && zoomLooksOff(s),
    fills: nearlyFills(rect, mon),
  };
}

const approach = (from: number, to: number, k: number) => {
  const v = from + (to - from) * k;
  return Math.abs(to - v) < 0.05 ? to : v;
};

/**
 * Ease the shown rectangle towards the real one, in place. A very short ease smooths the jumps a window makes while
 * it is dragged. Only the corner eases: a resize is shown at once, as the canvas itself resizes at once. Reduced
 * motion: no ease.
 */
export function easeRect(cur: Rect, target: Rect, dt: number, reduced: boolean): Rect {
  const k = reduced ? 1 : 1 - Math.exp(-dt * EASE_RATE);
  cur.x = approach(cur.x, target.x, k);
  cur.y = approach(cur.y, target.y, k);
  cur.w = target.w;
  cur.h = target.h;
  return cur;
}
