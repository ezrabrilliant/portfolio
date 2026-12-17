import type { CharacterState } from "@/world/engine/physics/character";
import type { Vec3 } from "@/world/engine/types";
import type { Ride, runtime } from "@/world/state/runtime";
import { sampleJourney } from "./journey";
import type { EzraPose, Journey, Leg } from "./journey";

/** The part of the runtime that is Ezra as drawn: what Window view writes each frame and gives back when it closes. */
export type EzraRuntime = Pick<
  typeof runtime,
  "player" | "heading" | "seated" | "standUp" | "ride" | "speed" | "moving" | "animPhase" | "landTimer" | "airTime" | "teeter" | "stepOffset" | "dropping" | "hidden" | "cameraPos"
>;

/** Play's rate (1/s) for turning him toward the exit heading in the hop out of a cart (PlayerController's dampAngle). */
export const HOP_TURN_RATE = 14;
/** Play's limit on how far his model may lag below his body after steps up, in blocks (PlayerController). */
export const STEP_LAG = 1.2;
/** Play's landing pose lasts this long after a landing, in seconds (PlayerController's landTimer). */
const LAND_POSE = 0.14;
/** Play's airTime when he has not jumped: large enough that no take-off stretch shows. */
const GROUNDED_AIR_TIME = 99;

/** The shortest signed turn from heading `a` to heading `b`, in (−π, π]. */
const wrapTurn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const flat = (p: Vec3, q: Vec3) => Math.hypot(q.x - p.x, q.z - p.z);
const copy = (p: Vec3): Vec3 => ({ x: p.x, y: p.y, z: p.z });

/**
 * How far he rose over a walk's steps between `from` (last frame) and `to`. A step up is two path points at one spot
 * (journey.ts, where a bridge's ramp meets the higher island's grass); it counts once he has passed it along the stretch
 * that leads to it. A move of over a block is not a walk between two frames (the first frame, a clock jump): no step.
 */
function stepsUp(leg: Leg, from: Vec3, to: Vec3): number {
  if (leg.kind !== "walk" || flat(from, to) > 1) return 0;
  const path = leg.path;
  let rise = 0;
  for (let k = 1; k < path.length; k++) {
    const a = path[k - 1], b = path[k];
    if (b.y <= a.y || flat(a, b) > 1e-9) continue;
    // the way he walks through the step: the stretch before it (or, at the path's start, the one after)
    let p: Vec3 | null = null, q: Vec3 | null = null;
    for (let i = k - 1; i > 0 && !p; i--) if (flat(path[i - 1], path[i]) > 1e-9) [p, q] = [path[i - 1], path[i]];
    for (let i = k + 1; i < path.length && !p; i++) if (flat(path[i - 1], path[i]) > 1e-9) [p, q] = [path[i - 1], path[i]];
    if (!p || !q) continue;
    const dx = q.x - p.x, dz = q.z - p.z;
    const before = (from.x - b.x) * dx + (from.z - b.z) * dz;
    const after = (to.x - b.x) * dx + (to.z - b.z) * dz;
    if (before < 0 && after >= 0) rise += b.y - a.y;
  }
  return rise;
}

const prevLeg = (j: Journey, i: number) => (i - 1 + j.legs.length) % j.legs.length;

/**
 * Legs whose heading eases in: every arc, and the leg after one. The journey's own heading jumps there (on the real
 * world by 53° at the hop into a cart, by 36° on landing from the hop out, by about 20° at the pads); everywhere else it
 * is already smooth, and is drawn exactly.
 */
const eases = (j: Journey, i: number) => j.legs[i].kind === "arc" || j.legs[prevLeg(j, i)].kind === "arc";

/**
 * What leg i turns him toward: the journey's heading (`heading`), except in a hop into or out of a cart. Out of one he
 * faces the island he lands on (the ride's exit heading, as Play's hop out); into one, the way the cart sets off.
 */
const hopAims = new WeakMap<Leg, number | null>();
function aim(j: Journey, i: number, heading: number): number {
  const leg = j.legs[i];
  if (leg.kind !== "arc") return heading;
  let a = hopAims.get(leg);
  if (a === undefined) {
    const prev = j.legs[prevLeg(j, i)], next = j.legs[(i + 1) % j.legs.length];
    a = prev.kind === "rail" ? prev.exitHeading : next.kind === "rail" ? sampleJourney(j, next.t0).heading : null;
    hopAims.set(leg, a);
  }
  return a ?? heading;
}

/** The heading drawn `tl` seconds into leg i, given the one leg i began with (`from`). */
const eased = (target: number, from: number, tl: number) => target + wrapTurn(target, from) * Math.exp(-HOP_TURN_RATE * tl);

/** The heading drawn as leg i begins: the one the leg before it ended with. Kept per leg; legs never change. */
const starts = new WeakMap<Leg, number>();
function startHeading(j: Journey, i: number, depth = 0): number {
  const leg = j.legs[i];
  const known = starts.get(leg);
  if (known !== undefined) return known;
  const p = prevLeg(j, i), before = j.legs[p];
  const end = aim(j, p, sampleJourney(j, before.t1 - 1e-6).heading);
  // a chain of eased legs ends at a walk or a pause that is not; the depth only guards against a journey of arcs
  const h = eases(j, p) && depth < 8 ? eased(end, startHeading(j, p, depth + 1), before.t1 - before.t0) : end;
  starts.set(leg, h);
  return h;
}

/**
 * The heading to draw. Where the journey's heading jumps (`eases`), he turns as Play turns him after the hop out of a
 * cart, `dampAngle(heading, target, 14, dt)` every frame: over a target that holds still, that comes to this closed form
 * in the time since the leg began. As a function of the clock it is the same in every window, and it has no jump: each
 * such leg starts from the heading the one before it ended with.
 */
