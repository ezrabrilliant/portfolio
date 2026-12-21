import { milestones } from "@/config/portfolio";
import { runtime } from "@/world/state/runtime";
import { ISLANDS } from "./islands";
import { portraitStop } from "./islands/framing";
import { planIslets, type IsletSpec } from "./islands/shared/scenery";
import { milestoneSpotsFor } from "./milestones/placement";

let plan: Record<string, IsletSpec[]> | null = null;
/** Every island's islets, planned once: clear of the islands, the crossings, the milestones and every tour camera's view. */
export function islets(): Record<string, IsletSpec[]> {
  if (plan) return plan;
  const stops = runtime.layout.tourOrder.map((id) => {
    const p = runtime.islandById(id);
    const base = ISLANDS[id].tourStop(p);
    return [base, portraitStop(p, base)];
  });
  const sights = stops.flat().map((s) => ({ camera: s.camera, target: s.target }));
  // and the flights between stops, camera to camera
  for (let i = 0; i + 1 < stops.length; i++) for (const k of [0, 1]) sights.push({ camera: stops[i][k].camera, target: stops[i + 1][k].camera });
  plan = planIslets(runtime.layout, sights, milestoneSpotsFor(runtime.layout, milestones.map((m) => m.year)).map((s) => s.pos));
  return plan;
}
