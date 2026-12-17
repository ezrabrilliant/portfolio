import { create } from "zustand";
import { isMuted, restoreSoundPref, setMuted, subscribeAudio } from "@/world/engine/audio/core";
import { WORKSHOP_ID } from "@/world/engine/gen/layout";
import { pickQuality, readDevice } from "./quality";

export type Mode = "tour" | "play";
export type Quality = "high" | "low";

export interface WorldState {
  mode: Mode;
  setMode(m: Mode): void;
  activeIsland: string;
  setActiveIsland(id: string): void;
  /** The sound is off. The audio engine (engine/audio/core) owns it and keeps it in this browser; this mirrors it. */
  muted: boolean;
  toggleMuted(): void;
  quality: Quality;
  setQuality(q: Quality): void;
  hoveredId: string | null;
  setHovered(id: string | null): void;
  prompt: { id: string; label: string } | null;
  setPrompt(p: { id: string; label: string } | null): void;
  reducedMotion: boolean;
  ready: boolean;
  setReady(r: boolean): void;
  /** Id of the screen in closeup, or null (openCloseup / closeCloseup write it together with runtime.closeup). */
  closeupId: string | null;
  setCloseup(id: string | null): void;
  /** The HUD's island map overlay (MapOverlay) is open: world input waits behind it. */
  mapOpen: boolean;
  setMapOpen(open: boolean): void;
  /** Ezra Bot's chat (BotChat) is open: world input waits behind it. */
  botOpen: boolean;
  setBotOpen(open: boolean): void;
  /**
   * The Workshop's build panel (WorkshopPanel) is open. Unlike the map and the bot chat it is not a modal: the world stays
   * live behind it, but world clicks and the E prompt wait while it is open. Leaving the Workshop closes it (closesWorkshop).
   */
  workshopOpen: boolean;
  setWorkshopOpen(open: boolean): void;
  /**
   * Window view (src/world/window): the archipelago pinned to the monitor, watched through this window. It is a view:
   * entering leaves Play for the tour and closes the map, the bot and the Workshop panel, and Play waits until it is off.
   */
  windowView: boolean;
  setWindowView(on: boolean): void;
}

/**
 * The Workshop panel belongs to the Workshop: when the active island becomes any other (a tour step by scroll, ‹ ›, the
 * arrows or a swipe, a map pick, or Ezra walking onto another island in Play), an open panel closes. A build it asked for
 * goes on and lands on the plinth all the same.
 */
export function closesWorkshop(from: string, to: string, open: boolean): boolean {
  return open && from !== to && to !== WORKSHOP_ID;
}

const inBrowser = typeof window !== "undefined" && typeof window.matchMedia === "function";
const reducedMotion = inBrowser && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const initialQuality: Quality = inBrowser ? pickQuality(readDevice()) : "high";

export const useWorld = create<WorldState>()((set, get) => ({
  mode: "tour",
  setMode: (mode) => {
    // Play waits for the built world (ReadySignal): entering earlier would place Ezra before World's build
    // re-seats him. Covers every trigger: HUD button, move keys, phone Start, the ?play deep link. Window view is a
    // view, so the move keys asking for Play do nothing there
    if (mode === "play" && (!get().ready || get().windowView)) return;
    if (get().mode !== mode) set({ mode });
  },
  activeIsland: "hero",
  setActiveIsland: (activeIsland) => {
    const s = get();
    if (s.activeIsland === activeIsland) return;
    // one change, so nothing ever sees the next island with the Workshop's panel still open over it
    set(closesWorkshop(s.activeIsland, activeIsland, s.workshopOpen) ? { activeIsland, workshopOpen: false } : { activeIsland });
  },
  // on unless the visitor switched it off; it starts on their first click, key or touch (core.restoreSoundPref)
  muted: restoreSoundPref(),
  toggleMuted: () => setMuted(!get().muted),
  quality: initialQuality,
  setQuality: (quality) => {
    if (get().quality !== quality) set({ quality });
  },
  hoveredId: null,
  setHovered: (hoveredId) => {
    if (get().hoveredId !== hoveredId) set({ hoveredId });
  },
  prompt: null,
  setPrompt: (prompt) => {
    const cur = get().prompt;
    if ((cur?.id ?? null) !== (prompt?.id ?? null) || cur?.label !== prompt?.label) set({ prompt });
  },
  reducedMotion,
  ready: false,
  setReady: (ready) => {
    if (get().ready !== ready) set({ ready });
  },
  closeupId: null,
  setCloseup: (closeupId) => {
    if (get().closeupId !== closeupId) set({ closeupId });
  },
  botOpen: false,
  setBotOpen: (botOpen) => {
    if (get().botOpen !== botOpen) set({ botOpen });
  },
  mapOpen: false,
  setMapOpen: (mapOpen) => {
    if (get().mapOpen !== mapOpen) set({ mapOpen });
  },
  workshopOpen: false,
  setWorkshopOpen: (workshopOpen) => {
    if (get().workshopOpen !== workshopOpen) set({ workshopOpen });
  },
  windowView: false,
  setWindowView: (windowView) => {
    if (get().windowView !== windowView)
      set(windowView ? { windowView, mode: "tour", mapOpen: false, botOpen: false, workshopOpen: false } : { windowView });
  },
}));

/**
 * The lectern's click (or E in Play): it opens the build panel only while the Workshop is the active island, and from
 * anywhere else does nothing. Tour clicks raycast every island, so from another stop the distant lectern could otherwise
 * open the panel over that island, which would then ignore clicks until the panel was closed. In Play the active island
 * is the one Ezra stands on, so at the lectern it is always the Workshop.
 */
export function openWorkshopAtLectern(): void {
  const s = useWorld.getState();
  if (s.activeIsland === WORKSHOP_ID) s.setWorkshopOpen(true);
}

// the engine is the one source of truth: a switch from anywhere (the HUD, a synth that failed to load) shows here
subscribeAudio(() => {
  if (useWorld.getState().muted !== isMuted()) useWorld.setState({ muted: isMuted() });
});
