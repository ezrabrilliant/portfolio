import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { HOME_DIR, homeFiles, homeHtml } from "./home";
import { buildSite } from "./site";

const ROOT = process.cwd();
const files = homeFiles(ROOT);
const page = files.find((f) => f.path === "index.html")?.body as string;

describe("the home page's head", () => {
  it("carries the site's title, address and icons, not the artifact's", () => {
    expect(page).toContain("<title>Ezra Brilliant | Portfolio</title>");
    expect(page).toContain('<link rel="canonical" href="https://ezrabrilliant.com/">');
    expect(page).toContain('<link rel="icon" type="image/svg+xml" href="/favicon.svg">');
    expect(page).not.toContain("claude:search");
    expect(page).not.toContain('rel="icon" href="data:');
    expect(page.match(/<title>/g)).toHaveLength(1);
  });

  it("shares with the page's own description", () => {
    const description = /<meta name="description" content="([^"]*)">/.exec(page)?.[1];
    expect(description).toBeTruthy();
    expect(page).toContain(`<meta property="og:description" content="${description}">`);
  });

  it("refuses a page it cannot recognise", () => {
    expect(() => homeHtml("<html><head></head></html>")).toThrow(/home page/);
  });
});

describe("the home page's files", () => {
  it("come with the page: its scripts, pictures and the font public/ does not hold", () => {
    const paths = files.map((f) => f.path);
    for (const p of ["index.html", "glyph-blade.js", "gtid-ascii.js", "media/orbit-logo.jpg", "media/bot/dl.png", "fonts/ibm-plex-mono-500.woff"]) {
      expect(paths).toContain(p);
    }
    // the same file is already in public/fonts
    expect(paths).not.toContain("fonts/fredoka-var.woff2");
    expect(paths.some((p) => p.split("/").some((part) => part.startsWith(".")))).toBe(false);
    // the bundled game's sources are not part of the page
    expect(paths.filter((p) => /\.(ts|md|patch)$/.test(p))).toEqual([]);
  });

  it("never land on an address of the written pages", () => {
    const written = new Set(buildSite(ROOT, "2026-01-01").map((f) => f.path));
    for (const f of files) expect(written.has(f.path)).toBe(false);
  });

  it("include every local file the page asks for", () => {
    const served = new Set(files.map((f) => f.path));
    const asked = [
      ...[...page.matchAll(/(?:src|href)="([^"#:]+)"/g)].map((m) => m[1]),
      ...[...page.matchAll(/url\("([^":]+)"\)/g)].map((m) => m[1]),
      ...[...page.matchAll(/\.src = "([^":]+)"/g)].map((m) => m[1]),
    ].filter((p) => !p.includes("${"));
    expect(asked.length).toBeGreaterThan(10);
    for (const p of asked) {
      const path = p.replace(/^\//, "");
      expect(served.has(path) || existsSync(join(ROOT, "public", path)), `${p} is not served`).toBe(true);
    }
    // the bot's emoji are named in a template, so they are checked by name
    for (const name of ["online", "offline", "idle", "moderator", "guardian", "dev", "dl", "bgl"]) expect(served.has(`media/bot/${name}.png`)).toBe(true);
  });
});

describe("the home page's links", () => {
  const source = readFileSync(join(ROOT, HOME_DIR, "index.html"), "utf8");

  it("send visitors to the 3D world at /world/, never to the home page itself", () => {
    expect(source).not.toContain('href="https://ezrabrilliant.com/"');
    expect(source.match(/href="https:\/\/ezrabrilliant\.com\/world\/"/g)?.length).toBe(3);
  });

  it("reach written pages that exist", () => {
    const written = new Set(buildSite(ROOT, "2026-01-01").map((f) => f.path));
    const links = [...source.matchAll(/href="https:\/\/ezrabrilliant\.com\/((?:work|notes)\/[^"]*)"/g)].map((m) => m[1]);
    expect(links.length).toBeGreaterThan(5);
    for (const l of links) expect(written.has(l + "index.html"), `${l} is not a written page`).toBe(true);
  });
});
