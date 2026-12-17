import type { Ramp } from "@/world/engine/physics/ramps";
import type { Crossing, IslandPlacement } from "@/world/engine/gen/layout";
import { railPoint } from "@/world/engine/traversal/rail";
import type { Rail } from "@/world/engine/traversal/rail";
import type { Vec3, Vec3i } from "@/world/engine/types";
import { DEFAULT_PARAMS } from "@/world/engine/physics/character";
import { blockDef } from "@/world/engine/voxel/blocks";
import type { VoxelGrid } from "@/world/engine/voxel/grid";

const lerp = (p: number, q: number, t: number) => p + (q - p) * t;

/** Crossing furniture sizes in blocks, shared by the components and the island layout tests. */
export const STATION_SIZE = 2.4; // square plank platform at each minecart station
export const SIGN_OFFSET = 1.45; // station sign: distance beside the track
export const SIGN_WIDTH = 1.7; // station sign board
export const PAD_SIZE = 1.3; // square bounce-pad frame, turned to face its paired pad

function frame(a: Vec3, b: Vec3) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  return { dx, dz, len, ux: dx / len, uz: dz / len, px: -dz / len, pz: dx / len };
}

/** Collision cells of a bridge deck (one row under the walking surface), stepped by at most 1 block. */
export function bridgeCells(a: Vec3, b: Vec3, width = 2): Vec3i[] {
  const f = frame(a, b);
  const steps = Math.max(2, Math.ceil(f.len * 3));
  const seen = new Map<string, Vec3i>();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = a.x + f.dx * t;
    const cz = a.z + f.dz * t;
    const y = Math.round(lerp(a.y, b.y, t)) - 1;
    for (let w = 0; w < width; w++) {
      const off = w - (width - 1) / 2;
      const x = Math.floor(cx + f.px * off);
      const z = Math.floor(cz + f.pz * off);
      const k = `${x},${y},${z}`;
      if (!seen.has(k)) seen.set(k, { x, y, z });
    }
  }
  return [...seen.values()];
}

/**
 * Visual planks every 0.5 blocks along the bridge, their tops on its ramp (bridgeRamp: the walking height eases straight
 * from one island to the other) and tilted with it; `s` = 0..1 along the bridge.
 */
export function bridgePlanks(a: Vec3, b: Vec3): Array<{ x: number; y: number; z: number; yaw: number; pitch: number; s: number }> {
  const f = frame(a, b);
  const n = Math.max(2, Math.round(f.len / 0.5));
  const yaw = Math.atan2(f.ux, f.uz);
  const pitch = Math.atan2(b.y - a.y, f.len);
  return Array.from({ length: n + 1 }, (_, i) => {
    const s = i / n;
    return { x: a.x + f.dx * s, y: lerp(a.y, b.y, s) - 0.09, z: a.z + f.dz * s, yaw, pitch, s };
  });
}

/** Half the deck's width: the ramp Ezra walks on is as wide as the planks (2 blocks). */
export const BRIDGE_HALF_WIDTH = 1.0;

/** The bridge's walking surface: a straight ramp between its anchors (each anchor's y is the walking height there). */
export function bridgeRamp(a: Vec3, b: Vec3): Ramp {
  return { a: { ...a }, b: { ...b }, halfWidth: BRIDGE_HALF_WIDTH };
}

/** One-block stones beside the bridge (offset `side`), every `spacing` blocks, within jump reach. */
export function steppingStones(a: Vec3, b: Vec3, side = 2.6, spacing = 2): Vec3i[] {
  const f = frame(a, b);
  const out: Vec3i[] = [];
  for (let d = 1.2; d <= f.len - 1.2; d += spacing) {
    const t = d / f.len;
    out.push({
      x: Math.floor(a.x + f.ux * d + f.px * side),
      y: Math.round(lerp(a.y, b.y, t)) - 1,
      z: Math.floor(a.z + f.uz * d + f.pz * side),
    });
  }
  return out;
}

/** Moves a rim anchor `dist` blocks toward its island's centre column (same height). */
export function inset(anchor: Vec3, island: IslandPlacement, dist: number): Vec3 {
  const cx = island.origin.x + 0.5;
  const cz = island.origin.z + 0.5;
  const dx = cx - anchor.x;
  const dz = cz - anchor.z;
  const l = Math.hypot(dx, dz) || 1;
  return { x: anchor.x + (dx / l) * dist, y: anchor.y, z: anchor.z + (dz / l) * dist };
}

const snap = (p: Vec3): Vec3 => ({ x: Math.floor(p.x) + 0.5, y: p.y, z: Math.floor(p.z) + 0.5 });

/** Bounce pads sit 1.6 blocks inside each rim anchor, on block centres, at walking height. */
export function padPair(c: Crossing, from: IslandPlacement, to: IslandPlacement): { a: Vec3; b: Vec3 } {
  return { a: snap(inset(c.a, from, 1.6)), b: snap(inset(c.b, to, 1.6)) };
}

/** Minecart stations 1.4 blocks inside each rim, stand-off points 2.8 blocks inside. */
export function railEnds(c: Crossing, from: IslandPlacement, to: IslandPlacement) {
  return {
    stationA: snap(inset(c.a, from, 1.4)),
    stationB: snap(inset(c.b, to, 1.4)),
    standA: snap(inset(c.a, from, 2.8)),
    standB: snap(inset(c.b, to, 2.8)),
  };
}

