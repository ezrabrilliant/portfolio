import type { Vec3 } from "@/world/engine/types";

/**
 * Every number the phone's sensors are read with (feature #21). Angles are degrees, times milliseconds except `restTau`
 * (seconds). The model is the one in docs/previews/21, except that the rest angle follows the phone slowly.
 */
export const SENSOR = {
  /** Past the dead zone, this many degrees is full tilt. */
  maxDeg: 26,
  /** A hand's tremor stays inside this. */
  deadDeg: 2.5,
  /** The rest angle follows the phone with this time constant (s): a posture change settles by itself. */
  restTau: 9,
  /** A gap this long between readings (a tab coming back) retakes the rest. */
  gapMs: 5000,
  /** After a flip ends, wait this long, then take the new rest. */
  recalMs: 500,
  /** Upside down starts when the screen's y of gravity passes this... */
  flipIn: 0.7,
  /** ...and ends when it drops below this. */
  flipOut: 0.3,
  /** Either has to hold this long. */
  flipHoldMs: 250,
  /** A shake peak: linear acceleration above this (m/s^2)... */
  shakeA: 12,
  /** ...at least this far apart... */
  peakGapMs: 60,
  /** ...and this many of them... */
  peaks: 3,
  /** ...within this window make a shake. */
  peakWindowMs: 900,
  /** No second shake sooner than this: the title's rebuild takes about 3 s. */
  cooldownMs: 3000,
  /** An orientation reading is fresh for this long, and so is a motion reading when the orientation would replace it. */
  oriFreshMs: 300,
  /** Motion feeds the tilt only when the orientation is older than this. */
  oriStaleMs: 500,
  /** The gravity low-pass takes this share of each new reading. */
  lowPass: 0.15,
  /** A reading weaker than this (m/s^2) is not gravity (free fall, a throw). */
  minG: 4,
  /** How far the sign vote may run either way. */
  voteMax: 10,
  /** From this vote down, the phone reports gravity pointing the Apple way. */
  voteFlip: -3,
} as const;

/** The reading state for one phone. `tx`, `ty`, `flip` and `shook` are what the rest of the world reads. */
export interface Sensor {
  /** Tilt, screen frame, each -1 to 1 and together at most 1: +x the right edge is down, +y the top edge is down. */
  tx: number;
  ty: number;
  /** The phone is upside down (the top of the screen points at the floor). */
  flip: boolean;
  /** A shake was recognised. The consumer clears it. */
  shook: boolean;
  /** Orientation and motion readings taken so far: the proof that this phone has a sensor. */
  events: number;
  /** The side tilt in degrees from level (not from the rest), +: the right edge down. 0 upside down. Day and night read it. */
  roll: number;
  // internals
  /** The rest angles (degrees) the tilt is measured from, and whether they have been taken. */
  restRoll: number;
  restPitch: number;
  hasRest: boolean;
  /** The screen rotation angle of the last reading (NaN before the first). */
  angle: number;
  /** When the last tilt reading was taken, and when a pending rest retake falls due (null: none pending). */
  downAt: number;
  recalAt: number | null;
  /** Unit gravity in the phone's frame, from the orientation and from the accelerometer. */
  down: Vec3;
  downAcc: Vec3;
  /** The screen-frame y of gravity (1: top of the screen at the floor), from whichever source is fresh. */
  downY: number;
  /** The low-passed accelerometer, and whether it holds a first reading. */
  lp: Vec3;
  lpSet: boolean;
  /** When the last orientation and motion readings came. */
  oriAt: number;
  motAt: number;
  /** Which way the accelerometer reports gravity: positive is Android's, `voteFlip` or below is Apple's. */
  vote: number;
  /** The last few shake peaks as a ring: `peakHead` is the oldest. */
  peakT: Float64Array;
  peakHead: number;
  lastPeak: number;
  lastShake: number;
  /** When an upside-down (or upright) candidate began, or null when not counting. */
  flipSince: number | null;
}

/** A fresh sensor: nothing read yet, so the first reading becomes the rest. */
export function createSensor(): Sensor {
  return {
    tx: 0, ty: 0, flip: false, shook: false, events: 0, roll: 0,
    restRoll: 0, restPitch: 0, hasRest: false, angle: NaN, downAt: -Infinity, recalAt: null,
    down: { x: 0, y: -1, z: 0 }, downAcc: { x: 0, y: -1, z: 0 }, downY: -1,
    lp: { x: 0, y: 0, z: 0 }, lpSet: false,
    oriAt: -Infinity, motAt: -Infinity, vote: 0,
    peakT: new Float64Array(SENSOR.peaks).fill(-Infinity), peakHead: 0, lastPeak: -Infinity, lastShake: -Infinity,
    flipSince: null,
  };
}

