import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ announceCard: vi.fn() }));
vi.mock("@/world/ui/islandAnnounce", () => ({ announceCard: mocks.announceCard }));
vi.mock("@/world/engine/audio/sfx", () => ({ setMuted: vi.fn(), playSfx: vi.fn(), isMuted: vi.fn(() => true) }));

import { runtime } from "@/world/state/runtime";
import type { CloseupTarget } from "@/world/state/runtime";
import { useWorld } from "@/world/state/store";
import { openCloseup } from "./closeupState";
import { closeCloseupOnEntry, enterFromDeepLink, windowViewFailed } from "./windowSwitch";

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

describe("closeCloseupOnEntry", () => {
  const screen: CloseupTarget = {
    id: "pos-screen",
    island: "pos-monosuko",
    center: () => ({ x: 0, y: 0, z: 0 }),
    normal: () => ({ x: 0, y: 0, z: 1 }),
    size: { w: 3.4, h: 2.125 },
    input: () => undefined,
    hit: () => null,
  };
  beforeEach(() => {
    useWorld.setState({ mode: "tour", windowView: false, closeupId: null });
    runtime.closeup = null;
    runtime.closeups.clear();
    runtime.closeups.set(screen.id, screen);
  });

  it("entering Window view from the tour closes an open closeup (the mode does not change, so nothing else would)", () => {
    const off = closeCloseupOnEntry();
    openCloseup("pos-screen");
    expect(runtime.closeup).toEqual({ id: "pos-screen" });
    useWorld.getState().setWindowView(true);
    expect(runtime.closeup).toBeNull();
    expect(useWorld.getState().closeupId).toBeNull();
    off();
  });

  it("only on entry: other changes leave a closeup alone, and so does a listener that has stopped", () => {
    const off = closeCloseupOnEntry();
    openCloseup("pos-screen");
    useWorld.getState().setActiveIsland("gtid");
    expect(runtime.closeup).toEqual({ id: "pos-screen" });
    off();
    // unsubscribed: entering no longer closes it
    useWorld.getState().setWindowView(true);
    expect(runtime.closeup).toEqual({ id: "pos-screen" });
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