type IsSolid = (x: number, y: number, z: number) => boolean;

const smoothstep = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** How far (horizontally, ≤ maxD) the grass row `row` reaches from `p` along `dir`, over a 1.5-block-wide band. */
function reach(p: Vec3, dir: { x: number; z: number }, row: number, isSolid: IsSolid, maxD: number): number {
  let out = 0;
  for (let d = 0; d <= maxD; d += 0.25) {
    for (const o of [-0.75, 0, 0.75]) {
      if (isSolid(Math.floor(p.x + dir.x * d - dir.z * o), row, Math.floor(p.z + dir.z * d + dir.x * o))) {
        out = d;
        break;
      }
    }
  }
  return out;
}

/**
 * The minecart's rail between the two stations (0.3 above each walking surface).
 *
 * A straight dip between stations at different heights runs through the higher island's rim (the
 * Orbit Store sits 7 blocks above Petak Umpet, 15 blocks away). So the rail never drops below either
 * island's surface: it lies flat at the stations, climbs over the lower island's rim on a trestle,
 * sags gently (`dip`) in the open gap, and meets the higher island at its rim, running flat to the
 * station. Points are evenly spaced horizontally (the rail runs straight in x/z).
 */
export function minecartRail(
  ends: { stationA: Vec3; stationB: Vec3 },
  isSolid: IsSolid,
  dip = 1.2,
  segments = 24,
): Rail {
  const A = { ...ends.stationA, y: ends.stationA.y + 0.3 };
  const B = { ...ends.stationB, y: ends.stationB.y + 0.3 };
  const f = frame(A, B);
  const margin = 0.6;
  const reachA = reach(A, { x: f.ux, z: f.uz }, Math.round(ends.stationA.y) - 1, isSolid, f.len / 2);
  const reachB = reach(B, { x: -f.ux, z: -f.uz }, Math.round(ends.stationB.y) - 1, isSolid, f.len / 2);
  const uA = Math.min(0.45, (reachA + margin) / f.len); // open gap starts
  const uB = Math.max(0.55, 1 - (reachB + margin) / f.len); // and ends
  const points: Vec3[] = [];
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    // the height change happens over the lower island and the gap, never under the higher island's rim
    const climb = B.y >= A.y ? smoothstep(u / uB) : smoothstep((u - uA) / (1 - uA));
    const sag = u > uA && u < uB ? Math.sin((Math.PI * (u - uA)) / (uB - uA)) ** 2 : 0;
    points.push({ x: A.x + f.dx * u, y: lerp(A.y, B.y, climb) - dip * sag, z: A.z + f.dz * u });
  }
  return { points };
}

/** The last rail laid per crossing, and the solidity test it was laid against. */
const cartRails = new WeakMap<Crossing, { isSolid: IsSolid; rail: Rail }>();

/**
 * The minecart's rail for crossing `c`: one object per crossing and solidity test, so the Minecart and Window view
 * share it. The cart follows a ride by rail identity (`ride.rail === rail`), so a second rail with the same points would
 * leave the cart parked while Ezra rides.
 */
export function cartRail(c: Crossing, from: IslandPlacement, to: IslandPlacement, isSolid: IsSolid): Rail {
  const hit = cartRails.get(c);
  if (hit && hit.isSolid === isSolid) return hit.rail;
  const rail = minecartRail(railEnds(c, from, to), isSolid);
  cartRails.set(c, { isSolid, rail });
  return rail;
}

/** How long a cart ride takes, in seconds: about 6 blocks a second, never under 4 s nor over 6 s. */
export function cartDuration(rail: Rail): number {
  return Math.min(6, Math.max(4, railLength(rail) / 6));
}

export function railLength(rail: Rail, samples = 64): number {
  let len = 0;
  let prev = railPoint(rail, 0);
  for (let i = 1; i <= samples; i++) {
    const p = railPoint(rail, i / samples);
    len += Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z);
    prev = p;
  }
  return len;
}

export interface DeckPlank { x: number; y: number; z: number; yaw: number; pitch: number; s: number; grounded: boolean }

const FOOT_HALF = DEFAULT_PARAMS.width / 2;
const EPS = 1e-6;

/**
 * The bridge's visible planks on its ramp. `grounded`: the plank lies on island ground (a drawn block right under its
 * top), so it does not sway.
 */
export function bridgeDeck(a: Vec3, b: Vec3, grid: Pick<VoxelGrid, "get">): DeckPlank[] {
  return bridgePlanks(a, b).map((pl) => {
    const row = Math.round(pl.y + 0.09) - 1;
    const x0 = Math.floor(pl.x - FOOT_HALF + EPS), x1 = Math.floor(pl.x + FOOT_HALF - EPS);
    const z0 = Math.floor(pl.z - FOOT_HALF + EPS), z1 = Math.floor(pl.z + FOOT_HALF - EPS);
    let grounded = false;
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const def = blockDef(grid.get(x, row, z));
        if (def?.solid && def.visible) grounded = true;
      }
    }
    return { ...pl, grounded };
  });
}