const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const scratch: Vec3 = { x: 0, y: 0, z: 0 };

/** The angle from b to a in degrees, -180 to 180, so a pitch crossing the seam does not jump. */
const angDeg = (a: number, b: number): number => Math.atan2(Math.sin((a - b) * D2R), Math.cos((a - b) * D2R)) * R2D;
/** Dead zone: nothing inside it, and the rest measured from its edge. Never returns -0. */
const dead = (v: number): number => (Math.abs(v) <= SENSOR.deadDeg ? 0 : Math.sign(v) * (Math.abs(v) - SENSOR.deadDeg));

/**
 * Turns gravity from the phone's frame into the screen's (x right, y up, z out) for a screen rotated `angleDeg`
 * (`screen.orientation.angle`), so "downhill" on the screen is downhill in the world in portrait and in landscape.
 * Writes into `out` (which may be `d` itself) and returns it.
 */
export function screenFrame(d: Vec3, angleDeg: number, out: Vec3): Vec3 {
  const a = angleDeg * D2R, c = Math.cos(a), s = Math.sin(a);
  const x = d.x * c - d.y * s, y = d.x * s + d.y * c, z = d.z;
  out.x = x;
  out.y = y;
  out.z = z;
  return out;
}

/**
 * One reading of gravity as a unit vector in the phone's frame, turned into `tx` and `ty`. The rest angle follows the
 * reading first (time constant `restTau`), then the tilt is the difference from it, minus the dead zone, over full
 * tilt, capped at length 1. It is 0 while upside down and while waiting to retake the rest. The rest snaps to the
 * reading on the first one, when the screen rotates, after a long gap, and `recalMs` after a flip ends.
 */
export function readDown(s: Sensor, d: Vec3, now: number, angleDeg: number): void {
  if (s.flip) {
    s.tx = 0;
    s.ty = 0;
    s.roll = 0;
    s.downAt = now;
    return; // the rest is retaken when the flip ends
  }
  screenFrame(d, angleDeg, scratch);
  const roll = Math.asin(Math.min(1, Math.max(-1, scratch.x))) * R2D;
  const pitch = Math.atan2(-scratch.y, -scratch.z) * R2D;
  s.roll = roll;
  const gap = now - s.downAt;
  if (!s.hasRest || gap > SENSOR.gapMs || angleDeg !== s.angle || (s.recalAt !== null && now > s.recalAt)) {
    s.restRoll = roll;
    s.restPitch = pitch;
    s.hasRest = true;
    s.recalAt = null;
  } else if (s.recalAt === null) {
    const k = 1 - Math.exp(-Math.max(0, gap) / 1000 / SENSOR.restTau);
    s.restRoll += (roll - s.restRoll) * k;
    s.restPitch += angDeg(pitch, s.restPitch) * k;
  }
  s.angle = angleDeg;
  s.downAt = now;
  if (s.recalAt !== null) { // a flip just ended: wait for the phone to settle
    s.tx = 0;
    s.ty = 0;
    return;
  }
  let tx = dead(roll - s.restRoll) / SENSOR.maxDeg;
  let ty = dead(-angDeg(pitch, s.restPitch)) / SENSOR.maxDeg;
  const len = Math.hypot(tx, ty);
  if (len > 1) { tx /= len; ty /= len; }
  s.tx = tx;
  s.ty = ty;
}

/**
 * A `deviceorientation` reading (`beta` and `gamma` in degrees, both non-null). It always feeds the tilt, and the
 * flip check too unless a fresh motion reading is doing that.
 */
export function readOrientation(s: Sensor, beta: number, gamma: number, now: number, angleDeg: number): void {
  const b = beta * D2R, g = gamma * D2R;
  s.down.x = Math.sin(g) * Math.cos(b); // gravity, in the phone's frame
  s.down.y = -Math.sin(b);
  s.down.z = -Math.cos(g) * Math.cos(b);
  s.oriAt = now;
  s.events++;
  if (now - s.motAt > SENSOR.oriFreshMs) s.downY = screenFrame(s.down, angleDeg, scratch).y;
  readDown(s, s.down, now, angleDeg);
}

