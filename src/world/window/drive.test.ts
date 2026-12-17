import { describe, expect, it } from "vitest";
import { milestones, worldProjects } from "@/config/portfolio";
import { buildLayout } from "@/world/engine/gen/layout";
import { createCharacter, DEFAULT_PARAMS } from "@/world/engine/physics/character";
import { solveLaunch } from "@/world/engine/traversal/ballistic";
import { railPoint } from "@/world/engine/traversal/rail";
import type { Rail } from "@/world/engine/traversal/rail";
import type { Vec3 } from "@/world/engine/types";
import { buildWorld } from "@/world/engine/worldBuild";
import type { Ride } from "@/world/state/runtime";
import { ISLANDS } from "@/world/scene/islands";
import { islandColliders } from "@/world/scene/islands/colliders";
import { HOP_APEX, SEAT } from "@/world/scene/crossings/ride";
import { bridgeRamp } from "@/world/scene/crossings/geometry";
import { stampCrossings } from "@/world/scene/crossings/stamp";
import { stampMilestones } from "@/world/scene/milestones/stamp";
import { milestoneSpotsFor, pillarCollider } from "@/world/scene/milestones/placement";
import { HOP_TURN_RATE, STEP_LAG, driveEzra, restoreEzra, snapshotEzra } from "./drive";
import type { EzraRuntime } from "./drive";
import { frontHeading } from "./fit";
import { buildJourney, sampleJourney } from "./journey";
import type { EzraPose, Journey, Leg } from "./journey";

const G = DEFAULT_PARAMS.gravity;
const seatOn = (rail: Rail, u: number): Vec3 => {
  const p = railPoint(rail, u);
  return { x: p.x, y: p.y + SEAT, z: p.z };
};

// A small journey by hand: a pause, a walk with a step up of 0.4 at x = 2 (as a bridge's ramp meets the grass), a hop
// into a cart that sets off at right angles to the walk, the ride, a hop out, a walk, a pause
const rail: Rail = { points: [{ x: 5, y: 2, z: 0 }, { x: 5, y: 3, z: 5 }, { x: 5, y: 2, z: 10 }] };
const station = { x: 4.5, y: 1.4, z: 0 };
const exit = { x: 6, y: 1, z: 11 };
const exitHeading = 0.7;
/** A leg without its times, kind by kind. */
type Body<L> = L extends unknown ? Omit<L, "t0" | "t1"> : never;
function handMade(): Journey {
  const legs: Leg[] = [];
  let t = 0;
  const push = (leg: Body<Leg>, span: number) => {
    legs.push({ ...leg, t0: t, t1: t + span } as Leg);
    t += span;
  };
  push({ kind: "pause", at: { x: 0, y: 1, z: 0 }, inHeading: Math.PI / 2, outHeading: Math.PI / 2 }, 1);
  push({ kind: "walk", path: [{ x: 0, y: 1, z: 0 }, { x: 2, y: 1, z: 0 }, { x: 2, y: 1.4, z: 0 }, station], dist0: 0, len: 4.5 }, 1);
  const hopIn = solveLaunch(station, seatOn(rail, 0), G, HOP_APEX);
  push({ kind: "arc", from: station, to: seatOn(rail, 0), vel: hopIn.vel }, hopIn.time);
  push({ kind: "rail", rail, reverse: false, exit, exitHeading }, 4);
  const hopOut = solveLaunch(seatOn(rail, 1), exit, G, HOP_APEX);
  push({ kind: "arc", from: seatOn(rail, 1), to: exit, vel: hopOut.vel }, hopOut.time);
  push({ kind: "walk", path: [exit, { x: 6, y: 1, z: 15.5 }], dist0: 4.5, len: 4.5 }, 1);
  push({ kind: "pause", at: { x: 6, y: 1, z: 15.5 }, inHeading: 0, outHeading: Math.PI }, 1);
  return { legs, duration: t, front: 0.3, fallbacks: 0, middles: [{ x: 0, y: 1, z: 0 }, { x: 6, y: 1, z: 15.5 }] };
}
const j = handMade();
const [, , hopIn, ride, hopOut] = j.legs;

