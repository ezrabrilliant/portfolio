import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Quality } from "@/world/state/store";

const geometries: Partial<Record<Quality, RoundedBoxGeometry>> = {};

/**
 * The terrain's block: a unit box with rounded edges, more segments on the high tier. One per tier for the page's life,
 * shared by the islands' terrain and the Workshop's model (which scales it down), so neither ever disposes it.
 */
export function blockGeometry(q: Quality): RoundedBoxGeometry {
  return (geometries[q] ??= new RoundedBoxGeometry(1, 1, 1, q === "high" ? 2 : 1, 0.08));
}
