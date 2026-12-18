import { describe, expect, it } from "vitest";
import type { Vec3 } from "@/world/engine/types";
import { checkFlip, createSensor, readDown, readMotion, readOrientation, resumeSensor, screenFrame, SENSOR } from "./sensor";

const D2R = Math.PI / 180;
/** Gravity in the phone's frame for roll `r` and pitch `p` (degrees): the same maths the sensor undoes. */
const phone = (r: number, p: number): Vec3 => ({
  x: Math.sin(r * D2R),
  y: -Math.cos(r * D2R) * Math.sin(p * D2R),
  z: -Math.cos(r * D2R) * Math.cos(p * D2R),
});
const scaled = (v: Vec3, k: number): Vec3 => ({ x: v.x * k, y: v.y * k, z: v.z * k });
const G = 9.8;

describe("screenFrame", () => {
  it("leaves the phone's frame alone at angle 0 and turns it a quarter at 90", () => {
    const out = { x: 0, y: 0, z: 0 };
    expect(screenFrame({ x: 0.2, y: -0.7, z: -0.5 }, 0, out)).toBe(out);
    expect(out).toEqual({ x: 0.2, y: -0.7, z: -0.5 });
    screenFrame({ x: -1, y: 0, z: 0 }, 90, out); // landscape, top of the phone to the left: gravity runs out of the screen's bottom
    expect(out.x).toBeCloseTo(0, 12);
    expect(out.y).toBeCloseTo(-1, 12);
  });

  it("can write over its own input", () => {
    const v = { x: 1, y: 0, z: 0 };
    screenFrame(v, 90, v);
    expect(v.x).toBeCloseTo(0, 12);
    expect(v.y).toBeCloseTo(1, 12);
  });
});