function fakeRuntime(): EzraRuntime {
  return {
    player: createCharacter({ x: 0, y: 1, z: 0 }),
    heading: 0, seated: true, standUp: 0, ride: null, speed: 0, moving: false, animPhase: 0, landTimer: 0, airTime: 99,
    teeter: 0, stepOffset: 0, dropping: false, hidden: false, cameraPos: { x: 0, y: 0, z: 0 },
  };
}
const pose = (over: Partial<EzraPose>): EzraPose => ({
  leg: 1, tLeg: 0, pos: { x: 0, y: 1, z: 0 }, velY: 0, onGround: true, heading: 0, speed: 0, phase: 0, airTime: 0, sinceLanding: Infinity, ...over,
});
/** The smaller angle between two headings. */
const turn = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

describe("driveEzra", () => {
  it("a walk: standing on his feet at the pose, walking at Play's speed", () => {
    const rt = fakeRuntime();
    rt.ride = { kind: "arc", t: 0, from: station, to: station, vel: { x: 0, y: 0, z: 0 }, time: 1 };
    rt.hidden = true;
    rt.teeter = 0.2;
    rt.standUp = 0.5;
    const p = pose({ leg: 1, tLeg: 0.2, pos: { x: 0.9, y: 1, z: 0 }, heading: 1.4, speed: 4.5, phase: 1.53, sinceLanding: 0.05 });
    driveEzra(rt, j, p, new Map());
    expect(rt.ride).toBeNull();
    expect(rt.seated).toBe(false);
    expect(rt.hidden).toBe(false);
    expect(rt.standUp).toBe(0);
    expect(rt.teeter).toBe(0);
    expect(rt.dropping).toBe(false);
    expect(rt.player.pos).toEqual(p.pos);
    expect(rt.player.pos).not.toBe(p.pos);
    expect(rt.player.onGround).toBe(true);
    expect(rt.heading).toBe(1.4);
    expect(rt.speed).toBe(4.5);
    expect(rt.moving).toBe(true);
    expect(rt.animPhase).toBe(1.53);
    expect(rt.landTimer).toBeCloseTo(0.14 - 0.05, 12);
  });

  it("long after a landing there is no landing pose; standing still in a pause he is not moving", () => {
    const rt = fakeRuntime();
    driveEzra(rt, j, pose({ leg: 0, tLeg: 0.5, speed: 0, sinceLanding: Infinity }), new Map());
    expect(rt.landTimer).toBe(0);
    expect(rt.moving).toBe(false);
    expect(rt.speed).toBe(0);
  });

  it("a rail pose rides Play's cart ride on the leg's own rail, one ride object for the whole leg", () => {
    const rt = fakeRuntime();
    const rides = new Map<number, Ride>();
    driveEzra(rt, j, pose({ leg: 3, tLeg: 1.25, pos: seatOn(rail, 0.3) }), rides);
    expect(rt.ride).toEqual({ kind: "rail", t: 1.25, duration: ride.t1 - ride.t0, rail, reverse: false, exit, exitHeading });
    const first = rt.ride;
    expect(first?.kind === "rail" && first.rail).toBe(rail); // the Minecart finds its ride by the rail's identity
    driveEzra(rt, j, pose({ leg: 3, tLeg: 2.5, pos: seatOn(rail, 0.6) }), rides);
    expect(rt.ride).toBe(first);
    expect(rt.ride?.t).toBe(2.5);
    expect(rt.moving).toBe(true);
    expect(rt.speed).toBe(0);
  });

  it("an arc pose is Play's arc ride, airborne with the arc's vertical speed", () => {
    const rt = fakeRuntime();
    const rides = new Map<number, Ride>();
    const leg = hopOut as Extract<Leg, { kind: "arc" }>;
    driveEzra(rt, j, pose({ leg: 4, tLeg: 0.1, onGround: false, velY: 1.7, airTime: 0.1, pos: { x: 5.5, y: 2.6, z: 10.5 } }), rides);
    expect(rt.ride).toEqual({ kind: "arc", t: 0.1, from: leg.from, to: leg.to, vel: leg.vel, time: leg.t1 - leg.t0 });
    expect(rt.player.onGround).toBe(false);
    expect(rt.player.vel.y).toBe(1.7);
    expect(rt.airTime).toBe(0.1);
    const first = rt.ride;
    driveEzra(rt, j, pose({ leg: 4, tLeg: 0.2, onGround: false, velY: -1.3, airTime: 0.2 }), rides);
    expect(rt.ride).toBe(first);
    expect(rt.ride?.t).toBe(0.2);
    // the ride is a copy: nothing that moves it can move the journey
    expect(rt.ride?.kind === "arc" && rt.ride.from).not.toBe(leg.from);
    // a different leg is a different ride
    driveEzra(rt, j, pose({ leg: 2, tLeg: 0.1, onGround: false }), rides);
    expect(rt.ride).not.toBe(first);
  });

  it("the hop into a cart turns him from the walk's way to the ride's, at Play's rate, with no snap", () => {
    const rt = fakeRuntime();
    const from = sampleJourney(j, hopIn.t0 - 1e-6).heading;
    const to = sampleJourney(j, ride.t0).heading;
    expect(turn(from, to)).toBeGreaterThan(1.4); // the walk heads along +x, the ride sets off along +z
    driveEzra(rt, j, sampleJourney(j, hopIn.t0), new Map());
    expect(turn(rt.heading, from)).toBeLessThan(1e-9);
    driveEzra(rt, j, sampleJourney(j, hopIn.t0 + 0.2), new Map());
    expect(turn(rt.heading, from)).toBeCloseTo(turn(from, to) * (1 - Math.exp(-HOP_TURN_RATE * 0.2)), 9);
  });

  it("the hop out of a cart turns him toward the ride's exit heading at Play's rate (PlayerController's dampAngle)", () => {
    const rt = fakeRuntime();
    const from = sampleJourney(j, hopOut.t0 - 1e-6).heading; // the rail's end
    driveEzra(rt, j, sampleJourney(j, hopOut.t0), new Map());
    expect(turn(rt.heading, from)).toBeLessThan(1e-9);
    driveEzra(rt, j, sampleJourney(j, hopOut.t0 + 0.1), new Map());
    expect(turn(rt.heading, from)).toBeCloseTo(turn(from, exitHeading) * (1 - Math.exp(-HOP_TURN_RATE * 0.1)), 9);
  });

  it("a step up on a walk lowers the model by the step, as Play's (Ezra.tsx then eases it back)", () => {
    const rt = fakeRuntime();
    const rides = new Map<number, Ride>();
    driveEzra(rt, j, pose({ leg: 1, pos: { x: 1.95, y: 1, z: 0 } }), rides);
    expect(rt.stepOffset).toBe(0);
    driveEzra(rt, j, pose({ leg: 1, pos: { x: 2.03, y: 1.4, z: 0 } }), rides);
    expect(rt.stepOffset).toBeCloseTo(-0.4, 12);
    // on along the same stretch: no second step
    driveEzra(rt, j, pose({ leg: 1, pos: { x: 2.1, y: 1.4, z: 0 } }), rides);
    expect(rt.stepOffset).toBeCloseTo(-0.4, 12);
    // never more than Play's lag below the body
    rt.stepOffset = -1.1;
    driveEzra(rt, j, pose({ leg: 1, pos: { x: 1.9, y: 1, z: 0 } }), rides);
    driveEzra(rt, j, pose({ leg: 1, pos: { x: 2, y: 1.4, z: 0 } }), rides);
    expect(rt.stepOffset).toBe(-STEP_LAG);
  });

  it("no step offset walking back down the step, nor on a jump from far away (the first frame)", () => {
    const rt = fakeRuntime();
    driveEzra(rt, j, pose({ leg: 1, pos: { x: 2.05, y: 1.4, z: 0 } }), new Map());
    driveEzra(rt, j, pose({ leg: 1, pos: { x: 1.95, y: 1, z: 0 } }), new Map());
    expect(rt.stepOffset).toBe(0);
    rt.player.pos = { x: -3, y: 1, z: 0 };
    driveEzra(rt, j, pose({ leg: 1, pos: { x: 2.05, y: 1.4, z: 0 } }), new Map());
    expect(rt.stepOffset).toBe(0);
  });
});

