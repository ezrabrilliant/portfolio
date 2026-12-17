import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { worldProjects } from "@/config/portfolio";
import { buildLayout } from "@/world/engine/gen/layout";
import { SUN_AXIS_X, SUN_AXIS_Y, SUN_DIR } from "@/world/scene/daylight";
import { WINDOW_PITCH, fitMonitor } from "./fit";
import { shadowBox, windowFrameFor } from "./frame";

const layout = buildLayout(worldProjects);
const v = (p: { x: number; y: number; z: number }) => new Vector3(p.x, p.y, p.z);

describe.each([[1920, 1080], [1080, 1920]])("windowFrameFor at %i×%i", (w, h) => {
  const fit = fitMonitor({ key: "m", x: 0, y: 0, w, h }, layout);
  const f = windowFrameFor(fit, 1.8e9 + 0.25);

  it("passes the wall clock through", () => {
    expect(f.now).toBe(1.8e9 + 0.25);
  });

  it("pushes the fog out past the fit distance, so no island is washed out (at most a fifth of the way in)", () => {
    expect(f.fog.near).toBe(fit.dist + 6);
    expect(f.fog.far).toBe(fit.dist + 150);
    const cam = v(fit.position);
    for (const p of fit.points) {
      const k = (cam.distanceTo(v(p)) - f.fog.near) / (f.fog.far - f.fog.near);
      expect(k).toBeLessThanOrEqual(0.2);
    }
  });

  it("fades the clouds before their wrap seam, around the archipelago's middle", () => {
    expect(f.cloudFade.near).toBe(fit.dist - 10);
    expect(f.cloudFade.far).toBe(Math.min(fit.dist + 140, fit.dist * Math.cos(WINDOW_PITCH) + 204));
    expect(f.cloudCentre).toEqual({ x: fit.target.x, z: fit.target.z });
  });

  it("puts every island inside the sun's shadow box", () => {
    const { centre, half, sunDistance } = f.shadow;
    const c = v(centre);
    const sun = c.clone().addScaledVector(SUN_DIR, sunDistance);
    for (const p of fit.points) {
      const d = v(p).sub(c);
      expect(Math.abs(d.dot(SUN_AXIS_X))).toBeLessThanOrEqual(half.x);
      expect(Math.abs(d.dot(SUN_AXIS_Y))).toBeLessThanOrEqual(half.y);
      const depth = sun.clone().sub(v(p)).dot(SUN_DIR);
      expect(depth).toBeGreaterThanOrEqual(1);
      expect(depth).toBeLessThanOrEqual(2 * sunDistance);
    }
  });

  it("fills `out` in place, and keeps one shadow box per fit", () => {
    const out = windowFrameFor(fit, 3);
    const again = windowFrameFor(fit, 4, out);
    expect(again).toBe(out);
    expect(again.now).toBe(4);
    expect(again.shadow).toBe(windowFrameFor(fit, 5).shadow);
  });
});

describe("shadowBox", () => {
  it("is the points' box across and along the sun, padded by 2 blocks, with the sun half its depth + 10 away", () => {
    const p = v({ x: 3, y: 4, z: 5 });
    const ax = SUN_AXIS_X.clone().multiplyScalar(6), ay = SUN_AXIS_Y.clone().multiplyScalar(3), az = SUN_DIR.clone().multiplyScalar(8);
    // the box's corners in light space: ±6 across, ±3 up, ±8 along the sun, around p
    const pts = [-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [-1, 1].map((k) => p.clone().addScaledVector(ax, i).addScaledVector(ay, j).addScaledVector(az, k))));
    const s = shadowBox(pts);
    expect(s.half.x).toBeCloseTo(8, 9);
    expect(s.half.y).toBeCloseTo(5, 9);
    expect(s.sunDistance).toBeCloseTo(8 + 2 + 10, 9);
    expect(v(s.centre).distanceTo(p)).toBeLessThan(1e-9);
  });
});
