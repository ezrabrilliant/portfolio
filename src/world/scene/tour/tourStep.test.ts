import { describe, expect, it } from "vitest";
import { WHEEL_STEP, createWheelStepper, stepStopIndex, swipeDir, swipeStep } from "./tourStep";

describe("tour steps", () => {
  it("steps one stop, held at both ends", () => {
    expect(stepStopIndex(3, 1, 9)).toBe(4);
    expect(stepStopIndex(3, -1, 9)).toBe(2);
    expect(stepStopIndex(8, 1, 9)).toBe(8);
    expect(stepStopIndex(0, -1, 9)).toBe(0);
  });

  it("reads a sideways swipe as a carousel: left brings the next island", () => {
    expect(swipeDir(-80, 10)).toBe(1);
    expect(swipeDir(80, -10)).toBe(-1);
  });

  it("ignores short swipes and page scrolls", () => {
    expect(swipeDir(-30, 0)).toBe(0);
    expect(swipeDir(-80, 70)).toBe(0);
  });

  it("a swipe in any direction steps: up or left for the next island, down or right for the one before", () => {
    expect(swipeStep(-80, 10)).toBe(1);
    expect(swipeStep(80, -10)).toBe(-1);
    expect(swipeStep(5, -90)).toBe(1);
    expect(swipeStep(-5, 90)).toBe(-1);
    // a tap, a short drag and a diagonal one are not steps
    expect(swipeStep(3, 4)).toBe(0);
    expect(swipeStep(0, -40)).toBe(0);
    expect(swipeStep(70, 70)).toBe(0);
  });

  it("one wheel gesture is one step, however long it glides", () => {
    const wheel = createWheelStepper();
    expect(wheel(20, 0)).toBe(0);
    expect(wheel(30, 16)).toBe(1);
    // the glide after it: nothing until the hold has passed
    for (let t = 32; t < WHEEL_STEP.hold; t += 16) expect(wheel(30, t)).toBe(0);
    expect(wheel(-100, 16 + WHEEL_STEP.hold + 300)).toBe(-1);
  });

  it("a mouse wheel's notch steps at once, and a turn back counts from nothing", () => {
    const wheel = createWheelStepper();
    expect(wheel(100, 0)).toBe(1);
    const later = WHEEL_STEP.hold + 10;
    expect(wheel(30, later)).toBe(0);
    expect(wheel(-30, later + 16)).toBe(0);
    expect(wheel(-30, later + 32)).toBe(-1);
  });

  it("a turn back is a new gesture: it steps at once, inside the hold that swallows the first one's glide", () => {
    const wheel = createWheelStepper();
    expect(wheel(100, 0)).toBe(1);
    // the same way: still held
    expect(wheel(100, 200)).toBe(0);
    // the other way: counted from nothing, a step as soon as it has gone far enough
    expect(wheel(-30, 300)).toBe(0);
    expect(wheel(-30, 316)).toBe(-1);
    // and then that way is the one held
    expect(wheel(-100, 400)).toBe(0);
    expect(wheel(100, 500)).toBe(1);
  });
});
