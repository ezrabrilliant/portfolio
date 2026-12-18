import { beforeAll, describe, expect, it } from "vitest";
import { blockId } from "@/world/engine/voxel/blocks";
import { VoxelGrid } from "@/world/engine/voxel/grid";
import { createBall, kickBall, stepBall } from "./ball";

const ground = () => {
  const g = new VoxelGrid();
  for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) g.set(x, 0, z, blockId("grass"));
  for (let y = 1; y <= 2; y++) for (let z = -6; z <= 6; z++) g.set(5, y, z, blockId("stone"));
  return g;
};

describe("the plaza ball", () => {
  const g = ground();
  const w = { isSolid: g.isSolid, killY: -20 };

  it("settles on the grass", () => {
    const b = createBall({ x: 0.5, y: 3, z: 0.5 });
    for (let i = 0; i < 240; i++) stepBall(b, w, 1 / 60);
    expect(b.pos.y).toBeGreaterThan(1);
    expect(b.pos.y).toBeLessThan(1.3);
    expect(b.onGround).toBe(true);
  });

  it("is kicked away when Ezra runs into it, and only then", () => {
    const b = createBall({ x: 0.5, y: 1.25, z: 0.5 });
    expect(kickBall(b, { x: 0.5, y: 1, z: 0 }, { x: 0, y: 0, z: 0 })).toBe(false);
    expect(kickBall(b, { x: 0.5, y: 1, z: 0.9 }, { x: 0, y: 0, z: 4 })).toBe(false); // moving away from it
    expect(kickBall(b, { x: 0.5, y: 1, z: 0.1 }, { x: 0, y: 0, z: 4 })).toBe(true);
    expect(b.vel.z).toBeGreaterThan(4);
    expect(b.vel.y).toBeGreaterThan(0);
  });

  it("bounces off a wall instead of passing through", () => {
    const b = createBall({ x: 3.5, y: 1.25, z: 0.5 });
    b.vel.x = 6;
    for (let i = 0; i < 120; i++) stepBall(b, w, 1 / 60);
    expect(b.pos.x).toBeLessThan(5 - 0.2);
  });

  it("reports a fall off the world", () => {
    const b = createBall({ x: 20, y: 1, z: 20 });
    let fell = null;
    for (let i = 0; i < 200 && !fell; i++) fell = stepBall(b, w, 1 / 60);
    expect(fell).toBe("fell");
  });
});

