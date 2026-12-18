import { describe, expect, it } from "vitest";
import type { TiltSignal } from "@/world/state/tilt";
import { createTiltState, MOTION, resetSignal, stepTilt, tremble, viewAxes, type ViewAxes } from "./motion";

const fresh = (): TiltSignal => ({ x: 0, z: 0, leanX: 0, leanZ: 0, lift: 0, lifting: false, quakes: 0, balls: [] });
/** A small seeded generator, so a quake's kick is the same every run. */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const input = (o: Partial<{ tx: number; ty: number; flip: boolean; shook: boolean }> = {}) => ({ tx: 0, ty: 0, flip: false, shook: false, ...o });
const axes = (forward = { x: 0, y: -0.5, z: -1 }): ViewAxes => viewAxes(forward, { rx: 1, rz: 0, fx: 0, fz: -1 });
const DT = 1 / 60;

/** A world to step: the state, the signal, the input and the seeded rng, with `run` advancing it. */
function rig(a: ViewAxes = axes()) {
  const st = createTiltState(), out = fresh(), inp = input(), rng = seeded(7);
  return {
    st, out, inp,
    step(calm = false, dt = DT) { return stepTilt(st, out, inp, a, calm, dt, rng); },
    run(seconds: number, calm = false, dt = DT) { for (let t = 0; t < seconds - 1e-9; t += dt) stepTilt(st, out, inp, a, calm, dt, rng); },
  };
}

describe("a still phone", () => {
  it("keeps a still phone's world exactly calm", () => {
    const r = rig();
    r.run(10);
    expect(r.out).toMatchObject({ x: 0, z: 0, leanX: 0, leanZ: 0, lift: 0, lifting: false, quakes: 0 });
    for (const v of [r.out.x, r.out.z, r.out.leanX, r.out.leanZ, r.out.lift]) expect(Object.is(v, 0)).toBe(true); // no -0 either
  });
});

describe("the slope", () => {
  it("rolls downhill along the camera's axes", () => {
    const r = rig();
    r.inp.tx = 1;
    r.run(2);
    expect(r.out.x).toBeCloseTo(Math.sin((26 * Math.PI) / 180), 2); // 0.438
    expect(Math.abs(r.out.z)).toBeLessThan(1e-9);

    const turned = rig(axes({ x: 1, y: -1, z: 0 })); // the camera looks along +x: its right is +z
    turned.inp.tx = 1;
    turned.run(2);
    expect(turned.out.z).toBeCloseTo(0.438, 2);
    expect(Math.abs(turned.out.x)).toBeLessThan(1e-9);

    const away = rig();
    away.inp.ty = 1; // top edge down: downhill is the way the camera looks, -z
    away.run(2);
    expect(away.out.z).toBeCloseTo(-0.438, 2);
  });

  it("keeps tilt subtle while a panel is open", () => {
    const r = rig();
    r.inp.tx = 1;
    r.run(2, true);
    expect(r.out.x).toBeCloseTo(Math.sin(MOTION.calm * 26 * (Math.PI / 180)), 2); // 0.158
  });

  it("settles to exactly nothing again when the phone comes back to rest", () => {
    const r = rig();
    r.inp.tx = 1;
    r.run(2);
    r.inp.tx = 0;
    r.run(3);
    expect(r.out.x).toBe(0);
    expect(r.out.z).toBe(0);
  });
});

