import type { Vec3 } from "@/world/engine/types";
import type { TiltKind } from "@/world/state/tilt";
import { createSensor, readMotion, readOrientation, resumeSensor, type Sensor } from "./sensor";

/**
 * How the phone's sensors are started and given up on (feature #21). Times are milliseconds: a phone that sends nothing
 * for `noDataMs` has no usable sensor; an iPhone that sends nothing for `chipDelayMs` needs the chip. A no is kept in
 * `localStorage[storeKey] = off`, so the chip does not come back.
 */
export const PHONE = { noDataMs: 2000, chipDelayMs: 1000, storeKey: "voxel.tilt", off: "off" } as const;

/** The chip's words: what it does, and what its × does. */
export const CHIP_COPY = { text: "Tilt your phone — tap to turn on", close: "Don't show this again" } as const;

/**
 * `waiting`: listening for a first reading. `ask`: the browser wants a tap first, so the chip shows. `on`: readings
 * arrive. `off`: no sensor, a no, or nothing came; nothing listens and nothing shows.
 */
export type PhoneState = "waiting" | "ask" | "on" | "off";

/** What the phone needs from the browser, so the tests can stand in for it. */
export interface PhoneEnv {
  /** Where the sensor events arrive (`window`). */
  target: Pick<Window, "addEventListener" | "removeEventListener">;
  /** For `hidden` and `visibilitychange`. */
  doc: Pick<Document, "hidden" | "addEventListener" | "removeEventListener">;
  /** Milliseconds: `performance.now()` in the browser. */
  now(): number;
  /** The screen's rotation in degrees: `screen.orientation.angle`, or the old `window.orientation`, or 0. */
  angle(): number;
  /** `localStorage`, or null where the browser blocks it. */
  storage: Pick<Storage, "getItem" | "setItem"> | null;
  /** Both `requestPermission()`s, where they exist: true when every answer is "granted". Call it only from a tap. */
  ask(): Promise<boolean>;
  /**
   * Asking shows Apple's popup, so the chip is needed: an iPhone, iPad or iPod (`applePrompts`). Chrome has
   * `requestPermission` too, but its sensors send without a tap and it shows no popup, so there an `ask` phone listens
   * as Android does.
   */
  prompts: boolean;
}

/** One phone's sensors: listening, asking, a hidden tab, and what the chip shows. */
export interface Phone {
  readonly sensor: Sensor;
  state: PhoneState;
  /** The sensor listeners are attached. */
  listening: boolean;
  /** Start listening (or stay off after a remembered no). Once. */
  start(): void;
  /** The chip's tap: Apple's popup. A yes listens again for a first reading; a no, or an error, is remembered. */
  allow(): Promise<void>;
  /** The chip's ×: off, and remembered. */
  dismiss(): void;
  /** Let go of every listener and timer, for good. Its state turns `off`, which hides a chip still showing it. */
  dispose(): void;
  /** Calls `fn` on every change of `state`; returns the unsubscribe. */
  subscribe(fn: () => void): () => void;
}

type MotionValues = DeviceMotionEventAcceleration | null | undefined;
type PermissionCtor = { requestPermission?: () => Promise<string> } | undefined;

/**
 * Whether this browser shows Apple's sensor popup: an iPhone, iPad or iPod in any browser (every one there is Safari
 * underneath), or an iPad that calls itself a Mac, which a real Mac's zero or one touch points give away.
 */
export function applePrompts(userAgent: string, maxTouchPoints: number): boolean {
  return /iP(hone|ad|od)/.test(userAgent) || (userAgent.includes("Macintosh") && maxTouchPoints > 1);
}

/** The browser's own env. `localStorage` itself can throw on access, so it is read once, carefully. */
export function browserPhoneEnv(): PhoneEnv {
  let storage: PhoneEnv["storage"] = null;
  try {
    storage = window.localStorage;
  } catch {
    // blocked: the chip simply shows again next visit
  }
  const w = window as unknown as { orientation?: number; DeviceOrientationEvent?: PermissionCtor; DeviceMotionEvent?: PermissionCtor };
  return {
    target: window,
    doc: document,
    now: () => performance.now(),
    angle: () => screen.orientation?.angle ?? w.orientation ?? 0,
    storage,
    ask: () => {
      const asks: Promise<string>[] = [];
      for (const C of [w.DeviceOrientationEvent, w.DeviceMotionEvent]) if (typeof C?.requestPermission === "function") asks.push(C.requestPermission());
      return Promise.all(asks).then((answers) => answers.every((a) => a === "granted"));
    },
    prompts: applePrompts(navigator.userAgent, navigator.maxTouchPoints),
  };
}

/** A real number: some phones send nulls, which are not data. */
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
/** All three values are numbers. */
const whole = (v: MotionValues): v is DeviceMotionEventAcceleration & Vec3 => !!v && num(v.x) && num(v.y) && num(v.z);

/**
 * A phone's sensors over a page's life. `listen` (Android) waits `noDataMs` for a first reading; `ask` (iPhone) waits
 * `chipDelayMs`, in case Safari remembers a grant, then shows the chip and asks only when it is tapped. An `ask` phone
 * whose browser shows no popup (`env.prompts` false: Chrome, which has `requestPermission` too) waits as `listen` does,
 * so it never shows the chip and never asks. A hidden tab stops listening and starts afresh when it is visible again,
 * and its hidden time does not count toward a wait.
 */
