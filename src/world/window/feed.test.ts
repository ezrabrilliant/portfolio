import { describe, expect, it } from "vitest";
import { resetFeed, windowFeed } from "./feed";

describe("windowFeed", () => {
  it("starts and resets to nothing live, with no islands", () => {
    expect(windowFeed.live).toBe(false);
    windowFeed.live = true;
    windowFeed.islands.push({ id: "hero", x: 1, y: 2, r: 3 });
    windowFeed.ezra.x = 40;
    resetFeed();
    expect(windowFeed.live).toBe(false);
    expect(windowFeed.islands).toEqual([]);
    expect(windowFeed.ezra).toEqual({ x: 0, y: 0 });
  });
});
