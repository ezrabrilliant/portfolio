// The frame every written page shares: head, masthead, the sheet the text sits on, and the foot with its cloud sea.
// Plain HTML strings, built once at build time: a written page loads none of the 3D world's JavaScript.

import { escapeHtml } from "./markdown";

export const ORIGIN = "https://ezrabrilliant.com";

export interface PageInput {
  /** The page's address on the site, with both slashes: "/notes/curl-card/". */
  path: string;
  title: string;
  description: string;
  /** The picture a shared link shows, as a site path. The site's own when left out. */
  image?: string;
  /** The page's content, already HTML. */
  main: string;
  /** Client scripts the page's demos need, as site paths; each loads as a module. */
  scripts?: readonly string[];
  /** Which of the two sections the page belongs to, so the masthead can mark it. */
  section: "work" | "notes";
}

// Ezra as the terminal card draws him (worker/terminal.js, EZRA and POSE): 7 x 13 pixels, plus an arm that waves.
const EZRA = [".HHHH..", "HHHHHHH", "HHHHHHH", "FSSSSSF", "SSHSHSS", ".SSSSS.", "TTTTTTT", "STTTTTS", "STTTTTS", ".JJJJJ.", ".JJ.JJ.", ".JJ.JJ.", ".WW.WW."];
const TONE: Record<string, string> = { H: "#1c1c1c", F: "#444444", S: "#d7875f", T: "#303030", J: "#5f5f87", W: "#e4e4e4" };
const ARMS = [
  [[-1, 5], [-1, 4], [-1, 3]],
  [[-1, 5], [-2, 4], [-2, 3]],
  [[-1, 5], [-2, 4], [-3, 3]],
];

/** The small waving Ezra beside the site's name. Decoration: the link's words are next to it. */
export function ezraMark(): string {
  let body = "";
  EZRA.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      // his raised arm leaves the hand's two resting pixels empty, as on the card
      if (row[x] === "." || (x === 0 && (y === 7 || y === 8))) continue;
      body += `<rect x="${x}" y="${y}" width="1" height="1" fill="${TONE[row[x]]}"/>`;
    }
  });
  const arms = ARMS.map((arm, i) => `<g class="arm arm-${i}">${arm.map(([x, y]) => `<rect x="${x}" y="${y}" width="1" height="1" fill="${TONE.S}"/>`).join("")}</g>`).join("");
  return `<svg class="ezra-mark" viewBox="-3 0 10 13" width="30" height="39" aria-hidden="true" shape-rendering="crispEdges">${body}${arms}</svg>`;
}

/** The cloud sea under every page: stepped white blocks, the same on every build. */
export function cloudSea(): string {
  const COLS = 72;
  let blocks = "";
  for (let x = 0; x < COLS; x++) {
    // a small integer hash, so the skyline is uneven but never changes
    let h = Math.imul(x + 11, 374761393);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const top = ((h ^ (h >>> 16)) >>> 0) % 4;
    blocks += `<rect x="${x}" y="${top}" width="1.02" height="${8 - top}" fill="#fff"/>`;
    blocks += `<rect x="${x}" y="${top + 2}" width="1.02" height="${6 - top}" fill="#e8eef7"/>`;
  }
  return `<svg class="cloud-sea" viewBox="0 0 ${COLS} 8" preserveAspectRatio="none" aria-hidden="true" shape-rendering="crispEdges">${blocks}</svg>`;
}

const here = (on: boolean) => (on ? ' aria-current="page"' : "");

export function shell(p: PageInput): string {
  const url = ORIGIN + p.path;
  const image = ORIGIN + (p.image ?? "/og-image.png");
  const title = `${p.title} | Ezra Brilliant`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(p.description)}">
<meta name="author" content="Ezra Brilliant">
<meta name="theme-color" content="#9cc4ec">
<link rel="canonical" href="${url}">
<meta property="og:type" content="article">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${escapeHtml(p.title)}">
<meta property="og:description" content="${escapeHtml(p.description)}">
<meta property="og:image" content="${image}">
<meta property="og:site_name" content="Ezra Brilliant">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/fredoka-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/schibsted-grotesk-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/pages/site.css">
</head>
<body>
<a class="skip" href="#main">Skip to the text</a>
<header class="mast">
  <a class="mast-home" href="/">${ezraMark()}<span>Ezra Brilliant</span></a>
  <nav class="mast-nav" aria-label="Site">
    <a href="/work/"${here(p.section === "work")}>Work</a>
    <a href="/notes/"${here(p.section === "notes")}>Notes</a>
    <a class="btn btn--gold" href="/world/">Walk the world</a>
  </nav>
</header>
<main id="main" class="sheet">
${p.main}
</main>
<footer class="foot">
  <p class="foot-line">This is the written side of a portfolio you can walk around. <a href="/world/">Go to the islands</a>, or type <code>curl ezrabrilliant.com</code> in a terminal.</p>
  <p class="foot-links"><a href="https://github.com/ezrabrilliant">GitHub</a><a href="https://linkedin.com/in/ezrabrilliant">LinkedIn</a><a href="/resume.pdf">Résumé</a></p>
  ${cloudSea()}
</footer>
${(p.scripts ?? []).map((s) => `<script type="module" src="${s}"></script>`).join("\n")}
</body>
</html>
`;
}
