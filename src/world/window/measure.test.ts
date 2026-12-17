import { describe, expect, it } from "vitest";
import { readDebug } from "./debug";
import {
  EASE_RATE, contentRect, easeRect, monitorOf, nearlyFills, readView, sampleWindow, zoomLooksOff, type WindowSample,
} from "./measure";

/** A 1920×1080 monitor with a 1200×760 window on it: 8 px side borders and a 71 px title and tab bar. */
const s = (o: Partial<WindowSample> = {}): WindowSample => ({
  screenX: 100, screenY: 50, outerWidth: 1216, outerHeight: 839, innerWidth: 1200, innerHeight: 760,
  availLeft: 0, availTop: 0, screenWidth: 1920, screenHeight: 1080, ...o,
});

describe("sampleWindow", () => {
  const fake = (screen: Record<string, number>): Window => ({
    screenX: 12, screenY: 34, outerWidth: 1216, outerHeight: 839, innerWidth: 1200, innerHeight: 760, screen,
  }) as unknown as Window;

  it("reads the window and its screen", () => {
    expect(sampleWindow(fake({ availLeft: -1920, availTop: 24, width: 1920, height: 1080 }))).toEqual(
      s({ screenX: 12, screenY: 34, availLeft: -1920, availTop: 24 }),
    );
  });
  it("takes 0 for availLeft and availTop where the browser lacks them", () => {
    expect(sampleWindow(fake({ width: 1920, height: 1080 }))).toMatchObject({ availLeft: 0, availTop: 0 });
  });
});

describe("monitorOf and contentRect", () => {
  it("measures the content area: border 8, bar 71", () => {
    expect(contentRect(s(), monitorOf(s()))).toEqual({ x: 108, y: 121, w: 1200, h: 760 });
  });
  it("clamps the border at 10 px (and the bar at 140)", () => {
    expect(contentRect(s({ outerWidth: 1300, outerHeight: 1200 }), monitorOf(s())).x).toBe(110);
    expect(contentRect(s({ outerWidth: 1300, outerHeight: 1200 }), monitorOf(s())).y).toBe(50 + 140);
  });
  it("never lets the border or the bar go negative", () => {
    expect(contentRect(s({ outerWidth: 1000, outerHeight: 700 }), monitorOf(s()))).toMatchObject({ x: 100, y: 50 });
  });
  it("keys the monitor by its corner and size", () => {
    expect(monitorOf(s()).key).toBe("0,0,1920x1080");
    expect(monitorOf(s({ availLeft: -1920 })).key).toBe("-1920,0,1920x1080");
  });
});

describe("zoomLooksOff", () => {
  it("is false at 100% and true at 110%", () => {
    expect(zoomLooksOff(s())).toBe(false);
    expect(zoomLooksOff(s({ innerWidth: 1105 }))).toBe(true);   // 110%
  });
});

describe("nearlyFills", () => {
  const mon = { x: 0, y: 0, w: 1920, h: 1080 };
  it("needs more than 90% of the width and 80% of the height", () => {
    expect(nearlyFills({ x: 0, y: 0, w: 1920, h: 1009 }, mon)).toBe(true);
    expect(nearlyFills({ x: 0, y: 0, w: 1728, h: 1009 }, mon)).toBe(false);
    expect(nearlyFills({ x: 0, y: 0, w: 1920, h: 864 }, mon)).toBe(false);
  });
});

