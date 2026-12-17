import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { worldProjects } from "@/config/portfolio";
import { buildLayout } from "@/world/engine/gen/layout";
import {
  FIT_FILL, WINDOW_FOV, applyFit, fitMonitor, fitPoints, frontHeading, restoreCamera, snapshotCamera, toMonitor, windowForward,
} from "./fit";
import type { Monitor, Rect } from "./measure";

const layout = buildLayout(worldProjects);
const mon = (w: number, h: number): Monitor => ({ key: "m", x: 0, y: 0, w, h });
const HD = mon(1920, 1080);
const islandById = (id: string) => layout.islands.find((i) => i.id === id)!;
/** The middle of an island's top, as the tour sees its stop. */
const top = (id: string) => {
  const o = islandById(id).origin;
  return { x: o.x + 0.5, y: o.y + 1, z: o.z + 0.5 };
};

describe("fitPoints", () => {
  it("rings every island: 8 rim points at 1.25 radii, at two heights", () => {
    const pts = fitPoints(layout);
    expect(pts).toHaveLength(layout.islands.length * 16);
    const hero = islandById("hero");
    const ring = pts.slice(0, 16);   // the hero is the layout's first island
    for (const p of ring) {
      expect(Math.hypot(p.x - (hero.origin.x + 0.5), p.z - (hero.origin.z + 0.5))).toBeCloseTo(1.25 * hero.radius, 9);
      expect([hero.origin.y + 1 + 8, hero.origin.y - hero.depth]).toContain(p.y);
    }
    expect(new Set(ring.map((p) => p.y)).size).toBe(2);
  });
});

describe("fitMonitor", () => {
  it.each([[1920, 1080], [1080, 1920], [1280, 720]])("keeps every island inside the monitor with a margin, at %i×%i", (w, h) => {
    const fit = fitMonitor(mon(w, h), layout);
    for (const p of fit.points) {
      const q = toMonitor(fit, p);
      expect(q.x).toBeGreaterThanOrEqual(0.04 * w);
      expect(q.x).toBeLessThanOrEqual(0.96 * w);
      expect(q.y).toBeGreaterThanOrEqual(0.04 * h);
      expect(q.y).toBeLessThanOrEqual(0.96 * h);
    }
  });

  it.each([[1920, 1080], [1080, 1920], [1280, 720]])("fills 90%% of the tighter side, centred, at %i×%i", (w, h) => {
    const fit = fitMonitor(mon(w, h), layout);
    const q = fit.points.map((p) => toMonitor(fit, p));
    const x0 = Math.min(...q.map((p) => p.x)), x1 = Math.max(...q.map((p) => p.x));
    const y0 = Math.min(...q.map((p) => p.y)), y1 = Math.max(...q.map((p) => p.y));
    expect(FIT_FILL).toBe(0.9);
    const fill = Math.max((x1 - x0) / w, (y1 - y0) / h);
    expect(fill).toBeGreaterThanOrEqual(0.895);
    expect(fill).toBeLessThanOrEqual(0.905);
    expect(Math.abs((x0 + x1) / 2 - w / 2)).toBeLessThan(1);
    expect(Math.abs((y0 + y1) / 2 - h / 2)).toBeLessThan(1);
  });

  it("runs the tour left to right", () => {
    const fit = fitMonitor(HD, layout);
    const xs = layout.tourOrder.map((id) => toMonitor(fit, top(id)).x);
    for (let i = 1; i < xs.length; i++) expect(xs[i], `${layout.tourOrder[i]} after ${layout.tourOrder[i - 1]}`).toBeGreaterThan(xs[i - 1]);
  });

  it("is about 9 px per block at 1920×1080", () => {
    const fit = fitMonitor(HD, layout);
    const a = top(layout.tourOrder[0]), b = top(layout.tourOrder[layout.tourOrder.length - 1]);
    const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    const axis = { x: (b.x - a.x) / len, y: (b.y - a.y) / len, z: (b.z - a.z) / len };
    const t = fit.target;
    const p0 = toMonitor(fit, t), p1 = toMonitor(fit, { x: t.x + 10 * axis.x, y: t.y + 10 * axis.y, z: t.z + 10 * axis.z });
    const pxPerBlock = Math.hypot(p1.x - p0.x, p1.y - p0.y) / 10;
    expect(pxPerBlock).toBeGreaterThanOrEqual(7.5);
    expect(pxPerBlock).toBeLessThanOrEqual(10.5);
  });

  it("keeps the camera in front of the islands, with the far plane beyond the sky dome", () => {
    for (const m of [HD, mon(1080, 1920)]) {
      const fit = fitMonitor(m, layout);
      expect(fit.near).toBe(5);
      expect(fit.far).toBe(Math.max(450, fit.dist + 200));
      expect(fit.far).toBeGreaterThan(400);
      expect(Math.hypot(fit.position.x - fit.target.x, fit.position.y - fit.target.y, fit.position.z - fit.target.z)).toBeCloseTo(fit.dist, 9);
    }
  });

  it("looks down at the pitch, from the front", () => {
    const fit = fitMonitor(HD, layout);
    expect(fit.position.y).toBeGreaterThan(fit.target.y);
    expect((fit.position.y - fit.target.y) / fit.dist).toBeCloseTo(Math.sin(0.5), 9);
  });

  it("lines windows up without a seam", () => {
    const fit = fitMonitor(HD, layout);
    const cam = new PerspectiveCamera(40, 1, 0.1, 600);
    const rects: Rect[] = [
      { x: 0, y: 0, w: 640, h: 1080 }, { x: 640, y: 0, w: 640, h: 1080 }, { x: 1280, y: 0, w: 640, h: 1080 }, { x: 560, y: 240, w: 800, h: 600 },
    ];
    for (const r of rects) {
      applyFit(cam, fit, r);
      cam.updateMatrixWorld();
      for (const p of fit.points) {
        const n = new Vector3(p.x, p.y, p.z).project(cam);
        const want = toMonitor(fit, p);
        expect(r.x + ((n.x + 1) / 2) * r.w).toBeCloseTo(want.x, 2);
        expect(r.y + ((1 - n.y) / 2) * r.h).toBeCloseTo(want.y, 2);
      }
    }
  });

  it("sets the camera's field of view, planes and aspect for the whole monitor", () => {
    const fit = fitMonitor(HD, layout);
    const cam = new PerspectiveCamera(40, 1, 0.1, 600);
    applyFit(cam, fit, { x: 0, y: 0, w: 640, h: 1080 });
    expect(cam.fov).toBe(WINDOW_FOV);
    expect(cam.near).toBe(fit.near);
    expect(cam.far).toBe(fit.far);
    expect(cam.aspect).toBeCloseTo(1920 / 1080, 12);
    expect(cam.view).toMatchObject({ enabled: true, fullWidth: 1920, fullHeight: 1080, width: 640, height: 1080 });
    expect(cam.position.toArray()).toEqual([fit.position.x, fit.position.y, fit.position.z]);
  });
});