describe("the lean spring", () => {
  it("leans with a spring: overshoots, then settles on 0.8 of the slope", () => {
    const r = rig();
    r.inp.tx = 1;
    let over = false;
    for (let i = 0; i < 180; i++) {
      r.step();
      if (r.out.leanX > MOTION.leanGain * r.out.x + 1e-4) over = true;
    }
    expect(over).toBe(true);
    expect(Math.abs(r.out.leanX - MOTION.leanGain * r.out.x)).toBeLessThan(0.01);
    expect(Math.abs(r.out.leanZ)).toBeLessThan(0.01);
  });

  it("stays finite and small on a long frame", () => {
    const r = rig();
    for (let i = 0; i < 100; i++) {
      r.inp.tx = i % 20 < 10 ? 1 : -1;
      r.inp.ty = i % 30 < 15 ? 1 : -1;
      r.inp.shook = i % 25 === 0;
      r.step(false, 0.1);
      for (const v of [r.out.x, r.out.z, r.out.leanX, r.out.leanZ, r.out.lift]) expect(Number.isFinite(v)).toBe(true);
      expect(Math.abs(r.out.leanX)).toBeLessThan(1);
      expect(Math.abs(r.out.leanZ)).toBeLessThan(1);
    }
    r.step(false, 5); // a backgrounded tab's frame counts as 0.1 s
    expect(Number.isFinite(r.out.leanX)).toBe(true);
    expect(Math.abs(r.out.leanX)).toBeLessThan(1);
  });

  it("stops leaning as things float up", () => {
    const r = rig();
    r.inp.tx = 1;
    r.run(2);
    expect(r.out.leanX).toBeGreaterThan(0.3);
    r.inp.flip = true;
    r.run(4);
    expect(Math.abs(r.out.leanX)).toBeLessThan(0.01);
  });
});

describe("a quake", () => {
  it("starts a quake only when allowed", () => {
    const r = rig();
    r.inp.shook = true;
    expect(r.step()).toBe(true);
    expect(r.out.quakes).toBe(1);
    expect(r.inp.shook).toBe(false);
    expect(r.step()).toBe(false); // once

    // the lean wobbles, then settles
    r.run(0.2 - DT * 2);
    expect(Math.hypot(r.out.leanX, r.out.leanZ)).toBeGreaterThan(0.01);
    r.run(2.8);
    expect(Math.hypot(r.out.leanX, r.out.leanZ)).toBeLessThan(0.01);

    // a panel is open: dropped, not queued
    r.inp.shook = true;
    expect(r.step(true)).toBe(false);
    expect(r.out.quakes).toBe(1);
    expect(r.inp.shook).toBe(false);
    expect(r.step(false)).toBe(false);
    expect(r.out.quakes).toBe(1);

    // the phone is upside down
    const f = rig();
    f.inp.flip = true;
    f.inp.shook = true;
    expect(f.step()).toBe(false);
    expect(f.out.quakes).toBe(0);
    expect(f.inp.shook).toBe(false);
  });

  it("kicks the lean in a direction the generator picks", () => {
    const a = rig(), b = rig();
    a.inp.shook = true;
    a.step();
    b.inp.shook = true;
    b.step();
    expect(a.out.leanX).toBe(b.out.leanX); // same seed, same kick
    expect(a.out.leanZ).toBe(b.out.leanZ);
    const out = fresh();
    stepTilt(createTiltState(), out, input({ shook: true }), axes(), false, DT, () => 0.25); // a quarter turn: all along z
    expect(Math.abs(out.leanZ)).toBeGreaterThan(Math.abs(out.leanX) * 100);
  });
});

