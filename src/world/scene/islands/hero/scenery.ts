import type { IslandShape } from "@/world/engine/gen/islandGen";
import { mulberry32 } from "@/world/engine/gen/rng";
import { blockDef, blockId } from "@/world/engine/voxel/blocks";
import { HERO } from "../layouts";
import { PALETTE, pickColor, treeBlocks, type PropBlock } from "../shared/props";

/**
 * The hero island's scenery (mood pass, 21 Dec 2026): what makes the first stop a place and not a disc of grass. All of
 * it is drawn only: nothing here collides, so it stays clear of where Ezra walks at body height (the canopy and the
 * vines hang above his reach, the ground cover is ankle high and bends aside) and of the title, the boards and the ball.
 * Island-local coordinates, y = 0 on the grass.
 */

const colors = (name: "grass" | "earth" | "stone") => blockDef(blockId(name))!.colors;
const GRASS = colors("grass");
const EARTH = colors("earth");
const STONE = colors("stone");

/** A flamboyan's bloom (Delonix regia, the flame tree of Indonesian streets): red-orange over the green. */
export const BLOOM = ["#f0552b", "#ff6a3a", "#e2431f", "#ff8a4a"] as const;
export const WATER = ["#4fb3e8", "#62c0ee"] as const;
const FOAM = "#eaf8ff";
const PETALS = ["#f25c54", "#f7b32b", "#f08fb0", "#fff3d6", "#9a7bd6", "#ff8a4a"] as const;
const BLADES = ["#5c9e3e", "#6fb048", "#4e8f39"] as const;

/**
 * The flamboyan's umbrella: three wide flat tiers over the plain tree's crown (HERO.tree, which keeps the trunk and the
 * collision), green underneath and in bloom on top, with vines hanging from its edge. Its lowest block is HERO.tree.h
 * above the grass, over every board and over Ezra's jump.
 */
export function canopyBlocks(t: { x: number; z: number; h: number; seed: number } = HERO.tree): PropBlock[] {
  const r = mulberry32(t.seed * 31 + 7);
  const out: PropBlock[] = [];
  const base = new Set(treeBlocks(t.x, t.z, t.h, t.seed).map((b) => `${b.x},${b.y},${b.z}`));
  const tiers = [
    { dy: 0, rad: 3.1, bloom: 0.12, ragged: 0.3 },
    { dy: 1, rad: 2.6, bloom: 0.7, ragged: 0.12 },
    { dy: 2, rad: 1.6, bloom: 0.92, ragged: 0 },
  ];
  for (const tier of tiers) {
    for (let dx = -3; dx <= 3; dx++) {
      for (let dz = -3; dz <= 3; dz++) {
        const d = Math.hypot(dx, dz);
        if (d > tier.rad) continue;
        const y = t.h + tier.dy + 0.5;
        const edge = d > tier.rad - 1;
        if (edge && r() < tier.ragged) continue;
        const bloom = r() < tier.bloom;
        // the plain crown's own blocks are drawn by treeBlocks: only cover them where the bloom shows on top
        if (base.has(`${t.x + dx},${y},${t.z + dz}`) && !bloom) continue;
        const lift = base.has(`${t.x + dx},${y},${t.z + dz}`) ? 0.04 : 0;
        out.push({
          x: t.x + dx, y: y + lift, z: t.z + dz,
          c: bloom ? pickColor(BLOOM, r) : pickColor(PALETTE.leaf, r),
          sx: 1 + lift, sz: 1 + lift,
          sway: 0.5 + 0.2 * tier.dy,
        });
        // vines off the lowest tier's edge
        if (tier.dy === 0 && edge && r() < 0.3) {
          const len = 0.5 + r() * 1.1;
          out.push({ x: t.x + dx + (r() - 0.5) * 0.5, y: t.h - len / 2, z: t.z + dz + (r() - 0.5) * 0.5, c: PALETTE.leaf[2], sx: 0.1, sy: len, sz: 0.1 });
        }
      }
    }
  }
  // a tuft of bloom on the very top
  out.push({ x: t.x, y: t.h + 3.4, z: t.z, c: BLOOM[1], sx: 0.9, sy: 0.8, sz: 0.9, sway: 1 });
  // roots flaring from the trunk's foot
  for (const [dx, dz] of [[0.5, 0.15], [-0.45, -0.2], [0.1, 0.5], [-0.15, -0.5]] as const) {
    out.push({ x: t.x + dx, y: 0.14, z: t.z + dz, c: PALETTE.woodDark, sx: 0.38, sy: 0.28, sz: 0.38, ry: r() });
  }
  return out;
}