describe("driveEzra on the real journey", () => {
  // the world as World.tsx builds it (journey.test.ts and gold.test.ts do the same)
  const layout = buildLayout(worldProjects);
  const years = milestones.map((m) => m.year);
  const built = buildWorld(
    layout,
    [...layout.islands.map((p) => (g: Parameters<NonNullable<(typeof ISLANDS)[string]["stamp"]>>[0]) => ISLANDS[p.id]?.stamp?.(g, p)), (g) => stampCrossings(g, layout), (g) => stampMilestones(g, layout, years)],
    [...layout.islands.flatMap((p) => islandColliders(p.id, p)), ...milestoneSpotsFor(layout, years).map(pillarCollider)],
    layout.crossings.filter((c) => c.kind === "bridge").map((c) => bridgeRamp(c.a, c.b)),
  );
  const real = buildJourney(built, layout, frontHeading(layout));

  it("never snaps his heading: at 60 frames a second he turns at most 12° a frame, where the journey's own jumps by 50°", () => {
    const rt = fakeRuntime();
    const rides = new Map<number, Ride>();
    const dt = 1 / 60;
    let rawTop = 0, top = 0, at = 0;
    let raw = sampleJourney(real, -dt).heading;
    driveEzra(rt, real, sampleJourney(real, -dt), rides);
    let drawn = rt.heading;
    // round the whole cycle and over its seam
    for (let t = 0; t <= real.duration + dt; t += dt) {
      const p = sampleJourney(real, t);
      driveEzra(rt, real, p, rides);
      rawTop = Math.max(rawTop, turn(raw, p.heading));
      if (turn(drawn, rt.heading) > top) [top, at] = [turn(drawn, rt.heading), t];
      raw = p.heading;
      drawn = rt.heading;
    }
    expect(rawTop).toBeGreaterThan((50 * Math.PI) / 180);
    expect(top, `at t = ${at}`).toBeLessThanOrEqual((12 * Math.PI) / 180);
  });

  it("lowers the model at each of the five steps up onto a bridge's island, by up to 0.422 blocks, and at nothing else", () => {
    const rt = fakeRuntime();
    const rides = new Map<number, Ride>();
    const rises: number[] = [];
    for (let t = 0; t < real.duration; t += 1 / 60) {
      driveEzra(rt, real, sampleJourney(real, t), rides);
      if (rt.stepOffset < 0) rises.push(-rt.stepOffset);
      rt.stepOffset = 0;
    }
    expect(rises).toHaveLength(5);
    expect(Math.max(...rises)).toBeCloseTo(0.422, 3);
  });
});

