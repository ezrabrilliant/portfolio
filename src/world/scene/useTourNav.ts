import { useEffect } from "react";
import { runtime } from "@/world/state/runtime";
import { useWorld } from "@/world/state/store";
import { isTypingTarget } from "@/world/input/keyboard";
import { createWheelStepper, stepTour, swipeStep } from "./tour/tourStep";

/**
 * Tour navigation by island (spec: voxel controls §5): ← / → on a keyboard, a swipe in any direction on a phone, one
 * wheel gesture on a desktop. The page does not scroll under the visitor's hand any more (21 Dec 2026: scrolling a 3D
 * tour by hand felt bad, most of all on a phone); the tour moves it. Only in the tour and with no closeup open (a map board's closeup owns its arrows). `enabled` is false on the no-WebGL page.
 */
export function useTourNav(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    // the Workshop panel does not hold the tour: stepping away closes it (store closesWorkshop). Keys typed in it and
    // swipes that start on it never get here (WorkshopPanel stops them). Window view holds the tour where it is
    const idle = () => {
      const s = useWorld.getState();
      return s.mode === "tour" && !s.windowView && !runtime.closeup && !s.mapOpen && !s.botOpen;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "ArrowLeft" && e.code !== "ArrowRight") return;
      if (!idle() || isTypingTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      stepTour(e.code === "ArrowRight" ? 1 : -1);
    };
    let start: { x: number; y: number } | null = null;
    const onStart = (e: TouchEvent) => {
      start = e.touches.length === 1 && idle() ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    };
    const onEnd = (e: TouchEvent) => {
      const t = e.changedTouches[0];
      if (!start || !t) return;
      const dir = swipeStep(t.clientX - start.x, t.clientY - start.y);
      start = null;
      if (dir && idle()) stepTour(dir);
    };
    // the wheel: one gesture, one island (the page itself does not scroll). A panel with its own scrolling keeps its wheel
    const wheelStep = createWheelStepper();
    const onWheel = (e: WheelEvent) => {
      if (!idle() || e.ctrlKey || (e.target instanceof Element && e.target.closest(".workshop-panel, .map-overlay, .bot-overlay"))) return;
      const dir = wheelStep(e.deltaY, performance.now());
      if (dir) stepTour(dir);
    };
    window.addEventListener("wheel", onWheel, { passive: true });
    // the page is the tour's progress, moved only by the tour itself: no scrollbar, no drag-to-scroll (world.css)
    document.documentElement.classList.add("world-locked");
    window.addEventListener("keydown", onKey);
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    return () => {
      window.removeEventListener("wheel", onWheel);
      document.documentElement.classList.remove("world-locked");
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchend", onEnd);
    };
  }, [enabled]);
}
