import { describe, expect, it, vi } from "vitest";
import { Clock } from "three";
import { switchFrameloop } from "./frameloop";
import type { LoopRoot } from "./frameloop";

type Loop = LoopRoot["frameloop"];

/** R3F's root state as far as the switch goes: its setFrameloop does what R3F 9.8.1's does (store.setFrameloop). */
function r3fRoot(elapsed: number, frameloop: Loop = "always") {
  const clock = new Clock();
  clock.start();
  clock.elapsedTime = elapsed;
  const root = {
    clock,
    frameloop,
    setFrameloop: vi.fn((next: Loop) => {
      clock.stop();
      clock.elapsedTime = 0;
      if (next !== "never") {
        clock.start();
        clock.elapsedTime = 0;
      }
      root.frameloop = next;
    }),
  };
  return root;
}

describe("switchFrameloop", () => {
  it("R3F's own setFrameloop restarts the clock at 0 (why this exists)", () => {
    const root = r3fRoot(42);
    root.setFrameloop("never");
    expect(root.clock.elapsedTime).toBe(0);
  });

  it("hiding the page stops the loop and keeps the clock where it was", () => {
    const root = r3fRoot(42);
    switchFrameloop(root, "never");
    expect(root.frameloop).toBe("never");
    expect(root.clock.elapsedTime).toBe(42);
  });

  it("showing it again restarts the loop, and the clock goes on from there (no jump back to 0)", () => {
    const root = r3fRoot(42, "never");
    switchFrameloop(root, "always");
    expect(root.frameloop).toBe("always");
    expect(root.clock.elapsedTime).toBe(42);
    expect(root.clock.getElapsedTime()).toBeGreaterThanOrEqual(42);
  });

  it("a switch to the loop already running does nothing: leaving Window view with the page shown leaves the clock alone", () => {
    const root = r3fRoot(42);
    switchFrameloop(root, "always");
    expect(root.setFrameloop).not.toHaveBeenCalled();
    expect(root.clock.elapsedTime).toBe(42);
  });

  it("enter, hide, show, leave: the clock survives the whole round", () => {
    const root = r3fRoot(17.5);
    switchFrameloop(root, "never");
    switchFrameloop(root, "always");
    switchFrameloop(root, "always");
    expect(root.frameloop).toBe("always");
    expect(root.clock.elapsedTime).toBeGreaterThanOrEqual(17.5);
  });
});