describe("snapshotEzra / restoreEzra", () => {
  const fields = (rt: EzraRuntime) => structuredClone({ ...rt });

  it("gives back every field exactly after Window view has driven him, with nothing shared with the snapshot", () => {
    const rt = fakeRuntime();
    Object.assign(rt, { heading: 2.2, seated: true, standUp: 0.3, speed: 1, moving: true, animPhase: 12.5, landTimer: 0.05, airTime: 3, teeter: 0.1, stepOffset: -0.2, dropping: true, hidden: true });
    rt.player.pos = { x: 1, y: 2, z: 3 };
    rt.player.vel = { x: 4, y: 5, z: 6 };
    rt.player.lastSafe = { x: 7, y: 8, z: 9 };
    rt.player.onGround = true;
    rt.player.locked = true;
    rt.cameraPos = { x: -1, y: -2, z: -3 };
    const before = fields(rt);
    const own = { player: rt.player, pos: rt.player.pos, cameraPos: rt.cameraPos };
    const s = snapshotEzra(rt);
    const rides = new Map<number, Ride>();
    driveEzra(rt, j, sampleJourney(j, ride.t0 + 1), rides);
    driveEzra(rt, j, sampleJourney(j, hopOut.t0 + 0.1), rides);
    rt.cameraPos.x = 500;
    restoreEzra(rt, s);
    expect(fields(rt)).toEqual(before);
    expect(rt.ride).toBeNull();
    // the runtime keeps its own objects, so code holding runtime.player keeps seeing him
    expect(rt.player).toBe(own.player);
    expect(rt.player.pos).toBe(own.pos);
    expect(rt.cameraPos).toBe(own.cameraPos);
    // and none of them is the snapshot's: changing either leaves the other alone
    for (const k of ["pos", "vel", "lastSafe"] as const) expect(rt.player[k]).not.toBe(s.player[k]);
    expect(rt.cameraPos).not.toBe(s.cameraPos);
    s.player.pos.x = 99;
    s.cameraPos.x = 99;
    expect(rt.player.pos.x).toBe(1);
    expect(rt.cameraPos.x).toBe(-1);
    rt.player.vel.x = 42;
    expect(s.player.vel.x).toBe(4);
  });

  it("gives back a ride in progress as a copy on the same rail", () => {
    const rt = fakeRuntime();
    rt.ride = { kind: "rail", t: 1, duration: 4, rail, reverse: true, exit: { ...exit }, exitHeading: 1 };
    const s = snapshotEzra(rt);
    rt.ride = null;
    restoreEzra(rt, s);
    const back = rt.ride as Ride | null;
    expect(back).toEqual(s.ride);
    expect(back).not.toBe(s.ride);
    expect(back?.kind === "rail" && back.rail).toBe(rail);
    expect(back?.kind === "rail" && back.exit).not.toBe(s.ride?.kind === "rail" && s.ride.exit);
  });
});