describe("the ball on a slope (tilt)", () => {
  const g2 = ground();
  const settled = (): ReturnType<typeof createBall> => {
    const b = createBall({ x: 0.5, y: 1.25, z: 0.5 });
    for (let i = 0; i < 120; i++) stepBall(b, { isSolid: g2.isSolid, killY: -20 }, 1 / 60);
    return b;
  };
  const roll = (slope: { x: number; z: number }, dt: number, seconds: number) => {
    const b = settled();
    const w = { isSolid: g2.isSolid, killY: -20, slope };
    const from = { ...b.pos };
    for (let t = 0; t < seconds - 1e-9; t += dt) stepBall(b, w, dt);
    return { b, dx: b.pos.x - from.x, dz: b.pos.z - from.z };
  };

  it("rolls downhill, the same at 60 and 120 fps", () => {
    const a = roll({ x: 0, z: -0.3 }, 1 / 60, 1);
    const c = roll({ x: 0, z: -0.3 }, 1 / 120, 1);
    // a = 22 * 0.5 * 0.3 = 3.3, friction 1.6: 1.03 blocks in the first second
    expect(-a.dz).toBeGreaterThan(0.85);
    expect(-a.dz).toBeLessThan(1.2);
    expect(Math.abs(a.dx)).toBeLessThan(0.01);
    expect(Math.abs(c.dz / a.dz - 1)).toBeLessThan(0.05);
  });

  it("stays put on a slope below the start", () => {
    const b = settled();
    const before = { ...b.pos };
    const w = { isSolid: g2.isSolid, killY: -20, slope: { x: 0.06, z: 0 } };
    for (let i = 0; i < 120; i++) stepBall(b, w, 1 / 60);
    expect(b.pos).toEqual(before);
  });

  it("starts from rest on a slope at the start value", () => {
    const { dx } = roll({ x: 0.08, z: 0 }, 1 / 60, 2);
    expect(dx).toBeGreaterThan(0.3);
  });

  it("runs out of speed uphill on a slope too gentle to start it", () => {
    const b = settled();
    b.vel.x = -1; // kicked uphill
    const w = { isSolid: g2.isSolid, killY: -20, slope: { x: 0.06, z: 0 } };
    for (let i = 0; i < 600; i++) stepBall(b, w, 1 / 60);
    expect(b.vel.x).toBe(0);
    expect(b.pos.x).toBeLessThan(0.5 - 0.1);
    expect(b.pos.x).toBeGreaterThan(0.5 - 1.5);
  });

  it("does not roll in the air", () => {
    const b = createBall({ x: 0.5, y: 4, z: 0.5 });
    const w = { isSolid: g2.isSolid, killY: -20, slope: { x: 0.5, z: 0 } };
    stepBall(b, w, 1 / 60);
    expect(b.vel.x).toBe(0); // the previous step was not on the ground
  });

  it("holds still while held", () => {
    const b = settled();
    b.held = true;
    b.vel.x = 3;
    const before = { ...b.pos };
    for (let i = 0; i < 60; i++) expect(stepBall(b, { isSolid: g2.isSolid, killY: -20, slope: { x: 0.5, z: 0 } }, 1 / 60)).toBeNull();
    expect(b.pos).toEqual(before);
    expect(kickBall(b, { x: b.pos.x - 0.1, y: b.pos.y - 0.25, z: b.pos.z }, { x: 4, y: 0, z: 0 })).toBe(false);
    expect(createBall({ x: 0, y: 1, z: 0 }).held).toBe(false);
  });
});

