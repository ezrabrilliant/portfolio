import { describe, expect, it } from "vitest";
import type { View } from "./flow";
import { keyboardInset, sheetTucked, type SheetFacts } from "./sheet";

const facts = (over: Partial<SheetFacts> = {}): SheetFacts => ({ play: true, touch: true, view: "idle", typing: false, opened: false, ...over });

describe("sheetTucked (Play on a touch screen: the panel keeps out of the stick's and Jump's way)", () => {
  it("is tucked in Play on a touch screen while the visitor is not typing and has not opened it", () => {
    expect(sheetTucked(facts())).toBe(true);
    for (const view of ["done", "declined", "failed", "resting"] as const) expect(sheetTucked(facts({ view })), view).toBe(true);
  });

  it("opens up while the visitor types, or after a tap on it", () => {
    expect(sheetTucked(facts({ typing: true }))).toBe(false);
    expect(sheetTucked(facts({ opened: true }))).toBe(false);
  });

  it("tucks while a build is on its way, typing or not, so the visitor can watch and walk", () => {
    for (const view of ["asking", "improving", "assembling"] as View[]) {
      expect(sheetTucked(facts({ view, typing: true, opened: true })), view).toBe(true);
    }
  });

  it("never tucks in the tour, or without touch controls (a mouse or keys walk Ezra)", () => {
    expect(sheetTucked(facts({ play: false }))).toBe(false);
    expect(sheetTucked(facts({ touch: false }))).toBe(false);
    expect(sheetTucked(facts({ play: false, view: "asking" }))).toBe(false);
  });
});

describe("keyboardInset (how far an on-screen keyboard covers the bottom of the window)", () => {
  it("is nothing with no keyboard, or with no visualViewport to ask", () => {
    expect(keyboardInset(844, { height: 844, offsetTop: 0 })).toBe(0);
    expect(keyboardInset(844, null)).toBe(0);
  });

  it("is the part of the window under the visible area: what the keyboard covers", () => {
    expect(keyboardInset(844, { height: 508, offsetTop: 0 })).toBe(336);
    // the browser scrolled the visible area down to the field: less of the window lies under it
    expect(keyboardInset(844, { height: 508, offsetTop: 120 })).toBe(216);
  });

  it("is never negative and rounds to whole pixels", () => {
    expect(keyboardInset(844, { height: 900, offsetTop: 0 })).toBe(0);
    expect(keyboardInset(844, { height: 507.6, offsetTop: 0.2 })).toBe(336);
  });

  it("ignores a sliver (a browser bar settling), so the sheet does not jitter", () => {
    expect(keyboardInset(844, { height: 820, offsetTop: 0 })).toBe(0);
  });
});
