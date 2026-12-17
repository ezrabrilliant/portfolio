import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { duck, rocket } from "./fixtures";
import { addMine, loadMine, type Mine } from "./mine";

const KEY = "voxel.workshop.v1";

/** The slice of Storage the module uses, over a Map; `failWrites` makes every setItem throw (a full or blocked store). */
class FakeStorage {
  readonly map = new Map<string, string>();
  failWrites = false;
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    if (this.failWrites) throw new DOMException("quota", "QuotaExceededError");
    this.map.set(k, String(v));
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

let store: FakeStorage;
beforeEach(() => {
  store = new FakeStorage();
  vi.stubGlobal("localStorage", store);
});
afterEach(() => vi.unstubAllGlobals());

const mine = (at: number, recipe = duck): Mine => ({ words: `thing ${at}`, recipe, at });

describe("the visitor's own objects", () => {
  it("are none when nothing is stored", () => {
    expect(loadMine()).toEqual([]);
  });

  it("are kept newest first, at most eight, under voxel.workshop.v1", () => {
    let last: Mine[] = [];
    for (let at = 1; at <= 9; at++) last = addMine(mine(at, at % 2 ? duck : rocket));
    expect(last.map((m) => m.at)).toEqual([9, 8, 7, 6, 5, 4, 3, 2]);
    expect(loadMine()).toEqual(last);
    expect(JSON.parse(store.getItem(KEY) ?? "null")).toHaveLength(8);
    expect(loadMine()[0]).toEqual({ words: "thing 9", recipe: duck, at: 9 });
  });

  it("load rubbish as nothing, and drop only the entries that cannot be used", () => {
    for (const raw of ["{{", "[1,2]", '{"words":"a duck"}', "null", '"a duck"']) {
      store.map.set(KEY, raw);
      expect(loadMine(), raw).toEqual([]);
    }
    const good = mine(5);
    const bad = [
      { words: "no parts", recipe: { name: "x", features: [], parts: [] }, at: 4 },
      { words: "no recipe", at: 3 },
      { words: 42, recipe: duck, at: 2 },
      { words: "no time", recipe: duck },
      null,
    ];
    store.map.set(KEY, JSON.stringify([good, ...bad]));
    expect(loadMine()).toEqual([good]);
  });

  it("clean a stored recipe as one from the AI is cleaned", () => {
    store.map.set(KEY, JSON.stringify([{ words: "a duck", recipe: { ...duck, parts: [...duck.parts, { s: "blob" }], extra: 1 }, at: 1 }]));
    expect(loadMine()).toEqual([{ words: "a duck", recipe: duck, at: 1 }]);
  });

  it("keep an improved object in place of the one it improves, instead of both side by side", () => {
    addMine(mine(1));
    const first: Mine = { words: "a duck", recipe: duck, at: 2 };
    addMine(first);
    const improved: Mine = { words: "a duck", recipe: rocket, at: 3 };
    const out = addMine(improved, first);
    expect(out).toEqual([improved, mine(1)]);
    expect(loadMine()).toEqual(out);
    // only that very entry goes: the same words built at another time stay
    const again: Mine = { words: "a duck", recipe: duck, at: 4 };
    addMine(again);
    expect(addMine({ words: "a duck", recipe: rocket, at: 5 }, { words: "a duck", at: 2 }).map((m) => m.at)).toEqual([5, 4, 3, 1]);
  });

  it("still answers when the browser refuses to store", () => {
    addMine(mine(1));
    store.failWrites = true;
    let out: Mine[] = [];
    expect(() => (out = addMine(mine(2)))).not.toThrow();
    expect(out.map((m) => m.at)).toEqual([2, 1]);
  });

  it("work with no localStorage at all, or one that throws on access", () => {
    vi.stubGlobal("localStorage", undefined);
    expect(loadMine()).toEqual([]);
    expect(addMine(mine(1))).toEqual([mine(1)]);
    vi.unstubAllGlobals();
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("blocked", "SecurityError");
      },
    });
    try {
      expect(loadMine()).toEqual([]);
      expect(addMine(mine(1))).toEqual([mine(1)]);
    } finally {
      delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });
});
