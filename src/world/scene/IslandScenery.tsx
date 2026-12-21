import { useMemo } from "react";
import { generateIsland } from "@/world/engine/gen/islandGen";
import type { IslandPlacement } from "@/world/engine/gen/layout";
import { blockId } from "@/world/engine/voxel/blocks";
import { runtime } from "@/world/state/runtime";
import { PETAK, PLAZA } from "./islands/layouts";
import { Islets } from "./islands/shared/Islets";
import { PropBlocks } from "./islands/shared/PropBlocks";
import { Waterfall } from "./islands/shared/Waterfall";
import { islandFrame } from "./islands/shared/local";
import { fallBlocks, findFall, groundCover, inFall, themeOf, topCells, undersideBlocks, type Open } from "./islands/shared/scenery";
import { islets } from "./isletPlan";

/** The cloud sea's top, in world y (Sky.tsx CLOUD_BASE_Y and its puffs): a waterfall runs down into it. */
const CLOUDS_Y = -17;
/** Ground that is drawn but not solid, so the grid cannot tell it is taken: island-local discs. */
const DRAWN: Record<string, ReadonlyArray<{ x: number; z: number; r: number }>> = {
  "petak-umpet": PETAK.path.map((p) => ({ ...p, r: 0.7 })),
  "web-plaza": [{ ...PLAZA.ball, r: 0.8 }, ...PLAZA.flowers.map((f) => ({ x: f.x, z: f.z, r: 0.4 }))],
};

/**
 * The scenery every island but the hero's gets (the hero's is its own, islands/Hero.tsx): ground cover on its open
 * grass, a spring and a waterfall where its front rim has room, roots and crystals under it, and its islets. "Open" is
 * read from the built world: a grass cell with nothing solid and no prop in the two rows above it, away from the
 * crossings' ends and from what is drawn there without being solid (DRAWN).
 */
export function IslandScenery({ placement }: { placement: IslandPlacement }) {
  const theme = themeOf(placement.id);
  const scene = useMemo(() => {
    const built = runtime.built;
    if (!built) return null;
    const shape = generateIsland({ radius: placement.radius, depth: placement.depth, seed: placement.seed });
    const o = placement.origin;
    const grass = blockId("grass");
    const [fx, , fz] = islandFrame(placement);
    const ends = runtime.layout.crossings.flatMap((c) => [c.a, c.b]).map((e) => ({ x: e.x - fx, z: e.z - fz, r: 2.2 }));
    const keep = [...ends, ...(DRAWN[placement.id] ?? [])];
    const cell = (cx: number, cz: number) =>
      built.grid.get(o.x + cx, o.y, o.z + cz) === grass && !built.blocked(o.x + cx, o.y + 1, o.z + cz) && !built.blocked(o.x + cx, o.y + 2, o.z + cz);
    const ground: Open = (x, z, pad = 0) => {
      if (keep.some((k) => Math.hypot(x - k.x, z - k.z) < k.r + pad)) return false;
      if (!cell(Math.round(x), Math.round(z))) return false;
      return pad === 0 || (cell(Math.round(x - pad), Math.round(z)) && cell(Math.round(x + pad), Math.round(z)) && cell(Math.round(x), Math.round(z - pad)) && cell(Math.round(x), Math.round(z + pad)));
    };
    // the small islands' fronts are their boards': no room for a spring
    const fall = placement.radius >= 6 ? findFall(shape, ground, placement.radius, o.y + 1 - CLOUDS_Y) : null;
    const open: Open = (x, z, pad = 0) => ground(x, z, pad) && !inFall(fall, x, z, pad);
    const seed = placement.seed % 100003;
    return {
      fall,
      blocks: [
        ...groundCover(topCells(shape), open, theme, seed + 1),
        ...(fall ? fallBlocks(fall, seed + 2) : []),
        ...undersideBlocks(shape, theme, seed + 3, placement.radius, placement.depth),
      ],
    };
  }, [placement, theme]);
  if (!scene) return null;
  return (
    <group position={islandFrame(placement)}>
      <PropBlocks blocks={scene.blocks} seed={placement.seed % 977} />
      {scene.fall && <Waterfall fall={scene.fall} />}
      <Islets specs={islets()[placement.id] ?? []} theme={theme} seed={placement.seed % 613} />
    </group>
  );
}
