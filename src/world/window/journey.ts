import type { Crossing, IslandPlacement, WorldLayout } from "@/world/engine/gen/layout";
import { characterCollides, DEFAULT_PARAMS } from "@/world/engine/physics/character";
import { positionAt, solveLaunch } from "@/world/engine/traversal/ballistic";
import { railPoint, rideProgress } from "@/world/engine/traversal/rail";
import type { Rail } from "@/world/engine/traversal/rail";
import type { Vec3 } from "@/world/engine/types";
import type { BuiltWorld } from "@/world/engine/worldBuild";
import type { Ride } from "@/world/state/runtime";
import { cartDuration, cartRail, padPair, railEnds } from "@/world/scene/crossings/geometry";
import { HOP_APEX, SEAT, rideHeading } from "@/world/scene/crossings/ride";
import { landingColumn } from "@/world/scene/modes";

/** What the journey needs of the built world: the blocks and props Ezra must not walk into. */
export type JourneyWorld = Pick<BuiltWorld, "grid" | "props" | "blocked">;

/** Ezra's walking speed, Play's (DEFAULT_PARAMS.walkSpeed), in blocks a second, measured horizontally. */
export const WALK = 4.5;
/** How long he stands on the hero island and on the Workshop before turning back, in seconds. */
export const END_PAUSE = 3;
/** How high a bounce-pad arc peaks above the higher pad: Play's (BouncePad.tsx). */
export const PAD_APEX = 3;

/** One stretch of the journey, from wall-clock second `t0` (inclusive) to `t1` (exclusive) within the cycle. */
export type Leg =
  /** Walking along `path` at WALK. `len` is the path's horizontal length and `dist0` the distance walked before it. */
  | { kind: "walk"; t0: number; t1: number; path: Vec3[]; dist0: number; len: number }
  /** Standing at `at`: he turns from `inHeading` to face the camera, then to `outHeading` as he sets off. */
  | { kind: "pause"; t0: number; t1: number; at: Vec3; inHeading: number; outHeading: number }
  /** A ballistic flight under Play's gravity: a bounce pad, or a hop into or out of a cart. */
  | { kind: "arc"; t0: number; t1: number; from: Vec3; to: Vec3; vel: Vec3 }
  /** A cart ride, as Play's rail ride (`Ride`): `exit` and `exitHeading` are where the hop out lands and faces. */
  | { kind: "rail"; t0: number; t1: number; rail: Rail; reverse: boolean; exit: Vec3; exitHeading: number };

/**
 * Ezra's walk over the whole archipelago and back, as a function of time. `fallbacks` counts island walks that found no
 * path and cut straight across; `middles` are the islands' middles in tour order.
 */
export interface Journey { legs: Leg[]; duration: number; front: number; fallbacks: number; middles: Vec3[] }

/**
 * Where Ezra is and how he moves at one instant, enough to pose him as Play would: `leg` indexes `Journey.legs` and
 * `tLeg` is the seconds into it (a ride's own clock), `phase` is Play's walk-cycle phase (`runtime.animPhase`),
 * `airTime` the seconds into an arc (0 on the ground), and `sinceLanding` the seconds since an arc last ended.
 */
export interface EzraPose { leg: number; tLeg: number; pos: Vec3; velY: number; onGround: boolean; heading: number; speed: number; phase: number; airTime: number; sinceLanding: number }

const G = DEFAULT_PARAMS.gravity;
/** Play's walk-cycle rate: PlayerController adds speed × dt × 1.7 to `animPhase`. */
const PHASE_RATE = 1.7;
/** A pause turns him to face the camera, and away again, over this many seconds. */
const TURN = 0.8;
/** A walk faces from where he was this many seconds ago to where he will be as many seconds on, which rounds corners. */
const LOOK = 0.25;
/** Clearance along a straightened island path is tested this often, in blocks. */
const CLEAR_STEP = 0.1;
/** A bridge is scanned this often, in blocks, for where its ramp meets an island's grass. */
const BRIDGE_SCAN = 0.02;
/**
 * The cycle's length is rounded up to a whole number of these seconds (the hero pause takes the difference, under a
 * microsecond), so `t + duration` adds exactly in floating point for any clock reading below 2³³ s. A window then finds
 * Ezra in exactly the same place a whole cycle later, not a rounding error away.
 */
