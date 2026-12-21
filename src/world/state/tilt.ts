import type { Vec3 } from "@/world/engine/types";
import type { Ball } from "@/world/scene/ball/ball";
import { useWorld } from "./store";

/**
 * What the phone's tilt and shake do to the world, per frame (feature #21). `tilt/motion.ts` writes it and the scene
 * reads it, so this module is small and sits in the WorldCanvas chunk: the sensor code that fills it is loaded only on
 * a touch device with a motion sensor.
 */
export interface TiltSignal {
  /** World slope: the unit downhill direction in xz times sin(angle). 0 when nothing is sensed. */
  x: number;
  z: number;
  /** Radians, world xz: rooted things lean toward it and hanging things swing toward it. */
  leanX: number;
  leanZ: number;
  /** 0 to 1, smoothstepped: how far loose things have floated up. */
  lift: number;
  /** Loose things should be up (`lift` follows). */
  lifting: boolean;
  /** Quakes since load. An object remembers the count it last reacted to. */
  quakes: number;
  /** Balls registered for the float, each with the spot it comes back to. */
  balls: Array<{ ball: Ball; home: Vec3 }>;
}

/** The one shared signal. A still world leaves it all zero, so a desktop never pays for it. */
export const tilt: TiltSignal = { x: 0, z: 0, leanX: 0, leanZ: 0, lift: 0, lifting: false, quakes: 0, balls: [] };

/** `listen`: start listening at once. `ask`: the browser wants a tap first (iPhone, iPad). */
export type TiltKind = "listen" | "ask";

/** What `canTilt` needs to know. `motion` and `orientation` are the two event constructors, when the browser has them. */
export interface TiltEnv {
  coarse: boolean;
  secure: boolean;
  reduced: boolean;
  motion?: { requestPermission?: unknown };
  orientation?: { requestPermission?: unknown };
}

function browserEnv(): TiltEnv | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { DeviceMotionEvent?: TiltEnv["motion"]; DeviceOrientationEvent?: TiltEnv["orientation"] };
  // every browser that runs the world has the rest (the bytes count: this sits in the world's chunk); matchMedia is
  // checked because this runs outside the world's error boundary, where a throw would take the whole world down
  return {
    coarse: typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches,
    secure: isSecureContext,
    reduced: useWorld.getState().reducedMotion,
    motion: w.DeviceMotionEvent,
    orientation: w.DeviceOrientationEvent,
  };
}

/**
 * Whether this device gets tilt, and how to start it. It needs a touch screen, a secure page, no reduced-motion
 * preference and a motion or orientation sensor. Apple's browsers expose `requestPermission` and want a tap first.
 * `env` defaults to the browser's own; outside a browser the answer is null.
 */
export function canTilt(env: TiltEnv | null = browserEnv()): TiltKind | null {
  if (!env || !env.coarse || !env.secure || env.reduced) return null;
  if (!env.motion && !env.orientation) return null;
  const asks = typeof env.motion?.requestPermission === "function" || typeof env.orientation?.requestPermission === "function";
  return asks ? "ask" : "listen";
}

/** Ezra's lean: 0.6 of the slope's lean, capped at about 17 degrees so he leans clearly but never looks like he is falling. */
export const EZRA_LEAN = { gain: 0.6, max: 0.3 } as const;

/**
 * Ezra's body lean for the world lean (`lx`, `lz`) when he faces `heading` (his facing is (sin h, cos h)). Writes into
 * `out` and returns it: `x` is added to the body group's `rotation.x` (forward) and `z` is its `rotation.z` (sideways,
 * the top going toward +x when he faces +z). Purely visual: his movement is untouched.
 */
export function ezraLean(lx: number, lz: number, heading: number, out: { x: number; z: number }): { x: number; z: number } {
  const s = Math.sin(heading), c = Math.cos(heading);
  const fwd = lx * s + lz * c, side = lx * c - lz * s;
  let x = EZRA_LEAN.gain * fwd, z = -EZRA_LEAN.gain * side;
  const len = Math.hypot(x, z);
  if (len > EZRA_LEAN.max) { x *= EZRA_LEAN.max / len; z *= EZRA_LEAN.max / len; }
  out.x = x;
  out.z = z;
  return out;
}
