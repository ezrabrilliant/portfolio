import { PerspectiveCamera, Vector3 } from "three";
import type { WorldLayout } from "@/world/engine/gen/layout";
import type { Vec3 } from "@/world/engine/types";
import type { Monitor, Rect } from "./measure";

/** The preview's field of view: narrow, so the strip of islands reads as a flat panorama rather than a fisheye. */
export const WINDOW_FOV = 30;
/** How far the camera looks down, in radians below horizontal. */
export const WINDOW_PITCH = 0.5;
/** How far the camera is turned off front-on, toward the tour's own view of the islands, in radians. */
export const WINDOW_TURN = 0.2;
/** The archipelago fills this much of the monitor's tighter side. */
export const FIT_FILL = 0.9;

/** The fixed camera for one monitor: where it stands, and how the picture is shifted to sit in the middle of the screen. */
export interface Fit {
  mon: Monitor;
  /** The centre of the archipelago's bounding box. */
  target: Vec3;
  position: Vec3;
  /** Distance from the camera to the target, in blocks. */
  dist: number;
  near: number;
  far: number;
  /** Where the fitted picture's centre falls off the monitor's centre, in px. `applyFit` and `toMonitor` take it out. */
  shift: { x: number; y: number };
  /** The points the fit was made around. */
  points: Vec3[];
}

const NEAR = 5;
const RIM = 1.25;            // the generator wobbles rims out to 1.2 × radius
const ABOVE = 8;             // props and trees rise this far over an island's top
const MIN_DIST = 10, MAX_DIST = 4000, ROUNDS = 40;

/** Points that enclose every island: 8 around the rim at two heights, the tallest prop and the underside. */
export function fitPoints(layout: WorldLayout): Vec3[] {
  const out: Vec3[] = [];
  for (const island of layout.islands) {
    const cx = island.origin.x + 0.5, cz = island.origin.z + 0.5;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const x = cx + Math.cos(a) * RIM * island.radius, z = cz + Math.sin(a) * RIM * island.radius;
      out.push({ x, y: island.origin.y + 1 + ABOVE, z }, { x, y: island.origin.y - island.depth, z });
    }
  }
  return out;
}

/** The camera's horizontal forward, a unit vector: the strip's normal, turned a little toward the strip. */
export function windowForward(layout: WorldLayout): { x: number; z: number } {
  const byId = new Map(layout.islands.map((i) => [i.id, i.origin]));
  const first = byId.get(layout.tourOrder[0])!, last = byId.get(layout.tourOrder[layout.tourOrder.length - 1])!;
  const dx = last.x - first.x, dz = last.z - first.z;
  const len = Math.hypot(dx, dz) || 1;
  const phi = Math.atan2(dz / len, -dx / len) - WINDOW_TURN;
  return { x: Math.sin(phi), z: Math.cos(phi) };
}

/** Ezra's heading (`atan2(x, z)`) that makes him face the camera. */
export function frontHeading(layout: WorldLayout): number {
  const f = windowForward(layout);
  return Math.atan2(-f.x, -f.z);
}

function stand(layout: WorldLayout, target: Vec3, dist: number): Vec3 {
  const f = windowForward(layout), flat = Math.cos(WINDOW_PITCH) * dist;
  return { x: target.x - f.x * flat, y: target.y + Math.sin(WINDOW_PITCH) * dist, z: target.z - f.z * flat };
}

function pose(cam: PerspectiveCamera, position: Vec3, target: Vec3) {
  cam.position.set(position.x, position.y, position.z);
  cam.up.set(0, 1, 0);
  cam.lookAt(target.x, target.y, target.z);
  cam.updateMatrixWorld();
}

const _p = new Vector3();
/** The bounding box of `points` as the camera sees them, in px on a w × h monitor. */
function box(cam: PerspectiveCamera, points: Vec3[], w: number, h: number) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of points) {
    _p.set(p.x, p.y, p.z).project(cam);
    const x = ((_p.x + 1) / 2) * w, y = ((1 - _p.y) / 2) * h;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return { x0, x1, y0, y1 };
}

/**
 * Fit the whole archipelago to a monitor: the nearest camera, along the fixed viewing direction, that shows every
 * point inside `FIT_FILL` of the monitor's width and height (found by bisection: the picture only shrinks as the
 * camera backs off). The picture is then shifted so its centre sits on the monitor's centre.
 */