describe("the float", () => {
  it("floats and brings things back", () => {
    const r = rig();
    r.inp.tx = 1;
    r.run(1);
    const before = r.out.x;
    r.inp.flip = true;
    const lifts: number[] = [];
    for (let i = 0; i < 90; i++) {
      r.step();
      lifts.push(r.out.lift);
      expect(r.out.lifting).toBe(true);
      if (i === 44) expect(r.out.lift).toBeCloseTo(0.5, 9); // 0.75 s
    }
    expect(r.out.lift).toBe(1); // 1.5 s, exactly
    expect(before).toBeGreaterThan(0.3); // the tilt had been carrying things
    expect(r.out.x).toBe(0); // and upside down it has slid to nothing
    r.inp.flip = false;
    for (let i = 0; i < 180; i++) {
      r.step();
      lifts.push(r.out.lift);
      if (i === 89) expect(r.out.lift).toBeCloseTo(0.5, 9); // 1.5 s after letting go
      expect(r.out.lifting).toBe(false);
    }
    expect(r.out.lift).toBe(0); // 3 s, exactly
    for (let i = 1; i < lifts.length; i++) {
      if (i < 90) expect(lifts[i]).toBeGreaterThanOrEqual(lifts[i - 1]);
      else expect(lifts[i]).toBeLessThanOrEqual(lifts[i - 1]);
    }
  });

  it("ends a float after 12 s and is re-armed by turning upright", () => {
    const r = rig();
    r.inp.flip = true;
    r.run(11.9);
    expect(r.out.lifting).toBe(true);
    r.run(0.2);
    expect(r.out.lifting).toBe(false);
    r.run(3);
    expect(r.out.lift).toBe(0); // down by 15 s
    r.inp.flip = false;
    r.step();
    r.inp.flip = true;
    r.step();
    expect(r.out.lifting).toBe(true); // turned upright and over again: a fresh 12 s
  });

  it("ends the float on the frame the 12 s are up, and is down by 15 s", () => {
    const r = rig();
    r.inp.flip = true;
    r.run(12);
    expect(r.out.lifting).toBe(false);
    r.run(3);
    expect(r.out.lift).toBe(0);
  });

  it("counts a long frame as 0.1 s of upside down", () => {
    const r = rig();
    r.inp.flip = true;
    for (let i = 0; i < 119; i++) r.step(false, 5); // 11.9 s as the float counts it
    expect(r.out.lifting).toBe(true);
    r.step(false, 5);
    r.step(false, 5);
    expect(r.out.lifting).toBe(false);
  });

  it("does not float while a panel is open, but may once it closes", () => {
    const r = rig();
    r.inp.flip = true;
    r.run(2, true);
    expect(r.out.lifting).toBe(false);
    expect(r.out.lift).toBe(0);
    r.run(0.1, false); // the time spent calm still counted toward the 12 s, but 2 s is not 12
    expect(r.out.lifting).toBe(true);
  });
});

describe("the camera's tremble", () => {
  it("trembles briefly", () => {
    const o = { x: 0, y: 0, z: 0 };
    expect(tremble(-0.1, o)).toEqual({ x: 0, y: 0, z: 0 });
    expect(tremble(MOTION.trembleTime, o)).toEqual({ x: 0, y: 0, z: 0 });
    expect(tremble(0.05, o)).toBe(o);
    expect(Math.hypot(o.x, o.y, o.z)).toBeGreaterThan(0);
    const cap = MOTION.tremble * Math.sqrt(2.49);
    for (let q = 0; q < MOTION.trembleTime; q += 0.005) {
      tremble(q, o);
      expect(Math.hypot(o.x, o.y, o.z)).toBeLessThanOrEqual(cap + 1e-12);
    }
  });
});

describe("view axes", () => {
  it("takes right and forward from where the camera looks, on the ground plane", () => {
    const a = viewAxes({ x: 0, y: -0.5, z: -1 }, { rx: 9, rz: 9, fx: 9, fz: 9 });
    expect(a.rx).toBeCloseTo(1, 12);
    expect(a.rz).toBeCloseTo(0, 12);
    expect(a.fx).toBeCloseTo(0, 12);
    expect(a.fz).toBeCloseTo(-1, 12);
    const b = viewAxes({ x: 3, y: -2, z: 0 }, a);
    expect(b).toBe(a);
    expect(b.fx).toBeCloseTo(1, 12);
    expect(b.rz).toBeCloseTo(1, 12);
  });

  it("keeps the last axes when looking straight down", () => {
    const prev = { rx: 0.6, rz: 0.8, fx: -0.8, fz: 0.6 };
    const out = viewAxes({ x: 0, y: -1, z: 0 }, prev);
    expect(out).toBe(prev);
    expect(prev).toEqual({ rx: 0.6, rz: 0.8, fx: -0.8, fz: 0.6 });
  });
});

describe("resetSignal", () => {
  it("zeroes the values and keeps the quake count and the balls", () => {
    const ball = { ball: { pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, onGround: true, spin: 0, held: false }, home: { x: 0, y: 0, z: 0 } };
    const s: TiltSignal = { x: 0.3, z: -0.2, leanX: 0.1, leanZ: 0.2, lift: 0.7, lifting: true, quakes: 4, balls: [ball] };
    resetSignal(s);
    expect(s).toMatchObject({ x: 0, z: 0, leanX: 0, leanZ: 0, lift: 0, lifting: false, quakes: 4 });
    expect(s.balls).toEqual([ball]);
  });
});