const GRAIN = 2 ** -20;

const horizontal = (p: Vec3, q: Vec3) => Math.hypot(q.x - p.x, q.z - p.z);
const copy = (p: Vec3): Vec3 => ({ x: p.x, y: p.y, z: p.z });
/** The shortest signed turn from heading `a` to heading `b`, in (−π, π]. */
const wrapTurn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const smoothstep = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

function pathLength(path: Vec3[]): number {
  let len = 0;
  for (let k = 1; k < path.length; k++) len += horizontal(path[k - 1], path[k]);
  return len;
}

/** True when Ezra's box clears every block and prop all along p → q, tested every CLEAR_STEP blocks. */
function clearLine(world: JourneyWorld, p: Vec3, q: Vec3): boolean {
  const n = Math.max(1, Math.ceil(horizontal(p, q) / CLEAR_STEP));
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    if (characterCollides(world.grid.isSolid, p.x + (q.x - p.x) * f, p.y + (q.y - p.y) * f, p.z + (q.z - p.z) * f, DEFAULT_PARAMS, world.props)) return false;
  }
  return true;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/**
 * Ezra's walk across one island from `from` to `to`, at its walking height: A* over the island's cells (inside the
 * generator's reach, `ceil(1.25 × radius) + 1` from its origin), then straightened so he cuts across open ground instead
 * of zigzagging from cell to cell. A cell is walkable when it has grass under it and his box stands clear on it; he
 * moves in 8 directions but never cuts a blocked corner. With no path, the straight line, marked `fallback`.
 */
export function islandPath(world: JourneyWorld, island: IslandPlacement, from: Vec3, to: Vec3): { path: Vec3[]; fallback: boolean } {
  const { x: ox, y: oy, z: oz } = island.origin;
  const R = Math.ceil(island.radius * 1.25) + 1;
  const W = 2 * R + 1;
  const y = oy + 1;
  const straight = { path: [copy(from), copy(to)], fallback: true };
  const state = new Uint8Array(W * W); // 0 not yet tested, 1 walkable, 2 not
  const key = (x: number, z: number) => (x - ox + R) * W + (z - oz + R);
  const walkable = (x: number, z: number): boolean => {
    if (Math.abs(x - ox) > R || Math.abs(z - oz) > R) return false;
    const k = key(x, z);
    if (state[k] === 0) {
      const ok = world.grid.isSolid(x, oy, z) && !characterCollides(world.grid.isSolid, x + 0.5, y, z + 0.5, DEFAULT_PARAMS, world.props);
      state[k] = ok ? 1 : 2;
    }
    return state[k] === 1;
  };
  const sx = Math.floor(from.x), sz = Math.floor(from.z);
  const gx = Math.floor(to.x), gz = Math.floor(to.z);
  if (!walkable(sx, sz) || !walkable(gx, gz)) return straight;

  // A* with the octile distance, on a binary heap of (f, cell)
  const cost = new Float64Array(W * W).fill(Infinity);
  const came = new Int32Array(W * W).fill(-1);
  const done = new Uint8Array(W * W);
  const heapK: number[] = [];
  const heapF: number[] = [];
  const push = (f: number, k: number) => {
    let i = heapK.length;
    heapK.push(k);
    heapF.push(f);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapF[p] <= f) break;
      heapK[i] = heapK[p];
      heapF[i] = heapF[p];
      i = p;
    }
    heapK[i] = k;
    heapF[i] = f;
  };
  const pop = (): number => {
    const top = heapK[0];
    const k = heapK.pop()!;
    const f = heapF.pop()!;
    const n = heapK.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && heapF[c + 1] < heapF[c]) c++;
        if (heapF[c] >= f) break;
        heapK[i] = heapK[c];
        heapF[i] = heapF[c];
        i = c;
      }
      heapK[i] = k;
      heapF[i] = f;
    }
    return top;
  };
  const guess = (x: number, z: number) => {
    const dx = Math.abs(gx - x), dz = Math.abs(gz - z);
    return dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz);
  };
  const start = key(sx, sz), goal = key(gx, gz);
  cost[start] = 0;
  push(guess(sx, sz), start);
  while (heapK.length > 0) {
    const k = pop();
    if (done[k]) continue;
    done[k] = 1;
    if (k === goal) break;
    const x = ox - R + Math.floor(k / W), z = oz - R + (k % W);
    for (const [dx, dz] of DIRS) {
      const nx = x + dx, nz = z + dz;
      if (!walkable(nx, nz)) continue;
      if (dx !== 0 && dz !== 0 && (!walkable(x + dx, z) || !walkable(x, z + dz))) continue;
      const nk = key(nx, nz);
      const c = cost[k] + (dx !== 0 && dz !== 0 ? Math.SQRT2 : 1);
      if (c < cost[nk]) {
        cost[nk] = c;
        came[nk] = k;
        push(c + guess(nx, nz), nk);
      }
    }
  }
  if (!done[goal]) return straight;

  const cells: Vec3[] = [];
  for (let k = goal; k !== -1; k = came[k]) cells.push({ x: ox - R + Math.floor(k / W) + 0.5, y, z: oz - R + (k % W) + 0.5 });
  cells.reverse();
  const pts = [copy(from)];
  for (const p of [...cells, copy(to)]) if (horizontal(pts[pts.length - 1], p) > 1e-9) pts.push(p);
  // string-pull: from each kept point, on to the farthest point he can walk to in a straight line
  const path = [pts[0]];
  for (let i = 0; i < pts.length - 1;) {
    let next = i + 1;
    for (let k = pts.length - 1; k > i + 1; k--) {
      if (clearLine(world, pts[i], pts[k])) {
        next = k;
        break;
      }
    }
    path.push(pts[next]);
    i = next;
  }
  return { path, fallback: false };
}

