import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHIP_COPY, PHONE, chipShown, createPhone, type PhoneEnv, type PhoneState } from "./phone";

type Listener = (e: unknown) => void;

/** A listener host that records what is added, so a test can see it and fire events at it. */
function host() {
  const on = new Map<string, Listener>();
  return {
    on,
    addEventListener: (type: string, fn: Listener) => void on.set(type, fn),
    removeEventListener: (type: string, fn: Listener) => void (on.get(type) === fn && on.delete(type)),
    fire: (type: string, e: unknown = {}) => on.get(type)?.(e),
  };
}

/** Storage that refuses every access, as some private-browsing modes do. */
const throwing = {
  getItem(): string | null {
    throw new Error("SecurityError");
  },
  setItem(): void {
    throw new Error("SecurityError");
  },
};

/** A phone's world without a browser: the clock is the fake timers', the screen upright, the answer whatever the test says. */
function fakeEnv(o: { storage?: "map" | null | typeof throwing; ask?: () => Promise<boolean> } = {}) {
  const target = host();
  const doc = Object.assign(host(), { hidden: false });
  const store = new Map<string, string>();
  const storage = o.storage === undefined || o.storage === "map" ? { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } : o.storage;
  const ask = vi.fn(o.ask ?? (() => Promise.resolve(true)));
  const env = { target, doc, now: () => Date.now(), angle: () => 0, storage, ask } as unknown as PhoneEnv;
  return { env, target, doc, store, ask, fire: target.fire };
}

const ori = (beta: number | null, gamma: number | null) => ({ beta, gamma });
const mot = (g: unknown, a: unknown = null) => ({ accelerationIncludingGravity: g, acceleration: a });

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("a phone that does not ask (Android)", () => {
  it("listens on Android and goes quiet without data", () => {
    const f = fakeEnv();
    const p = createPhone("listen", f.env);
    p.start();
    expect([...f.target.on.keys()].sort()).toEqual(["devicemotion", "deviceorientation"]);
    expect(p.state).toBe("waiting");
    expect(p.listening).toBe(true);
    vi.advanceTimersByTime(PHONE.noDataMs - 1);
    expect(p.state).toBe("waiting");
    vi.advanceTimersByTime(1);
    expect(p.state).toBe("off");
    expect(f.target.on.size).toBe(0);
    expect(f.doc.on.size).toBe(0); // nothing left to come back to
    expect(p.listening).toBe(false);
  });

  it("turns on with the first reading", () => {
    const f = fakeEnv();
    const p = createPhone("listen", f.env);
    p.start();
    vi.advanceTimersByTime(500);
    f.fire("deviceorientation", ori(40, 0));
    expect(p.state).toBe("on");
    expect(p.sensor.events).toBe(1);
    vi.advanceTimersByTime(4500);
    expect(p.state).toBe("on");
    expect(p.listening).toBe(true);
  });

  it("does not count nulls as data", () => {
    const f = fakeEnv();
    const p = createPhone("listen", f.env);
    p.start();
    vi.advanceTimersByTime(500);
    f.fire("deviceorientation", ori(null, null));
    f.fire("deviceorientation", ori(40, null));
    f.fire("devicemotion", mot(null, { x: 1, y: 2, z: 3 }));
    f.fire("devicemotion", mot({ x: null, y: null, z: null }));
    f.fire("devicemotion", mot({ x: 0, y: 9.8, z: null }));
    f.fire("devicemotion", {});
    expect(p.state).toBe("waiting");
    vi.advanceTimersByTime(1500);
    expect(p.state).toBe("off");
    expect(p.sensor.events).toBe(0);
  });

  it("tilts from motion alone, and takes the linear acceleration only when it is whole", () => {
    // three 20 m/s^2 peaks 100 ms apart are a shake (sensor.ts), but only if they reach the sensor
    const shakes = (acc: unknown) => {
      const f = fakeEnv();
      const p = createPhone("listen", f.env);
      p.start();
      for (let i = 0; i < 3; i++) {
        vi.advanceTimersByTime(100);
        f.fire("devicemotion", mot({ x: 0, y: 9.8, z: 0 }, acc));
      }
      expect(p.state).toBe("on");
      expect(p.sensor.events).toBe(3);
      return p.sensor.shook;
    };
    expect(shakes({ x: 20, y: 0, z: 0 })).toBe(true);
    expect(shakes({ x: 20, y: null, z: null })).toBe(false); // not whole: the sensor works from gravity alone
    expect(shakes(null)).toBe(false);
  });
});

