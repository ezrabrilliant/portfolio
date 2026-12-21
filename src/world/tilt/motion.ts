import type { Vec3 } from "@/world/engine/types";
import type { TiltSignal } from "@/world/state/tilt";
import { SENSOR, type Sensor } from "./sensor";

/** The per-frame feel of tilt (feature #21). Times are seconds, `leanK` and `leanC` the lean spring's stiffness and damping. */
export const MOTION = {
  /** Tilt smooths toward the sensor at this rate (per second), so it does not depend on how often the phone reports. */
  smooth: 8,
  /** Tilt is scaled by this while a panel, closeup or map is open. */
  calm: 0.35,
  /** The lean settles at this share of the slope, in radians per unit of slope. */
  leanGain: 1.4,
  leanK: 60,
  leanC: 4.5,
  /** The lean spring runs in sub-steps of this length. */
  step: 1 / 120,
  /** A frame counts as no more than this, so a backgrounded tab's long frame cannot throw the world. */
  maxDt: 0.1,
  /** A quake kicks the lean with this speed (rad/s) in a random direction. */
  quakeKick: 9,
  /** Loose things float up over `rise` seconds and come back over `fall`. */
  rise: 1.5,
  fall: 3,
  /** They come back after at most this long upside down. */
  liftMax: 12,
  /** The camera's tremble: its size in blocks, how long it lasts and how fast it dies away. */
  tremble: 0.6,
  trembleTime: 1.3,
  trembleDecay: 2.2,
} as const;

/** The camera's right (`rx`, `rz`) and forward (`fx`, `fz`) on the ground plane, unit length. */
export interface ViewAxes { rx: number; rz: number; fx: number; fz: number }

/** What `stepTilt` carries between frames: smoothed tilt, the lean spring's velocity, the float ramp, time upside down. */
export interface TiltState { sx: number; sy: number; vx: number; vz: number; ramp: number; flipFor: number }

/** A calm state: nothing tilted, nothing floating. */
export function createTiltState(): TiltState {
  return { sx: 0, sy: 0, vx: 0, vz: 0, ramp: 0, flipFor: 0 };
}

/**
 * The ground-plane axes for a camera looking along `forward`, written into `out`. Looking straight down has no
 * "forward", so `out` keeps its last axes then.
 */
export function viewAxes(forward: Vec3, out: ViewAxes): ViewAxes {
  const len = Math.hypot(forward.x, forward.z);
  if (len < 1e-3) return out;
  out.fx = forward.x / len;
  out.fz = forward.z / len;
  out.rx = 0 - out.fz; // "0 -" keeps a zero positive
  out.rz = out.fx;
  return out;
}

const MAX_RAD = (SENSOR.maxDeg * Math.PI) / 180;
/** Closer than this to a whole number a float counts as arrived, so it ends exactly on 0 or 1 (a sum of frames never does). */
const EPS = 1e-9;

/**
 * One frame of tilt: smooths the sensor's tilt, turns it into a world slope along the camera's axes, starts a quake
 * if one was asked for, runs the lean spring, and moves the float. Writes into `out`; allocates nothing. `calm`
 * (a closeup, panel or map is open) scales tilt down and drops quakes and floats, so a shake is dropped, not queued.
 * `input.shook` is cleared here. Returns true on the frame a quake starts.
 */
