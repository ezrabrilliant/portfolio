import { describe, expect, it } from "vitest";
import { milestones, worldProjects } from "@/config/portfolio";
import { buildLayout } from "@/world/engine/gen/layout";
import type { Crossing, IslandPlacement } from "@/world/engine/gen/layout";
import { mulberry32 } from "@/world/engine/gen/rng";
import { buildWorld } from "@/world/engine/worldBuild";
import { characterCollides, DEFAULT_PARAMS } from "@/world/engine/physics/character";
import { ColliderSet } from "@/world/engine/physics/colliders";
import { rampHeight } from "@/world/engine/physics/ramps";
import { positionAt, solveLaunch } from "@/world/engine/traversal/ballistic";
import { railPoint, railTangent, rideProgress } from "@/world/engine/traversal/rail";
import type { Vec3 } from "@/world/engine/types";
import { blockId } from "@/world/engine/voxel/blocks";
import { VoxelGrid } from "@/world/engine/voxel/grid";
import { ISLANDS } from "@/world/scene/islands";
import { islandColliders } from "@/world/scene/islands/colliders";
import { stampCrossings } from "@/world/scene/crossings/stamp";
import { bridgeRamp, cartDuration, cartRail, padPair } from "@/world/scene/crossings/geometry";
import { SEAT } from "@/world/scene/crossings/ride";
import { stampMilestones } from "@/world/scene/milestones/stamp";
import { milestoneSpotsFor, pillarCollider } from "@/world/scene/milestones/placement";
import { landingColumn } from "@/world/scene/modes";
import { END_PAUSE, PAD_APEX, WALK, buildJourney, islandPath, restPose, sampleJourney } from "./journey";
import type { Journey, JourneyWorld, Leg } from "./journey";

// the world as World.tsx builds it (gold.test.ts does the same)
const layout = buildLayout(worldProjects);
const years = milestones.map((m) => m.year);
const built = buildWorld(
  layout,
  [...layout.islands.map((p) => (g: Parameters<NonNullable<(typeof ISLANDS)[string]["stamp"]>>[0]) => ISLANDS[p.id]?.stamp?.(g, p)), (g) => stampCrossings(g, layout), (g) => stampMilestones(g, layout, years)],
  [...layout.islands.flatMap((p) => islandColliders(p.id, p)), ...milestoneSpotsFor(layout, years).map(pillarCollider)],
  layout.crossings.filter((c) => c.kind === "bridge").map((c) => bridgeRamp(c.a, c.b)),
);
const FRONT = 0.3;
const j = buildJourney(built, layout, FRONT);
const g = DEFAULT_PARAMS.gravity;
const byId = (id: string) => layout.islands.find((i) => i.id === id)!;

const dist = (p: Vec3, q: Vec3) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
const same = (p: Vec3, q: Vec3, eps = 1e-9) => dist(p, q) <= eps;
/** The smaller angle between two headings. */
const turn = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const pos = (t: number) => sampleJourney(j, t).pos;
const mid = (l: Leg) => (l.t0 + l.t1) / 2;

function legStart(l: Leg): Vec3 {
  if (l.kind === "walk") return l.path[0];
  if (l.kind === "pause") return l.at;
  if (l.kind === "arc") return l.from;
  const p = railPoint(l.rail, l.reverse ? 1 : 0);
  return { x: p.x, y: p.y + SEAT, z: p.z };
}
function legEnd(l: Leg): Vec3 {
  if (l.kind === "walk") return l.path[l.path.length - 1];
  if (l.kind === "pause") return l.at;
  if (l.kind === "arc") return positionAt(l.from, l.vel, g, l.t1 - l.t0);
  const p = railPoint(l.rail, l.reverse ? 0 : 1);
  return { x: p.x, y: p.y + SEAT, z: p.z };
}

/**
 * Play's step-ups on the bridges (Ezra meets the higher island's grass): where a walk path climbs with no horizontal
 * travel, at the time he reaches it.
 */
