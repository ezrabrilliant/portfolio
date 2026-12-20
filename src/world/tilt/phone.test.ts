import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHIP_COPY, PHONE, applePrompts, browserPhoneEnv, chipShown, createPhone, type PhoneEnv, type PhoneState } from "./phone";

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

/**
 * A phone's world without a browser: the clock is the fake timers', the screen upright, the answer whatever the test
 * says. `prompts` (Apple's popup) defaults to true, as on the iPhone the "ask" tests stand for.
 */
function fakeEnv(o: { storage?: "map" | null | typeof throwing; ask?: () => Promise<boolean>; prompts?: boolean } = {}) {
  const target = host();
  const doc = Object.assign(host(), { hidden: false });
  const store = new Map<string, string>();
  const storage = o.storage === undefined || o.storage === "map" ? { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } : o.storage;
  const ask = vi.fn(o.ask ?? (() => Promise.resolve(true)));
  const env = { target, doc, now: () => Date.now(), angle: () => 0, storage, ask, prompts: o.prompts ?? true } as unknown as PhoneEnv;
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

describe("a browser that has requestPermission but no popup (Chrome on Android, a Chromium touch laptop)", () => {
  it("listens like Android and goes quiet without data, never showing the chip", () => {
    const f = fakeEnv({ prompts: false });
    const p = createPhone("ask", f.env);
    const seen: PhoneState[] = [];
    p.subscribe(() => seen.push(p.state));
    p.start();
    expect(p.state).toBe("waiting");
    expect([...f.target.on.keys()].sort()).toEqual(["devicemotion", "deviceorientation"]);
    vi.advanceTimersByTime(PHONE.chipDelayMs);
    expect(p.state).toBe("waiting"); // an iPhone would show the chip here
    vi.advanceTimersByTime(PHONE.noDataMs - PHONE.chipDelayMs - 1);
    expect(p.state).toBe("waiting");
    vi.advanceTimersByTime(1);
    expect(p.state).toBe("off");
    expect(seen).toEqual(["off"]);
    expect(f.target.on.size).toBe(0);
    expect(f.doc.on.size).toBe(0);
    expect(f.ask).not.toHaveBeenCalled();
    expect(f.store.size).toBe(0); // nothing remembered: it is quiet again next visit, by itself
  });

  it("turns on with readings and never asks", async () => {
    const f = fakeEnv({ prompts: false });
    const p = createPhone("ask", f.env);
    const seen: PhoneState[] = [];
    p.subscribe(() => seen.push(p.state));
    p.start();
    vi.advanceTimersByTime(PHONE.chipDelayMs + 500); // past the iPhone's chip delay
    f.fire("deviceorientation", ori(40, 0));
    expect(p.state).toBe("on");
    await p.allow(); // nothing to tap, and nothing to ask
    vi.advanceTimersByTime(5000);
    expect(p.state).toBe("on");
    expect(seen).toEqual(["on"]);
    expect(f.ask).not.toHaveBeenCalled();
  });
});

describe("which browsers show Apple's popup", () => {
  const ua = {
    iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
    iphoneChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
    oldIpad: "Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1 Mobile/15E148 Safari/604.1",
    ipod: "Mozilla/5.0 (iPod touch; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1",
    mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
    android: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
    windows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  };

  it("is an iPhone, iPad or iPod, in any of their browsers", () => {
    for (const k of ["iphone", "iphoneChrome", "oldIpad", "ipod"] as const) expect(applePrompts(ua[k], 5), k).toBe(true);
  });

  it("is an iPad that says it is a Mac: a Mac with a touch screen", () => {
    expect(applePrompts(ua.mac, 5)).toBe(true);
    expect(applePrompts(ua.mac, 0)).toBe(false); // a real Mac
    expect(applePrompts(ua.mac, 1)).toBe(false);
  });

  it("is not Android or a Windows touch laptop", () => {
    expect(applePrompts(ua.android, 5)).toBe(false);
    expect(applePrompts(ua.windows, 10)).toBe(false);
    expect(applePrompts("", 0)).toBe(false);
  });

  it("is read from the browser's own navigator", () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("document", {});
    vi.stubGlobal("navigator", { userAgent: ua.iphone, maxTouchPoints: 5 });
    try {
      expect(browserPhoneEnv().prompts).toBe(true);
      vi.stubGlobal("navigator", { userAgent: ua.android, maxTouchPoints: 5 });
      expect(browserPhoneEnv().prompts).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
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
