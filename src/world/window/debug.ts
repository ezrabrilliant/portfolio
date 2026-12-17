import type { Rect } from "./measure";

/**
 * Overrides for headless checks, read from the query string: `?window&at=x,y,w,h&screen=WxH&t=S&bare`.
 * They let a screenshot render a given rectangle of a given monitor, at a given moment, without a real window to move.
 */
export interface WindowDebug {
  /** The window's content rectangle on the monitor, in screen pixels. */
  at: Rect | null;
  /** The monitor's size. */
  screen: { w: number; h: number } | null;
  /** The clock, in seconds, in place of the wall clock. */
  t: number | null;
  /** Hide the panel, so the world can be compared pixel for pixel. */
  bare: boolean;
}

/** A finite number, or NaN: `Number("")` is 0, which would let an empty field through as a real value. */
const num = (s: string): number => (s.trim() === "" ? NaN : Number(s));

function parseAt(raw: string | null): Rect | null {
  if (raw === null) return null;
  const parts = raw.split(",").map(num);
  if (parts.length !== 4 || !parts.every(Number.isFinite)) return null;
  const [x, y, w, h] = parts;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}

function parseScreen(raw: string | null): { w: number; h: number } | null {
  const m = raw === null ? null : /^(\d+)x(\d+)$/.exec(raw);
  if (!m) return null;
  const w = Number(m[1]), h = Number(m[2]);
  return w > 0 && h > 0 ? { w, h } : null;
}

/** Read the debug overrides from a query string (`location.search`). Anything malformed is ignored. */
export function readDebug(search: string): WindowDebug {
  const q = new URLSearchParams(search);
  const raw = q.get("t");
  const t = raw === null ? NaN : num(raw);
  return { at: parseAt(q.get("at")), screen: parseScreen(q.get("screen")), t: Number.isFinite(t) ? t : null, bare: q.has("bare") };
}