describe("the island balls in the built world", () => {
  // the world as World.tsx builds it (islands, crossings, milestones, their colliders and the bridges' ramps), with the
  // seat it finds for Ezra; built once, in seconds
  let world: Awaited<ReturnType<typeof buildRealWorld>>;
  beforeAll(async () => {
    world = await buildRealWorld();
  }, 30_000);

  async function buildRealWorld() {
    const { buildLayout } = await import("@/world/engine/gen/layout");
    const { milestones, worldProjects } = await import("@/config/portfolio");
    const { buildWorld } = await import("@/world/engine/worldBuild");
    const { ISLANDS } = await import("@/world/scene/islands");
    const { islandColliders } = await import("@/world/scene/islands/colliders");
    const { stampCrossings } = await import("@/world/scene/crossings/stamp");
    const { bridgeRamp } = await import("@/world/scene/crossings/geometry");
    const { stampMilestones } = await import("@/world/scene/milestones/stamp");
    const { milestoneSpotsFor, pillarCollider } = await import("@/world/scene/milestones/placement");
    const { islandTop } = await import("@/world/scene/islands/types");
    const { tourStopFor } = await import("@/world/scene/islands/framing");
    const { findSeat } = await import("@/world/scene/ezra/seat");
    const layout = buildLayout(worldProjects);
    const years = milestones.map((m) => m.year);
    const built = buildWorld(
      layout,
      [...layout.islands.map((p) => (g: VoxelGrid) => ISLANDS[p.id]?.stamp?.(g, p)), (g: VoxelGrid) => stampCrossings(g, layout), (g: VoxelGrid) => stampMilestones(g, layout, years)],
      [...layout.islands.flatMap((p) => islandColliders(p.id, p)), ...milestoneSpotsFor(layout, years).map(pillarCollider)],
      layout.crossings.filter((c) => c.kind === "bridge").map((c) => bridgeRamp(c.a, c.b)),
    );
    const island = (id: string) => layout.islands.find((i) => i.id === id)!;
    const hero = island("hero");
    const top = islandTop(hero);
    const cam = tourStopFor(hero).camera;
    const seat = findSeat(built.shapes.hero!, hero.origin, { x: cam.x - top.x, z: cam.z - top.z }, built.blocked);
    return { built, island, seat };
  }

  /** The ball at `at` (island-local) after `seconds` of physics from its home, as IslandBall places and steps it. */
  async function settle(id: string, at: { x: number; z: number }, seconds: number) {
    const { worldOf } = await import("@/world/scene/islands/shared/local");
    const { built, island } = world;
    const home = worldOf(island(id), at.x, 0.25, at.z);
    const b = createBall(home);
    const w = { isSolid: built.grid.isSolid, props: built.props, ramps: built.ramps, killY: -60 };
    for (let i = 0; i < seconds * 60; i++) stepBall(b, w, 1 / 60);
    return { b, home };
  }

  it("rests at home on the plaza, clear of every prop", async () => {
    const { PLAZA } = await import("@/world/scene/islands/layouts");
    const { b, home } = await settle("web-plaza", PLAZA.ball, 4);
    expect(Math.hypot(b.pos.x - home.x, b.pos.z - home.z)).toBeLessThan(0.05);
    expect(b.pos.y).toBeCloseTo(home.y, 1);
  });

  it("rests at home on the hero island, clear of Ezra's seat and landing, in view at the first stop, and kickable", async () => {
    const THREE = await import("three");
    const { HERO } = await import("@/world/scene/islands/layouts");
    const { TOUR_FOV, portraitStop, tourStopFor } = await import("@/world/scene/islands/framing");
    const { islandFrame } = await import("@/world/scene/islands/shared/local");
    const { landingColumn } = await import("@/world/scene/modes");
    const hero = world.island("hero");
    const { b, home } = await settle("hero", HERO.ball, 4);
    expect(Math.hypot(b.pos.x - home.x, b.pos.z - home.z)).toBeLessThan(0.05);
    expect(b.pos.y).toBeCloseTo(home.y, 1);

    // where Ezra sits (the tour) and where he lands (Play): the ball is not underfoot
    const seat = world.seat.pos;
    const landing = landingColumn(world.built.blocked, hero, { x: hero.origin.x + 0.5, z: hero.origin.z + 0.5 });
    expect(Math.hypot(home.x - seat.x, home.z - seat.z), "from the seat").toBeGreaterThanOrEqual(2.5);
    expect(Math.hypot(home.x - landing.x, home.z - landing.z), "from the landing").toBeGreaterThanOrEqual(2.5);

    // the first tour stop shows it, on a desktop and on a phone
    const base = tourStopFor(hero);
    for (const [view, stop, aspect] of [["desktop", base, 16 / 9], ["phone", portraitStop(hero, base, 520 / 940), 520 / 940]] as const) {
      const camera = new THREE.PerspectiveCamera(TOUR_FOV, aspect, 0.1, 600);
      camera.position.set(stop.camera.x, stop.camera.y, stop.camera.z);
      camera.lookAt(stop.target.x, stop.target.y, stop.target.z);
      camera.updateMatrixWorld();
      const ndc = new THREE.Vector3(b.pos.x, b.pos.y, b.pos.z).project(camera);
      expect(Math.abs(ndc.x), `${view} x`).toBeLessThanOrEqual(0.8);
      expect(Math.abs(ndc.y), `${view} y`).toBeLessThanOrEqual(0.8);
    }

    // in Play, Ezra running into it kicks it, as on the plaza
    const frameY = islandFrame(hero)[1];
    expect(kickBall(b, { x: home.x - 0.45, y: frameY, z: home.z }, { x: 4.5, y: 0, z: 0 })).toBe(true);
  });
});