/** The pond by the left rim and the brook that runs from it off the front: where the waterfall starts. */
export const POND = { x: -4.5, z: 2.5, w: 2, d: 2 } as const;
export const BROOK = { x: -4, z0: 3.4, z1: 5.5, w: 0.8 } as const;
/** The waterfall: a sheet off the front rim at the brook's end, down into the cloud sea. */
export const FALL = { x: BROOK.x, z: BROOK.z1 + 0.06, w: BROOK.w, top: 0.05, length: 18 } as const;

export function waterBlocks(): PropBlock[] {
  const r = mulberry32(77);
  const out: PropBlock[] = [
    { x: POND.x, y: 0.035, z: POND.z, c: WATER[0], sx: POND.w - 0.1, sy: 0.07, sz: POND.d - 0.1 },
    { x: POND.x + 0.2, y: 0.05, z: POND.z - 0.1, c: WATER[1], sx: 0.9, sy: 0.07, sz: 0.7 },
    { x: BROOK.x, y: 0.035, z: (BROOK.z0 + BROOK.z1) / 2, c: WATER[0], sx: BROOK.w, sy: 0.07, sz: BROOK.z1 - BROOK.z0 },
    // foam where the brook tips over the rim
    { x: BROOK.x, y: 0.06, z: BROOK.z1 - 0.12, c: FOAM, sx: BROOK.w, sy: 0.1, sz: 0.24 },
    // the spring: a small stack of stones at the pond's back, water welling over it
    { x: POND.x - 0.2, y: 0.3, z: POND.z - 1.05, c: STONE[0], sx: 0.9, sy: 0.6, sz: 0.6, ry: 0.2 },
    { x: POND.x + 0.45, y: 0.2, z: POND.z - 1.0, c: STONE[2], sx: 0.6, sy: 0.4, sz: 0.5, ry: -0.3 },
    { x: POND.x - 0.15, y: 0.72, z: POND.z - 1.05, c: STONE[1], sx: 0.5, sy: 0.3, sz: 0.45, ry: 0.5 },
    { x: POND.x - 0.1, y: 0.45, z: POND.z - 0.72, c: WATER[1], sx: 0.28, sy: 0.84, sz: 0.08 },
  ];
  // stones round the pond's bank and along the brook
  const bank: Array<[number, number]> = [
    [POND.x - 1.05, POND.z + 0.4], [POND.x + 1.08, POND.z - 0.45], [POND.x + 1.05, POND.z + 0.5], [POND.x + 0.3, POND.z + 1.08],
    [BROOK.x + 0.6, 4.1], [BROOK.x - 0.6, 4.7], [BROOK.x + 0.58, 5.2],
  ];
  for (const [x, z] of bank) {
    const s = 0.28 + r() * 0.22;
    out.push({ x, y: s * 0.35, z, c: pickColor(STONE, r), sx: s, sy: s * 0.7, sz: s * 0.85, ry: r() * 3 });
  }
  // reeds at the water's edge
  for (const [x, z] of [[POND.x - 0.85, POND.z - 0.6], [POND.x - 0.95, POND.z - 0.1], [POND.x + 0.9, POND.z + 0.05], [POND.x - 0.6, POND.z + 0.95]] as const) {
    for (let k = 0; k < 3; k++) {
      const h = 0.5 + r() * 0.5;
      out.push({ x: x + (r() - 0.5) * 0.3, y: h / 2, z: z + (r() - 0.5) * 0.3, c: pickColor(BLADES, r), sx: 0.07, sy: h, sz: 0.07, sway: 1 });
    }
  }
  return out;
}

/** The stepping-stone path from the front of the island to the bridge head: the way on. */
const PATH: ReadonlyArray<readonly [number, number]> = [
  [-1.3, 3.9], [-0.4, 3.1], [0.6, 2.4], [1.4, 1.5], [1.9, 0.4], [2.6, -0.7], [3.5, -1.3], [4.2, -1.55],
];

