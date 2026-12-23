import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { worldProjects } from "../src/config/portfolio";
import { buildLayout } from "../src/world/engine/gen/layout";
import { cardFrames } from "../worker/terminal.js";
import { cloudSea, ezraMark, shell } from "./layout";
import { escapeHtml, parseDoc, renderMarkdown } from "./markdown";
import { buildSite, inlineJson, linkWords, longDate, sitemap, workshopStages } from "./site";

const ROOT = resolve(__dirname, "..");
const site = buildSite(ROOT, "2026-12-21");
const file = (path: string) => {
  const f = site.find((x) => x.path === path);
  if (!f) throw new Error(`no ${path} in the built site`);
  return f.body;
};
const htmlPages = site.filter((f) => f.path.endsWith(".html"));

describe("parseDoc", () => {
  it("splits the header from the Markdown", () => {
    const d = parseDoc("---\ntitle: A: b\ndate: 2026-12-21\n---\n\nHello.\n");
    expect(d.meta).toEqual({ title: "A: b", date: "2026-12-21" });
    expect(d.body.trim()).toBe("Hello.");
  });
  it("reads Windows line endings", () => {
    expect(parseDoc("---\r\ntitle: T\r\n---\r\nBody").meta.title).toBe("T");
  });
  it("treats a file with no header as all body", () => {
    expect(parseDoc("Just text")).toEqual({ meta: {}, body: "Just text" });
  });
});

describe("renderMarkdown", () => {
  it("fills an embed line with its HTML, as a block of its own", () => {
    const html = renderMarkdown("Before.\n::demo one two\nAfter.", { demo: (arg) => `<div data-arg="${arg}"></div>` });
    expect(html).toContain('<div data-arg="one two"></div>');
    expect(html).toContain("<p>Before.</p>");
    expect(html).toContain("<p>After.</p>");
  });
  it("refuses an embed it does not know, so no page ships with a hole", () => {
    expect(() => renderMarkdown("::nothing")).toThrow(/unknown embed/);
  });
  it("escapes the five characters that matter in HTML text and attributes", () => {
    expect(escapeHtml(`a < b & "c" > d`)).toBe("a &lt; b &amp; &quot;c&quot; &gt; d");
  });
});

describe("small helpers", () => {
  it("writes a date out in words", () => {
    expect(longDate("2026-12-21")).toBe("21 December 2026");
    expect(longDate("2026-01-05")).toBe("5 January 2026");
    expect(() => longDate("21 Dec")).toThrow();
  });
  it("keeps every < out of inline JSON, so it cannot close its script element", () => {
    const json = inlineJson({ a: "</script><b>" });
    expect(json).not.toContain("<");
    expect(JSON.parse(json)).toEqual({ a: "</script><b>" });
  });
  it("says what a project link does", () => {
    expect(linkWords("demo", "https://gtid.pro")).toBe("Open gtid.pro");
    expect(linkWords("demo", "https://github.com/a/b/releases")).toBe("Get it on GitHub");
    expect(linkWords("roblox", "https://www.roblox.com/games/1")).toBe("Play it on Roblox");
  });
  it("lists every address in the sitemap", () => {
    const xml = sitemap(["/", "/work/"], "2026-12-21");
    expect(xml).toContain("<loc>https://ezrabrilliant.com/</loc>");
    expect(xml).toContain("<loc>https://ezrabrilliant.com/work/</loc><lastmod>2026-12-21</lastmod>");
  });
});

describe("the frame", () => {
  it("draws Ezra and the cloud sea the same on every build", () => {
    expect(ezraMark()).toBe(ezraMark());
    expect(cloudSea()).toBe(cloudSea());
    expect(ezraMark()).toContain('class="arm arm-2"');
  });
  it("gives a page its own title, description, address and picture", () => {
    const html = shell({ path: "/notes/x/", title: 'A "quoted" title', description: "What it is.", main: "<p>Body</p>", section: "notes" });
    expect(html).toContain("<title>A &quot;quoted&quot; title | Ezra Brilliant</title>");
    expect(html).toContain('<link rel="canonical" href="https://ezrabrilliant.com/notes/x/">');
    expect(html).toContain('<meta property="og:image" content="https://ezrabrilliant.com/og-image.png">');
    expect(html).toContain('<a href="/notes/" aria-current="page">Notes</a>');
    expect(html).not.toContain("<script");
  });
});

