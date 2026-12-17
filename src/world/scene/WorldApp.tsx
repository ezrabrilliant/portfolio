import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { useWorld } from "@/world/state/store";
import { hasWebGL } from "@/world/state/quality";
import { Hud } from "@/world/ui/Hud";
import { NoWebGL } from "@/world/ui/NoWebGL";
import { SeoMirror } from "@/world/ui/SeoMirror";
import { MobileControls } from "@/world/ui/MobileControls";
import { Loader } from "@/world/ui/Loader";
import { TourScrollTrack } from "@/world/ui/TourScrollTrack";
import { WorldBoundary, WorldLoadFailed } from "@/world/ui/WorldBoundary";
import { useModeTransitions } from "./useModeTransitions";
import { useTabCycling } from "./useTabCycling";
import { useTourNav } from "./useTourNav";
import { MapOverlay } from "@/world/ui/MapOverlay";
import { BotChat } from "@/world/ui/BotChat";
import { FPS_METER } from "@/world/state/fpsFlag";
import { panelPrefetch } from "./panelPrefetch";

// the 3D world (three, R3F, drei and every island) loads as its own chunk; the shell below renders at once and
// the Loader covers the page until the world reports ready
const WorldCanvas = lazy(() => import("./WorldCanvas"));
// the Workshop's panel, and what only it uses (its requests, states and pictures), loads once the visitor reaches the
// Workshop (prefetched) or opens it, whichever is first: a visitor who never gets there downloads none of it (spec:
// nothing changes for them). One import() for both, so the chunk is fetched once
const loadWorkshopPanel = () => import("@/world/ui/WorkshopPanel");
const WorkshopPanel = lazy(() => loadWorkshopPanel().then((m) => ({ default: m.WorkshopPanel })));
const prefetchWorkshopPanel = panelPrefetch(loadWorkshopPanel);

/**
 * "Try again" reloads the page. Re-running import() in place cannot work: the browser caches a failed module
 * fetch under its URL and rejects every later import of it without asking the network again (checked in Chrome,
 * for the WorldCanvas chunk and for a vendor chunk it imports). A reload also picks up a new deploy's chunk names.
 */
const reload = () => window.location.reload();

/**
 * The Workshop's panel from its first opening on. It stays mounted once loaded, closed or not, as it always did: a draft
 * typed into it is still there when it is opened again. If its chunk cannot be had, the lectern opens a short notice
 * instead, rather than the failed import taking the whole page down. Its chunk is fetched ahead as the visitor arrives at
 * the Workshop, so the first lectern click opens it at once.
 */
function WorkshopPanelSlot() {
  const open = useWorld((s) => s.workshopOpen);
  const active = useWorld((s) => s.activeIsland);
  const [wanted, setWanted] = useState(open);
  const [failed, setFailed] = useState(false);
  useEffect(() => prefetchWorkshopPanel(active), [active]);
  if (open && !wanted) setWanted(true);
  if (!wanted) return null;
  if (failed) return open ? <WorkshopLoadFailed /> : null;
  return (
    <WorldBoundary onError={() => setFailed(true)}>
      <Suspense fallback={null}>
        <WorkshopPanel />
      </Suspense>
    </WorldBoundary>
  );
}

/**
 * The panel's chunk did not arrive (the network, or a newer deploy has replaced it). A retried import() cannot help (see
 * `reload`), so it offers a reload.
 */
function WorkshopLoadFailed() {
  const close = () => useWorld.getState().setWorkshopOpen(false);
  return (
    <section className="workshop-panel" role="dialog" aria-label="Workshop">
      <header className="workshop-head">
        <span className="workshop-title">Workshop</span>
        <button type="button" className="workshop-close" onClick={close} aria-label="Close the workshop">
          ×
        </button>
      </header>
      <div className="workshop-body">
        <p className="workshop-lead">The workshop couldn't load.</p>
        <div className="workshop-actions">
          <button type="button" className="workshop-btn workshop-btn--go" onClick={reload}>
            Reload the page
          </button>
        </div>
      </div>
    </section>
  );
}

export default function WorldApp() {
  const webgl = useMemo(() => hasWebGL(), []);
  // the world's chunk failed to download (network, blocker, stale deploy) or the world threw: the page swaps to
  // its text version instead of React unmounting everything
  const [failed, setFailed] = useState(false);
  useModeTransitions(webgl && !failed);
  useTourNav(webgl && !failed);
  const wrap = useRef<HTMLDivElement>(null);
  useTabCycling(wrap);
  useEffect(() => {
    if (failed) window.scrollTo(0, 0);
  }, [failed]);
  if (!webgl) return <NoWebGL />;
  if (failed) return <WorldLoadFailed onRetry={reload} />;
  const onWorldError = () => {
    useWorld.getState().setMode("tour"); // leaving Play frees the page scroll
    document.documentElement.classList.remove("world-playing");
    setFailed(true);
  };
  return (
    <>
      <div className="world-canvas-wrap" ref={wrap} tabIndex={0} aria-label="Ezra Brilliant's voxel world">
        <WorldBoundary onError={onWorldError}>
          <Suspense fallback={null}>
            <WorldCanvas />
          </Suspense>
        </WorldBoundary>
      </div>
      <TourScrollTrack />
      <Hud />
      <MobileControls />
      <MapOverlay />
      <BotChat />
      <WorkshopPanelSlot />
      {FPS_METER && <div id="fps-meter" className="fps-meter" role="status" />}
      <Loader />
      <SeoMirror />
    </>
  );
}