export function pathBlocks(): PropBlock[] {
  const r = mulberry32(31);
  const out: PropBlock[] = [];
  for (let i = 0; i < PATH.length - 1; i++) {
    const [ax, az] = PATH[i];
    const [bx, bz] = PATH[i + 1];
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 0.72));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push({
        x: ax + (bx - ax) * t + (r() - 0.5) * 0.12, y: 0.03, z: az + (bz - az) * t + (r() - 0.5) * 0.12,
        c: ["#d8cbb0", "#cdbfa4", "#e0d4bb"][Math.floor(r() * 3)], sx: 0.5 + r() * 0.16, sy: 0.06, sz: 0.42 + r() * 0.14, ry: r() * 3,
      });
    }
  }
  return out;
}

/** A spot the ground cover leaves clear: a disc, or a box when hx and hz are given. */
export interface Keep { x: number; z: number; r?: number; hx?: number; hz?: number }

/** What already stands on the hero island (layouts.ts HERO, the 2022 milestone, the bridge head), with room around each. */
export const HERO_KEEP: readonly Keep[] = [
  { x: HERO.tree.x, z: HERO.tree.z, r: 0.9 },
  { x: HERO.flag.x, z: HERO.flag.z, r: 0.45 },
  { x: HERO.info.x, z: HERO.info.z, hx: 1.5, hz: 0.6 },
  { x: -1.05, z: HERO.title.z, hx: 3.3, hz: 0.65 },
  { x: HERO.map.x, z: HERO.map.z, r: 1.0 },
  { x: HERO.ball.x, z: HERO.ball.z, r: 0.75 },
  { x: 2.5, z: -3.5, r: 1.2 },
  { x: 4.6, z: -1.6, hx: 1.6, hz: 1.0 },
  { x: POND.x, z: POND.z, hx: 1.25, hz: 1.25 },
  { x: BROOK.x, z: 4.5, hx: 0.75, hz: 1.2 },
];

const kept = (keep: readonly Keep[], x: number, z: number, pad = 0) =>
  keep.some((k) => (k.r !== undefined ? Math.hypot(x - k.x, z - k.z) < k.r + pad : Math.abs(x - k.x) < k.hx! + pad && Math.abs(z - k.z) < k.hz! + pad));

/**
 * Flowers, grass tufts, bushes, pebbles and mushrooms scattered over the grass top, clear of `keep` (HERO_KEEP plus
 * Ezra's seat) and of the path. Seeded: the same garden on every visit.
 */