function headingFor(j: Journey, pose: EzraPose): number {
  if (!eases(j, pose.leg)) return pose.heading;
  return eased(aim(j, pose.leg, pose.heading), startHeading(j, pose.leg), pose.tLeg);
}

/** The ride Play would have for this leg: one object per leg, kept in `rides`, so the cart and the pads can follow it. */
function rideFor(leg: Leg, pose: EzraPose, rides: Map<number, Ride>): Ride | null {
  if (leg.kind !== "rail" && leg.kind !== "arc") return null;
  let ride = rides.get(pose.leg);
  if (!ride) {
    // copies, so nothing that moves a ride can move the journey; the rail itself is shared, as the Minecart finds its
    // ride by the rail's identity
    ride =
      leg.kind === "rail"
        ? { kind: "rail", t: 0, duration: leg.t1 - leg.t0, rail: leg.rail, reverse: leg.reverse, exit: copy(leg.exit), exitHeading: leg.exitHeading }
        : { kind: "arc", t: 0, from: copy(leg.from), to: copy(leg.to), vel: copy(leg.vel), time: leg.t1 - leg.t0 };
    rides.set(pose.leg, ride);
  }
  ride.t = pose.tLeg;
  return ride;
}

/**
 * Pose Ezra from the journey, as Play's controller would leave the runtime for Ezra.tsx and the crossings: walking at
 * Play's speed and walk phase, riding the cart on Play's own ride (the Minecart follows it), arcing from pad to pad, and
 * landing with Play's landing pose. `rides` keeps one ride object per leg across frames (WindowScene owns it). A step up
 * on a bridge lowers the model by the step, as Play's does, and Ezra.tsx eases it back.
 */
export function driveEzra(rt: EzraRuntime, j: Journey, pose: EzraPose, rides: Map<number, Ride>): void {
  const leg = j.legs[pose.leg];
  const p = rt.player;
  const rise = stepsUp(leg, p.pos, pose.pos);
  if (rise > 0) rt.stepOffset = Math.max(-STEP_LAG, rt.stepOffset - rise);
  p.pos.x = pose.pos.x;
  p.pos.y = pose.pos.y;
  p.pos.z = pose.pos.z;
  p.vel.x = 0;
  p.vel.y = pose.velY;
  p.vel.z = 0;
  p.onGround = pose.onGround;
  p.sinceGround = pose.onGround ? 0 : pose.airTime;
  rt.ride = rideFor(leg, pose, rides);
  rt.heading = headingFor(j, pose);
  rt.seated = false;
  rt.standUp = 0;
  rt.teeter = 0;
  rt.dropping = false;
  rt.hidden = false;
  rt.speed = pose.speed;
  // as Play: riding counts as moving, at no walking speed
  rt.moving = rt.ride !== null || pose.speed > 0.3;
  rt.animPhase = pose.phase;
  rt.landTimer = Math.max(0, LAND_POSE - pose.sinceLanding);
  rt.airTime = pose.onGround ? GROUNDED_AIR_TIME : pose.airTime;
}

/** Ezra as he was before Window view: deep copies of every EzraRuntime field. */
export interface EzraSnapshot {
  player: CharacterState;
  heading: number; seated: boolean; standUp: number; ride: Ride | null; speed: number; moving: boolean; animPhase: number;
  landTimer: number; airTime: number; teeter: number; stepOffset: number; dropping: boolean; hidden: boolean;
  cameraPos: Vec3;
}

/** A copy of a ride, on the same rail (the Minecart finds its ride by the rail's identity). */
function copyRide(r: Ride | null): Ride | null {
  if (!r) return null;
  return r.kind === "rail" ? { ...r, exit: copy(r.exit) } : { ...r, from: copy(r.from), to: copy(r.to), vel: copy(r.vel) };
}

/** Take a copy of Ezra as Tour or Play left him, before Window view drives him. */
export function snapshotEzra(rt: EzraRuntime): EzraSnapshot {
  const p = rt.player;
  return {
    player: { ...p, pos: copy(p.pos), vel: copy(p.vel), lastSafe: copy(p.lastSafe) },
    heading: rt.heading, seated: rt.seated, standUp: rt.standUp, ride: copyRide(rt.ride), speed: rt.speed, moving: rt.moving,
    animPhase: rt.animPhase, landTimer: rt.landTimer, airTime: rt.airTime, teeter: rt.teeter, stepOffset: rt.stepOffset,
    dropping: rt.dropping, hidden: rt.hidden, cameraPos: copy(rt.cameraPos),
  };
}

/**
 * Put Ezra back as snapshotted, so the tour (or Play) goes on exactly where it was. The runtime keeps its own objects
 * (code that holds `runtime.player` keeps seeing him) and shares none with the snapshot.
 */
export function restoreEzra(rt: EzraRuntime, s: EzraSnapshot): void {
  const p = rt.player;
  const { pos, vel, lastSafe } = p;
  Object.assign(p, s.player, { pos, vel, lastSafe });
  Object.assign(pos, s.player.pos);
  Object.assign(vel, s.player.vel);
  Object.assign(lastSafe, s.player.lastSafe);
  rt.heading = s.heading;
  rt.seated = s.seated;
  rt.standUp = s.standUp;
  rt.ride = copyRide(s.ride);
  rt.speed = s.speed;
  rt.moving = s.moving;
  rt.animPhase = s.animPhase;
  rt.landTimer = s.landTimer;
  rt.airTime = s.airTime;
  rt.teeter = s.teeter;
  rt.stepOffset = s.stepOffset;
  rt.dropping = s.dropping;
  rt.hidden = s.hidden;
  Object.assign(rt.cameraPos, s.cameraPos);
}
