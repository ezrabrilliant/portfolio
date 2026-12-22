// Builds the written side of the site: one page per project under /work/, the build notes under /notes/, their two
// index pages, the stylesheet, the demos' scripts and the sitemap. It runs at build time (pages/plugin.ts) and returns
// files; nothing here runs in a visitor's browser. Text comes from content/, figures from the same data the world uses
// (src/config/portfolio.ts), so a number is written in one place only.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { worldProjects } from "../src/config/portfolio";
import type { WorldProject } from "../src/config/schema";
import { cardFrames, plainCard } from "../worker/terminal.js";
import { sidePages } from "./home";
import { ORIGIN, shell } from "./layout";
import { escapeHtml, parseDoc, renderMarkdown, type Embeds } from "./markdown";

/** One file of the built site: its path inside dist/ and its text. */
export interface Built {
  path: string;
  body: string;
}

interface Note {
  slug: string;
  title: string;
  summary: string;
  date: string;
  html: string;
  scripts: string[];
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2026-12-21" as "21 December 2026". */
export function longDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) throw new Error(`bad date "${iso}", expected YYYY-MM-DD`);
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}

/** JSON that is safe inside a <script> element: no "<" survives, so no "</script>" can end it early. */
export function inlineJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

const need = (meta: Record<string, string>, key: string, file: string): string => {
  if (!meta[key]) throw new Error(`${file}: the header needs "${key}"`);
  return meta[key];
};

/* ---------- the demos an article can embed ---------- */

interface EvalAnswer { ok: boolean; status?: number; ms?: number; tokens?: { in?: number; out?: number; thoughts?: number }; recipe?: unknown }
interface EvalColumn { price: [number, number]; ground?: boolean; results: Record<string, EvalAnswer | undefined> }
interface EvalFile { prompts: string[]; columns: Record<string, EvalColumn> }

/** The objects the Workshop article shows: ones that got better, one that got worse, and one that never worked. */
const SHOWN = ["a cat", "a rocket", "a lighthouse", "a windmill", "a giraffe", "an octopus", "a piano", "a bicycle"];

/** The three stages of the evaluation for the objects shown, straight from the result files kept in docs/workshop-eval. */
export function workshopStages(root: string) {
  const read = (name: string): EvalFile => JSON.parse(readFileSync(join(root, "docs/workshop-eval", name), "utf8"));
  const [r3, r4] = [read("results-v3.json"), read("results-v4.json")];
  const col = (file: EvalFile, at: number) => Object.values(file.columns)[at];
  const stages = [
    { label: "First instructions", column: col(r3, 0) },
    { label: "Thinking switched on", column: col(r3, 1) },
    { label: "After seeing its own picture", column: col(r4, 1) },
  ];
  return SHOWN.map((prompt) => ({
    prompt,
    stages: stages.map(({ label, column }) => {
      const r = column.results[prompt];
      if (!r?.ok || !r.recipe) return { label, ok: false as const };
      const [priceIn, priceOut] = column.price;
      const out = (r.tokens?.out ?? 0) + (r.tokens?.thoughts ?? 0);
      const cost = ((r.tokens?.in ?? 0) * priceIn + out * priceOut) / 1e6;
      return { label, ok: true as const, recipe: r.recipe, ground: !!column.ground, seconds: (r.ms ?? 0) / 1000, cost };
    }),
  }));
}