function stepsOf(jr: Journey): Array<{ t: number; dy: number; leg: number }> {
  const out: Array<{ t: number; dy: number; leg: number }> = [];
  jr.legs.forEach((l, i) => {
    if (l.kind !== "walk") return;
    let d = 0;
    for (let k = 1; k < l.path.length; k++) {
      const p = l.path[k - 1], q = l.path[k];
      const h = Math.hypot(q.x - p.x, q.z - p.z);
      if (h < 1e-9 && Math.abs(q.y - p.y) > 1e-9) out.push({ t: l.t0 + d / WALK, dy: Math.abs(q.y - p.y), leg: i });
      d += h;
    }
  });
  return out;
}
const steps = stepsOf(j);
/** The height of the steps Ezra takes between cycle times t and t + span (wrapping). */
function stepsWithin(t: number, span: number): number {
  const a = ((t % j.duration) + j.duration) % j.duration;
  return steps.filter((s) => (s.t >= a && s.t <= a + span) || (s.t + j.duration >= a && s.t + j.duration <= a + span)).reduce((sum, s) => sum + s.dy, 0);
}

/** The bridge walk legs: for each bridge, the way out (a → b) and the way back (b → a). */
function bridgeLegs(): Array<{ c: Crossing; leg: Leg & { kind: "walk" }; back: boolean }> {
  const out: Array<{ c: Crossing; leg: Leg & { kind: "walk" }; back: boolean }> = [];
  for (const c of layout.crossings.filter((x) => x.kind === "bridge")) {
    for (const l of j.legs) {
      if (l.kind !== "walk") continue;
      const first = l.path[0], last = l.path[l.path.length - 1];
      if (same(first, c.a) && same(last, c.b)) out.push({ c, leg: l, back: false });
      if (same(first, c.b) && same(last, c.a)) out.push({ c, leg: l, back: true });
    }
  }
  return out;
}

