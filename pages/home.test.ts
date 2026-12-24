import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { HOME_DIR, homeFiles, homeHtml, sidePageHtml, sidePages } from "./home";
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
      const path = p.replace(/^\//, "").replace(/\/$/, "/index.html");
      expect(served.has(path) || existsSync(join(ROOT, "public", path)), `${p} is not served`).toBe(true);
    }
    // the bot's emoji are named in a template, so they are checked by name
    for (const name of ["online", "offline", "idle", "moderator", "guardian", "dev", "dl", "bgl"]) expect(served.has(`media/bot/${name}.png`)).toBe(true);
  });
});

it("serves the radio and its scripts", () => {
  expect(sidePages(ROOT)).toEqual(["/radio/", "/timeline/"]);
  const radio = files.find((file) => file.path === "radio/index.html")?.body as string;
  expect(radio).toContain('href="https://ezrabrilliant.com/radio/"');
  expect(page).toContain('href="/radio/"');
  expect(page).not.toContain("radio/index.html");
  const scripts = ["islands.js", "scenes.js", "coast.js", "postcard.js", "radio.js"];
  expect([...radio.matchAll(/<script src="\.\/([^"]+)"/g)].map((match) => match[1])).toEqual(scripts);
  for (const script of scripts) {
    expect(files.some((file) => file.path === "radio/" + script)).toBe(true);
  }
});

it("reveals the far side of a radio island when the camera turns around", () => {
  const script = readFileSync(join(ROOT, HOME_DIR, "radio/islands.js"), "utf8");
  // Two cubes on the same sight line. Turning 180 degrees must reverse
  // which cube occludes the other, independently of their drawing order.
  const context = {
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (frame: { data: Uint8ClampedArray }) => { pixels = frame.data; },
  };
  let pixels: Uint8ClampedArray;
  const canvas = { width: 0, getContext: () => context };
  const renderer = new Function("document", script + "\nreturn islandRenderer;")({ createElement: () => canvas });
  const render = renderer.bake((box: (...args: number[]) => void) => {
    box(0, -5, 10, 10, 10, 10, 0xff0000);
    box(0, -5, -10, 10, 10, 10, 0x0000ff);
  });
  const center = (angle: number) => {
    render(angle, 0, 0);
    const offset = (canvas.width * renderer.cy + renderer.cx) * 4;
    return pixels.slice(offset, offset + 4);
  };
  expect(center(0)[0]).toBeGreaterThan(100);
  expect(center(Math.PI / 2)[3]).toBe(0); // There is a gap in side view.
  expect(center(Math.PI)[2]).toBeGreaterThan(100);
});

it("gives every timeline project a radio station with a working destination or sample", () => {
  const radio = files.find((file) => file.path === "radio/index.html")?.body as string;
  const timeline = files.find((file) => file.path === "timeline/index.html")?.body as string;
  const sections = [...radio.matchAll(/<section id="([^"]+)" data-name="([^"]+)"[^>]*>([\s\S]*?)<\/section>/g)];
  const titles = [...timeline.matchAll(/<h3>([^<]+)<\/h3>/g)].map((match) => match[1]);
  expect(sections.slice(1).map((match) => match[2]).sort()).toEqual(titles.sort());
  expect(new Set(sections.map((match) => match[1])).size).toBe(sections.length);
  expect(sections[0][3]).toContain('href="#gtid"');
  const paths = new Set(files.map((file) => file.path));
  const articles = buildSite(ROOT, "2026-01-01").map((file) => file.path).filter((path) => /^work\/[^/]+\/index.html$/.test(path));
  for (const path of articles) expect(radio).toContain('href="/' + path.replace("index.html", "") + '"');
  for (const [, id, , body] of sections.slice(1)) {
    expect(body, id).toMatch(/class="box" (href|data-sample)="/);
    for (const [, file] of body.matchAll(/data-file="([^"]+)"/g)) expect(paths.has("media/" + file), file).toBe(true);
    for (const [, sample] of body.matchAll(/data-sample="([^"]+)"/g)) expect(radio).toContain('<dialog id="' + sample + '"');
    for (const [, hash] of body.matchAll(/href="\/#([^"]+)"/g)) expect(page).toContain('id="' + hash + '"');
    for (const [, path] of body.matchAll(/href="\/(work\/[^/]+\/)"/g)) expect(articles).toContain(path + "index.html");
  }
});

it("renders a distinct 3D scene for each radio destination", () => {
  const read = (name: string) => readFileSync(join(ROOT, HOME_DIR, "radio", name), "utf8");
  const context = {
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (frame: { data: Uint8ClampedArray }) => { pixels = frame.data; },
  };
  let pixels: Uint8ClampedArray = new Uint8ClampedArray(0);
  const models = new Function("document", [read("islands.js"), read("scenes.js"), "return dioramas;"].join("\n"))({
    createElement: () => ({ getContext: () => context }),
  });
  const ids = [...read("index.html").matchAll(/<section id="([^"]+)"/g)].map((match) => match[1]);
  expect(Object.keys(models).sort()).toEqual(ids.sort());
  const images = new Set<string>();
  for (const id of ids) {
    models[id](0.45, 0.38, 1, 0.5);
    const frame = Buffer.from(pixels);
    expect(frame.some((value) => value > 0), id).toBe(true);
    images.add(frame.toString("base64"));
  }
  expect(images.size).toBe(ids.length);
});

describe("the timeline, a side page", () => {
  const timeline = files.find((f) => f.path === "timeline/index.html")?.body as string;

  it("is served at /timeline/ with its own title and the site's icons", () => {
    expect(timeline).toContain("<title>Timeline | Ezra Brilliant</title>");
    expect(timeline).toContain('<link rel="canonical" href="https://ezrabrilliant.com/timeline/">');
    expect(timeline).toContain('<link rel="icon" type="image/svg+xml" href="/favicon.svg">');
    expect(timeline).not.toContain('rel="icon" href="data:');
    expect(timeline.match(/<title>/g)).toHaveLength(1);
  });

  it("is reached from the home page, and leads back to it", () => {
    expect(page).toContain('href="/timeline/"');
    expect(page).not.toContain("timeline/index.html");
    expect(timeline).toContain('href="/#work"');
    expect(timeline).not.toContain("../index.html");
    // every chapter it points at is a section of the home page
    const chapters = [...timeline.matchAll(/href="\/#([a-z]+)"/g)].map((m) => m[1]);
    expect(chapters.length).toBeGreaterThan(6);
    for (const id of chapters) expect(page, `#${id}`).toContain(`<section id="${id}"`);
  });

  it("asks only for files that are served", () => {
    const served = new Set(files.map((f) => f.path));
    const asked = [...timeline.matchAll(/(?:src|poster)="\.\.\/([^"]+)"/g), ...timeline.matchAll(/url\("\.\.\/([^"]+)"\)/g)].map((m) => m[1]);
    expect(asked.length).toBeGreaterThan(10);
    for (const p of asked) expect(served.has(p) || existsSync(join(ROOT, "public", p)), `${p} is not served`).toBe(true);
  });

  it("counts its projects as its heading and its filters say", () => {
    const kinds = [...timeline.matchAll(/<li class="item"(?: data-k="([^"]*)")?>/g)].map((m) => (m[1] ?? "").split(" "));
    const said = Object.fromEntries([...timeline.matchAll(/data-f="([a-z]+)"[^>]*>(?:<i[^>]*><\/i>)?[^<]*<b>(\d+)<\/b>/g)].map((m) => [m[1], Number(m[2])]));
    expect(said.all).toBe(kinds.length);
    for (const k of ["live", "work", "open"]) expect(said[k], k).toBe(kinds.filter((ks) => ks.includes(k)).length);
    expect(timeline).toContain(`${kinds.length} projects since 2023`);
    expect(page).toContain(`View all ${kinds.length} projects`);
  });

  it("refuses a page with no title", () => {
    expect(() => sidePageHtml("<html><head></head></html>", "/x/")).toThrow(/home page/);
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

describe("Training Procedure Videos, the first chapter", () => {
  const timeline = files.find((f) => f.path === "timeline/index.html")?.body as string;

  it("comes before GTID under its new name and address", () => {
    expect(page.indexOf('<section id="videos"')).toBeGreaterThan(-1);
    expect(page.indexOf('<section id="videos"')).toBeLessThan(page.indexOf('<section id="gtid"'));
    expect(page).toContain("Training Procedure Videos");
    for (const old of ["SOP training videos", 'id="sop"', "in-sop", "zone-sop"]) expect(page, old).not.toContain(old);
    expect(page).toMatch(/const chapters = \["videos", "gtid",/);
    expect(page).toContain('<a href="#videos">Work</a>');
    expect(page).toContain('location.hash === "#sop"'); // an old link still lands on the chapter
  });

  it("has scripts that parse, on the home page and the timeline", () => {
    for (const html of [page, timeline]) {
      const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
      expect(scripts.length).toBeGreaterThan(0);
      for (const code of scripts) expect(() => new Function(code)).not.toThrow();
    }
  });

  it("shows the render race in minutes, and links to its note", () => {
    const race = /<div class="sp-race"[\s\S]*?<\/div>\s*<ul class="sp-facts">/.exec(page)?.[0] ?? "";
    expect(race).toContain("Rendering a 31-minute video");
    expect(race).toContain('data-min="61"');
    expect(race).toContain('data-min="16.5"');
    expect(race).toContain("61 min");
    expect(race).toContain("16.5 min");
    expect(race).toContain("3.7x faster");
    expect(race).toContain('href="https://ezrabrilliant.com/notes/faster-renders/"');
    expect(race).not.toMatch(/Remotion|Skia|HyperFrames|fps/i);
    // a screen reader hears the result once, from the hidden sentence; the large line is for the eye
    expect(race).toContain('<strong class="sp-gain" aria-hidden="true">3.7x faster</strong>');
  });

  it("is one of four build notes on the home page", () => {
    const notes = /<section id="notes"[\s\S]*?<\/section>/.exec(page)?.[0] ?? "";
    expect(notes).toContain("Build notes on four hard parts");
    expect(notes.match(/<li class="chapter/g)).toHaveLength(4);
    expect(notes.match(/<img[^>]*>/g)?.length).toBe(8); // one in each note, one each in the frame
    expect(notes).toContain('href="https://ezrabrilliant.com/notes/faster-renders/"');
    expect(page).not.toMatch(/\* 3\), 0, 2\)/); // the script no longer assumes three notes
  });

  it("is named the same on the timeline, which links to it", () => {
    expect(timeline).toContain("<h3>Training Procedure Videos</h3>");
    expect(timeline).not.toContain("SOP training videos");
    expect(timeline).toContain('href="/#videos"');
    expect(timeline).toContain('href="/#videos">Work</a>'); // its Work link goes to the first chapter, as the home page's does
  });

  it("is in the hero's description as a clapperboard, first", () => {
    const label = /<canvas id="island"[^>]*aria-label="([^"]*)"/.exec(page)?.[1] ?? "";
    expect(label).toContain("a clapperboard");
    expect(label).not.toContain("armchair");
    expect(label.indexOf("clapperboard")).toBeLessThan(label.indexOf("a lock"));
  });
});
