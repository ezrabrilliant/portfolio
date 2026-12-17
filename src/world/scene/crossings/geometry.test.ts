import { describe, expect, it } from "vitest";
import { rampHeight } from "@/world/engine/physics/ramps";
import { milestones, worldProjects } from "@/config/portfolio";
import { buildLayout } from "@/world/engine/gen/layout";
import type { IslandPlacement } from "@/world/engine/gen/layout";
import { buildRail, railPoint, railTangent } from "@/world/engine/traversal/rail";
import { buildWorld } from "@/world/engine/worldBuild";
import { characterCollides, createCharacter, stepCharacter } from "@/world/engine/physics/character";
import type { Vec3 } from "@/world/engine/types";
import { ISLANDS } from "@/world/scene/islands";
import { islandColliders } from "@/world/scene/islands/colliders";
import { stampMilestones } from "@/world/scene/milestones/stamp";
import { milestoneSpotsFor, pillarCollider } from "@/world/scene/milestones/placement";
import {
  bridgeCells, bridgeDeck, bridgePlanks, bridgeRamp, cartDuration, cartRail, inset, minecartRail, padPair, railEnds, railLength, steppingStones,
} from "./geometry";
import { stampCrossings } from "./stamp";

const a = { x: 0, y: 1, z: 0 };
const b = { x: 9, y: 3, z: 3 };

describe("bridgeCells", () => {
  const cells = bridgeCells(a, b);
  it("spans both anchors", () => {
    expect(Math.min(...cells.map((c) => c.x))).toBeLessThanOrEqual(0);
    expect(Math.max(...cells.map((c) => c.x))).toBeGreaterThanOrEqual(8);
  });
  it("rises in stairs of at most one block along the way", () => {
    const along = (c: { x: number; z: number }) => ((c.x + 0.5 - a.x) * (b.x - a.x) + (c.z + 0.5 - a.z) * (b.z - a.z)) / Math.hypot(b.x - a.x, b.z - a.z);
    const sorted = [...cells].sort((p, q) => along(p) - along(q));
    for (let i = 1; i < sorted.length; i++) expect(Math.abs(sorted[i].y - sorted[i - 1].y)).toBeLessThanOrEqual(1);
  });
  it("puts the deck one row under the walking surface", () => {
    const ys = cells.map((c) => c.y);
    expect(Math.min(...ys)).toBe(a.y - 1);
    expect(Math.max(...ys)).toBe(b.y - 1);
  });
});

describe("bridgePlanks", () => {
  it("lies on the ramp between the anchors, tilted with it", () => {
    const r = bridgeRamp(a, b);
    for (const p of bridgePlanks(a, b)) {
      expect(p.y + 0.09).toBeCloseTo(rampHeight(r, p.x, p.z)!, 9);
      expect(Math.tan(p.pitch)).toBeCloseTo((b.y - a.y) / Math.hypot(b.x - a.x, b.z - a.z), 9);
      expect(p.s).toBeGreaterThanOrEqual(0);
      expect(p.s).toBeLessThanOrEqual(1);
    }
  });
});

describe("steppingStones", () => {
  const stones = steppingStones({ x: 0, y: 2, z: 0 }, { x: 12, y: 3, z: 0 });
  it("places reachable stones beside the bridge", () => {
    expect(stones.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < stones.length; i++) {
      // 1-block stones: ≤ 2.9 centre-to-center leaves a ≤ 1.9-block gap, inside the ~2.8-block walking jump
      const d = Math.hypot(stones[i].x - stones[i - 1].x, stones[i].z - stones[i - 1].z);
      expect(d).toBeLessThanOrEqual(2.9);
      expect(Math.abs(stones[i].y - stones[i - 1].y)).toBeLessThanOrEqual(1);
    }
    for (const s of stones) expect(Math.abs(s.z)).toBeGreaterThanOrEqual(2);
  });
});

const island = (id: string, x: number, y: number, z: number, r = 8): IslandPlacement => ({
  id, kind: "star", district: "game", origin: { x, y, z }, radius: r, depth: 6, seed: 1,
});

