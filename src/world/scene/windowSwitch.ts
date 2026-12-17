import { useWorld } from "@/world/state/store";
import { announceCard } from "@/world/ui/islandAnnounce";
import { canOfferWindowView } from "@/world/ui/windowOffer";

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
 * A Window view chunk failed to download or threw: back to the tour, which never stopped, with one honest line. The
 * line is not in window/copy.ts on purpose: that module lives in the chunk that just failed.
 */
export function windowViewFailed(): void {
  useWorld.getState().setWindowView(false);
  announceCard("Window view couldn't load", "");
}