export function groundCover(shape: IslandShape, keep: readonly Keep[]): PropBlock[] {
  const r = mulberry32(2026);
  const out: PropBlock[] = [];
  const cells: Array<[number, number]> = [];
  for (let x = -9; x <= 9; x++) for (let z = -9; z <= 9; z++) {
    // whole cells only: a tuft never hangs over the rim
    if (shape.surface(x, z) !== null) cells.push([x, z]);
  }
  const onPath = (x: number, z: number) => PATH.some(([px, pz]) => Math.hypot(x - px, z - pz) < 0.55);
  const spot = (pad: number): [number, number] | null => {
    for (let tries = 0; tries < 40; tries++) {
      const [cx, cz] = cells[Math.floor(r() * cells.length)];
      const x = cx + (r() - 0.5) * 0.8;
      const z = cz + (r() - 0.5) * 0.8;
      if (!kept(keep, x, z, pad) && !onPath(x, z)) return [x, z];
    }
    return null;
  };
  // grass tufts: a few blades each
  for (let i = 0; i < 60; i++) {
    const p = spot(0);
    if (!p) continue;
    const blades = 2 + Math.floor(r() * 2);
    for (let k = 0; k < blades; k++) {
      const h = 0.18 + r() * 0.26;
      out.push({ x: p[0] + (r() - 0.5) * 0.22, y: h / 2, z: p[1] + (r() - 0.5) * 0.22, c: pickColor(BLADES, r), sx: 0.06, sy: h, sz: 0.06, sway: 1 });
    }
  }
  // flowers in colour, in loose drifts of two or three
  for (let i = 0; i < 14; i++) {
    const p = spot(0.1);
    if (!p) continue;
    const c = pickColor(PETALS, r);
    const n = 1 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const x = p[0] + (r() - 0.5) * 0.7;
      const z = p[1] + (r() - 0.5) * 0.7;
      if (kept(keep, x, z, 0.1) || onPath(x, z) || shape.surface(Math.round(x), Math.round(z)) === null) continue;
      const h = 0.2 + r() * 0.14;
      out.push({ x, y: h / 2, z, c: BLADES[0], sx: 0.05, sy: h, sz: 0.05, sway: 0.5 });
      out.push({ x, y: h + 0.05, z, c, sx: 0.2, sy: 0.1, sz: 0.2, sway: 1 });
      out.push({ x, y: h + 0.11, z, c: "#ffe58a", sx: 0.08, sy: 0.05, sz: 0.08, sway: 1 });
    }
  }
  // low bushes: leaf blocks that bend aside when Ezra walks through
  for (let i = 0; i < 6; i++) {
    const p = spot(0.45);
    if (!p) continue;
    const s = 0.5 + r() * 0.25;
    out.push({ x: p[0], y: s * 0.4, z: p[1], c: pickColor(PALETTE.leaf, r), sx: s, sy: s * 0.8, sz: s, sway: 0.4, ry: r() });
    out.push({ x: p[0] + 0.22, y: s * 0.3, z: p[1] + 0.18, c: pickColor(PALETTE.leaf, r), sx: s * 0.7, sy: s * 0.6, sz: s * 0.7, sway: 0.4, ry: r() });
    if (r() < 0.6) out.push({ x: p[0] - 0.1, y: s * 0.82, z: p[1] + 0.05, c: pickColor(BLOOM, r), sx: 0.14, sy: 0.1, sz: 0.14, sway: 0.6 });
  }
  // pebbles
  for (let i = 0; i < 9; i++) {
    const p = spot(0.2);
    if (!p) continue;
    const s = 0.16 + r() * 0.2;
    out.push({ x: p[0], y: s * 0.3, z: p[1], c: pickColor(STONE, r), sx: s, sy: s * 0.6, sz: s * 0.8, ry: r() * 3 });
  }
  // mushrooms at the tree's foot
  for (const [dx, dz] of [[1.15, 0.55], [1.3, 0.15], [-0.2, 1.2]] as const) {
    const x = HERO.tree.x + dx;
    const z = HERO.tree.z + dz;
    out.push({ x, y: 0.09, z, c: "#f4ecd8", sx: 0.08, sy: 0.18, sz: 0.08 });
    out.push({ x, y: 0.22, z, c: "#d9483b", sx: 0.24, sy: 0.1, sz: 0.24 });
  }
  return out;
}

/** Roots hanging off the front rim, crystals under the rock and loose stones drifting below its tip. */
export function undersideBlocks(shape: IslandShape): PropBlock[] {
  const r = mulberry32(909);
  const out: PropBlock[] = [];
  const low = new Map<string, number>();
  for (const c of shape.cells) {
    const k = `${c.x},${c.z}`;
    if (c.y < (low.get(k) ?? 1)) low.set(k, c.y);
  }
  for (let x = -9; x <= 9; x++) for (let z = -9; z <= 9; z++) {
    if (shape.surface(x, z) === null || shape.surface(x, z + 1) !== null) continue;
    // a front-facing rim cell: roots down its face
    for (let k = 0; k < 2; k++) {
      if (r() < 0.45) continue;
      const len = 0.6 + r() * 1.6;
      out.push({ x: x + (r() - 0.5) * 0.7, y: -1 - len / 2, z: z + 0.5 + 0.04, c: r() < 0.5 ? PALETTE.woodDark : "#4f7f3c", sx: 0.09, sy: len, sz: 0.09 });
    }
  }
  // crystals: under the rock where the front of the underside shows
  for (const [x, z] of [[-3, 2], [-1, 3], [1, 2], [3, 1], [0, 0], [-2, -1]] as const) {
    const bottom = low.get(`${x},${z}`);
    if (bottom === undefined) continue;
    const len = 0.5 + r() * 0.7;
    out.push({ x: x + (r() - 0.5) * 0.4, y: bottom - 1 - len / 2 + 0.1, z: z + 0.2, c: r() < 0.5 ? "#7fe3ff" : "#b79bff", sx: 0.26, sy: len, sz: 0.26, rz: (r() - 0.5) * 0.5, rx: (r() - 0.5) * 0.4 });
  }
  // loose stones below the tip
  for (let i = 0; i < 7; i++) {
    const s = 0.3 + r() * 0.5;
    out.push({ x: (r() - 0.5) * 6, y: -8 - r() * 5, z: (r() - 0.5) * 5 + 1, c: pickColor(i % 3 ? STONE : EARTH, r), sx: s, sy: s, sz: s, ry: r() * 3, rx: r() });
  }
  return out;
}

