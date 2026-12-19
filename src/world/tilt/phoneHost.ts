import type { TiltKind } from "@/world/state/tilt";
import { browserPhoneEnv, createPhone } from "./phone";
import type { Phone, PhoneState } from "./phone";

/** What the host needs of a phone: its state, and a way to hear it change. */
type Hosted = Pick<Phone, "state" | "subscribe">;

/**
 * The one phone the scene and the chip share (feature #21), and who watches it. The scene makes it and drops it on
 * unmount, so a scene mounted again (React's strict mode does it at once) starts a fresh one. The watchers (the chip)
 * watch the host, not a phone: subscribed to one phone, the chip kept the old one after a swap, because React drops a
 * re-render that finds the same state, and the re-subscription with it.
 */
export interface PhoneHost<P extends Hosted = Phone> {
  /** The current phone, made with `make(kind)` when there is none. */
  ensure(kind: TiltKind, make: (kind: TiltKind) => P): P;
  /** Lets go of `phone` if it is the current one, and tells the watchers. */
  drop(phone: P): void;
  /** Calls `fn` on every change of the current phone's state, and when a phone is made or dropped; returns the unsubscribe. */
  watch(fn: () => void): () => void;
  /** The current phone's state, or `off` with none. */
  state(): PhoneState;
  /** The current phone, where the chip's taps go. */
  current(): P | null;
}

/** A host with no phone yet. The page has one, `phoneHost`; tests make their own. */
export function createPhoneHost<P extends Hosted = Phone>(): PhoneHost<P> {
  let shared: P | null = null;
  let unsubscribe = () => {};
  const watchers = new Set<() => void>();
  const tell = () => {
    for (const fn of [...watchers]) fn();
  };
  return {
    ensure(kind, make) {
      if (!shared) {
        shared = make(kind);
        unsubscribe = shared.subscribe(tell);
        tell();
      }
      return shared;
    },
    drop(phone) {
      if (shared !== phone) return;
      unsubscribe();
      unsubscribe = () => {};
      shared = null;
      tell();
    },
    watch(fn) {
      watchers.add(fn);
      return () => void watchers.delete(fn);
    },
    state: () => shared?.state ?? "off",
    current: () => shared,
  };
}

/** The page's phone host. */
export const phoneHost = createPhoneHost();

/** The page's phone, made for `kind` on first use with the browser's own env. */
export function getPhone(kind: TiltKind): Phone {
  return phoneHost.ensure(kind, (k) => createPhone(k, browserPhoneEnv()));
}