/**
 * The walk over a bridge from its anchor `a` to `b`, as Play's physics walks it: on the ramp (bridgeRamp: the height
 * eases straight from a.y to b.y) wherever Ezra's box stands clear there, and on the higher island's grass where the
 * ramp runs into it. Each anchor lies 0.75 × radius inside its island, so near the higher end the ramp dips below that
 * island's grass; Play steps him up onto the grass there (stepCharacter), and so does this path, with a pair of points
 * at the same spot (no horizontal travel) for the step.
 */
function bridgeWalk(world: JourneyWorld, a: Vec3, b: Vec3): Vec3[] {
  const hi = Math.max(a.y, b.y);
  const ramp = (s: number) => a.y + (b.y - a.y) * s;
  const at = (s: number, onRamp: boolean): Vec3 => ({ x: a.x + (b.x - a.x) * s, y: onRamp ? ramp(s) : hi, z: a.z + (b.z - a.z) * s });
  const clear = (s: number) => !characterCollides(world.grid.isSolid, a.x + (b.x - a.x) * s, ramp(s), a.z + (b.z - a.z) * s, DEFAULT_PARAMS, world.props);
  const n = Math.max(1, Math.ceil(horizontal(a, b) / BRIDGE_SCAN));
  let was = clear(0);
  const path = [at(0, was)];
  for (let k = 1; k <= n; k++) {
    const s = k / n;
    const now = clear(s);
    if (now === was) continue;
    // where it changes, to well under a micron
    let lo = (k - 1) / n, up = s;
    for (let i = 0; i < 48; i++) {
      const m = (lo + up) / 2;
      if (clear(m) === was) lo = m;
      else up = m;
    }
    const before = at(up, was), after = at(up, now);
    // a change right at an anchor, where ramp and grass meet within characterCollides' own tolerance, is no step
    if (Math.abs(after.y - before.y) > 1e-4) path.push(before);
    path.push(after);
    was = now;
  }
  const end = at(1, was);
  if (horizontal(path[path.length - 1], end) > 1e-9 || path.length === 1) path.push(end);
  else path[path.length - 1] = end;
  return path;
}

/** An island's middle: the open landing column nearest its centre, at walking height. */
function middleOf(world: JourneyWorld, island: IslandPlacement): Vec3 {
  const m = landingColumn(world.blocked, island, { x: island.origin.x + 0.5, z: island.origin.z + 0.5 });
  return { x: m.x, y: island.origin.y + 1, z: m.z };
}