describe("inset / padPair / railEnds", () => {
  const from = island("f", 0, 2, 0);
  const to = island("t", 30, 8, 0);
  const crossing = { kind: "bouncePads" as const, from: "f", to: "t", a: { x: 8, y: 3, z: 0.5 }, b: { x: 22, y: 9, z: 0.5 } };
  it("moves an anchor toward its island centre", () => {
    const p = inset(crossing.a, from, 2);
    expect(p.x).toBeCloseTo(6, 1);
    expect(p.y).toBe(3);
  });
  it("snaps pads to block centres inside each island", () => {
    const { a: pa, b: pb } = padPair(crossing, from, to);
    expect(pa.x % 1).toBeCloseTo(0.5, 6);
    expect(pb.z % 1).toBeCloseTo(0.5, 6);
    expect(Math.hypot(pa.x - 0.5, pa.z - 0.5)).toBeLessThan(from.radius);
    expect(Math.hypot(pb.x - 30.5, pb.z - 0.5)).toBeLessThan(to.radius);
  });
  it("gives stations and stand points for a rail", () => {
    const e = railEnds({ ...crossing, kind: "minecart" }, from, to);
    expect(Math.hypot(e.standA.x - 0.5, e.standA.z - 0.5)).toBeLessThan(Math.hypot(e.stationA.x - 0.5, e.stationA.z - 0.5));
    expect(railLength(buildRail(e.stationA, e.stationB, 3))).toBeGreaterThan(Math.hypot(e.stationB.x - e.stationA.x, e.stationB.z - e.stationA.z));
  });
});

describe("minecartRail", () => {
  const layout = buildLayout(worldProjects);
  const world = buildWorld(layout);
  const byId = (id: string) => layout.islands.find((i) => i.id === id)!;
  const c = layout.crossings.find((x) => x.kind === "minecart")!;
  const up = railEnds(c, byId(c.from), byId(c.to));
  // the descending branch goes live if the higher island ever ends up on the "from" side
  const down = { ...up, stationA: up.stationB, stationB: up.stationA };

  for (const [name, ends] of [["climbing", up], ["descending", down]] as const) {
    const rail = minecartRail(ends, world.grid.isSolid);

    it(`runs flat from station to station, 0.3 above the walking surface (${name})`, () => {
      const a = railPoint(rail, 0);
      const b = railPoint(rail, 1);
      expect(a.y).toBeCloseTo(ends.stationA.y + 0.3, 6);
      expect(b.y).toBeCloseTo(ends.stationB.y + 0.3, 6);
      expect(Math.abs(railTangent(rail, 0.001).y)).toBeLessThan(0.1); // under 6°: the parked cart sits level
      expect(Math.abs(railTangent(rail, 0.999).y)).toBeLessThan(0.1);
    });

    it(`never runs through an island: the track bed, cart and Ezra stay in open air (${name})`, () => {
      for (let i = 0; i <= 400; i++) {
        const p = railPoint(rail, i / 400);
        const t = railTangent(rail, i / 400);
        const h = Math.hypot(t.x, t.z) || 1;
        for (const side of [-0.6, 0, 0.6]) {
          const x = Math.floor(p.x - (t.z / h) * side);
          const z = Math.floor(p.z + (t.x / h) * side);
          for (let y = Math.floor(p.y - 0.1); y <= Math.floor(p.y + 0.35 + 1.8); y++) expect(world.grid.isSolid(x, y, z)).toBe(false);
        }
      }
    });

    it(`is never steeper than a voxel rail ramp and sags in the open gap (${name})`, () => {
      let prev = railPoint(rail, 0);
      for (let i = 1; i <= 200; i++) {
        const p = railPoint(rail, i / 200);
        expect(Math.abs(Math.atan2(p.y - prev.y, Math.hypot(p.x - prev.x, p.z - prev.z)))).toBeLessThanOrEqual(Math.PI / 4);
        prev = p;
      }
      const flat = minecartRail(ends, world.grid.isSolid, 0);
      let sag = 0;
      for (let i = 0; i <= 100; i++) sag = Math.min(sag, railPoint(rail, i / 100).y - railPoint(flat, i / 100).y);
      expect(sag).toBeLessThan(-0.5);
    });
  }
});

