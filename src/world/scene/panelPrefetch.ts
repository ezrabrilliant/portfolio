import { WORKSHOP_ID } from "@/world/engine/gen/layout";

/**
 * Fetches the Workshop panel's chunk when the Workshop first becomes the active island, so the first lectern click opens
 * the panel at once instead of after a silent wait for it, with world clicks already off. `load` is the same import() the
 * panel's lazy() uses, so the browser fetches the chunk once. A visitor who never reaches the Workshop downloads nothing.
 * A load that fails is ignored here: the lectern's own open then shows the reload notice (WorldApp's WorkshopPanelSlot).
 * @returns A function to call with each active island.
 */
export function panelPrefetch(load: () => Promise<unknown>): (activeIsland: string) => void {
  let started = false;
  return (activeIsland) => {
    if (started || activeIsland !== WORKSHOP_ID) return;
    started = true;
    load().catch(() => {});
  };
}