/** The heading of a walk's first (or last) stretch with some horizontal travel; null when it has none. */
function walkHeading(path: Vec3[], last: boolean): number | null {
  for (let k = 1; k < path.length; k++) {
    const i = last ? path.length - k : k;
    const p = path[i - 1], q = path[i];
    if (horizontal(p, q) > 1e-9) return Math.atan2(q.x - p.x, q.z - p.z);
  }
  return null;
}

/** The heading Play would give a rail ride `tl` seconds in (rideHeading). */
function railHeading(leg: Leg & { kind: "rail" }, tl: number): number {
  const ride: Extract<Ride, { kind: "rail" }> = {
    kind: "rail", t: tl, duration: leg.t1 - leg.t0, rail: leg.rail, reverse: leg.reverse, exit: leg.exit, exitHeading: leg.exitHeading,
  };
  return rideHeading(ride);
}

/** The heading a leg starts with (or ends with, `last`), for the pauses either side of it; null if it has none. */
function legHeading(leg: Leg, last: boolean): number | null {
  if (leg.kind === "walk") return walkHeading(leg.path, last);
  if (leg.kind === "rail") return railHeading(leg, last ? leg.t1 - leg.t0 : 0);
  if (leg.kind === "arc" && horizontal(leg.from, leg.to) > 0.05) return Math.atan2(leg.to.x - leg.from.x, leg.to.z - leg.from.z);
  return null;
}

/**
 * Ezra's journey, built once from the world and its layout: a pause on the hero island's middle, then out along the tour
 * to the Workshop the way a visitor travels it in Play (each island crossed through its middle, bridges walked, bounce
 * pads jumped, minecarts ridden, hopping in and out), a pause on the Workshop, and the same way back. `front` is the
 * heading that faces the camera, which he turns to in the pauses. Throws unless each pair of islands next to each other
 * in the tour has exactly one crossing.
 */
