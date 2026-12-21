import { describe, expect, it } from "vitest";
import { worldCopy, worldProjects } from "@/config/portfolio";
import { runtime } from "@/world/state/runtime";
import { dockInfo, linkLabel, nextLabel, workPage } from "./dockInfo";

describe("the tour dock's card", () => {
  const order = runtime.layout.tourOrder;

  it("has a title and a line for every stop of the tour", () => {
    for (const id of order) {
      const info = dockInfo(id);
      expect(info.title, id).not.toBe("");
      expect(info.title, id).not.toBe(id);
      expect(info.line.length, id).toBeGreaterThan(20);
    }
  });

  it("the first stop is Ezra: his line, where he is, and the ways to reach him", () => {
    const info = dockInfo("hero");
    expect(info.title).toBe(worldCopy.heroName);
    expect(info.line).toContain(worldCopy.location);
    expect(info.links.map((l) => l.label)).toEqual(["Résumé", "GitHub", "LinkedIn", "Email", "Build notes"]);
    expect(info.links.at(-1)?.href).toBe("/notes/");
  });

  it("a project shows its figures and tools, only the links that lead somewhere, and its written page last", () => {
    for (const p of worldProjects) {
      const info = dockInfo(p.id);
      expect(info.year).toBe(p.year);
      expect(info.facts).toEqual([...(p.stats ?? []), ...p.tags]);
      expect(info.links.length, p.id).toBe(Object.values(p.links).filter(Boolean).length + 1);
      expect(info.links.at(-1), p.id).toEqual({ label: "Read about it", href: workPage(p.id) });
      for (const l of info.links) expect(l.href, p.id).not.toBe("");
    }
  });

  it("the Workshop links to the note on how it was made", () => {
    expect(dockInfo("workshop").links).toEqual([{ label: "How it was made", href: "/notes/workshop-ai/" }]);
  });

  it("every stop has a written page, also the last of its links: the dock shows it even when folded", () => {
    for (const id of order) {
      const info = dockInfo(id);
      expect(info.page.href, id).toMatch(/^\/(work|notes)\//);
      expect(info.links.at(-1), id).toEqual(info.page);
    }
    expect(dockInfo("hero").page).toEqual({ label: "Build notes", href: "/notes/" });
    expect(dockInfo("gtid").page).toEqual({ label: "Read about it", href: "/work/gtid/" });
    expect(dockInfo("workshop").page.href).toBe("/notes/workshop-ai/");
  });

  it("names a link by what pressing it does", () => {
    expect(linkLabel("roblox", "https://www.roblox.com/games/1")).toBe("Play on Roblox");
    expect(linkLabel("discord", "https://discord.com/oauth2/authorize")).toBe("Add to Discord");
    expect(linkLabel("demo", "https://www.gtid.pro")).toBe("Open gtid.pro");
    expect(linkLabel("demo", "https://github.com/a/b/releases")).toBe("Get it on GitHub");
    expect(linkLabel("demo", "/demo/bee/")).toBe("Try the demo");
  });

  it("the Next button says where it goes, and the last stop has none", () => {
    expect(nextLabel(order, 0)).toBe("Start the tour");
    expect(nextLabel(order, 1)).toBe(`Next: ${dockInfo(order[2]).title}`);
    expect(nextLabel(order, order.length - 1)).toBeNull();
  });
});