function embeds(root: string, scripts: Set<string>): Embeds {
  return {
    terminal: () => {
      scripts.add("/pages/terminal.js");
      return `<figure class="demo">
<div class="term" data-demo="terminal">
  <div class="term-bar"><span class="term-cmd">curl ezrabrilliant.com</span><button type="button" class="btn btn--small" data-replay>Play it again</button></div>
  <canvas class="term-screen" role="img" aria-label="The card curl prints: a small voxel island builds itself block by block under a blue sky, a tree grows on it, Ezra drops in and waves, then his name and links appear."></canvas>
  <script type="application/json" class="term-frames">${inlineJson(cardFrames())}</script>
</div>
<figcaption>The same ${cardFrames().length} frames the site sends to a terminal, replayed here by a very small terminal drawn on a canvas.</figcaption>
</figure>`;
    },
    "plain-card": () => `<pre class="plain-card" aria-label="The plain card, drawn in ASCII characters">${escapeHtml(plainCard())}</pre>`,
    voxels: () => {
      scripts.add("/pages/voxels.js");
      return `<figure class="demo demo--wide">
<div class="vox" data-demo="voxels">
  <div class="vox-picks" role="group" aria-label="Choose what was asked for"></div>
  <div class="vox-stages"></div>
  <script type="application/json" class="vox-data">${inlineJson(workshopStages(root))}</script>
</div>
<figcaption>Real answers from the test, built in your browser from the model's own list of parts. Time and price are for that one answer.</figcaption>
</figure>`;
    },
    windows: (arg) => {
      scripts.add("/pages/windows.js");
      return `<figure class="demo demo--wide">
<div class="monitor" data-demo="windows" style="--world: url(${escapeHtml(arg)})">
  <div class="win" tabindex="0" role="group" aria-label="First window. Drag it, or move it with the arrow keys." data-at="0.06,0.16,0.4,0.58"><div class="win-bar">ezrabrilliant.com</div></div>
  <div class="win" tabindex="0" role="group" aria-label="Second window. Drag it, or move it with the arrow keys." data-at="0.52,0.3,0.36,0.52"><div class="win-bar">ezrabrilliant.com</div></div>
  <p class="monitor-note">Your screen</p>
</div>
<figcaption>Drag the two windows. The dark area is a screen; the world is fixed to it and each window shows only its own piece. This one is a still picture. The real one is live.</figcaption>
</figure>`;
    },
    figure: (arg) => {
      const [src, alt, caption] = arg.split("|").map((s) => s.trim());
      if (!src || !alt) throw new Error(`::figure needs "path | what it shows | caption", got "${arg}"`);
      if (!existsSync(join(root, "public", src))) throw new Error(`::figure: public${src} does not exist`);
      return `<figure class="pic"><img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy">${caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : ""}</figure>`;
    },
  };
}

/* ---------- notes ---------- */

