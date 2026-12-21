import * as THREE from "three";
import { VIEW_F, VIEW_R } from "./islands/types";

/**
 * The warm late-afternoon sun, back-left of the tour view and ~32° above the horizon, so shadows run long toward the
 * front-right: the unit direction from the ground toward it. Lights aims the sun with it, and Window view fits its
 * shadow box around the archipelago along it (window/frame.ts).
 */
export const SUN_DIR = new THREE.Vector3(-VIEW_R.x * 14 - VIEW_F.x * 6, 9.5, -VIEW_R.z * 14 - VIEW_F.z * 6).normalize();
/** The sun's shadow camera axes across the sun (Object3D.lookAt with up = +Y, whose z axis is SUN_DIR). */
export const SUN_AXIS_X = new THREE.Vector3(0, 1, 0).cross(SUN_DIR).normalize();
export const SUN_AXIS_Y = SUN_DIR.clone().cross(SUN_AXIS_X);

/**
 * Day to golden hour and back (spec: polish #15): over DAY_CYCLE seconds the light warms from the late-afternoon look to
 * a golden hour and returns. `daylight.k` (0 = day, 1 = golden hour) is written once a frame by Sky and read by the sky,
 * the fog and the lights.
 */
export const DAY_CYCLE = 600;
export const daylight = { k: 0 };

/** 0 at the start of a visit, 1 half a cycle in, 0 again at the end (eased both ways). */
export function daylightK(t: number): number {
  return 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / DAY_CYCLE);
}

/**
 * In the tour and in Play the light follows the journey instead of the clock (mood pass, 21 Dec 2026): bright afternoon
 * on the first island, golden by the middle, sunset on the last, so every stop has its own light. `at` is how far along
 * the tour (0..1).
 */
export function journeyK(at: number): number {
  return Math.min(1, Math.max(0, at));
}

/** Day → sunset pairs. */
export const DAY = {
  skyTop: [new THREE.Color("#4f8fd6"), new THREE.Color("#3f3f93")],
  skyHorizon: [new THREE.Color("#f3dcc0"), new THREE.Color("#ff9d74")],
  sun: [new THREE.Color("#ffcf96"), new THREE.Color("#ff8446")],
  sunIntensity: [3.4, 2.9],
  hemiSky: [new THREE.Color("#b9cdf2"), new THREE.Color("#a898e0")],
  hemiGround: [new THREE.Color("#a8845c"), new THREE.Color("#8e5d58")],
  hemiIntensity: [0.85, 0.72],
} as const;

/** Mixes a pair into `out` at k. */
export function mixColor(out: THREE.Color, pair: readonly [THREE.Color, THREE.Color], k: number): THREE.Color {
  return out.copy(pair[0]).lerp(pair[1], k);
}

/**
 * Lantern and lamp materials that glow brighter toward golden hour (Sky multiplies each one's base glow, kept in
 * userData.glow, by up to 2.4).
 */
export const glowMaterials = new Set<THREE.MeshStandardMaterial>();

/** Registers a glowing material (its current emissiveIntensity is its daytime glow). */
export function glows(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  m.userData.glow = m.emissiveIntensity;
  glowMaterials.add(m);
  return m;
}