describe("buildJourney on the real world", () => {
  it("finds a path over every island: no straight-line fallbacks", () => {
    expect(j.fallbacks).toBe(0);
  });

  it("runs its legs end to end: no gaps in time, no gaps in space, and the cycle closes", () => {
    expect(j.legs[0].t0).toBe(0);
    for (let i = 0; i + 1 < j.legs.length; i++) {
      expect(j.legs[i].t1).toBe(j.legs[i + 1].t0);
      expect(dist(legEnd(j.legs[i]), legStart(j.legs[i + 1])), `leg ${i} (${j.legs[i].kind}) → ${j.legs[i + 1].kind}`).toBeLessThanOrEqual(1e-6);
    }
    expect(j.legs[j.legs.length - 1].t1).toBe(j.duration);
    expect(dist(legEnd(j.legs[j.legs.length - 1]), legStart(j.legs[0]))).toBeLessThanOrEqual(1e-6);
  });

  it("moves continuously: at 60 frames a second, never more than half a block between frames", () => {
    let prev = pos(0);
    let worst = 0;
    for (let t = 1 / 60; t <= j.duration; t += 1 / 60) {
      const p = pos(t);
      worst = Math.max(worst, dist(p, prev));
      prev = p;
    }
    expect(worst).toBeLessThanOrEqual(0.5);
    expect(dist(pos(j.duration - 1e-6), pos(0))).toBeLessThanOrEqual(1e-4);
  });

  it("walks at Play's walking speed, 4.5 blocks a second, measured horizontally", () => {
    expect(WALK).toBe(4.5);
    const walks = j.legs.filter((l) => l.kind === "walk");
    expect(walks.length).toBeGreaterThan(0);
    for (const l of walks) expect(Math.abs(l.len / (l.t1 - l.t0) - 4.5)).toBeLessThanOrEqual(1e-9);
  });

  it("crosses every island's middle, out in tour order and back in reverse", () => {
    expect(j.middles).toHaveLength(layout.tourOrder.length);
    layout.tourOrder.forEach((id, i) => {
      const island = byId(id);
      const m = landingColumn(built.blocked, island, { x: island.origin.x + 0.5, z: island.origin.z + 0.5 });
      expect(j.middles[i]).toEqual({ x: m.x, y: island.origin.y + 1, z: m.z });
    });
    // the middles he stands on as each leg starts (and as the last ends), in order, without repeats
    const seen: number[] = [];
    const visit = (t: number) => {
      const p = pos(t);
      const k = j.middles.findIndex((m) => dist(m, p) <= 0.01);
      if (k >= 0 && seen[seen.length - 1] !== k) seen.push(k);
    };
    for (const l of j.legs) visit(l.t0);
    visit(j.duration - 1e-9);
    const n = j.middles.length;
    const out = Array.from({ length: n }, (_, i) => i);
    expect(seen).toEqual([...out, ...out.slice(0, -1).reverse()]);
  });

  it("pauses twice for 3 s: on the hero island as the cycle starts, and on the Workshop", () => {
    expect(END_PAUSE).toBe(3);
    const pauses = j.legs.filter((l) => l.kind === "pause");
    expect(pauses).toHaveLength(2);
    for (const p of pauses) expect(p.t1 - p.t0).toBeCloseTo(3, 5);
    expect(j.legs[0].kind).toBe("pause");
    expect(j.legs[0].t0).toBe(0);
    expect(same((pauses[0] as Leg & { kind: "pause" }).at, j.middles[0])).toBe(true);
    expect(same((pauses[1] as Leg & { kind: "pause" }).at, j.middles[j.middles.length - 1])).toBe(true);
  });

  it("never walks or stands inside a block or a prop", () => {
    const hits: string[] = [];
    j.legs.forEach((l, i) => {
      if (l.kind !== "walk" && l.kind !== "pause") return;
      for (let t = l.t0; t < l.t1; t += 0.05) {
        const p = pos(t);
        if (characterCollides(built.grid.isSolid, p.x, p.y, p.z, DEFAULT_PARAMS, built.props)) hits.push(`leg ${i} at ${t.toFixed(2)}`);
      }
    });
    expect(hits).toEqual([]);
  });

  it("walks the bridges as Play does: on the ramp where it is clear, on the higher island's grass where the ramp runs into it", () => {
    const legs = bridgeLegs();
    expect(legs).toHaveLength(2 * layout.crossings.filter((c) => c.kind === "bridge").length);
    for (const { c, leg } of legs) {
      const ramp = bridgeRamp(c.a, c.b);
      const hi = Math.max(c.a.y, c.b.y);
      for (let t = leg.t0 + 0.01; t < leg.t1; t += 0.02) {
        const p = pos(t);
        const r = rampHeight(ramp, p.x, p.z)!;
        const clear = !characterCollides(built.grid.isSolid, p.x, r, p.z, DEFAULT_PARAMS, built.props);
        expect(Math.abs(p.y - (clear ? r : hi)), `${c.from} → ${c.to} at ${t.toFixed(2)}`).toBeLessThanOrEqual(1e-6);
      }
    }
  });

  // the largest is Gtid → Petak Umpet's, 0.422 (the ramp is 9.3 blocks long and climbs 1; Play steps the same)
  it("steps between a ramp and the higher island's grass by under 0.43 blocks, only on the bridges", () => {
    expect(steps.length).toBeGreaterThan(0);
    expect(Math.max(...steps.map((s) => s.dy))).toBeLessThan(0.43);
    const onBridges = new Set<Leg>(bridgeLegs().map((b) => b.leg));
    for (const s of steps) expect(onBridges.has(j.legs[s.leg])).toBe(true);
  });

  it("rides each minecart on the Minecart's own rail object, seated on it, out and back", () => {
    const carts = layout.crossings.filter((c) => c.kind === "minecart");
    const rails = j.legs.filter((l) => l.kind === "rail");
    expect(rails).toHaveLength(2 * carts.length);
    for (const c of carts) {
      const rail = cartRail(c, byId(c.from), byId(c.to), built.blocked);
      const rides = rails.filter((l) => l.rail === rail);
      expect(rides.map((l) => l.reverse)).toEqual([false, true]);
      for (const l of rides) {
        expect(l.rail).toBe(rail);
        expect(l.t1 - l.t0).toBeCloseTo(cartDuration(rail), 9);
        const t = mid(l);
        const u = rideProgress(t - l.t0, cartDuration(rail));
        const r = railPoint(rail, l.reverse ? 1 - u : u);
        expect(dist(pos(t), { x: r.x, y: r.y + SEAT, z: r.z })).toBeLessThanOrEqual(1e-6);
      }
    }
  });

  it("bounces from pad to pad on Play's arc (apex 3), out and back", () => {
    expect(PAD_APEX).toBe(3);
    const c = layout.crossings.find((x) => x.kind === "bouncePads")!;
    expect(`${c.from}>${c.to}`).toBe("orbit-store>ezra-bot");
    const { a, b } = padPair(c, byId(c.from), byId(c.to));
    const arcs = j.legs.filter((l) => l.kind === "arc");
    for (const [from, to] of [[a, b], [b, a]] as const) {
      const arc = arcs.filter((l) => same(l.from, from) && same(l.to, to));
      expect(arc).toHaveLength(1);
      const { vel, time } = solveLaunch(from, to, g, 3);
      expect(arc[0].vel.x).toBeCloseTo(vel.x, 9);
      expect(arc[0].vel.y).toBeCloseTo(vel.y, 9);
      expect(arc[0].vel.z).toBeCloseTo(vel.z, 9);
      expect(arc[0].t1 - arc[0].t0).toBeCloseTo(time, 9);
      expect(dist(legEnd(arc[0]), to)).toBeLessThanOrEqual(1e-6);
      const s = sampleJourney(j, mid(arc[0]));
      expect(s.onGround).toBe(false);
      expect(s.velY).toBeCloseTo(vel.y - g * (mid(arc[0]) - arc[0].t0), 9);
      expect(s.airTime).toBeCloseTo(mid(arc[0]) - arc[0].t0, 9);
    }
  });

  it("faces the camera in the pauses, along each bridge, and along the rail the way the cart goes", () => {
    for (const l of j.legs.filter((x) => x.kind === "pause")) expect(turn(sampleJourney(j, mid(l)).heading, FRONT)).toBeLessThanOrEqual(1e-9);
    for (const { c, leg, back } of bridgeLegs()) {
      const [p, q] = back ? [c.b, c.a] : [c.a, c.b];
      expect(turn(sampleJourney(j, mid(leg)).heading, Math.atan2(q.x - p.x, q.z - p.z)), `${c.from} → ${c.to}${back ? " (back)" : ""}`).toBeLessThanOrEqual(0.01);
    }
    for (const l of j.legs) {
      if (l.kind !== "rail") continue;
      for (const f of [0.1, 0.5, 0.9]) {
        const t = l.t0 + (l.t1 - l.t0) * f;
        const u = rideProgress(t - l.t0, l.t1 - l.t0);
        const tan = railTangent(l.rail, l.reverse ? 1 - u : u);
        const s = l.reverse ? -1 : 1;
        expect(turn(sampleJourney(j, t).heading, Math.atan2(tan.x * s, tan.z * s))).toBeLessThanOrEqual(1e-9);
      }
    }
  });

  it("gives a walking pose on walks and a still one elsewhere", () => {
    for (const l of j.legs) {
      const s = sampleJourney(j, mid(l));
      expect(s.speed).toBe(l.kind === "walk" ? 4.5 : 0);
      expect(s.onGround).toBe(l.kind !== "arc");
      expect(s.leg).toBe(j.legs.indexOf(l));
      expect(s.sinceLanding).toBeGreaterThanOrEqual(0);
    }
    // the walk phase runs at Play's animPhase rate: 1.7 per block walked
    const w = j.legs.find((l) => l.kind === "walk")! as Leg & { kind: "walk" };
    expect(sampleJourney(j, mid(w)).phase).toBeCloseTo((w.dist0 + w.len / 2) * 1.7, 9);
  });

  it("stands Ezra on the hero island's middle, facing the camera, for the rest pose", () => {
    const r = restPose(j);
    expect(same(r.pos, j.middles[0])).toBe(true);
    expect(r.onGround).toBe(true);
    expect(r.speed).toBe(0);
    expect(r.heading).toBe(FRONT);
    expect(r.tLeg).toBe(0);
  });

  it("says how far into its leg each pose is (Window view's rides are timed by it)", () => {
    for (const l of j.legs) expect(sampleJourney(j, mid(l)).tLeg).toBeCloseTo(mid(l) - l.t0, 9);
    expect(sampleJourney(j, j.duration + 0.5).tLeg).toBeCloseTo(0.5, 9);
  });

  it("treats a clock that is not a finite number as the cycle's start, so nothing it gives is NaN", () => {
    const start = sampleJourney(j, 0);
    for (const t of [NaN, Infinity, -Infinity]) {
      const s = sampleJourney(j, t);
      expect(s, `t = ${t}`).toEqual(start);
      expect(Number.isNaN(s.sinceLanding)).toBe(false);
    }
  });

  describe("Review Focus 4: real clock values, read a few ms apart in two windows", () => {
    // the fastest Ezra really moves (sampled every ms), leaving out the instants he steps up onto a bridge's island
    let top = 0;
    for (let t = 0; t < j.duration; t += 0.001) {
      if (stepsWithin(t, 0.001) > 0) continue;
      top = Math.max(top, dist(pos(t), pos(t + 0.001)) / 0.001);
    }
    const bound = 0.004 * top + 0.005;

    it("puts Ezra in the same place a whole cycle later, and never jumps between two reads 4 ms apart", () => {
      expect(top).toBeGreaterThan(WALK);
      const rand = mulberry32(20261217);
      for (let k = 0; k < 1000; k++) {
        const t = 1.7e9 + rand() * 0.2e9;
        const p = sampleJourney(j, t).pos;
        expect(dist(sampleJourney(j, t + j.duration).pos, p)).toBeLessThanOrEqual(1e-6);
        // a bridge's step up, if one falls between the two reads, is the only extra allowed (tested above: ≤ 0.42)
        expect(dist(sampleJourney(j, t + 0.004).pos, p), `t = ${t}`).toBeLessThanOrEqual(bound + stepsWithin(t, 0.004));
      }
    });

    it("has no jump at any seam between legs", () => {
      j.legs.forEach((l, i) => {
        expect(dist(pos(l.t0 - 0.001), pos(l.t0 + 0.001)), `seam before leg ${i} (${l.kind})`).toBeLessThanOrEqual(bound);
      });
    });
  });
});

