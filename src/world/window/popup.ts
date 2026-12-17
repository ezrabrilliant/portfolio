import type { Rect } from "./measure";

/** Every window the "Open a second window" button opens is named this, plus an id: a reload keeps the name. */
export const POPUP_PREFIX = "ezra-window-";

/** Whether this window (or one with this name) was opened by the button: it starts folded, stays silent and closes on leaving. */
export function isWindowPopup(name: string = typeof window === "undefined" ? "" : window.name): boolean {
  return name.startsWith(POPUP_PREFIX);
}

/** A window's outer frame, in absolute screen px (what `screenX`/`screenY`/`outerWidth`/`outerHeight` report). */
export interface Place { left: number; top: number; width: number; height: number }

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));

/**
 * Where the second window goes: beside this one at the same size, on the right if it fits on the monitor, else on the
 * left, with its top kept on the monitor. When neither side has room, the right half of the monitor, and `squeezed` says
 * so (the panel then asks the visitor to line the two up).
 */
export function placeSecond(cur: Place, mon: Rect): Place & { squeezed: boolean } {
  const height = Math.min(cur.height, mon.h);
  const top = clamp(cur.top, mon.y, mon.y + mon.h - height);
  const right = cur.left + cur.width;
  if (right + cur.width <= mon.x + mon.w) return { left: right, top, width: cur.width, height, squeezed: false };
  const left = cur.left - cur.width;
  if (left >= mon.x) return { left, top, width: cur.width, height, squeezed: false };
  return { left: mon.x + mon.w / 2, top: mon.y, width: mon.w / 2, height, squeezed: true };
}

const whole = (p: Place) => [p.left, p.top, p.width, p.height].map(Math.round);

/**
 * The second window's address: this page with only `?window` and the place. Nothing else carries over (a tour stop or a
 * debug rectangle would be wrong there), and the place lets it move itself where a browser ignores `window.open`'s
 * position.
 */
export function popupUrl(href: string, p: Place): string {
  const u = new URL(href);
  return `${u.origin}${u.pathname}?window&place=${whole(p).join(",")}`;
}

/** A finite number, or NaN: `Number("")` is 0, which would let an empty field through. */
const num = (s: string): number => (s.trim() === "" ? NaN : Number(s));

/** The place a popup was asked to take (`?place=l,t,w,h`), or null when there is none or it is malformed. */
export function readPlace(search: string): Place | null {
  const raw = new URLSearchParams(search).get("place");
  if (raw === null) return null;
  const v = raw.split(",").map(num);
  if (v.length !== 4 || !v.every(Number.isFinite)) return null;
  const [left, top, width, height] = v;
  return width > 0 && height > 0 ? { left, top, width, height } : null;
}

/**
 * `window.open`'s features for a popup at `p`. Its `width` and `height` are the content size, so this window's own frame
 * (`dw`, `dh`: outer less inner) comes off the outer size; the popup's frame may differ, which its own resize then fixes.
 */
export function popupFeatures(p: Place, frame: { dw: number; dh: number }): string {
  const [left, top, width, height] = whole({ left: p.left, top: p.top, width: p.width - frame.dw, height: p.height - frame.dh });
  return `popup=yes,left=${left},top=${top},width=${width},height=${height}`;
}
