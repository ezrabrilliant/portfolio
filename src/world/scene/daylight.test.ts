import { describe, expect, it } from "vitest";
import { DAY_CYCLE, SUN_AXIS_X, SUN_AXIS_Y, SUN_DIR, daylightK } from "./daylight";

describe("daylight", () => {
  it("starts in the day, reaches golden hour half way, returns", () => {
    expect(daylightK(0)).toBeCloseTo(0, 9);
    expect(daylightK(DAY_CYCLE / 2)).toBeCloseTo(1, 9);
    expect(daylightK(DAY_CYCLE)).toBeCloseTo(0, 9);
  });
});

describe("the sun", () => {
  it("shines from above, along a unit direction", () => {
    expect(SUN_DIR.length()).toBeCloseTo(1, 12);
    expect(SUN_DIR.y).toBeGreaterThan(0);
  });

  it("has orthonormal shadow camera axes across it", () => {
    for (const a of [SUN_AXIS_X, SUN_AXIS_Y]) expect(a.length()).toBeCloseTo(1, 12);
    expect(SUN_AXIS_X.dot(SUN_AXIS_Y)).toBeCloseTo(0, 12);
    expect(SUN_AXIS_X.dot(SUN_DIR)).toBeCloseTo(0, 12);
    expect(SUN_AXIS_Y.dot(SUN_DIR)).toBeCloseTo(0, 12);
    // right-handed, as Object3D.lookAt makes a camera's axes: x × y = z, with z pointing at the sun
    expect(SUN_AXIS_X.clone().cross(SUN_AXIS_Y).distanceTo(SUN_DIR)).toBeLessThan(1e-12);
  });
});