describe("tilt from the way the phone is held", () => {
  it("takes the first reading as rest", () => {
    const s = createSensor();
    readDown(s, phone(5, 45), 0, 0);
    expect(s.tx).toBe(0);
    expect(s.ty).toBe(0);
  });

  it("tilts right when the right edge goes down", () => {
    const s = createSensor();
    readDown(s, phone(5, 45), 0, 0);
    readDown(s, phone(15, 45), 100, 0);
    // the rest follows first (k = 1 - e^(-0.1/9)), then the difference: (10 - 10k - 2.5) / 26
    expect(s.tx).toBeCloseTo(0.284, 3);
    expect(s.ty).toBe(0);
  });

  it("tilts away when the top edge goes down", () => {
    const s = createSensor();
    readDown(s, phone(0, 45), 0, 0);
    readDown(s, phone(0, 35), 100, 0);
    expect(s.ty).toBeCloseTo(0.284, 3);
    expect(s.tx).toBe(0);
  });

  it("ignores a hand's tremor", () => {
    const s = createSensor();
    readDown(s, phone(0, 45), 0, 0);
    readDown(s, phone(2, 46), 0, 0);
    expect(s.tx).toBe(0);
    expect(s.ty).toBe(0);
  });

  it("caps the tilt at full", () => {
    const s = createSensor();
    readDown(s, phone(0, 45), 0, 0);
    readDown(s, phone(60, 45), 0, 0);
    expect(s.tx).toBeCloseTo(1, 9);
    readDown(s, phone(40, 10), 0, 0);
    expect(Math.hypot(s.tx, s.ty)).toBeCloseTo(1, 9);
  });

  it("lets the rest follow in about 9 s", () => {
    const s = createSensor();
    readDown(s, phone(0, 45), 0, 0);
    let t = 0;
    const holdTo = (end: number) => { for (; t < end; t += 50) readDown(s, phone(10, 45), t + 50, 0); };
    holdTo(9000);
    // rest = 10 (1 - e^-1) = 6.32, so (10 - 6.32 - 2.5) / 26 = 0.045
    expect(s.tx).toBeGreaterThan(0.035);
    expect(s.tx).toBeLessThan(0.06);
    holdTo(13000); // the held tilt has sunk into the dead zone at about 12.5 s
    expect(s.tx).toBe(0);
  });

  it("maps through the screen's rotation", () => {
    const d = { x: 0, y: -Math.sin(10 * D2R), z: -Math.cos(10 * D2R) };
    const s90 = createSensor();
    readDown(s90, { x: 0, y: 0, z: -1 }, 0, 90);
    readDown(s90, d, 100, 90);
    expect(s90.tx).toBeCloseTo(0.284, 3);
    expect(s90.ty).toBeCloseTo(0, 9);
    const s0 = createSensor();
    readDown(s0, { x: 0, y: 0, z: -1 }, 0, 0);
    readDown(s0, d, 100, 0);
    expect(s0.tx).toBe(0);
    expect(s0.ty).toBeCloseTo(-0.284, 3);
  });

  it("retakes the rest when the screen rotates", () => {
    const s = createSensor();
    readDown(s, phone(0, 45), 0, 0);
    readDown(s, phone(0, 45), 10, 90); // the same pose, now read through a landscape screen
    expect(s.tx).toBe(0);
    expect(s.ty).toBe(0);
    readDown(s, phone(0, 55), 20, 90); // a further 10 degrees of screen roll
    expect(s.tx).toBeGreaterThan(0.2);
  });

  it("retakes the rest after a gap, but not after a short one", () => {
    const long = createSensor();
    readDown(long, phone(0, 45), 0, 0);
    readDown(long, phone(20, 70), 600_000, 0);
    expect(long.tx).toBe(0);
    expect(long.ty).toBe(0);

    const short = createSensor();
    readDown(short, phone(0, 45), 0, 0);
    readDown(short, phone(20, 45), 4000, 0);
    // 4 s is under the gap, so the rest follows 1 - e^(-4/9) = 36 % of the way: (20 - 7.2 - 2.5) / 26 = 0.40.
    // (The brief said "> 0.5", which only holds if the rest does not follow at all; the 9 s formula gives 0.40.)
    expect(SENSOR.gapMs).toBeGreaterThan(4000);
    expect(short.tx).toBeCloseTo(((20 * Math.exp(-4000 / 1000 / SENSOR.restTau)) - SENSOR.deadDeg) / SENSOR.maxDeg, 9);
    expect(short.tx).toBeGreaterThan(0.35);
  });
});

describe("turning the phone upside down", () => {
  it("turns upside down only after a quarter second, with hysteresis", () => {
    const s = createSensor();
    readOrientation(s, -90, 0, 0, 0); // the top of the phone points at the floor
    checkFlip(s, 0);
    expect(s.flip).toBe(false);
    checkFlip(s, 260);
    expect(s.flip).toBe(true);
    expect(s.tx).toBe(0);
    expect(s.ty).toBe(0);

    readOrientation(s, -30, 0, 270, 0); // screen y 0.5: between the two thresholds, so it does not end the flip
    checkFlip(s, 270);
    checkFlip(s, 900);
    expect(s.flip).toBe(true);

    readOrientation(s, 45, 0, 1000, 0); // upright again: needs its own quarter second
    checkFlip(s, 1000);
    checkFlip(s, 1100);
    expect(s.flip).toBe(true);
    checkFlip(s, 1260);
    expect(s.flip).toBe(false);

    // the rest is retaken 500 ms after the flip ended: no tilt until then, and none for the pose it is retaken in
    readOrientation(s, 30, 10, 1400, 0);
    expect(s.tx).toBe(0);
    expect(s.ty).toBe(0);
    readOrientation(s, 30, 10, 1800, 0);
    expect(s.tx).toBe(0);
    expect(s.ty).toBe(0);
    readOrientation(s, 30, 25, 1900, 0); // and from then on it tilts again
    expect(s.tx).toBeGreaterThan(0);
  });

  it("does not start a flip from upright at the middle reading", () => {
    const s = createSensor();
    readOrientation(s, -30, 0, 0, 0);
    checkFlip(s, 0);
    checkFlip(s, 1000);
    expect(s.flip).toBe(false);
  });

  it("counts a flip that starts at time 0", () => {
    const s = createSensor();
    readOrientation(s, -90, 0, 0, 0);
    checkFlip(s, 0); // time 0 is a real time, not "not counting"
    checkFlip(s, 251);
    expect(s.flip).toBe(true);
  });

  it("judges upside down through the screen's rotation", () => {
    const s = createSensor();
    // landscape (angle 90): the screen's up is the phone's +x edge, so gravity along +x means the screen's top is at the floor
    readOrientation(s, 0, 90, 0, 90); // gamma 90: gravity along the phone's +x
    checkFlip(s, 0);
    checkFlip(s, 300);
    expect(s.flip).toBe(true);
    const t = createSensor();
    readOrientation(t, 0, 90, 0, 0); // the same pose through a portrait screen is only the phone on its side
    checkFlip(t, 0);
    checkFlip(t, 300);
    expect(t.flip).toBe(false);
  });
});