describe("a phone that asks first (iPhone)", () => {
  it("asks on iPhone only from the chip", async () => {
    const f = fakeEnv({ ask: () => Promise.resolve(true) });
    const p = createPhone("ask", f.env);
    p.start();
    expect(p.state).toBe("waiting");
    expect(f.target.on.size).toBe(2); // a grant Safari remembers needs no tap
    vi.advanceTimersByTime(PHONE.chipDelayMs - 1);
    expect(p.state).toBe("waiting");
    vi.advanceTimersByTime(1);
    expect(p.state).toBe("ask");
    vi.advanceTimersByTime(60_000); // the chip waits for the visitor
    expect(p.state).toBe("ask");
    expect(f.ask).not.toHaveBeenCalled();
    await p.allow();
    expect(f.ask).toHaveBeenCalledTimes(1);
    expect(p.state).toBe("waiting");
    f.fire("deviceorientation", ori(40, 0));
    expect(p.state).toBe("on");
    expect(f.store.size).toBe(0);
  });

  it("goes quiet when a yes brings no data", async () => {
    const f = fakeEnv({ ask: () => Promise.resolve(true) });
    const p = createPhone("ask", f.env);
    p.start();
    vi.advanceTimersByTime(PHONE.chipDelayMs);
    await p.allow();
    vi.advanceTimersByTime(PHONE.noDataMs - 1);
    expect(p.state).toBe("waiting");
    vi.advanceTimersByTime(1);
    expect(p.state).toBe("off");
    expect(f.target.on.size).toBe(0);
    expect(f.store.size).toBe(0); // not a no: the chip comes back next visit
  });

  it("remembers a no", async () => {
    for (const how of ["no", "error", "dismiss"] as const) {
      const f = fakeEnv({ ask: how === "no" ? () => Promise.resolve(false) : () => Promise.reject(new Error("NotAllowedError")) });
      const p = createPhone("ask", f.env);
      p.start();
      vi.advanceTimersByTime(PHONE.chipDelayMs);
      expect(p.state, how).toBe("ask");
      expect(f.target.on.size, how).toBe(2);
      if (how === "dismiss") p.dismiss();
      else await p.allow();
      expect(p.state, how).toBe("off");
      expect(f.store.get(PHONE.storeKey), how).toBe(PHONE.off);
      expect(f.target.on.size, how).toBe(0);
      expect(f.doc.on.size, how).toBe(0);
      expect(p.listening, how).toBe(false);
      if (how === "dismiss") expect(f.ask).not.toHaveBeenCalled();
    }
  });

  it("skips the chip when the grant is remembered", () => {
    const f = fakeEnv();
    const p = createPhone("ask", f.env);
    const seen: PhoneState[] = [];
    p.subscribe(() => seen.push(p.state));
    p.start();
    vi.advanceTimersByTime(400);
    f.fire("deviceorientation", ori(40, 0));
    expect(p.state).toBe("on");
    vi.advanceTimersByTime(5000);
    expect(p.state).toBe("on");
    expect(seen).toEqual(["on"]);
    expect(f.ask).not.toHaveBeenCalled();
  });

  it("stays off after a no", () => {
    for (const kind of ["ask", "listen"] as const) {
      const f = fakeEnv();
      f.store.set(PHONE.storeKey, PHONE.off);
      const p = createPhone(kind, f.env);
      p.start();
      expect(p.state, kind).toBe("off");
      expect(f.target.on.size, kind).toBe(0);
      expect(f.doc.on.size, kind).toBe(0);
      expect(p.listening, kind).toBe(false);
      vi.advanceTimersByTime(5000);
      expect(p.state, kind).toBe("off");
    }
  });

  it("asks once for two quick taps", async () => {
    let answer: (yes: boolean) => void = () => {};
    const f = fakeEnv({ ask: () => new Promise<boolean>((r) => (answer = r)) });
    const p = createPhone("ask", f.env);
    p.start();
    vi.advanceTimersByTime(PHONE.chipDelayMs);
    const a = p.allow();
    const b = p.allow();
    expect(f.ask).toHaveBeenCalledTimes(1);
    answer(true);
    await Promise.all([a, b]);
    expect(f.ask).toHaveBeenCalledTimes(1);
    expect(p.state).toBe("waiting");
    await p.allow(); // no chip any more: nothing to ask
    expect(f.ask).toHaveBeenCalledTimes(1);
  });

  it("stays on when readings arrive while Apple's popup is up", async () => {
    let answer: (yes: boolean) => void = () => {};
    const f = fakeEnv({ ask: () => new Promise<boolean>((r) => (answer = r)) });
    const p = createPhone("ask", f.env);
    const seen: PhoneState[] = [];
    p.subscribe(() => seen.push(p.state));
    p.start();
    vi.advanceTimersByTime(PHONE.chipDelayMs);
    const tap = p.allow();
    f.fire("deviceorientation", ori(40, 0)); // it was still listening: the grant lets readings through at once
    expect(p.state).toBe("on");
    answer(true);
    await tap;
    expect(p.state).toBe("on");
    vi.advanceTimersByTime(PHONE.noDataMs + 1000); // and no wait was started that could turn it off
    expect(p.state).toBe("on");
    expect(p.listening).toBe(true);
    expect(seen).toEqual(["ask", "on"]);
  });
});

