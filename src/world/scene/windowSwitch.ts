import { useWorld } from "@/world/state/store";
import { announceCard } from "@/world/ui/islandAnnounce";
import { canOfferWindowView } from "@/world/ui/windowOffer";
import { closeCloseup } from "./closeupState";

/**
 * The `?window` deep link: Window view straight away, but only where the HUD button would offer it (`offer`, a desktop by
 * default). Returns whether it turned Window view on.
 */
export function enterFromDeepLink(search: string, offer: boolean = canOfferWindowView()): boolean {
  if (!offer || !new URLSearchParams(search).has("window")) return false;
  useWorld.getState().setWindowView(true);
  return true;
}

/**
 * Entering Window view closes an open closeup, however it is entered (the HUD button, `?window`). It is entered from the
 * tour, so the mode does not change and useModeTransitions, which closes a closeup on a mode change, never hears of it;
 * left open, the closeup would keep the pointer and Esc for the whole visit. Returns the unsubscribe.
 */
export function closeCloseupOnEntry(): () => void {
  return useWorld.subscribe((s, prev) => {
    if (s.windowView && !prev.windowView) closeCloseup();
  });
}

/**
 * A Window view chunk failed to download or threw: back to the tour, which never stopped, with one honest line. The
 * line is not in window/copy.ts on purpose: that module lives in the chunk that just failed.
 */
export function windowViewFailed(): void {
  useWorld.getState().setWindowView(false);
  announceCard("Window view couldn't load", "");
}
