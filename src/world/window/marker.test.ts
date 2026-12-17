import { describe, expect, it } from "vitest";
import { MARKER_MARGIN, MARKER_PAD, placeMarker } from "./marker";

const base = { view: { w: 800, h: 600 }, size: { w: 90, h: 28 }, others: [], avoid: [] };

describe("placeMarker", () => {
  it("shows nothing while Ezra is in the view", () => {
    expect(placeMarker({ ...base, ezra: { x: 300, y: 300 } })).toEqual({ shown: false });
  });
  it("shows nothing while he is within the 10 px pad outside the view", () => {
    expect(MARKER_PAD).toBe(10);
    expect(placeMarker({ ...base, ezra: { x: 805, y: 300 } })).toEqual({ shown: false });
    expect(placeMarker({ ...base, ezra: { x: 300, y: -9 } })).toEqual({ shown: false });
  });
  it("sits on the edge nearest him, pointing at him", () => {
    expect(MARKER_MARGIN).toBe(12);
    expect(placeMarker({ ...base, ezra: { x: 2000, y: 300 } })).toEqual({ shown: true, text: "Ezra", x: 698, y: 286, angle: 0 });
  });
  it("points up from the top edge", () => {
    expect(placeMarker({ ...base, ezra: { x: 400, y: -5000 } })).toMatchObject({ x: 355, y: 12, angle: -Math.PI / 2 });
  });
  it("stays inside the view, a margin from every edge, wherever he is", () => {
    for (const ezra of [{ x: -5000, y: 5000 }, { x: 3430 + 400, y: -2440 }, { x: -60, y: 300 }, { x: 400, y: 800 }, { x: 2000, y: 2000 }]) {
      const m = placeMarker({ ...base, ezra });
      expect(m.shown).toBe(true);
      if (!m.shown) continue;
      expect(m.x).toBeGreaterThanOrEqual(MARKER_MARGIN);
      expect(m.x).toBeLessThanOrEqual(800 - 90 - MARKER_MARGIN);
      expect(m.y).toBeGreaterThanOrEqual(MARKER_MARGIN);
      expect(m.y).toBeLessThanOrEqual(600 - 28 - MARKER_MARGIN);
    }
  });
  it("says he is in the other window when another window shows him", () => {
    const m = placeMarker({ ...base, ezra: { x: 2000, y: 300 }, others: [{ x: 1500, y: 0, w: 800, h: 600 }] });
    expect(m).toMatchObject({ shown: true, text: "Ezra is in your other window" });
  });
  it("says only 'Ezra' when no other window covers him", () => {
    const m = placeMarker({ ...base, ezra: { x: 2000, y: 300 }, others: [{ x: 900, y: 0, w: 800, h: 600 }] });
    expect(m).toMatchObject({ text: "Ezra" });
  });
  it("steps below a panel it would sit on", () => {
    const m = placeMarker({ ...base, ezra: { x: 2000, y: 300 }, avoid: [{ left: 600, top: 260, right: 800, bottom: 330 }] });
    expect(m).toMatchObject({ y: 338 });   // 330 + 8
  });
  it("steps above a panel when that is nearer", () => {
    const m = placeMarker({ ...base, ezra: { x: 2000, y: 300 }, avoid: [{ left: 600, top: 280, right: 800, bottom: 560 }] });
    expect(m).toMatchObject({ y: 244 });   // 280 − 28 − 8
  });
  it("leaves a panel alone when it is further than the 6 px gap", () => {
    const m = placeMarker({ ...base, ezra: { x: 2000, y: 300 }, avoid: [{ left: 0, top: 0, right: 600, bottom: 100 }] });
    expect(m).toMatchObject({ x: 698, y: 286 });
  });
});