describe("a hidden tab", () => {
  it("stops while the tab is hidden", () => {
    const f = fakeEnv();
    const p = createPhone("listen", f.env);
    p.start();
    f.fire("deviceorientation", ori(40, 0));
    expect(p.state).toBe("on");
    f.doc.hidden = true;
    f.doc.fire("visibilitychange");
    expect(f.target.on.size).toBe(0);
    expect(p.listening).toBe(false);
    expect(p.state).toBe("on");
    // back within the sensor's own 5 s gap: only the resume can retake the rest
    vi.advanceTimersByTime(1000);
    f.doc.hidden = false;
    f.doc.fire("visibilitychange");
    expect([...f.target.on.keys()].sort()).toEqual(["devicemotion", "deviceorientation"]);
    expect(p.listening).toBe(true);
    f.fire("deviceorientation", ori(60, 15));
    expect(p.sensor.tx).toBe(0);
    expect(p.sensor.ty).toBe(0);
    f.fire("deviceorientation", ori(60, 30)); // and it still tilts from the new rest: 7.05° of roll at beta 60
    expect(p.sensor.tx).toBeCloseTo((7.05 - 2.5) / 26, 2);
  });

  it("does not count hidden time toward the wait", () => {
    const f = fakeEnv();
    const p = createPhone("listen", f.env);
    p.start();
    vi.advanceTimersByTime(1500);
    f.doc.hidden = true;
    f.doc.fire("visibilitychange");
    vi.advanceTimersByTime(10_000);
    expect(p.state).toBe("waiting");
    f.doc.hidden = false;
    f.doc.fire("visibilitychange");
    vi.advanceTimersByTime(PHONE.noDataMs - 1);
    expect(p.state).toBe("waiting");
    vi.advanceTimersByTime(1);
    expect(p.state).toBe("off");
  });

  it("does not start listening on a hidden tab", () => {
    const f = fakeEnv();
    f.doc.hidden = true;
    const p = createPhone("listen", f.env);
    p.start();
    expect(p.listening).toBe(false);
    expect(f.target.on.size).toBe(0);
    vi.advanceTimersByTime(10_000);
    expect(p.state).toBe("waiting");
    f.doc.hidden = false;
    f.doc.fire("visibilitychange");
    expect(p.listening).toBe(true);
  });
});