export function fitMonitor(mon: Monitor, layout: WorldLayout): Fit {
  const points = fitPoints(layout);
  const lo3 = { x: Infinity, y: Infinity, z: Infinity }, hi3 = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const p of points) {
    lo3.x = Math.min(lo3.x, p.x); lo3.y = Math.min(lo3.y, p.y); lo3.z = Math.min(lo3.z, p.z);
    hi3.x = Math.max(hi3.x, p.x); hi3.y = Math.max(hi3.y, p.y); hi3.z = Math.max(hi3.z, p.z);
  }
  const target = { x: (lo3.x + hi3.x) / 2, y: (lo3.y + hi3.y) / 2, z: (lo3.z + hi3.z) / 2 };

  const cam = new PerspectiveCamera(WINDOW_FOV, mon.w / mon.h, NEAR, MAX_DIST * 2);
  const boxAt = (d: number) => {
    pose(cam, stand(layout, target, d), target);
    return box(cam, points, mon.w, mon.h);
  };
  let lo = MIN_DIST, hi = MAX_DIST;
  for (let i = 0; i < ROUNDS; i++) {
    const mid = (lo + hi) / 2, b = boxAt(mid);
    if (b.x1 - b.x0 <= FIT_FILL * mon.w && b.y1 - b.y0 <= FIT_FILL * mon.h) hi = mid; else lo = mid;
  }
  const b = boxAt(hi);
  return {
    mon, target, position: stand(layout, target, hi), dist: hi, near: NEAR, far: Math.max(450, hi + 200),
    shift: { x: (b.x0 + b.x1) / 2 - mon.w / 2, y: (b.y0 + b.y1) / 2 - mon.h / 2 },
    points,
  };
}

/** One camera per fit, posed over the whole monitor, for `toMonitor`. A WeakMap keeps `Fit` a plain data object. */
const wholeMonitor = new WeakMap<Fit, PerspectiveCamera>();

/** Where a world point falls on the monitor, in px from its corner. */
export function toMonitor(fit: Fit, p: Vec3): { x: number; y: number } {
  let cam = wholeMonitor.get(fit);
  if (!cam) {
    cam = new PerspectiveCamera(WINDOW_FOV, fit.mon.w / fit.mon.h, fit.near, fit.far);
    pose(cam, fit.position, fit.target);
    wholeMonitor.set(fit, cam);
  }
  _p.set(p.x, p.y, p.z).project(cam);
  return { x: ((_p.x + 1) / 2) * fit.mon.w - fit.shift.x, y: ((1 - _p.y) / 2) * fit.mon.h - fit.shift.y };
}

/**
 * Point `camera` at the world as the fit stands, showing only `rect`, the window's content area on the monitor.
 * The camera is the same for every window; `setViewOffset` picks each window's own piece of the full monitor's picture,
 * so windows placed side by side join without a seam. The aspect is the monitor's, because the view offset cuts a
 * piece out of a picture that is the whole monitor. Call `restoreCamera` to give the camera back.
 */
export function applyFit(camera: PerspectiveCamera, fit: Fit, rect: Rect): void {
  camera.fov = WINDOW_FOV;
  camera.near = fit.near;
  camera.far = fit.far;
  camera.aspect = fit.mon.w / fit.mon.h;
  camera.position.set(fit.position.x, fit.position.y, fit.position.z);
  camera.up.set(0, 1, 0);
  camera.lookAt(fit.target.x, fit.target.y, fit.target.z);
  camera.setViewOffset(fit.mon.w, fit.mon.h, rect.x + fit.shift.x, rect.y + fit.shift.y, rect.w, rect.h);
  camera.updateProjectionMatrix();
}

/** What a camera needs to be put back as it was. */
export interface CameraSnapshot { fov: number; near: number; far: number; position: Vec3; quaternion: [number, number, number, number] }

/** Take a copy of the camera's pose and lens, before Window view takes it over. */
export function snapshotCamera(c: PerspectiveCamera): CameraSnapshot {
  return {
    fov: c.fov, near: c.near, far: c.far,
    position: { x: c.position.x, y: c.position.y, z: c.position.z },
    quaternion: [c.quaternion.x, c.quaternion.y, c.quaternion.z, c.quaternion.w],
  };
}

/**
 * Give the camera back as snapshotted. The view offset goes and the aspect is the canvas's again: the window may have
 * been resized meanwhile, and a leftover offset or aspect would stretch or crop the tour.
 */
export function restoreCamera(c: PerspectiveCamera, s: CameraSnapshot, aspect: number): void {
  c.fov = s.fov;
  c.near = s.near;
  c.far = s.far;
  c.position.set(s.position.x, s.position.y, s.position.z);
  c.quaternion.set(s.quaternion[0], s.quaternion[1], s.quaternion[2], s.quaternion[3]);
  c.clearViewOffset();
  c.aspect = aspect;
  c.updateProjectionMatrix();
}