export function buildJourney(world: JourneyWorld, layout: WorldLayout, front: number): Journey {
  const byId = new Map(layout.islands.map((i) => [i.id, i]));
  const islands = layout.tourOrder.map((id) => {
    const island = byId.get(id);
    if (!island) throw new Error(`buildJourney: no island "${id}" in the layout`);
    return island;
  });
  const crossings: Crossing[] = islands.slice(1).map((to, k) => {
    const from = islands[k];
    const found = layout.crossings.filter((c) => c.from === from.id && c.to === to.id);
    if (found.length !== 1) throw new Error(`buildJourney: ${found.length} crossings from ${from.id} to ${to.id}, expected exactly 1`);
    return found[0];
  });
  const middles = islands.map((i) => middleOf(world, i));

  const legs: Leg[] = [];
  let t = 0;
  let walked = 0;
  let fallbacks = 0;
  const walk = (path: Vec3[]) => {
    const len = pathLength(path);
    if (len < 1e-9) return;
    const t1 = t + len / WALK;
    legs.push({ kind: "walk", t0: t, t1, path, dist0: walked, len });
    t = t1;
    walked += len;
  };
  const across = (island: IslandPlacement, from: Vec3, to: Vec3) => {
    const r = islandPath(world, island, from, to);
    if (r.fallback) fallbacks++;
    walk(r.path);
  };
  const arc = (from: Vec3, to: Vec3, apex: number) => {
    const { vel, time } = solveLaunch(from, to, G, apex);
    const t1 = t + time;
    legs.push({ kind: "arc", t0: t, t1, from: copy(from), to: copy(to), vel });
    t = t1;
  };
  const pause = (at: Vec3) => {
    const t1 = t + END_PAUSE;
    legs.push({ kind: "pause", t0: t, t1, at: copy(at), inHeading: front, outHeading: front });
    t = t1;
  };
  const seat = (rail: Rail, u: number): Vec3 => {
    const p = railPoint(rail, u);
    return { x: p.x, y: p.y + SEAT, z: p.z };
  };
  const bridges = new Map<Crossing, Vec3[]>(); // walked out and back: scanned once
  /** Crossing c from island A to B (or back from B to A), from one middle to the other. */
  const cross = (c: Crossing, A: IslandPlacement, B: IslandPlacement, start: Vec3, end: Vec3, back: boolean) => {
    const [here, there] = back ? [B, A] : [A, B];
    if (c.kind === "bridge") {
      let path = bridges.get(c);
      if (!path) bridges.set(c, (path = bridgeWalk(world, c.a, c.b)));
      across(here, start, back ? c.b : c.a);
      walk(back ? [...path].reverse() : path);
      across(there, back ? c.a : c.b, end);
    } else if (c.kind === "bouncePads") {
      const pads = padPair(c, A, B);
      const [p, q] = back ? [pads.b, pads.a] : [pads.a, pads.b];
      across(here, start, p);
      arc(p, q, PAD_APEX);
      across(there, q, end);
    } else {
      // Play puts him straight into the cart; here he hops in from the station, as he hops out (plan note 7)
      const rail = cartRail(c, A, B, world.blocked);
      const e = railEnds(c, A, B);
      const [station, on, off, exit] = back ? [e.stationB, seat(rail, 1), seat(rail, 0), e.standA] : [e.stationA, seat(rail, 0), seat(rail, 1), e.standB];
      across(here, start, station);
      arc(station, on, HOP_APEX);
      const t1 = t + cartDuration(rail);
      // as Minecart's startRide: the hop out leaves him facing into the island he arrives on
      const exitHeading = Math.atan2(there.origin.x + 0.5 - exit.x, there.origin.z + 0.5 - exit.z);
      legs.push({ kind: "rail", t0: t, t1, rail, reverse: back, exit: copy(exit), exitHeading });
      t = t1;
      arc(off, exit, HOP_APEX);
      across(there, exit, end);
    }
  };

  pause(middles[0]);
  crossings.forEach((c, k) => cross(c, islands[k], islands[k + 1], middles[k], middles[k + 1], false));
  pause(middles[middles.length - 1]);
  for (let k = crossings.length - 1; k >= 0; k--) cross(crossings[k], islands[k], islands[k + 1], middles[k + 1], middles[k], true);

  // each pause turns from the way he came to the way he goes on
  legs.forEach((leg, i) => {
    if (leg.kind !== "pause") return;
    leg.inHeading = legHeading(legs[(i - 1 + legs.length) % legs.length], true) ?? front;
    leg.outHeading = legHeading(legs[(i + 1) % legs.length], false) ?? front;
  });

  // round the cycle up to a whole GRAIN: the hero pause (the first leg) takes the difference, and the rest move on by it
  const duration = Math.ceil(t / GRAIN) * GRAIN;
  const extra = duration - t;
  legs.forEach((leg, i) => {
    if (i > 0) leg.t0 += extra;
    leg.t1 += extra;
  });
  legs[legs.length - 1].t1 = duration;
  return { legs, duration, front, fallbacks, middles };
}

/** `t` within the cycle, in [0, duration). A clock that is not a finite number counts as the cycle's start. */
function cycleTime(j: Journey, t: number): number {
  // NaN % d is NaN, and a NaN would reach every number in the pose (sinceLanding, so the landing timer, too)
  if (!Number.isFinite(t)) t = 0;
  const r = t % j.duration;
  return r < 0 ? r + j.duration : r;
}

/** The leg under cycle time `tm`: the last whose t0 ≤ tm. */
function legAt(j: Journey, tm: number): number {
  let lo = 0, hi = j.legs.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (j.legs[m].t0 <= tm) lo = m;
    else hi = m - 1;
  }
  return lo;
}

/** Where along a walk's path he is after `d` blocks, and the index of the stretch he is on (its end point). */
function alongPath(path: Vec3[], d: number): { pos: Vec3; seg: number } {
  let acc = 0;
  let seg = -1;
  for (let k = 1; k < path.length; k++) {
    const p = path[k - 1], q = path[k];
    const h = horizontal(p, q);
    if (h <= 0) continue; // a step up: no ground covered
    seg = k;
    if (d < acc + h) {
      const f = Math.max(0, (d - acc) / h);
      return { pos: { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, z: p.z + (q.z - p.z) * f }, seg };
    }
    acc += h;
  }
  return { pos: copy(path[path.length - 1]), seg };
}

