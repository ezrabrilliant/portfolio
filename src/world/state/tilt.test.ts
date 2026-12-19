import { describe, expect, it, vi } from "vitest";
import { canTilt, ezraLean, tilt, type TiltEnv } from "./tilt";

const env = (o: Partial<TiltEnv> = {}): TiltEnv => ({ coarse: true, secure: true, reduced: false, motion: {}, orientation: {}, ...o });

describe("who gets tilt", () => {
  it("listens on a touch phone with a sensor, and asks where the browser asks", () => {
    expect(canTilt(env())).toBe("listen");
    expect(canTilt(env({ motion: { requestPermission: () => {} } }))).toBe("ask");
    expect(canTilt(env({ motion: undefined, orientation: { requestPermission: () => {} } }))).toBe("ask");
  });

  it("is off without a touch screen, a secure page, a sensor, or when motion is reduced", () => {
    for (const o of [{ coarse: false }, { secure: false }, { reduced: true }, { motion: undefined, orientation: undefined }]) {
      expect(canTilt(env(o))).toBeNull();
    }
  });

  it("is off outside a browser", () => {
    expect(canTilt()).toBeNull();
  });

  // it runs outside the world's error boundary: a throw here would take the whole world down
  it("is off, without throwing, in a browser that has no matchMedia", () => {
    vi.stubGlobal("window", { DeviceMotionEvent: {}, DeviceOrientationEvent: {} });
    vi.stubGlobal("isSecureContext", true);
    try {
      expect(() => canTilt()).not.toThrow();
      expect(canTilt()).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("reads the browser's own touch screen, page and sensors", () => {
    const ctors = { DeviceMotionEvent: {}, DeviceOrientationEvent: {} };
    vi.stubGlobal("window", ctors);
    vi.stubGlobal("isSecureContext", true);
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q === "(pointer: coarse)" }));
    try {
      expect(canTilt()).toBe("listen");
      vi.stubGlobal("window", { ...ctors, DeviceMotionEvent: { requestPermission: () => {} } });
      expect(canTilt()).toBe("ask");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("Ezra's lean", () => {
  const o = { x: 0, z: 0 };

  it("leans him forward when the world slopes the way he faces", () => {
    ezraLean(0, 0.2, 0, o); // facing +z
    expect(o.x).toBeCloseTo(0.05, 12);
    expect(o.z).toBeCloseTo(0, 12);
    expect(ezraLean(0.2, 0, Math.PI / 2, o).x).toBeCloseTo(0.05, 12); // facing +x
  });

  it("leans him sideways when it slopes to one side of him", () => {
    expect(ezraLean(0.2, 0, 0, o).z).toBeCloseTo(-0.05, 12); // facing +z, +x is his left: the top goes toward +x
  });

  it("never leans past a small cap", () => {
    expect(Math.hypot(...Object.values(ezraLean(0, 1, 0, o)))).toBeCloseTo(0.1, 12);
  });

  it("does nothing where there is no tilt", () => {
    ezraLean(0, 0, 1.3, o);
    expect(Math.abs(o.x) + Math.abs(o.z)).toBe(0);
  });
});

describe("the shared signal", () => {
  it("starts calm, with no balls registered", () => {
    expect(tilt).toMatchObject({ x: 0, z: 0, leanX: 0, leanZ: 0, lift: 0, lifting: false, quakes: 0, balls: [] });
  });
});