function readNotes(root: string): Note[] {
  const dir = join(root, "content/notes");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .map((f) => {
      const { meta, body } = parseDoc(readFileSync(join(dir, f), "utf8"));
      const scripts = new Set<string>();
      const html = renderMarkdown(body, embeds(root, scripts));
      return { slug: f.slice(0, -3), title: need(meta, "title", f), summary: need(meta, "summary", f), date: need(meta, "date", f), html, scripts: [...scripts] };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}

function notePage(n: Note, all: Note[]): Built {
  const others = all.filter((o) => o.slug !== n.slug);
  const main = `<article class="prose">
<header class="lead">
  <h1>${escapeHtml(n.title)}</h1>
  <p class="lede">${escapeHtml(n.summary)}</p>
  <p class="dated">Written <time datetime="${n.date}">${longDate(n.date)}</time></p>
</header>
${n.html}
</article>
${others.length ? `<nav class="more" aria-label="More notes"><h2>More notes</h2><ul>${others.map((o) => `<li><a href="/notes/${o.slug}/">${escapeHtml(o.title)}</a><span>${escapeHtml(o.summary)}</span></li>`).join("")}</ul></nav>` : ""}`;
  return { path: `notes/${n.slug}/index.html`, body: shell({ path: `/notes/${n.slug}/`, title: n.title, description: n.summary, main, scripts: n.scripts, section: "notes" }) };
}

function notesIndex(notes: Note[]): Built {
  const main = `<header class="lead">
  <h1>Build notes</h1>
  <p class="lede">How the odd parts of this site were made, what was measured, and what did not work.</p>
</header>
<ul class="list">
${notes.map((n) => `<li><a href="/notes/${n.slug}/"><h2>${escapeHtml(n.title)}</h2><p>${escapeHtml(n.summary)}</p><time datetime="${n.date}">${longDate(n.date)}</time></a></li>`).join("\n")}
</ul>`;
  return { path: "notes/index.html", body: shell({ path: "/notes/", title: "Build notes", description: "How the odd parts of ezrabrilliant.com were made, what was measured, and what did not work.", main, section: "notes" }) };
}

/* ---------- work ---------- */

interface Work {
  project: WorldProject;
  stop: number;
  image: string;
  role: string;
  html: string;
}

const LINK_WORDS: Record<string, string> = { demo: "Open", github: "Source on GitHub", discord: "Add it to Discord", roblox: "Play it on Roblox" };

/** A project link's words: what pressing it does. A demo link names the site it opens. */
export function linkWords(key: string, href: string): string {
  if (key !== "demo") return LINK_WORDS[key] ?? "Open";
  const host = new URL(href).hostname.replace(/^www\./, "");
  return host === "github.com" ? "Get it on GitHub" : `Open ${host}`;
}

function readWork(root: string): Work[] {
  const dir = join(root, "content/work");
  return worldProjects.map((project) => {
    const file = `${project.id}.md`;
    if (!existsSync(join(dir, file))) throw new Error(`content/work/${file} is missing: every island's project has a written page`);
    const { meta, body } = parseDoc(readFileSync(join(dir, file), "utf8"));
    const image = need(meta, "image", file);
    if (!existsSync(join(root, "public", image))) throw new Error(`${file}: public${image} does not exist`);
    return { project, stop: Number(need(meta, "stop", file)), image, role: need(meta, "role", file), html: renderMarkdown(body, embeds(root, new Set())) };
  });
}

function facts(p: WorldProject): string {
  const stats = (p.stats ?? []).map((s) => `<li class="fact fact--figure">${escapeHtml(s)}</li>`);
  const tags = p.tags.map((t) => `<li class="fact">${escapeHtml(t)}</li>`);
  return `<ul class="facts">${[...stats, ...tags].join("")}</ul>`;
}

function workPage(w: Work, all: Work[]): Built {
  const p = w.project;
  const links = Object.entries(p.links)
    .filter((e): e is [string, string] => typeof e[1] === "string" && e[1].startsWith("https://"))
    .map(([key, href]) => `<a class="btn" href="${escapeHtml(href)}" rel="noopener">${escapeHtml(linkWords(key, href))}</a>`);
  const at = all.indexOf(w);
  const next = all[(at + 1) % all.length];
  const main = `<article class="prose">
<header class="lead">
  <h1>${escapeHtml(p.title)}</h1>
  <p class="lede">${escapeHtml(p.line)}</p>
  <p class="dated">${escapeHtml(w.role)}, ${p.year}</p>
  ${facts(p)}
</header>
<figure class="pic pic--island"><img src="${escapeHtml(w.image)}" alt="${escapeHtml(p.title)}'s island in the voxel world" width="1280" height="720"><figcaption>Its island in the world. <a href="/?stop=${w.stop}">Go and stand on it</a>.</figcaption></figure>
${w.html}
<p class="actions">${[...links, `<a class="btn btn--gold" href="/world/?stop=${w.stop}">See its island</a>`].join("")}</p>
</article>
<nav class="more" aria-label="More work"><h2>Next</h2><ul><li><a href="/work/${next.project.id}/">${escapeHtml(next.project.title)}</a><span>${escapeHtml(next.project.line)}</span></li></ul></nav>`;
  return { path: `work/${p.id}/index.html`, body: shell({ path: `/work/${p.id}/`, title: p.title, description: p.line, image: w.image, main, section: "work" }) };
}

function workIndex(work: Work[]): Built {
  const main = `<header class="lead">
  <h1>Work</h1>
  <p class="lede">Seven things I built that people use. Each one also has an island you can walk to.</p>
</header>
<ul class="list list--work">
${work.map((w) => `<li><a href="/work/${w.project.id}/"><img src="${escapeHtml(w.image)}" alt="" width="1280" height="720" loading="lazy"><h2>${escapeHtml(w.project.title)}</h2><p>${escapeHtml(w.project.line)}</p>${(w.project.stats ?? []).length ? `<p class="list-figures">${(w.project.stats ?? []).map(escapeHtml).join(", ")}</p>` : ""}</a></li>`).join("\n")}
</ul>`;
  return { path: "work/index.html", body: shell({ path: "/work/", title: "Work", description: "The projects behind the islands of ezrabrilliant.com: what each one is, what I built, and how it did.", main, section: "work" }) };
}

/* ---------- everything ---------- */

/** The files copied as they are: the stylesheet, each demo's script, and the evaluation's own recipe-to-blocks module. */
const COPIED: ReadonlyArray<[from: string, to: string]> = [
  ["pages/site.css", "pages/site.css"],
  ["pages/client/terminal.js", "pages/terminal.js"],
  // the terminal demo plays on curl-card's own browser player
  ["packages/curl-card/player.js", "pages/curl-card/player.js"],
  ["packages/curl-card/screen.js", "pages/curl-card/screen.js"],
  ["pages/client/voxels.js", "pages/voxels.js"],
  ["pages/client/windows.js", "pages/windows.js"],
  ["docs/workshop-eval/voxel.mjs", "pages/voxel.js"],
];

export function sitemap(paths: readonly string[], today: string): string {
  const urls = paths.map((p) => `  <url><loc>${ORIGIN}${p}</loc><lastmod>${today}</lastmod></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/** Every file of the written side, from the project folder `root`. `today` (YYYY-MM-DD) dates the sitemap. */
export function buildSite(root: string, today = new Date().toISOString().slice(0, 10)): Built[] {
  const notes = readNotes(root);
  const work = readWork(root);
  const pages = [workIndex(work), ...work.map((w) => workPage(w, work)), notesIndex(notes), ...notes.map((n) => notePage(n, notes))];
  const paths = ["/", ...sidePages(root), "/world/", ...pages.map((p) => "/" + p.path.replace(/index\.html$/, ""))];
  return [
    ...pages,
    ...COPIED.map(([from, to]) => ({ path: to, body: readFileSync(join(root, from), "utf8") })),
    { path: "sitemap.xml", body: sitemap(paths, today) },
  ];
}
