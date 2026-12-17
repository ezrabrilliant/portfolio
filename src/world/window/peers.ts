import type { Rect } from "./measure";

/** The name both transports share: the BroadcastChannel's name, and the `localStorage` key. */
export const CHANNEL = "ezra-window-view";
/** A window silent for longer than this (ms) is taken to be gone. */
export const PEER_TIMEOUT_MS = 2600;
/** An unchanged rectangle is sent again at least this often (ms), so a late window learns of the others. */
export const HEARTBEAT_MS = 1000;
/** A changing rectangle is sent at most this often (ms). */
export const MIN_GAP_MS = 40;

/** What windows tell each other. `rect` is the sender's content rectangle in absolute screen px; `mon` names its monitor. */
export type PeerMessage = { kind: "rect"; id: string; mon: string; rect: Rect } | { kind: "bye"; id: string };
/** The other windows, by id, and when each was last heard from (ms). */
export type PeerTable = Map<string, { mon: string; rect: Rect; seen: number }>;

/** Take a message into the table. True when it came from a window not seen before: answer it at once, so it learns of us. */
export function receive(table: PeerTable, msg: PeerMessage, now: number, self: string): boolean {
  if (msg.id === self) return false;
  if (msg.kind === "bye") {
    table.delete(msg.id);
    return false;
  }
  const isNew = !table.has(msg.id);
  table.set(msg.id, { mon: msg.mon, rect: msg.rect, seen: now });
  return isNew;
}

/** Drop every window silent for more than `PEER_TIMEOUT_MS`. True when one was dropped. */
export function prune(table: PeerTable, now: number): boolean {
  let dropped = false;
  for (const [id, peer] of table) {
    if (now - peer.seen > PEER_TIMEOUT_MS) {
      table.delete(id);
      dropped = true;
    }
  }
  return dropped;
}

const samePixels = (a: Rect, b: Rect) =>
  Math.round(a.x) === Math.round(b.x) && Math.round(a.y) === Math.round(b.y) && Math.round(a.w) === Math.round(b.w) && Math.round(a.h) === Math.round(b.h);

/** Whether to send this rectangle now: a change at most every `MIN_GAP_MS`, an unchanged one every `HEARTBEAT_MS`. */
export function outgoing(last: { rect: Rect; at: number } | null, rect: Rect, now: number): boolean {
  if (!last) return true;
  return now - last.at >= (samePixels(last.rect, rect) ? HEARTBEAT_MS : MIN_GAP_MS);
}

/** The transports a channel can use. Any of them may be missing (old Safari has no BroadcastChannel; private modes block storage). */
export interface ChannelEnv {
  BroadcastChannel?: typeof BroadcastChannel;
  storage?: Pick<Storage, "setItem">;
  /** Subscribe to `storage` events from other windows; returns the unsubscribe. */
  listen?: (fn: (e: { key: string | null; newValue: string | null }) => void) => () => void;
}
/** One window's end of the line. Neither call ever throws. */
export interface PeerChannel { post(m: PeerMessage): void; close(): void }

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function toRect(v: unknown): Rect | null {
  if (typeof v !== "object" || v === null) return null;
  const { x, y, w, h } = v as Record<string, unknown>;
  return finite(x) && finite(y) && finite(w) && finite(h) ? { x, y, w, h } : null;
}

/** A well-formed peer message, rebuilt from the fields we know, or null. Anything on the same origin can write to the channel. */
function toMessage(v: unknown): PeerMessage | null {
  if (typeof v !== "object" || v === null) return null;
  const m = v as Record<string, unknown>;
  if (typeof m.id !== "string") return null;
  if (m.kind === "bye") return { kind: "bye", id: m.id };
  if (m.kind !== "rect" || typeof m.mon !== "string") return null;
  const rect = toRect(m.rect);
  return rect ? { kind: "rect", id: m.id, mon: m.mon, rect } : null;
}

const parseJson = (s: string): unknown => {
  try { return JSON.parse(s); } catch { return null; }
};

/** The browser's own transports. Reading `localStorage` can itself throw when storage is blocked. */
function browserEnv(): ChannelEnv {
  let storage: ChannelEnv["storage"];
  try { storage = localStorage; } catch { storage = undefined; }
  return {
    BroadcastChannel: typeof BroadcastChannel === "undefined" ? undefined : BroadcastChannel,
    storage,
    listen: typeof addEventListener === "function"
      ? (fn) => {
        const on = (e: StorageEvent) => fn({ key: e.key, newValue: e.newValue });
        addEventListener("storage", on);
        return () => removeEventListener("storage", on);
      }
      : undefined,
  };
}

/**
 * Open the line the windows talk over: a BroadcastChannel, or, where there is none, `storage` events (a write fires an
 * event in every other window, never in the writer). With neither, or with storage blocked, the channel does nothing
 * and nothing throws: the view carries on and the count stays at one window.
 */
export function openChannel(onMessage: (m: PeerMessage) => void, env: ChannelEnv = browserEnv()): PeerChannel {
  let closed = false;
  const deliver = (raw: unknown) => {
    const m = toMessage(raw);
    if (m) onMessage(m);
  };

  let bc: BroadcastChannel | null = null;
  if (env.BroadcastChannel) {
    try {
      bc = new env.BroadcastChannel(CHANNEL);
      bc.onmessage = (e) => deliver(e.data);
    } catch { bc = null; }
  }
  if (bc) {
    const line = bc;
    return {
      post(m) {
        if (closed) return;
        try { line.postMessage(m); } catch { /* the line is closed under us: nobody to tell */ }
      },
      close() {
        closed = true;
        try { line.close(); } catch { /* already closed */ }
      },
    };
  }

  const unlisten = env.listen?.((e) => {
    if (e.key === CHANNEL && e.newValue !== null) deliver(parseJson(e.newValue));
  });
  // storage fires only when the value changes, so each write carries a nonce: two identical messages still arrive
  const salt = Math.random().toString(36).slice(2, 8);
  let count = 0;
  return {
    post(m) {
      if (closed || !env.storage) return;
      try { env.storage.setItem(CHANNEL, JSON.stringify({ ...m, nonce: `${salt}${count++}` })); } catch { /* blocked or full */ }
    },
    close() {
      closed = true;
      unlisten?.();
    },
  };
}
