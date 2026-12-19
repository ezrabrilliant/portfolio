import { describe, expect, it } from "vitest";
import { runtime } from "@/world/state/runtime";
import { HERO, PETAK, PLAZA } from "@/world/scene/islands/layouts";
import { worldOf } from "@/world/scene/islands/shared/local";
import { leafTrees } from "./places";

describe("the trees that drop leaves", () => {
  it("are the hero's tree, Petak Umpet's and the plaza's, each just above its crown's middle", () => {
    const at = (island: string, t: { x: number; z: number; h: number }) => worldOf(runtime.islandById(island), t.x, t.h + 0.6, t.z);
    expect(leafTrees()).toEqual([at("hero", HERO.tree), ...PETAK.trees.map((t) => at("petak-umpet", t)), at("web-plaza", PLAZA.tree)]);
  });
});