describe("Ezra's front", () => {
  it("faces his front heading toward the camera", () => {
    const fit = fitMonitor(HD, layout);
    const h = frontHeading(layout);
    const away = { x: fit.position.x - fit.target.x, z: fit.position.z - fit.target.z };
    const len = Math.hypot(away.x, away.z);
    expect(Math.sin(h) * (away.x / len) + Math.cos(h) * (away.z / len)).toBeGreaterThan(0.999);
  });
  it("looks along a unit horizontal forward, across the strip", () => {
    const f = windowForward(layout);
    expect(Math.hypot(f.x, f.z)).toBeCloseTo(1, 12);
    const a = islandById(layout.tourOrder[0]).origin, b = islandById(layout.tourOrder[layout.tourOrder.length - 1]).origin;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    // forward is the strip's normal turned 0.2 rad toward the strip, so the strip still runs left to right across the screen
    expect((f.x * (b.x - a.x) + f.z * (b.z - a.z)) / len).toBeCloseTo(Math.sin(0.2), 9);
    expect(f.z).toBeLessThan(0);
  });
});

describe("snapshotCamera and restoreCamera", () => {
  // Review Focus 5: leaving after the window was resized in Window view
  it("gives the tour camera back after a resize", () => {
    const fit = fitMonitor(HD, layout);
    const cam = new PerspectiveCamera(40, 1.6, 0.1, 600);
    cam.position.set(12, 34, 56);
    cam.lookAt(0, 3, 0);
    const snap = snapshotCamera(cam);
    applyFit(cam, fit, { x: 0, y: 0, w: 640, h: 1080 });
    restoreCamera(cam, snap, 1.25);
    expect(cam.view === null || !cam.view.enabled).toBe(true);
    expect([cam.fov, cam.near, cam.far, cam.aspect]).toEqual([40, 0.1, 600, 1.25]);
    expect(cam.position.toArray()).toEqual([12, 34, 56]);
    expect(cam.quaternion.toArray()).toEqual(snap.quaternion);
    expect(cam.projectionMatrix.elements).toEqual(new PerspectiveCamera(40, 1.25, 0.1, 600).projectionMatrix.elements);
  });
  it("takes a copy, so moving the camera afterwards does not change the snapshot", () => {
    const cam = new PerspectiveCamera(40, 1.6, 0.1, 600);
    cam.position.set(1, 2, 3);
    const snap = snapshotCamera(cam);
    cam.position.set(9, 9, 9);
    cam.quaternion.set(0, 1, 0, 0);
    expect(snap.position).toEqual({ x: 1, y: 2, z: 3 });
    expect(snap.quaternion).toEqual([0, 0, 0, 1]);
  });
});