/** Where he is `tl` seconds into a leg. */
function legPosition(leg: Leg, tl: number): Vec3 {
  switch (leg.kind) {
    case "walk":
      return alongPath(leg.path, tl * WALK).pos;
    case "pause":
      return copy(leg.at);
    case "arc":
      return positionAt(leg.from, leg.vel, G, Math.min(Math.max(tl, 0), leg.t1 - leg.t0));
    case "rail": {
      const u = rideProgress(tl, leg.t1 - leg.t0);
      const p = railPoint(leg.rail, leg.reverse ? 1 - u : u);
      return { x: p.x, y: p.y + SEAT, z: p.z };
    }
  }
}

function whereAt(j: Journey, t: number): Vec3 {
  const tm = cycleTime(j, t);
  const leg = j.legs[legAt(j, tm)];
  return legPosition(leg, tm - leg.t0);
}

/** The distance he has walked by the start of leg i (walks before it, this cycle). */
function walkedBefore(j: Journey, i: number): number {
  for (let k = i - 1; k >= 0; k--) {
    const l = j.legs[k];
    if (l.kind === "walk") return l.dist0 + l.len;
  }
  return 0;
}

/** Seconds since the last arc before cycle time `tm` (in leg i) ended, looking back into the previous cycle if need be. */
function sinceArc(j: Journey, i: number, tm: number): number {
  for (let k = i - 1; k >= 0; k--) if (j.legs[k].kind === "arc") return tm - j.legs[k].t1;
  for (let k = j.legs.length - 1; k >= i; k--) if (j.legs[k].kind === "arc") return tm + j.duration - j.legs[k].t1;
  return Infinity;
}

/**
 * Ezra's pose at wall-clock second `t` (`Date.now() / 1000`), taken modulo the cycle, so every window that reads the
 * same clock puts him in the same place with no messages between them.
 */
export function sampleJourney(j: Journey, t: number): EzraPose {
  const tm = cycleTime(j, t);
  const i = legAt(j, tm);
  const leg = j.legs[i];
  const tl = tm - leg.t0;
  const pos = legPosition(leg, tl);
  let heading = j.front;
  let velY = 0;
  let onGround = true;
  let speed = 0;
  let airTime = 0;
  let phase = walkedBefore(j, i) * PHASE_RATE;
  switch (leg.kind) {
    case "walk": {
      speed = WALK;
      phase = (leg.dist0 + Math.min(tl * WALK, leg.len)) * PHASE_RATE;
      const p0 = whereAt(j, tm - LOOK), p1 = whereAt(j, tm + LOOK);
      if (horizontal(p0, p1) > 0.05) heading = Math.atan2(p1.x - p0.x, p1.z - p0.z);
      else {
        // barely moving over the look span (never on the real journey): face along the stretch he is on
        const { seg } = alongPath(leg.path, tl * WALK);
        if (seg > 0) heading = Math.atan2(leg.path[seg].x - leg.path[seg - 1].x, leg.path[seg].z - leg.path[seg - 1].z);
      }
      break;
    }
    case "pause": {
      const span = leg.t1 - leg.t0;
      const ease = Math.min(TURN, span / 2);
      const left = span - tl;
      if (tl < ease) heading = leg.inHeading + wrapTurn(leg.inHeading, j.front) * smoothstep(tl / ease);
      else if (left < ease) heading = j.front + wrapTurn(j.front, leg.outHeading) * smoothstep(1 - left / ease);
      break;
    }
    case "arc": {
      onGround = false;
      airTime = Math.min(tl, leg.t1 - leg.t0);
      velY = leg.vel.y - G * airTime;
      if (horizontal(leg.from, leg.to) > 0.05) heading = Math.atan2(leg.to.x - leg.from.x, leg.to.z - leg.from.z);
      // a hop straight up into a cart: face the way the next leg (the ride) sets off
      else heading = legHeading(j.legs[(i + 1) % j.legs.length], false) ?? j.front;
      break;
    }
    case "rail":
      heading = railHeading(leg, tl);
      break;
  }
  return { leg: i, tLeg: tl, pos, velY, onGround, heading, speed, phase, airTime, sinceLanding: sinceArc(j, i, tm) };
}

/** Ezra standing still on the hero island's middle, facing the camera (reduced motion). */
export function restPose(j: Journey): EzraPose {
  return { leg: 0, tLeg: 0, pos: copy(j.middles[0]), velY: 0, onGround: true, heading: j.front, speed: 0, phase: 0, airTime: 0, sinceLanding: Infinity };
}
