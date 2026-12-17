import { beforeEach, describe, expect, it, vi } from "vitest";

// the audio engine owns the switch: a small stand-in that holds it and tells its listeners
const audio = vi.hoisted(() => {
  const subs = new Set<() => void>();
  const s = { muted: false, subs };
  return {
    s,
    setMuted: vi.fn((next: boolean) => {
      s.muted = next;
      subs.forEach((f) => f());
    }),
  };
});
vi.mock("@/world/engine/audio/core", () => ({
  setMuted: audio.setMuted,
  isMuted: () => audio.s.muted,
  restoreSoundPref: () => audio.s.muted,
  subscribeAudio: (f: () => void) => {
    audio.s.subs.add(f);
    return () => audio.s.subs.delete(f);
  },
}));

import { setMuted } from "@/world/engine/audio/core";
import { closesWorkshop, openWorkshopAtLectern, useWorld } from "./store";

// what the store started with: the engine's restored choice (on, with nothing saved)
const startedMuted = useWorld.getState().muted;

describe("useWorld", () => {
  beforeEach(() => {
    useWorld.setState({ mode: "tour", activeIsland: "hero", muted: false, hoveredId: null, prompt: null, ready: false, closeupId: null, workshopOpen: false, mapOpen: false, botOpen: false, windowView: false });
    vi.mocked(setMuted).mockClear();
    audio.s.muted = false;
  });

  it("starts in tour mode, sound on, on the hero island", () => {
    const s = useWorld.getState();
    expect(s.mode).toBe("tour");
    expect(startedMuted).toBe(false);
    expect(s.activeIsland).toBe("hero");
  });

  it("toggleMuted asks the audio engine, and shows what it says", () => {
    useWorld.getState().toggleMuted();
    expect(setMuted).toHaveBeenCalledWith(true);
    expect(useWorld.getState().muted).toBe(true);
    useWorld.getState().toggleMuted();
    expect(setMuted).toHaveBeenLastCalledWith(false);
    expect(useWorld.getState().muted).toBe(false);
  });

  it("follows the engine when it switches the sound off by itself (a synth that failed to load)", () => {
    expect(useWorld.getState().muted).toBe(false);
    audio.setMuted(true);
    expect(useWorld.getState().muted).toBe(true);
  });

  it("has no light-mode switch: the quality is the device's (and the frame-rate monitor's)", () => {
    const s = useWorld.getState() as unknown as Record<string, unknown>;
    expect(s.powerSave).toBeUndefined();
    expect(s.togglePowerSave).toBeUndefined();
  });

  it("change-guarded setters do not notify when the value is unchanged", () => {
    const listener = vi.fn();
    const unsub = useWorld.subscribe(listener);
    useWorld.getState().setActiveIsland("hero");
    useWorld.getState().setHovered(null);
    useWorld.getState().setPrompt(null);
    expect(listener).not.toHaveBeenCalled();
    useWorld.getState().setActiveIsland("gtid");
    expect(listener).toHaveBeenCalledTimes(1);
    unsub();
  });

  it("Play waits for the built world: setMode('play') is a no-op until ready", () => {
    useWorld.getState().setMode("play");
    expect(useWorld.getState().mode).toBe("tour");
    useWorld.getState().setReady(true);
    useWorld.getState().setMode("play");
    expect(useWorld.getState().mode).toBe("play");
    useWorld.getState().setMode("tour");
    expect(useWorld.getState().mode).toBe("tour");
  });

  it("setPrompt compares by id and label", () => {
    useWorld.getState().setPrompt({ id: "a", label: "Print a receipt" });
    const listener = vi.fn();
    const unsub = useWorld.subscribe(listener);
    useWorld.getState().setPrompt({ id: "a", label: "Print a receipt" });
    expect(listener).not.toHaveBeenCalled();
    unsub();
  });

  it("setPrompt updates when only the label changes on the same id", () => {
    useWorld.getState().setPrompt({ id: "gtid-board", label: "Show mods online" });
    const listener = vi.fn();
    const unsub = useWorld.subscribe(listener);
    useWorld.getState().setPrompt({ id: "gtid-board", label: "Show price chart" });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(useWorld.getState().prompt).toEqual({ id: "gtid-board", label: "Show price chart" });
    unsub();
  });

  it("setWorkshopOpen opens and closes the Workshop panel, change-guarded", () => {
    expect(useWorld.getState().workshopOpen).toBe(false);
    const listener = vi.fn();
    const unsub = useWorld.subscribe(listener);
    useWorld.getState().setWorkshopOpen(false);
    expect(listener).not.toHaveBeenCalled();
    useWorld.getState().setWorkshopOpen(true);
    useWorld.getState().setWorkshopOpen(true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(useWorld.getState().workshopOpen).toBe(true);
    useWorld.getState().setWorkshopOpen(false);
    expect(useWorld.getState().workshopOpen).toBe(false);
    unsub();
  });

  it("closesWorkshop: the open panel closes when the visitor arrives anywhere but the Workshop", () => {
    expect(closesWorkshop("workshop", "pedulipasal", true)).toBe(true);
    expect(closesWorkshop("workshop", "hero", true)).toBe(true);
    // a panel somehow open elsewhere closes on the next arrival too
    expect(closesWorkshop("web-plaza", "pedulipasal", true)).toBe(true);
    // nothing to close, nothing changed, or arriving at the Workshop itself
    expect(closesWorkshop("workshop", "pedulipasal", false)).toBe(false);
    expect(closesWorkshop("workshop", "workshop", true)).toBe(false);
    expect(closesWorkshop("pedulipasal", "workshop", true)).toBe(false);
  });

  it("leaving the Workshop by any means (tour stop, map, on foot: all set the active island) closes its panel", () => {
    useWorld.setState({ activeIsland: "workshop", workshopOpen: true });
    const seen: { island: string; open: boolean }[] = [];
    const unsub = useWorld.subscribe((s) => seen.push({ island: s.activeIsland, open: s.workshopOpen }));
    useWorld.getState().setActiveIsland("pedulipasal");
    // one change: there is never a moment on the next island with the panel still open
    expect(seen).toEqual([{ island: "pedulipasal", open: false }]);
    unsub();
  });

  it("the panel stays open while the active island stays the Workshop, and arriving there opens nothing", () => {
    useWorld.setState({ activeIsland: "workshop", workshopOpen: true });
    useWorld.getState().setActiveIsland("workshop");
    expect(useWorld.getState().workshopOpen).toBe(true);
    useWorld.setState({ activeIsland: "pedulipasal", workshopOpen: false });
    useWorld.getState().setActiveIsland("workshop");
    expect(useWorld.getState()).toMatchObject({ activeIsland: "workshop", workshopOpen: false });
  });

  it("the lectern opens the panel only while the Workshop is the active island; from another stop a click on it does nothing (M-11)", () => {
    // tour clicks raycast every island, so the distant lectern can be clicked from PeduliPasal's stop
    for (const island of ["pedulipasal", "hero", "web-plaza"]) {
      useWorld.setState({ activeIsland: island, workshopOpen: false });
      openWorkshopAtLectern();
      expect(useWorld.getState().workshopOpen, island).toBe(false);
      expect(useWorld.getState().activeIsland, island).toBe(island);
    }
    useWorld.setState({ activeIsland: "workshop", workshopOpen: false });
    openWorkshopAtLectern();
    expect(useWorld.getState().workshopOpen).toBe(true);
  });

  it("Window view: entering from Play leaves for the tour and closes the map, the bot and the Workshop panel", () => {
    useWorld.setState({ ready: true, mode: "play", mapOpen: true, botOpen: true, workshopOpen: true });
    useWorld.getState().setWindowView(true);
    expect(useWorld.getState()).toMatchObject({ windowView: true, mode: "tour", mapOpen: false, botOpen: false, workshopOpen: false });
  });

  it("Window view: Play is ignored while it is on (the move keys ask for Play), and leaving keeps the tour", () => {
    useWorld.setState({ ready: true });
    useWorld.getState().setWindowView(true);
    useWorld.getState().setMode("play");
    expect(useWorld.getState().mode).toBe("tour");
    useWorld.getState().setWindowView(false);
    expect(useWorld.getState()).toMatchObject({ windowView: false, mode: "tour" });
    // once it is off, Play works again
    useWorld.getState().setMode("play");
    expect(useWorld.getState().mode).toBe("play");
  });

  it("setWindowView is change-guarded both ways", () => {
    const listener = vi.fn();
    const unsub = useWorld.subscribe(listener);
    useWorld.getState().setWindowView(false);
    expect(listener).not.toHaveBeenCalled();
    useWorld.getState().setWindowView(true);
    useWorld.getState().setWindowView(true);
    expect(listener).toHaveBeenCalledTimes(1);
    useWorld.getState().setWindowView(false);
    useWorld.getState().setWindowView(false);
    expect(listener).toHaveBeenCalledTimes(2);
    unsub();
  });

  it("setCloseup is change-guarded", () => {
    const listener = vi.fn();
    const unsub = useWorld.subscribe(listener);
    useWorld.getState().setCloseup(null);
    expect(listener).not.toHaveBeenCalled();
    useWorld.getState().setCloseup("pos-screen");
    useWorld.getState().setCloseup("pos-screen");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(useWorld.getState().closeupId).toBe("pos-screen");
    unsub();
  });
});
