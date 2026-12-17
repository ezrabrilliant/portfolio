import { describe, expect, it, vi } from "vitest";
import { WORKSHOP_ID } from "@/world/engine/gen/layout";
import { panelPrefetch } from "./panelPrefetch";

describe("panelPrefetch (the Workshop panel's chunk, fetched when the Workshop becomes the active island)", () => {
  it("loads nothing at any other island", () => {
    const load = vi.fn(async () => ({}));
    const prefetch = panelPrefetch(load);
    for (const island of ["hero", "pedulipasal", "web-plaza"]) prefetch(island);
    expect(load).not.toHaveBeenCalled();
  });

  it("loads once, on the first arrival at the Workshop, however often the visitor comes back", () => {
    const load = vi.fn(async () => ({}));
    const prefetch = panelPrefetch(load);
    prefetch("hero");
    prefetch(WORKSHOP_ID);
    prefetch("pedulipasal");
    prefetch(WORKSHOP_ID);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("ignores a load that fails: the lectern's own open shows the reload notice then, not an error now", async () => {
    const failure = vi.fn();
    process.on("unhandledRejection", failure);
    try {
      const load = vi.fn(() => Promise.reject(new TypeError("Failed to fetch dynamically imported module")));
      expect(() => panelPrefetch(load)(WORKSHOP_ID)).not.toThrow();
      await new Promise((r) => setTimeout(r, 0));
      expect(load).toHaveBeenCalledTimes(1);
      expect(failure).not.toHaveBeenCalled();
    } finally {
      process.off("unhandledRejection", failure);
    }
  });
});