export function createPhone(kind: TiltKind, env: PhoneEnv = browserPhoneEnv()): Phone {
  const sensor = createSensor();
  const subs = new Set<() => void>();
  // reused for every motion event: a phone sends about 60 a second
  const accG: Vec3 = { x: 0, y: 0, z: 0 };
  const acc: Vec3 = { x: 0, y: 0, z: 0 };
  let timer: ReturnType<typeof setTimeout> | undefined;
  // what the current wait leads to, and how long it is, so a tab coming back can start it again; only a browser with
  // Apple's popup ever reaches the chip
  const chip = kind === "ask" && env.prompts;
  let waitMs: number = chip ? PHONE.chipDelayMs : PHONE.noDataMs;
  let waitThen: PhoneState = chip ? "ask" : "off";
  let started = false;
  let disposed = false;
  let asking: Promise<void> | null = null;

  const set = (s: PhoneState) => {
    if (phone.state === s) return;
    phone.state = s;
    for (const fn of [...subs]) fn();
  };
  const clearTimer = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  const arm = () => {
    clearTimer();
    timer = setTimeout(() => {
      timer = undefined;
      if (phone.state !== "waiting") return;
      if (waitThen === "off") stop(false);
      else set(waitThen);
    }, waitMs);
  };
  const got = () => {
    if (phone.state !== "waiting" && phone.state !== "ask") return;
    clearTimer();
    set("on");
  };

  const onOrientation = (e: DeviceOrientationEvent) => {
    const { beta, gamma } = e;
    if (!num(beta) || !num(gamma)) return;
    readOrientation(sensor, beta, gamma, env.now(), env.angle());
    got();
  };
  const onMotion = (e: DeviceMotionEvent) => {
    const g = e.accelerationIncludingGravity, a = e.acceleration;
    if (!whole(g)) return;
    accG.x = g.x;
    accG.y = g.y;
    accG.z = g.z;
    let lin: Vec3 | null = null;
    if (whole(a)) {
      acc.x = a.x;
      acc.y = a.y;
      acc.z = a.z;
      lin = acc;
    }
    readMotion(sensor, accG, lin, env.now(), env.angle());
    got();
  };
  const attach = () => {
    if (phone.listening || disposed) return;
    env.target.addEventListener("deviceorientation", onOrientation);
    env.target.addEventListener("devicemotion", onMotion);
    phone.listening = true;
  };
  const detach = () => {
    if (!phone.listening) return;
    env.target.removeEventListener("deviceorientation", onOrientation);
    env.target.removeEventListener("devicemotion", onMotion);
    phone.listening = false;
  };
  const onVisibility = () => {
    if (env.doc.hidden) {
      clearTimer();
      detach();
      return;
    }
    if (phone.state === "off") return;
    // the phone may have been put down or turned meanwhile: the first reading back is the new rest
    resumeSensor(sensor);
    attach();
    if (phone.state === "waiting") arm();
  };
  const stop = (remember: boolean) => {
    clearTimer();
    detach();
    env.doc.removeEventListener("visibilitychange", onVisibility);
    if (remember) {
      try {
        env.storage?.setItem(PHONE.storeKey, PHONE.off);
      } catch {
        // blocked: the chip shows again next visit, which is all a no can cost
      }
    }
    set("off");
  };
  const remembered = () => {
    try {
      return env.storage?.getItem(PHONE.storeKey) === PHONE.off;
    } catch {
      return false;
    }
  };

  const phone: Phone = {
    sensor,
    state: "waiting",
    listening: false,
    start() {
      if (started || disposed) return;
      started = true;
      if (remembered()) return set("off");
      env.doc.addEventListener("visibilitychange", onVisibility);
      if (env.doc.hidden) return; // the tab coming back starts it
      attach();
      arm();
    },
    allow() {
      if (asking) return asking;
      if (phone.state !== "ask") return Promise.resolve();
      asking = (async () => {
        let yes = false;
        try {
          yes = await env.ask(); // called before the first await: still inside the tap, as Apple requires
        } catch {
          yes = false;
        }
        asking = null;
        if (!yes) return stop(true);
        // gone, or readings came in while the popup was up (it kept listening): it is on already, with no wait to start
        if (disposed || phone.state !== "ask") return;
        waitMs = PHONE.noDataMs;
        waitThen = "off";
        set("waiting");
        if (env.doc.hidden) return;
        attach();
        arm();
      })();
      return asking;
    },
    dismiss() {
      stop(true);
    },
    dispose() {
      disposed = true;
      stop(false);
    },
    subscribe(fn) {
      subs.add(fn);
      return () => void subs.delete(fn);
    },
  };
  return phone;
}

/** The chip shows while the phone is asking and nothing else is open: a closeup, the map, the bot or the Workshop panel. */
export function chipShown(state: PhoneState, ui: { closeupId: string | null; mapOpen: boolean; botOpen: boolean; workshopOpen: boolean }): boolean {
  return state === "ask" && !ui.closeupId && !ui.mapOpen && !ui.botOpen && !ui.workshopOpen;
}