export interface IsletSpec {
  /** centre of its grass top, island-local */
  x: number; y: number; z: number;
  radius: number;
  seed: number;
  /** what grows on it */
  top: "tree" | "bush" | "rock";
}

/**
 * Small islands adrift round the hero's: far enough off its rim, and high or low enough, that nobody tries the jump.
 * They give the first view a foreground and a background, so the hero island is not alone on the cloud sea.
 */
export const ISLETS: readonly IsletSpec[] = [
  { x: -3.5, y: 3.5, z: -11.5, radius: 2.3, seed: 11, top: "tree" },
  { x: 6.5, y: -5, z: 10.5, radius: 1.9, seed: 23, top: "bush" },
  { x: -10.5, y: -2.5, z: 6.5, radius: 1.3, seed: 37, top: "rock" },
  { x: 9, y: 6, z: -15, radius: 1.5, seed: 41, top: "rock" },
];

/** One islet's blocks about its own centre (y = 0 on its grass): a wobbly grass top over earth, tapering to stone. */
export function isletBlocks(spec: IsletSpec): PropBlock[] {
  const r = mulberry32(spec.seed);
  const out: PropBlock[] = [];
  const R = spec.radius;
  const a1 = r() * 6.28;
  const depth = Math.max(2, Math.round(R * 1.6));
  const N = Math.ceil(R) + 1;
  for (let x = -N; x <= N; x++) for (let z = -N; z <= N; z++) {
    const d = Math.hypot(x, z);
    const rad = R * (1 + 0.16 * Math.sin(Math.atan2(z, x) * 3 + a1));
    if (d > rad) continue;
    out.push({ x, y: -0.5, z, c: pickColor(GRASS, r) });
    for (let y = 1; y <= depth; y++) {
      const rs = (rad - 0.5) * Math.pow(1 - (y - 1) / depth, 0.9);
      if (d > rs) break;
      out.push({ x, y: -0.5 - y, z, c: pickColor(y === 1 ? EARTH : STONE, r) });
    }
  }
  if (spec.top === "tree") {
    out.push(...treeBlocks(0, 0, 2, spec.seed));
    out.push({ x: 1, y: 0.16, z: 1, c: PETALS[0], sx: 0.2, sy: 0.1, sz: 0.2, sway: 1 }, { x: -1, y: 0.16, z: 1, c: PETALS[1], sx: 0.2, sy: 0.1, sz: 0.2, sway: 1 });
  } else if (spec.top === "bush") {
    out.push({ x: 0.2, y: 0.35, z: -0.2, c: PALETTE.leaf[0], sx: 0.9, sy: 0.7, sz: 0.9, sway: 0.4 }, { x: -0.5, y: 0.25, z: 0.4, c: PALETTE.leaf[3], sx: 0.6, sy: 0.5, sz: 0.6, sway: 0.4 });
    out.push({ x: 0.3, y: 0.75, z: -0.1, c: BLOOM[0], sx: 0.18, sy: 0.12, sz: 0.18, sway: 0.6 });
  } else {
    out.push({ x: 0, y: 0.4, z: 0, c: STONE[0], sx: 0.9, sy: 0.8, sz: 0.8, ry: 0.4 }, { x: 0.5, y: 0.2, z: 0.4, c: STONE[2], sx: 0.5, sy: 0.4, sz: 0.5, ry: 1 });
    out.push({ x: -0.1, y: 1.05, z: 0, c: "#7fe3ff", sx: 0.24, sy: 0.6, sz: 0.24, rz: 0.2 });
  }
  return out;
}