describe("storage and lifetime", () => {
  it("works with storage blocked", async () => {
    for (const storage of [null, throwing]) {
      const label = storage ? "throwing" : "null";
      const f = fakeEnv({ storage });
      const p = createPhone("ask", f.env);
      expect(() => p.start(), label).not.toThrow();
      vi.advanceTimersByTime(PHONE.chipDelayMs);
      expect(p.state, label).toBe("ask"); // the chip shows
      expect(() => p.dismiss(), label).not.toThrow();
      expect(p.state, label).toBe("off");

      const g = fakeEnv({ storage, ask: () => Promise.resolve(false) });
      const q = createPhone("ask", g.env);
      q.start();
      vi.advanceTimersByTime(PHONE.chipDelayMs);
      await expect(q.allow(), label).resolves.toBeUndefined();
      expect(q.state, label).toBe("off");
      expect(g.target.on.size, label).toBe(0);
    }
  });

  it("notifies on every change", async () => {
    const f = fakeEnv({ ask: () => Promise.resolve(true) });
    const p = createPhone("ask", f.env);
    const all = vi.fn();
    const early = vi.fn();
    p.subscribe(all);
    const unsubscribe = p.subscribe(early);
    p.start(); // still waiting: no change
    expect(all).not.toHaveBeenCalled();
    vi.advanceTimersByTime(PHONE.chipDelayMs); // ask
    expect(all).toHaveBeenCalledTimes(1);
    expect(early).toHaveBeenCalledTimes(1);
    unsubscribe();
    await p.allow(); // waiting
    f.fire("deviceorientation", ori(40, 0)); // on
    f.fire("deviceorientation", ori(41, 0)); // still on
    expect(all).toHaveBeenCalledTimes(3);
    expect(early).toHaveBeenCalledTimes(1);
  });

  it("lets go of everything when disposed, even with an answer on its way", async () => {
    let answer: (yes: boolean) => void = () => {};
    const f = fakeEnv({ ask: () => new Promise<boolean>((r) => (answer = r)) });
    const p = createPhone("ask", f.env);
    const fn = vi.fn();
    p.subscribe(fn);
    p.start();
    vi.advanceTimersByTime(PHONE.chipDelayMs);
    const asked = p.allow();
    p.dispose();
    expect(p.state).toBe("off"); // a chip still showing it goes away
    expect(f.target.on.size).toBe(0);
    expect(f.doc.on.size).toBe(0);
    expect(p.listening).toBe(false);
    answer(true);
    await asked;
    expect(p.state).toBe("off");
    expect(f.target.on.size).toBe(0);
    p.start();
    expect(f.target.on.size).toBe(0);
    expect(f.store.size).toBe(0);
  });
});

describe("the chip", () => {
  const none = { closeupId: null, mapOpen: false, botOpen: false, workshopOpen: false };

  it("shows only while asking, with nothing open", () => {
    expect(chipShown("ask", none)).toBe(true);
    for (const s of ["waiting", "on", "off"] as const) expect(chipShown(s, none), s).toBe(false);
    for (const o of [{ closeupId: "gtid-screen" }, { mapOpen: true }, { botOpen: true }, { workshopOpen: true }]) {
      expect(chipShown("ask", { ...none, ...o }), JSON.stringify(o)).toBe(false);
    }
  });

  it("says exactly what it does", () => {
    expect(CHIP_COPY.text).toBe("Tilt your phone — tap to turn on");
    expect(CHIP_COPY.close).toBe("Don't show this again");
  });
});
