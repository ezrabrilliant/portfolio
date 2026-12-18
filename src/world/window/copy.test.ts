import { describe, expect, it } from "vitest";
import { COPY, countLine, leadLine } from "./copy";

describe("COPY", () => {
  it("holds the spec's strings verbatim", () => {
    expect(COPY).toEqual({
      title: "Window view",
      leadDrag: "Drag this window around your screen.",
      leadShrink: "Make this window smaller, then drag it around your screen.",
      leadFixed: "Your browser doesn't share where this window is, so the whole archipelago fits inside it.",
      countOne: "Only this window",
      screen: "Your screen",
      openSecond: "Open a second window",
      back: "Back to the tour",
      close: "Close this window",
      blocked: "Your browser blocked the new window. Allow pop-ups for this site, then try again.",
      squeezed: "There was no room beside this window, so the new one is on the right half of your screen. Line the two up side by side.",
      zoom: "If the windows don't line up, set the page zoom to 100%.",
      markerOther: "Ezra is in your other window",
      marker: "Ezra",
    });
  });
});

describe("countLine", () => {
  it("says one window, then counts", () => {
    expect(countLine(1)).toBe("Only this window");
    expect(countLine(2)).toBe("2 windows, one world");
    expect(countLine(3)).toBe("3 windows, one world");
  });
  it("never claims fewer than one window", () => {
    expect(countLine(0)).toBe("Only this window");
  });
});

describe("leadLine", () => {
  it("invites a drag, or a smaller window when there is nothing to drag across", () => {
    expect(leadLine({ posKnown: true, fills: false })).toBe("Drag this window around your screen.");
    expect(leadLine({ posKnown: true, fills: true })).toBe("Make this window smaller, then drag it around your screen.");
  });
  it("does not invite a drag while the position is unknown", () => {
    expect(leadLine({ posKnown: false, fills: false })).toBe(COPY.leadFixed);
    expect(leadLine({ posKnown: false, fills: true })).toBe(COPY.leadFixed);
  });
});
