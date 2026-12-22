// The home page. The flat one-page portfolio in prototypes/flat is served at /, and the 3D world lives at /world/.
// The same folder is also kept as a private artifact, so its index.html carries the artifact's own title and icon:
// homeHtml swaps in the head a public page needs. It runs at build time and in development (pages/plugin.ts).
// A folder beside the page with its own index.html (timeline/) is a side page: it is served at /timeline/.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Where the flat page and its own files live, from the project folder. */
export const HOME_DIR = "prototypes/flat";

const ORIGIN = "https://ezrabrilliant.com";
const TITLE = "Ezra Brilliant | Portfolio";

/** What a browser can be sent. The folder also holds the sources of its bundled game (glyph-blade-embed/), which stay home. */
const SERVED = /\.(html|js|png|jpe?g|webp|svg|mp4|woff2?)$/;

/** Addresses that belong to the rest of the site; a file of the home page may not sit under them. */
const TAKEN = /^(assets|world|work|notes|pages|api)\/|^sitemap\.xml$/;

export interface HomeFile {
  /** The address it is served at, without the leading slash. */
  path: string;
  body: string | Uint8Array;
}

function swapOnce(html: string, what: RegExp, to: string, name: string): string {
  if (!what.test(html)) throw new Error(`home page: its index.html has no ${name}`);
  return html.replace(what, () => to);
}

/** The head tags a public page needs, in place of the artifact's title line. */
function headTags(title: string, address: string, description: string): string {
  return [
    `<title>${title}</title>`,
    `<link rel="canonical" href="${ORIGIN}${address}">`,
    `<link rel="icon" type="image/svg+xml" href="/favicon.svg">`,
    `<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">`,
    `<link rel="apple-touch-icon" href="/apple-touch-icon.png">`,
    `<link rel="manifest" href="/site.webmanifest">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:url" content="${ORIGIN}${address}">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
    `<meta property="og:image" content="${ORIGIN}/og-image.png">`,
    `<meta property="og:site_name" content="Ezra Brilliant Portfolio">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${title}">`,
    `<meta name="twitter:description" content="${description}">`,
    `<meta name="twitter:image" content="${ORIGIN}/og-image.png">`,
  ].join("\n");
}

/** The flat page as the site serves it: the site's title, icons and share tags in place of the artifact's. */
export function homeHtml(source: string): string {
  const description = /<meta name="description" content="([^"]*)">/.exec(source)?.[1];
  if (!description) throw new Error("home page: its index.html has no description");
  let html = swapOnce(source, /<title>[^<]*<\/title>/, headTags(TITLE, "/", description), "title");
  html = swapOnce(html, /<meta name="claude:search"[^>]*>\r?\n?/, "", "artifact search line");
  html = swapOnce(html, /<link rel="icon" href="data:[^"]*">\r?\n?/, "", "inline icon");
  // a link to a side page names its file, so it also works where the folder is opened as plain files
  return html.replace(/href="([a-z][a-z0-9-]*)\/index\.html"/g, 'href="/$1/"');
}

/**
 * A side page as the site serves it at `address` (/timeline/): it keeps its own title and description, gets the
 * site's icons and share tags, and its links to the home page's file become links to /.
 */
export function sidePageHtml(source: string, address: string): string {
  const title = /<title>([^<]*)<\/title>/.exec(source)?.[1];
  const description = /<meta name="description" content="([^"]*)">/.exec(source)?.[1];
  if (!title || !description) throw new Error(`home page: the page at ${address} has no title or no description`);
  let html = swapOnce(source, /<title>[^<]*<\/title>/, headTags(title, address, description), "title");
  html = swapOnce(html, /<link rel="icon" href="data:[^"]*">\r?\n?/, "", "inline icon");
  return html.replace(/href="\.\.\/index\.html(#[^"]*)?"/g, (_all, hash: string = "") => `href="/${hash}"`).replace(/href="index\.html"/g, `href="${address}"`);
}

/** The addresses of the side pages, from the project folder `root`: ["/timeline/"]. */
export function sidePages(root: string): string[] {
  const dir = join(root, HOME_DIR);
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith(".") && existsSync(join(dir, e.name, "index.html")))
    .map((e) => `/${e.name}/`)
    .sort();
}

/**
 * Every file of the home page, from the project folder `root`: its page, and each file beside it that public/ does not
 * already serve under the same name. A file that public/ serves with other contents is an error, not a silent winner.
 */
export function homeFiles(root: string): HomeFile[] {
  const dir = join(root, HOME_DIR);
  const out: HomeFile[] = [];
  const walk = (rel: string) => {
    for (const entry of readdirSync(join(dir, rel), { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue; // tool folders, not part of the page
      const path = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(path);
      else if (!SERVED.test(path)) continue;
      else if (path === "index.html") out.push({ path, body: homeHtml(readFileSync(join(dir, path), "utf8")) });
      else {
        if (TAKEN.test(path)) throw new Error(`home page: ${path} sits at an address the rest of the site uses`);
        if (/^[^/]+\/index\.html$/.test(path)) {
          out.push({ path, body: sidePageHtml(readFileSync(join(dir, path), "utf8"), `/${path.replace(/index\.html$/, "")}`) });
          continue;
        }
        const body = readFileSync(join(dir, path));
        const shared = join(root, "public", path);
        if (!existsSync(shared)) out.push({ path, body });
        else if (!readFileSync(shared).equals(body)) throw new Error(`home page: ${path} differs from public/${path}`);
      }
    }
  };
  walk("");
  return out;
}