describe("readView", () => {
  // Review Focus 1: a monitor left of the primary
  it("measures from the corner of a monitor left of the primary", () => {
    const v = readView(s({ availLeft: -1920, screenX: -1500 }), { known: false }, readDebug(""));
    expect(v.mon).toMatchObject({ x: -1920, y: 0, w: 1920, h: 1080 });
    expect(v.rect.x).toBe(-1500 + 8 + 1920);
    expect(v.posKnown).toBe(true);
  });
  it("measures from the corner of a monitor above the primary", () => {
    const v = readView(s({ availTop: -1080, screenY: -900 }), { known: false }, readDebug(""));
    expect(v.mon).toMatchObject({ x: 0, y: -1080 });
    expect(v.rect.y).toBe(-900 + 71 + 1080);
  });

  // Review Focus 2: (0, 0) is unknown until a real position is seen, then known for good
  it("treats (0, 0) as unknown until a real position shows up, then as known for good", () => {
    const watch = { known: false };
    expect(readView(s({ screenX: 0, screenY: 0 }), watch, readDebug(""))).toMatchObject({
      posKnown: false, mon: { key: "window 1200x760", x: 0, y: 0, w: 1200, h: 760 }, rect: { x: 0, y: 0, w: 1200, h: 760 },
    });
    expect(readView(s({ screenX: 40 }), watch, readDebug("")).posKnown).toBe(true);
    expect(readView(s({ screenX: 0, screenY: 0 }), watch, readDebug("")).posKnown).toBe(true);
    expect(watch.known).toBe(true);
  });
  it("counts a window that nearly fills the screen as known even at (0, 0)", () => {
    const maximised = s({ screenX: 0, screenY: 0, innerWidth: 1920, innerHeight: 1009, outerWidth: 1920, outerHeight: 1080 });
    expect(readView(maximised, { known: false }, readDebug("")).posKnown).toBe(true);
  });
  it("does not keep a maximised window's (0, 0) as known once the window is smaller again", () => {
    const watch = { known: false };
    const maximised = s({ screenX: 0, screenY: 0, innerWidth: 1920, innerHeight: 1009, outerWidth: 1920, outerHeight: 1080 });
    expect(readView(maximised, watch, readDebug("")).posKnown).toBe(true);
    expect(watch.known).toBe(false);   // only a non-zero position is proof
    expect(readView(s({ screenX: 0, screenY: 0 }), watch, readDebug(""))).toMatchObject({
      posKnown: false, mon: { key: "window 1200x760", x: 0, y: 0, w: 1200, h: 760 }, rect: { x: 0, y: 0, w: 1200, h: 760 },
    });
  });
  it("flags a window that nearly fills the monitor", () => {
    expect(readView(s(), { known: false }, readDebug("")).fills).toBe(false);
    const maximised = s({ screenX: 0, screenY: 0, innerWidth: 1920, innerHeight: 1009, outerWidth: 1920, outerHeight: 1080 });
    expect(readView(maximised, { known: false }, readDebug("")).fills).toBe(true);
  });
  it("reports the zoom, and reports it as fine whenever a debug value is set", () => {
    const zoomed = s({ innerWidth: 1105 });
    expect(readView(zoomed, { known: false }, readDebug("")).zoomOff).toBe(true);
    expect(readView(zoomed, { known: false }, readDebug("?screen=1920x1080")).zoomOff).toBe(false);
    expect(readView(zoomed, { known: false }, readDebug("?at=0,0,640,1080")).zoomOff).toBe(false);
  });
  it("lets the debug values replace the monitor and the rectangle", () => {
    expect(readView(s(), { known: false }, readDebug("?window&at=640,0,640,1080&screen=1920x1080"))).toEqual({
      mon: { key: "debug 1920x1080", x: 0, y: 0, w: 1920, h: 1080 },
      rect: { x: 640, y: 0, w: 640, h: 1080 },
      posKnown: true, zoomOff: false, fills: false,
    });
  });
  it("does not mark the position as known for good from a debug rectangle", () => {
    const watch = { known: false };
    readView(s({ screenX: 0, screenY: 0 }), watch, readDebug("?at=0,0,640,1080&screen=1920x1080"));
    expect(watch.known).toBe(false);
  });
});

describe("easeRect", () => {
  const from = () => ({ x: 0, y: 0, w: 100, h: 100 });
  const to = { x: 100, y: 0, w: 100, h: 100 };
  it("closes 1 − e^(−30·dt) of the gap in one frame", () => {
    expect(EASE_RATE).toBe(30);
    expect(easeRect(from(), to, 1 / 60, false).x).toBeCloseTo(100 * (1 - Math.exp(-0.5)), 6);
  });
  it("jumps at once under reduced motion", () => {
    expect(easeRect(from(), to, 1 / 60, true).x).toBe(100);
  });
  it("eases the corner only: the size follows the window at once", () => {
    expect(easeRect(from(), { x: 0, y: 0, w: 640, h: 480 }, 1 / 60, false)).toMatchObject({ w: 640, h: 480 });
  });
  it("settles on the target instead of creeping towards it for ever", () => {
    const cur = { x: 99.97, y: 0.03, w: 100, h: 100 };
    easeRect(cur, to, 1 / 60, false);
    expect(cur).toEqual({ x: 100, y: 0, w: 100, h: 100 });
  });
  it("eases cur in place and returns it", () => {
    const cur = from();
    expect(easeRect(cur, to, 1 / 60, false)).toBe(cur);
    expect(cur.x).toBeGreaterThan(0);
  });
});
