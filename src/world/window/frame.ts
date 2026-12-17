import type { Vec3 } from "@/world/engine/types";
import { SUN_AXIS_X, SUN_AXIS_Y, SUN_DIR } from "@/world/scene/daylight";
import type { WindowFrame } from "@/world/state/runtime";
import { WINDOW_PITCH } from "./fit";
import type { Fit } from "./fit";

/**
 * The fog runs from this far past the fit distance to this far past it (the preview's refit numbers): the islands lie
 * between 7 blocks nearer and 22 blocks farther than the fit distance, so the farthest is under a fifth fogged.
 */
const FOG_FROM = 6, FOG_TO = 150;
/**
 * The clouds fade from just in front of the fit distance to 140 past it, but never past this far beyond the camera's
 * horizontal distance from their centre: their wrap seam lies CLOUD_HALF (224) from it, so the sea has faded into the
 * sky 20 blocks before the seam.
 */
const FADE_FROM = -10, FADE_TO = 140, SEAM = 204;
/** The shadow box reaches this far past the outermost point on every side. */
const SHADOW_PAD = 2;
/** The sun stands this far beyond the box's near face, clear of the shadow camera's near plane. */
const SUN_CLEAR = 10;

/**
 * The sun's shadow box around `points`: their box across and along the sun (light space), padded, and how far from
 * its centre the sun stands. The shadow camera then sees every point between its near plane (1) and 2 × sunDistance.
 */
export function shadowBox(points: Vec3[]): WindowFrame["shadow"] {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of points) {
    const x = p.x * SUN_AXIS_X.x + p.y * SUN_AXIS_X.y + p.z * SUN_AXIS_X.z;
    const y = p.x * SUN_AXIS_Y.x + p.y * SUN_AXIS_Y.y + p.z * SUN_AXIS_Y.z;
    const z = p.x * SUN_DIR.x + p.y * SUN_DIR.y + p.z * SUN_DIR.z;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    z0 = Math.min(z0, z); z1 = Math.max(z1, z);
  }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
  return {
    centre: {
      x: SUN_AXIS_X.x * cx + SUN_AXIS_Y.x * cy + SUN_DIR.x * cz,
      y: SUN_AXIS_X.y * cx + SUN_AXIS_Y.y * cy + SUN_DIR.y * cz,
      z: SUN_AXIS_X.z * cx + SUN_AXIS_Y.z * cy + SUN_DIR.z * cz,
    },
    half: { x: (x1 - x0) / 2 + SHADOW_PAD, y: (y1 - y0) / 2 + SHADOW_PAD },
    sunDistance: (z1 - z0) / 2 + SHADOW_PAD + SUN_CLEAR,
  };
}

/** One shadow box per fit: the fit's points never change. */
const boxes = new WeakMap<Fit, WindowFrame["shadow"]>();

/**
 * Window view's backdrop for one frame: the fog and the cloud fade pushed out to suit the far camera, the clouds
 * centred on the archipelago, and the shadow box over all of it. Everything comes from the fit and the wall clock, so
 * every window on the monitor shows the same sky. Fills `out` in place when given (WindowScene keeps one).
 */
export function windowFrameFor(fit: Fit, now: number, out?: WindowFrame): WindowFrame {
  let shadow = boxes.get(fit);
  if (!shadow) boxes.set(fit, (shadow = shadowBox(fit.points)));
  const f = out ?? { now: 0, fog: { near: 0, far: 0 }, cloudFade: { near: 0, far: 0 }, cloudCentre: { x: 0, z: 0 }, shadow };
  f.now = now;
  f.fog.near = fit.dist + FOG_FROM;
  f.fog.far = fit.dist + FOG_TO;
  f.cloudFade.near = fit.dist + FADE_FROM;
  f.cloudFade.far = Math.min(fit.dist + FADE_TO, fit.dist * Math.cos(WINDOW_PITCH) + SEAM);
  f.cloudCentre.x = fit.target.x;
  f.cloudCentre.z = fit.target.z;
  f.shadow = shadow;
  return f;
}