export function stepTilt(
  st: TiltState,
  out: TiltSignal,
  input: Pick<Sensor, "tx" | "ty" | "flip" | "shook">,
  axes: ViewAxes,
  calm: boolean,
  dt: number,
  rng: () => number,
): boolean {
  dt = Math.min(Math.max(dt, 0), MOTION.maxDt);

  // tilt follows the sensor, and slides to nothing while upside down
  const scale = input.flip ? 0 : calm ? MOTION.calm : 1;
  const k = 1 - Math.exp(-MOTION.smooth * dt);
  st.sx += (input.tx * scale - st.sx) * k;
  st.sy += (input.ty * scale - st.sy) * k;

  // the slope: downhill is the camera's right for +tx and its forward for +ty
  const len = Math.hypot(st.sx, st.sy);
  if (len < 1e-4) {
    out.x = 0;
    out.z = 0;
  } else {
    const m = Math.sin(Math.min(1, len) * MAX_RAD) / len;
    out.x = (st.sx * axes.rx + st.sy * axes.fx) * m;
    out.z = (st.sx * axes.rz + st.sy * axes.fz) * m;
  }

  // a quake, only when nothing is open and the phone is upright; either way the request is used up
  let quake = false;
  if (input.shook) {
    input.shook = false;
    if (!calm && !input.flip) {
      quake = true;
      out.quakes++;
      const a = rng() * Math.PI * 2;
      st.vx += Math.cos(a) * MOTION.quakeKick;
      st.vz += Math.sin(a) * MOTION.quakeKick;
    }
  }

  // the lean: a spring toward the slope's lean, which fades as things float
  const goalX = MOTION.leanGain * out.x * (1 - out.lift), goalZ = MOTION.leanGain * out.z * (1 - out.lift);
  const n = Math.max(1, Math.ceil(dt / MOTION.step - 1e-6)), h = dt / n;
  for (let i = 0; i < n; i++) {
    st.vx += ((goalX - out.leanX) * MOTION.leanK - st.vx * MOTION.leanC) * h;
    st.vz += ((goalZ - out.leanZ) * MOTION.leanK - st.vz * MOTION.leanC) * h;
    out.leanX += st.vx * h;
    out.leanZ += st.vz * h;
  }

  // the float: time upside down counts toward the limit (and resets when upright), then a linear ramp, smoothstepped
  if (input.flip) st.flipFor += dt; else st.flipFor = 0;
  out.lifting = input.flip && !calm && st.flipFor < MOTION.liftMax - EPS;
  st.ramp += out.lifting ? dt / MOTION.rise : -dt / MOTION.fall;
  if (st.ramp > 1 - EPS) st.ramp = 1;
  else if (st.ramp < EPS) st.ramp = 0;
  out.lift = st.ramp * st.ramp * (3 - 2 * st.ramp);
  return quake;
}

/**
 * The camera's offset (blocks) `since` seconds into a quake: a short, quickly dying shudder, zero before and after.
 * Writes into `out` and returns it.
 */
export function tremble(since: number, out: Vec3): Vec3 {
  if (since < 0 || since >= MOTION.trembleTime) {
    out.x = 0;
    out.y = 0;
    out.z = 0;
    return out;
  }
  const e = MOTION.tremble * Math.exp(-MOTION.trembleDecay * since);
  out.x = e * Math.sin(61 * since);
  out.y = e * 0.7 * Math.sin(47 * since + 1);
  out.z = e * Math.sin(53 * since + 2);
  return out;
}

/**
 * The diorama: the camera swings round the spot it looks at as the phone tilts, so the whole world visibly tips with
 * the phone. Radians per unit of smoothed tilt; Play swings by `play` of that, so walking stays steady.
 */
export const VIEW = { yaw: 0.35, pitch: 0.2, roll: 0.18, play: 0.5 } as const;

/** How far the camera swings this frame: round the world's up (`yaw`), its own right (`pitch`) and its view (`roll`). */
export interface ViewSwing { yaw: number; pitch: number; roll: number }

/**
 * The camera's swing for the smoothed tilt in `st`, scaled by `scale` (1 on the tour, `VIEW.play` in Play, 0 while
 * something is open) and fading as things float. Tipping the phone's right edge down dips the world's right side.
 * Writes into `out` and returns it.
 */
export function viewSwing(st: Pick<TiltState, "sx" | "sy">, lift: number, scale: number, out: ViewSwing): ViewSwing {
  const k = scale * (1 - lift);
  out.yaw = st.sx * VIEW.yaw * k;
  out.pitch = -st.sy * VIEW.pitch * k;
  out.roll = st.sx * VIEW.roll * k;
  return out;
}

/** Zeroes the slope, lean and float but keeps the quake count (objects remember it) and the registered balls. */
export function resetSignal(out: TiltSignal): void {
  out.x = 0;
  out.z = 0;
  out.leanX = 0;
  out.leanZ = 0;
  out.lift = 0;
  out.lifting = false;
}