describe("the built site", () => {
  it("has a page for every project in the world, and the two index pages", () => {
    for (const p of worldProjects) expect(file(`work/${p.id}/index.html`)).toContain(`<h1>${escapeHtml(p.title)}</h1>`);
    expect(file("work/index.html")).toContain("<h1>Work</h1>");
    expect(file("notes/index.html")).toContain("<h1>Build notes</h1>");
    // the notes are no longer only about this site: one is about a project at work
    expect(file("notes/index.html")).not.toMatch(/odd parts of (this site|ezrabrilliant\.com)/);
    expect(file("notes/index.html")).toContain("How the hard parts were made, what was measured, and what did not work.");
  });

  it("has the render-speed note, with its numbers and without company detail", () => {
    const html = file("notes/faster-renders/index.html");
    expect(html).toContain("<h1>Rendering 3.7x faster by leaving the browser out</h1>");
    for (const fact of ["61 minutes", "16.5 minutes", "55,536", "0.985", "0.963", "51.6"]) expect(html, fact).toContain(fact);
    expect(html).not.toMatch(/PMS|Samator|2QP/i);
    // the video project decided on 23 Dec 2026 to render the next video the new way, the old renderer kept as the fallback
    expect(html).toContain("stays as the fallback");
    expect(html).not.toContain("still the one in use");
  });

  it("shows a project's line and figures as the world does: one source for both", () => {
    for (const p of worldProjects) {
      const html = file(`work/${p.id}/index.html`);
      expect(html).toContain(escapeHtml(p.line));
      for (const s of p.stats ?? []) expect(html).toContain(escapeHtml(s));
    }
  });

  it("sends 'See its island' to that project's stop of the tour", () => {
    const order = buildLayout(worldProjects).tourOrder;
    for (const p of worldProjects) {
      const stops = [...file(`work/${p.id}/index.html`).matchAll(/href="\/world\/\?stop=(\d+)"/g)].map((m) => Number(m[1]));
      expect(stops.length).toBeGreaterThan(0);
      for (const s of stops) expect(order[s]).toBe(p.id);
    }
  });

  it("links only to pages and files that exist", () => {
    const built = new Set(site.map((f) => "/" + f.path));
    const missing: string[] = [];
    for (const page of htmlPages) {
      for (const m of page.body.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
        const path = m[1];
        if (path === "/" || path === "/world/") continue; // the home page (pages/home.ts) and the world, which Vite builds
        const ok = built.has(path) || built.has(path + "index.html") || existsSync(join(ROOT, "public", path));
        if (!ok) missing.push(`${page.path} -> ${path}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("lists every page in the sitemap, with the home page and the world", () => {
    const xml = file("sitemap.xml");
    expect(xml).toContain("<loc>https://ezrabrilliant.com/</loc>");
    expect(xml).toContain("<loc>https://ezrabrilliant.com/world/</loc>");
    expect(xml).toContain("<loc>https://ezrabrilliant.com/timeline/</loc>");
    for (const page of htmlPages) expect(xml).toContain(`<loc>https://ezrabrilliant.com/${page.path.replace(/index\.html$/, "")}</loc>`);
  });

  it("leaves no unfilled value or embed in any page", () => {
    for (const page of htmlPages) {
      expect(page.body, page.path).not.toMatch(/undefined|NaN|\[object Object\]/);
      expect(page.body, page.path).not.toMatch(/^::[a-z]/m);
    }
  });

  it("loads a demo's script only on the page that has the demo", () => {
    expect(file("notes/curl-card/index.html")).toContain('<script type="module" src="/pages/terminal.js">');
    expect(file("notes/window-view/index.html")).not.toContain("/pages/terminal.js");
    expect(file("work/gtid/index.html")).not.toContain("<script");
  });

  it("replays the very frames the site sends to curl", () => {
    const html = file("notes/curl-card/index.html");
    const json = /<script type="application\/json" class="term-frames">(.*?)<\/script>/s.exec(html);
    expect(json).not.toBeNull();
    expect(JSON.parse(json![1])).toEqual(cardFrames());
  });
});

describe("the Workshop article's figures", () => {
  const shown = workshopStages(ROOT);

  it("shows three stages for each request, in the order the test ran them", () => {
    expect(shown.length).toBeGreaterThan(4);
    for (const entry of shown) {
      expect(entry.stages.map((s) => s.label)).toEqual(["First instructions", "Thinking switched on", "After seeing its own picture"]);
    }
  });

  it("carries the measured time and price of each answer", () => {
    const cat = shown.find((e) => e.prompt === "a cat")!;
    const thinking = cat.stages[1];
    expect(thinking.ok).toBe(true);
    // results-v3.json, "a cat", thinking on: 9,328 ms; 1,800 tokens in, 609 out and 2,054 of thinking at $0.30 / $2.50
    if (thinking.ok) {
      expect(thinking.seconds).toBeCloseTo(9.328, 3);
      expect(thinking.cost).toBeCloseTo((1800 * 0.3 + (609 + 2054) * 2.5) / 1e6, 8);
    }
  });

  it("says so when an answer could not be read, instead of drawing nothing", () => {
    const giraffe = shown.find((e) => e.prompt === "a giraffe")!;
    expect(giraffe.stages[0].ok).toBe(false);
    expect(giraffe.stages[1].ok).toBe(true);
  });
});
