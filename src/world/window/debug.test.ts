import { describe, expect, it } from "vitest";
import { readDebug } from "./debug";

describe("readDebug", () => {
  it("reads every override", () => {
    expect(readDebug("?window&at=640,0,640,1080&screen=1920x1080&t=12.5&bare")).toEqual({
      at: { x: 640, y: 0, w: 640, h: 1080 }, screen: { w: 1920, h: 1080 }, t: 12.5, bare: true,
    });
  });
  it("reads nothing from a bare ?window", () => {
    expect(readDebug("?window")).toEqual({ at: null, screen: null, t: null, bare: false });
    expect(readDebug("")).toEqual({ at: null, screen: null, t: null, bare: false });
  });
  it("accepts a window on a monitor left of or above the primary", () => {
    expect(readDebug("?at=-1280,-40,1280,720").at).toEqual({ x: -1280, y: -40, w: 1280, h: 720 });
  });
  it("drops a rectangle that is not four numbers with a positive size", () => {
    for (const q of ["?at=1,2,3", "?at=0,0,0,10", "?at=0,0,10,0", "?at=a,0,10,10", "?at=1,2,3,4,5", "?at=,,,", "?at=1,2,3,"]) {
      expect(readDebug(q).at, q).toBeNull();
    }
  });
  it("drops a screen that is not WxH with positive sides", () => {
    for (const q of ["?screen=1920", "?screen=0x1080", "?screen=1920x0", "?screen=axb", "?screen=1920x1080x2"]) {
      expect(readDebug(q).screen, q).toBeNull();
    }
  });
  it("drops a clock that is not a number", () => {
    for (const q of ["?t=abc", "?t=", "?t=Infinity"]) expect(readDebug(q).t, q).toBeNull();
    expect(readDebug("?t=0").t).toBe(0);
  });
});