describe("shaking", () => {
  const base = { x: 0, y: G, z: 0 };
  const peak = (s: ReturnType<typeof createSensor>, t: number, a = 15) => readMotion(s, base, { x: a, y: 0, z: 0 }, t, 0);

  it("recognises a shake, not walking", () => {
    const s = createSensor();
    peak(s, 0);
    peak(s, 100);
    expect(s.shook).toBe(false);
    peak(s, 200);
    expect(s.shook).toBe(true);

    s.shook = false; // the consumer clears it
    peak(s, 1000);
    peak(s, 1100);
    peak(s, 1200);
    expect(s.shook).toBe(false); // the cooldown
    peak(s, 3300);
    peak(s, 3400);
    peak(s, 3500);
    expect(s.shook).toBe(true);
  });

  it("counts a burst under 60 ms as one peak", () => {
    const s = createSensor();
    peak(s, 0);
    peak(s, 30);
    peak(s, 50);
    expect(s.shook).toBe(false);
  });

  it("is not set by a walking rhythm", () => {
    const s = createSensor();
    for (let t = 0; t < 10_000; t += 500) peak(s, t, 6);
    expect(s.shook).toBe(false);
  });

  it("does not remember peaks from before a pause", () => {
    const s = createSensor();
    peak(s, 0);
    peak(s, 100);
    peak(s, 1100); // the first has left the 900 ms window
    expect(s.shook).toBe(false);
  });

  it("finds peaks itself when the phone reports no linear acceleration", () => {
    const s = createSensor();
    let t = 0;
    const calm = (until: number) => { for (; t < until; t += 16) readMotion(s, base, null, t, 0); };
    calm(1000);
    for (let i = 0; i < 3; i++) {
      readMotion(s, { x: 18, y: G, z: 0 }, null, t, 0); // the low-pass moves first, then |accG - lp| is about 15
      t += 16;
      expect(s.shook).toBe(i === 2);
      calm(t + 84);
    }
  });
});