describe("every minecart in the world", () => {
  const layout = buildLayout(worldProjects);
  const world = buildWorld(layout);
  const byId = (id: string) => layout.islands.find((i) => i.id === id)!;
  const carts = layout.crossings.filter((x) => x.kind === "minecart");

  it("links Petak Umpet → Orbit Store and Ezra Bot → the Web & Apps plaza", () => {
    expect(carts.map((c) => `${c.from}>${c.to}`)).toEqual(["petak-umpet>orbit-store", "ezra-bot>web-plaza"]);
  });

  it("rides 26–34 blocks from Ezra Bot down to the plaza, never steeper than Petak Umpet → Orbit Store", () => {
    const [orbit, web] = carts.map((c) => minecartRail(railEnds(c, byId(c.from), byId(c.to)), world.grid.isSolid));
    const steepest = (rail: typeof web) => {
      let max = 0;
      let prev = railPoint(rail, 0);
      for (let i = 1; i <= 200; i++) {
        const p = railPoint(rail, i / 200);
        max = Math.max(max, Math.abs(Math.atan2(p.y - prev.y, Math.hypot(p.x - prev.x, p.z - prev.z))));
        prev = p;
      }
      return max;
    };
    expect(railLength(web)).toBeGreaterThanOrEqual(26);
    expect(railLength(web)).toBeLessThanOrEqual(34);
    expect(steepest(web)).toBeLessThanOrEqual(steepest(orbit));
  });

  for (const c of carts) {
    const rail = minecartRail(railEnds(c, byId(c.from), byId(c.to)), world.grid.isSolid);
    it(`runs in open air and never steeper than a voxel rail ramp (${c.from} → ${c.to})`, () => {
      let prev = railPoint(rail, 0);
      for (let i = 0; i <= 400; i++) {
        const p = railPoint(rail, i / 400);
        const t = railTangent(rail, i / 400);
        const h = Math.hypot(t.x, t.z) || 1;
        for (const side of [-0.6, 0, 0.6]) {
          const x = Math.floor(p.x - (t.z / h) * side);
          const z = Math.floor(p.z + (t.x / h) * side);
          for (let y = Math.floor(p.y - 0.1); y <= Math.floor(p.y + 0.35 + 1.8); y++) expect(world.grid.isSolid(x, y, z)).toBe(false);
        }
        if (i > 0) expect(Math.abs(Math.atan2(p.y - prev.y, Math.hypot(p.x - prev.x, p.z - prev.z)))).toBeLessThanOrEqual(Math.PI / 4);
        prev = p;
      }
    });
  }
});

