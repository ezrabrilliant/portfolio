import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ announceCard: vi.fn() }));
vi.mock("@/world/ui/islandAnnounce", () => ({ announceCard: mocks.announceCard }));

import { useWorld } from "@/world/state/store";
import { enterFromDeepLink, windowViewFailed } from "./windowSwitch";

describe("enterFromDeepLink", () => {
  beforeEach(() => {
    useWorld.setState({ mode: "tour", windowView: false });
    mocks.announceCard.mockClear();
  });

  it("?window on a desktop turns Window view on", () => {
    expect(enterFromDeepLink("?window", true)).toBe(true);
    expect(useWorld.getState().windowView).toBe(true);
  });

  it("?window is ignored where the button would be hidden", () => {
    expect(enterFromDeepLink("?window", false)).toBe(false);
    expect(useWorld.getState().windowView).toBe(false);
  });

  it("no ?window, no Window view", () => {
    expect(enterFromDeepLink("?stop=3", true)).toBe(false);
    expect(useWorld.getState().windowView).toBe(false);
  });

  it("reads ?window among the debug overrides", () => {
    expect(enterFromDeepLink("?window&at=0,0,640,1080&screen=1920x1080&t=0", true)).toBe(true);
    expect(useWorld.getState().windowView).toBe(true);
  });
});

describe("windowViewFailed", () => {
  it("leaves Window view and says so on a title card", () => {
    useWorld.setState({ windowView: true });
    windowViewFailed();
    expect(useWorld.getState().windowView).toBe(false);
    expect(mocks.announceCard).toHaveBeenCalledWith("Window view couldn't load", "");
  });
});