describe("which way the phone reports gravity", () => {
  /** Three rounds of orientation then motion 10 ms later, 100 ms apart, with the motion on `motion`'s sign. */
  const teach = (s: ReturnType<typeof createSensor>, motion: Vec3) => {
    for (let i = 0; i < 3; i++) {
      readOrientation(s, 90, 0, i * 100, 0); // upright: gravity out of the phone's bottom
      readMotion(s, motion, null, i * 100 + 10, 0);
    }
  };
  /** Then motion alone, the phone upside down by the sign Android uses (+9.8 on y when upright), and a flip check. */
  const turnOver = (s: ReturnType<typeof createSensor>) => {
    for (let i = 0; i < 40; i++) readMotion(s, { x: 0, y: G, z: 0 }, null, 1200 + i * 16, 0);
    checkFlip(s, 1900);
    checkFlip(s, 2160);
  };

  it("learns Apple's sign from the orientation, and reads it as the phone turned over", () => {
    const s = createSensor();
    teach(s, { x: 0, y: -G, z: 0 });
    turnOver(s);
    expect(s.flip).toBe(true);
  });

  it("assumes Android's sign on a fresh sensor, where the same readings mean upright", () => {
    const s = createSensor();
    turnOver(s);
    expect(s.flip).toBe(false);
  });

  it("holds a learnt sign against a couple of odd readings", () => {
    const s = createSensor();
    for (let i = 0; i < 6; i++) {
      readOrientation(s, 90, 0, i * 100, 0);
      readMotion(s, { x: 0, y: -G, z: 0 }, null, i * 100 + 10, 0); // Apple's sign, six votes
    }
    for (let i = 0; i < 2; i++) {
      readOrientation(s, 90, 0, 1000 + i * 100, 0);
      readMotion(s, { x: 0, y: G, z: 0 }, null, 1010 + i * 100, 0); // two the other way
    }
    for (let i = 0; i < 40; i++) readMotion(s, { x: 0, y: G, z: 0 }, null, 2000 + i * 16, 0);
    checkFlip(s, 2700);
    checkFlip(s, 2960);
    expect(s.flip).toBe(true);
  });

  it("only learns when the orientation is fresh", () => {
    const s = createSensor();
    for (let i = 0; i < 6; i++) {
      readOrientation(s, 90, 0, i * 1000, 0);
      readMotion(s, { x: 0, y: -G, z: 0 }, null, i * 1000 + 400, 0); // 400 ms later: too old to compare
    }
    for (let i = 0; i < 40; i++) readMotion(s, { x: 0, y: G, z: 0 }, null, 7000 + i * 16, 0);
    checkFlip(s, 7700);
    checkFlip(s, 7960);
    expect(s.flip).toBe(false); // still Android's sign
  });

  it("tilts from motion alone", () => {
    const s = createSensor();
    let t = 0;
    for (let i = 0; i < 60; i++, t += 16) readMotion(s, scaled(phone(0, 45), -G), null, t, 0);
    for (let i = 0; i < 60; i++, t += 16) readMotion(s, scaled(phone(10, 45), -G), null, t, 0);
    expect(s.tx).toBeGreaterThan(0.2);
    expect(s.tx).toBeLessThan(0.3);
  });

  it("leaves motion out of the tilt while the orientation is fresh", () => {
    const s = createSensor();
    readOrientation(s, 45, 0, 0, 0);
    readOrientation(s, 45, 30, 100, 0); // about 21 degrees of roll by the orientation
    const tx = s.tx;
    expect(tx).toBeGreaterThan(0.5);
    readMotion(s, scaled(phone(0, 45), -G), null, 150, 0); // a level reading 50 ms later must not pull the tilt back
    expect(s.tx).toBe(tx);
  });
});

describe("a hidden tab", () => {
  it("resumes after a hidden tab: no flip, and the next reading at any pose is the new rest", () => {
    const s = createSensor();
    readOrientation(s, -90, 0, 0, 0);
    checkFlip(s, 0);
    checkFlip(s, 300);
    expect(s.flip).toBe(true);
    resumeSensor(s);
    expect(s.flip).toBe(false);
    readOrientation(s, 20, 35, 700, 0); // any pose
    expect(s.tx).toBe(0);
    expect(s.ty).toBe(0);
  });

  it("forgets the shake peaks it had", () => {
    const s = createSensor();
    const base = { x: 0, y: G, z: 0 };
    readMotion(s, base, { x: 15, y: 0, z: 0 }, 400, 0);
    readMotion(s, base, { x: 15, y: 0, z: 0 }, 500, 0);
    resumeSensor(s);
    readMotion(s, base, { x: 15, y: 0, z: 0 }, 600, 0); // with the earlier two forgotten, this is the first
    expect(s.shook).toBe(false);
  });

  it("counts the events it has been given", () => {
    const s = createSensor();
    expect(s.events).toBe(0);
    readOrientation(s, 40, 0, 0, 0);
    readMotion(s, { x: 0, y: G, z: 0 }, null, 10, 0);
    expect(s.events).toBe(2);
  });
});