describe("cartRail / cartDuration: one rail per crossing, shared by the Minecart and Window view", () => {
  // the world as World.tsx builds it (gold.test.ts does the same)
  const layout = buildLayout(worldProjects);
  const years = milestones.map((m) => m.year);
  const built = buildWorld(
    layout,
    [...layout.islands.map((p) => (g: Parameters<NonNullable<(typeof ISLANDS)[string]["stamp"]>>[0]) => ISLANDS[p.id]?.stamp?.(g, p)), (g) => stampCrossings(g, layout), (g) => stampMilestones(g, layout, years)],
    [...layout.islands.flatMap((p) => islandColliders(p.id, p)), ...milestoneSpotsFor(layout, years).map(pillarCollider)],
    layout.crossings.filter((c) => c.kind === "bridge").map((c) => bridgeRamp(c.a, c.b)),
  );
  const byId = (id: string) => layout.islands.find((i) => i.id === id)!;
  const cart = (from: string) => layout.crossings.find((c) => c.kind === "minecart" && c.from === from)!;

  it("hands back the same rail object for the same crossing and solidity test (the cart follows a ride by identity)", () => {
    for (const c of layout.crossings.filter((x) => x.kind === "minecart")) {
      const first = cartRail(c, byId(c.from), byId(c.to), built.blocked);
      expect(cartRail(c, byId(c.from), byId(c.to), built.blocked)).toBe(first);
    }
  });

  it("lays the rail exactly as minecartRail does, so the cart in Play rides the same track as before", () => {
    for (const c of layout.crossings.filter((x) => x.kind === "minecart")) {
      const rail = cartRail(c, byId(c.from), byId(c.to), built.blocked);
      expect(rail.points).toEqual(minecartRail(railEnds(c, byId(c.from), byId(c.to)), built.blocked).points);
    }
  });

  it("lays a new rail when the solidity test changes", () => {
    const c = cart("petak-umpet");
    const first = cartRail(c, byId(c.from), byId(c.to), built.blocked);
    const other = cartRail(c, byId(c.from), byId(c.to), built.grid.isSolid);
    expect(other).not.toBe(first);
    expect(cartRail(c, byId(c.from), byId(c.to), built.grid.isSolid)).toBe(other);
  });

  it("times the ride as Play always has: 4 s for Petak Umpet → Orbit Store (17.1 blocks), 5.25 s for Ezra Bot → the plaza (31.5)", () => {
    const short = cartRail(cart("petak-umpet"), byId("petak-umpet"), byId("orbit-store"), built.blocked);
    const long = cartRail(cart("ezra-bot"), byId("ezra-bot"), byId("web-plaza"), built.blocked);
    expect(railLength(short)).toBeCloseTo(17.1, 1);
    expect(railLength(long)).toBeCloseTo(31.5, 1);
    expect(cartDuration(short)).toBeCloseTo(4, 2);
    expect(cartDuration(long)).toBeCloseTo(5.25, 2);
  });
});

describe("bridges as ramps on the stamped world", () => {
  const layout = buildLayout(worldProjects);
  const bridges = layout.crossings.filter((x) => x.kind === "bridge");
  const world = buildWorld(layout, [(g) => stampCrossings(g, layout)], [], bridges.map((c) => bridgeRamp(c.a, c.b)));
  const isSolid = world.grid.isSolid;

  for (const c of bridges) {
    const deck = bridgeDeck(c.a, c.b, world.grid);
    const ramp = bridgeRamp(c.a, c.b);
    const tag = `${c.from} → ${c.to}`;

    it(`lays the planks on the ramp, lying on the islands at the ends and over the gap between (${tag})`, () => {
      for (const p of deck) expect(p.y + 0.09).toBeCloseTo(rampHeight(ramp, p.x, p.z)!, 9);
      expect(deck[0].grounded && deck[deck.length - 1].grounded).toBe(true);
      expect(deck.some((p) => !p.grounded)).toBe(true);
    });

    it(`walks Ezra across and back on the planks: never a fall, never more than a hair off the deck (${tag})`, () => {
      const walk = (from: Vec3, to: Vec3) => {
        const p = createCharacter({ ...from });
        const dx = to.x - from.x;
        const dz = to.z - from.z;
        const l = Math.hypot(dx, dz);
        const input = { moveX: dx / l, moveZ: dz / l, run: false, jump: false };
        let worst = 0;
        for (let i = 0; i < 60 * 8; i++) {
          const r = stepCharacter(p, input, 1 / 60, { isSolid, killY: -50, ramps: world.ramps });
          expect(p.pos.y).toBeGreaterThan(Math.min(from.y, to.y) - 0.5); // never falls off
          const d = (p.pos.x - from.x) * (dx / l) + (p.pos.z - from.z) * (dz / l);
          if (d >= l) break;
          // off the islands' grass (standing on no block), on the deck: on it all the way, no hop or drop
          const h = rampHeight(ramp, p.pos.x, p.pos.z);
          const onBlock = characterCollides(isSolid, p.pos.x, p.pos.y - 0.02, p.pos.z);
          if (h !== null && !onBlock && i > 5) {
            expect(p.onGround, `${tag} at ${d.toFixed(2)}`).toBe(true);
            expect(r.landed).toBe(false);
            worst = Math.max(worst, Math.abs(p.pos.y - h));
          }
        }
        return worst;
      };
      expect(walk(c.a, c.b)).toBeLessThan(0.01);
      expect(walk(c.b, c.a)).toBeLessThan(0.01);
    });
  }
});
