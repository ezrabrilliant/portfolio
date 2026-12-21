import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type * as THREE from "three";
import { runtime } from "@/world/state/runtime";
import { useWorld } from "@/world/state/store";

/** How far up a portrait tour's picture slides, as a share of the screen's height: the tour's dock covers the bottom. */
const DOCK_LIFT = 0.12;
const RATE = 6; // 1/s

/** The lift wanted now: only a portrait screen in the tour has the dock under the island (a closeup fits its own screen). */
function dockLift(mode: "tour" | "play", closeup: boolean, width: number, height: number): number {
  return mode === "tour" && !closeup && width < height ? DOCK_LIFT : 0;
}

/**
 * Portrait tour: the island stands above the dock (ui/TourDock). The picture slides up by a view offset, so the camera,
 * and with it every stop's fitted composition (framing.ts), stays where it is; only what part of that picture the screen
 * shows moves. Eases in and out with Play and closeups. Window view sets its own view offset (window/fit.ts), so this
 * stands aside while it is on.
 */
export function DockLift() {
  const st = useRef({ lift: 0, px: -1, w: 0, h: 0 });
  useFrame(({ camera, size }, dt) => {
    const s = st.current;
    const world = useWorld.getState();
    if (world.windowView || runtime.windowFrame) {
      s.px = -1; // re-apply once Window view lets go
      return;
    }
    const want = dockLift(world.mode, !!world.closeupId, size.width, size.height);
    s.lift = world.reducedMotion || Math.abs(want - s.lift) < 0.0005 ? want : s.lift + (want - s.lift) * (1 - Math.exp(-RATE * dt));
    const px = Math.round(s.lift * size.height);
    if (px === s.px && size.width === s.w && size.height === s.h) return;
    s.px = px;
    s.w = size.width;
    s.h = size.height;
    const cam = camera as THREE.PerspectiveCamera;
    if (px === 0) cam.clearViewOffset();
    else cam.setViewOffset(size.width, size.height, 0, px, size.width, size.height);
  });
  return null;
}