describe("islandPath on a synthetic world", () => {
  /** A 9 × 9 stone floor at y 0, with a wall at x = 4 (y 1–2) that is open only at z = 6, unless `closed`. */
  const world = (closed: boolean): JourneyWorld => {
    const grid = new VoxelGrid();
    const stone = blockId("stone");
    for (let x = 0; x <= 8; x++) for (let z = 0; z <= 8; z++) grid.set(x, 0, z, stone);
    for (let z = 0; z <= 8; z++) {
      if (z === 6 && !closed) continue;
      for (let y = 1; y <= 2; y++) grid.set(4, y, z, stone);
    }
    return { grid, props: new ColliderSet([]), blocked: grid.isSolid };
  };
  const island: IslandPlacement = { id: "test", kind: "mini", district: "web", origin: { x: 4, y: 0, z: 4 }, radius: 4, depth: 1, seed: 1 };
  const from = { x: 1.5, y: 1, z: 1.5 };
  const to = { x: 7.5, y: 1, z: 1.5 };

  it("walks around the wall through its gap, every segment clear", () => {
    const w = world(false);
    const { path, fallback } = islandPath(w, island, from, to);
    expect(fallback).toBe(false);
    expect(path[0]).toEqual(from);
    expect(path[path.length - 1]).toEqual(to);
    let through = false;
    for (let k = 1; k < path.length; k++) {
      const p = path[k - 1], q = path[k];
      if ((p.x - 4.5) * (q.x - 4.5) <= 0 && p.x !== q.x) {
        const z = p.z + ((4.5 - p.x) / (q.x - p.x)) * (q.z - p.z);
        if (z >= 6 && z <= 7) through = true;
      }
      const n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.05);
      for (let i = 0; i <= n; i++) {
        const f = i / n;
        expect(characterCollides(w.grid.isSolid, p.x + (q.x - p.x) * f, p.y + (q.y - p.y) * f, p.z + (q.z - p.z) * f, DEFAULT_PARAMS, w.props)).toBe(false);
      }
    }
    expect(through).toBe(true);
  });

  it("falls back to the straight line, and says so, when the gap is closed", () => {
    const { path, fallback } = islandPath(world(true), island, from, to);
    expect(fallback).toBe(true);
    expect(path).toEqual([from, to]);
  });
});