/**
 * A `devicemotion` reading: `accG` is acceleration including gravity, `acc` the linear acceleration or null when the
 * phone does not report it. It finds shakes, learns which way the phone reports gravity, and tilts the world when no
 * orientation is arriving (a phone that sends motion only).
 */
export function readMotion(s: Sensor, accG: Vec3, acc: Vec3 | null, now: number, angleDeg: number): void {
  s.events++;
  const lp = s.lp, k = SENSOR.lowPass;
  if (!s.lpSet) { lp.x = accG.x; lp.y = accG.y; lp.z = accG.z; s.lpSet = true; }
  else { lp.x += (accG.x - lp.x) * k; lp.y += (accG.y - lp.y) * k; lp.z += (accG.z - lp.z) * k; }

  // shake: a few sharp peaks close together. Without the phone's own linear acceleration, take what the low-pass leaves.
  const m = acc ? Math.hypot(acc.x, acc.y, acc.z) : Math.hypot(accG.x - lp.x, accG.y - lp.y, accG.z - lp.z);
  if (m > SENSOR.shakeA && now - s.lastPeak > SENSOR.peakGapMs) {
    s.peakT[s.peakHead] = now; // overwrites the oldest
    s.peakHead = (s.peakHead + 1) % SENSOR.peaks;
    s.lastPeak = now;
  }
  if (now - s.peakT[s.peakHead] <= SENSOR.peakWindowMs && now - s.lastShake > SENSOR.cooldownMs) {
    s.shook = true;
    s.lastShake = now;
    s.peakT.fill(-Infinity);
    s.peakHead = 0;
  }

  const gl = Math.hypot(lp.x, lp.y, lp.z);
  if (gl < SENSOR.minG) return;
  // browsers disagree on the sign of accelerationIncludingGravity: learn it from the orientation when both arrive
  if (now - s.oriAt < SENSOR.oriFreshMs) {
    const agree = -(lp.x * s.down.x + lp.y * s.down.y + lp.z * s.down.z) / gl;
    if (Math.abs(agree) > 0.5) s.vote = Math.min(SENSOR.voteMax, Math.max(-SENSOR.voteMax, s.vote + Math.sign(agree)));
  }
  const sign = s.vote <= SENSOR.voteFlip ? -1 : 1;
  const down = s.downAcc;
  down.x = (-sign * lp.x) / gl;
  down.y = (-sign * lp.y) / gl;
  down.z = (-sign * lp.z) / gl;
  s.motAt = now;
  s.downY = screenFrame(down, angleDeg, scratch).y;
  if (now - s.oriAt > SENSOR.oriStaleMs) readDown(s, down, now, angleDeg);
}

/**
 * Upside down is the top of the screen pointing at the floor, held `flipHoldMs`; turning back has its own hold, at a
 * lower threshold, so a phone hovering on its side does not flicker. Call it once a frame. When a flip ends the rest is
 * retaken `recalMs` later, once the phone has settled.
 */
export function checkFlip(s: Sensor, now: number): void {
  const want = s.flip ? s.downY < SENSOR.flipOut : s.downY > SENSOR.flipIn;
  if (!want) { s.flipSince = null; return; }
  if (s.flipSince === null) { s.flipSince = now; return; }
  if (now - s.flipSince > SENSOR.flipHoldMs) {
    s.flip = !s.flip;
    s.flipSince = null;
    s.tx = 0;
    s.ty = 0;
    if (!s.flip) s.recalAt = now + SENSOR.recalMs;
  }
}

/**
 * Forget everything time-dependent after the tab was hidden: no flip, no peaks, no rest, a fresh low-pass. The learnt
 * sign of the accelerometer stays (it is the browser's, not the posture's) and so does the event count.
 */
export function resumeSensor(s: Sensor): void {
  s.tx = 0;
  s.roll = 0;
  s.ty = 0;
  s.flip = false;
  s.shook = false;
  s.flipSince = null;
  s.hasRest = false;
  s.recalAt = null;
  s.angle = NaN;
  s.downAt = -Infinity;
  s.downY = -1;
  s.lpSet = false;
  s.oriAt = -Infinity;
  s.motAt = -Infinity;
  s.peakT.fill(-Infinity);
  s.peakHead = 0;
  s.lastPeak = -Infinity;
}
