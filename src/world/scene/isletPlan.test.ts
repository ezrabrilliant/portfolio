import { describe, expect, it } from "vitest";
import { runtime } from "@/world/state/runtime";
import { islets } from "./isletPlan";
import { ISLANDS } from "./islands";

describe("the islets adrift round every island", () => {
  const plan = islets();
  const world = (id: string) => {
    const o = runtime.islandById(id).origin;
    return plan[id].map((s) => ({ x: o.x + 0.5 + s.x, y: o.y + 1 + s.y, z: o.z + 0.5 + s.z, r: s.radius }));
  };

  it("every island has some, at most three planned ones, and most islands at least one", () => {
    const ids = runtime.layout.islands.map((i) => i.id);
    expect(Object.keys(plan).sort()).toEqual([...ids].sort());
    for (const id of ids) if (id !== "hero") expect(plan[id].length, id).toBeLessThanOrEqual(3);
    expect(ids.filter((id) => plan[id].length > 0).length).toBeGreaterThanOrEqual(ids.length - 2);
  });

  it("none drifts over another island, on a crossing, or into another islet", () => {
    const all = runtime.layout.islands.flatMap((i) => world(i.id).map((p) => ({ ...p, of: i.id })));
    for (const p of all) {
      for (const o of runtime.layout.islands) {
        const d = Math.hypot(o.origin.x + 0.5 - p.x, o.origin.z + 0.5 - p.z);
        // off its own island's rim too: nobody walks onto one
        expect(d, `${p.of} islet vs ${o.id}`).toBeGreaterThan(o.radius + p.r + (o.id === p.of ? 1 : 3));
      }
      for (const q of all) if (q !== p) expect(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)).toBeGreaterThan(p.r + q.r);
    }
  });

  it("none stands between a tour camera and the island it looks at", () => {
    for (const id of runtime.layout.tourOrder) {
      const s = ISLANDS[id].tourStop(runtime.islandById(id));
      for (const i of runtime.layout.islands) {
        if (i.id === "hero") continue; // the hero's are placed by hand, in view on purpose
        for (const p of world(i.id)) {
          const ax = s.target.x - s.camera.x, ay = s.target.y - s.camera.y, az = s.target.z - s.camera.z;
          const t = Math.min(1, Math.max(0, ((p.x - s.camera.x) * ax + (p.y - s.camera.y) * ay + (p.z - s.camera.z) * az) / (ax * ax + ay * ay + az * az)));
          const d = Math.hypot(p.x - s.camera.x - ax * t, p.y - s.camera.y - ay * t, p.z - s.camera.z - az * t);
          expect(d, `${i.id} islet in ${id}'s view`).toBeGreaterThan(p.r + 3);
        }
      }
    }
  });
});
