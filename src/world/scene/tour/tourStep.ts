import { runtime } from "@/world/state/runtime";
import { chapterAt, scrollToProgress } from "./tourMath";
import { scrollToIsland } from "./scrollToIsland";

/** The stop `dir` steps from `from` among `n`, held at the ends (the tour does not wrap round). */
export function stepStopIndex(from: number, dir: 1 | -1, n: number): number {
  return Math.min(n - 1, Math.max(0, from + dir));
}

/** A step pressed again while the last one still glides counts from where that one is going (ms it is trusted). */
const PENDING_MS = 900;
let pending: { index: number; at: number } | null = null;

/**
 * Tour: glide to the next (+1) or previous (−1) island (spec: voxel controls §5): a phone's sideways swipe, ← / → and the
 * HUD's arrows. Counts from the island the page is scrolled to, or the one a step just before is still gliding to.
 */
export function stepTour(dir: 1 | -1, now = performance.now()): void {
  const path = runtime.tourPath;
  if (!path) return;
  const from = pending && now - pending.at < PENDING_MS ? pending.index : chapterAt(path, scrollToProgress(window.scrollY));
  const index = stepStopIndex(from, dir, path.stops.length);
  pending = { index, at: now };
  scrollToIsland(path.stops[index].id);
}

/** A sideways swipe: far enough, and mostly sideways (a page scroll is mostly vertical). Returns its direction, or 0. */
export function swipeDir(dx: number, dy: number): 1 | -1 | 0 {
  if (Math.abs(dx) < 50 || Math.abs(dx) < 1.5 * Math.abs(dy)) return 0;
  // a swipe to the left brings the next island in, as a carousel does
  return dx < 0 ? 1 : -1;
}

/**
 * Any swipe steps the tour (the page no longer scrolls, 21 Dec 2026): sideways as a carousel (swipeDir), and up or down
 * the way a feed pages, an upward flick bringing the next island. Returns its direction, or 0 for a tap or a short drag.
 */
export function swipeStep(dx: number, dy: number): 1 | -1 | 0 {
  const side = swipeDir(dx, dy);
  if (side) return side;
  if (Math.abs(dy) < 50 || Math.abs(dy) < 1.5 * Math.abs(dx)) return 0;
  return dy < 0 ? 1 : -1;
}

/** Wheel travel (px) that counts as one step, and how long (ms) a step holds off the next: a trackpad's glide is one step. */
export const WHEEL_STEP = { travel: 40, hold: 750 } as const;

/**
 * One wheel gesture, one island: adds up the wheel's travel and returns a step once it passes WHEEL_STEP.travel, then
 * ignores the wheel that way for WHEEL_STEP.hold (a trackpad keeps sending small deltas as it glides to rest). A turn
 * the other way is never that glide: it is a new gesture and counts at once (21 Dec 2026: a quick up-then-down was
 * swallowed for 750 ms).
 */
export function createWheelStepper() {
  let sum = 0;
  let last = -Infinity;
  let at = -Infinity;
  let held = 0;
  return (deltaY: number, now: number): 1 | -1 | 0 => {
    if (now - at < WHEEL_STEP.hold && Math.sign(deltaY) === held) return 0;
    // a pause, or a change of direction, starts the count again
    if (now - last > 250 || Math.sign(deltaY) !== Math.sign(sum)) sum = 0;
    last = now;
    sum += deltaY;
    if (Math.abs(sum) < WHEEL_STEP.travel) return 0;
    const dir = sum > 0 ? 1 : -1;
    sum = 0;
    at = now;
    held = dir;
    return dir;
  };
}
