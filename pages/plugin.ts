// Vite plugins for the home page (pages/home.ts) and the written pages (pages/site.ts). On build each adds its files to
// dist/, where Cloudflare serves /work/gtid/ from work/gtid/index.html before the single-page fallback is tried. In
// development each answers the same addresses itself, reading its sources on every request so an edit shows on reload.

import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";
import { HOME_DIR, homeFiles, homeHtml, sidePageHtml, sidePages } from "./home";
import { buildSite } from "./site";

const TYPES: Record<string, string> = { html: "text/html", css: "text/css", js: "text/javascript", xml: "application/xml" };
const HOME_TYPES: Record<string, string> = { js: "text/javascript", png: "image/png", jpg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml", mp4: "video/mp4", woff: "font/woff", woff2: "font/woff2" };

/**
 * The home page (pages/home.ts). On build it adds the flat page and its files to dist/, with the page as index.html.
 * In development it answers / with the page and serves the page's own files from their folder, read on every request.
 */
export function homePage(): Plugin {
  let root = process.cwd();
  return {
    name: "home-page",
    configResolved(config) {
      root = config.root;
    },
    generateBundle() {
      for (const file of homeFiles(root)) this.emitFile({ type: "asset", fileName: file.path, source: file.body });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        try {
          const path = decodeURIComponent((req.url ?? "").split("?")[0]);
          if (path === "/" || path === "/index.html") {
            res.setHeader("content-type", "text/html; charset=utf-8");
            return res.end(homeHtml(readFileSync(join(root, HOME_DIR, "index.html"), "utf8")));
          }
          // a side page (/timeline/), read on every request like the home page
          const side = sidePages(root).find((address) => path === address || path === address + "index.html");
          if (side) {
            res.setHeader("content-type", "text/html; charset=utf-8");
            return res.end(sidePageHtml(readFileSync(join(root, HOME_DIR, side, "index.html"), "utf8"), side));
          }
          const rel = path.slice(1);
          if (!rel || rel.split("/").some((part) => part.startsWith(".") || part === "")) return next();
          const file = join(root, HOME_DIR, rel);
          // public/ keeps its own files (the two shared fonts are the same bytes in both places)
          const type = HOME_TYPES[rel.split(".").pop() ?? ""];
          if (!type || existsSync(join(root, "public", rel)) || !existsSync(file) || !statSync(file).isFile()) return next();
          res.setHeader("content-type", type);
          res.end(readFileSync(file));
        } catch (err) {
          next(err);
        }
      });
    },
  };
}

export function writtenPages(): Plugin {
  let root = process.cwd();
  return {
    name: "written-pages",
    configResolved(config) {
      root = config.root;
    },
    generateBundle() {
      for (const file of buildSite(root)) this.emitFile({ type: "asset", fileName: file.path, source: file.body });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? "").split("?")[0];
        if (!/^\/(work|notes|pages)(\/|$)|^\/sitemap\.xml$/.test(path)) return next();
        try {
          const wanted = path.slice(1) + (path.endsWith("/") ? "index.html" : "");
          const files = buildSite(root);
          const file = files.find((f) => f.path === wanted) ?? files.find((f) => f.path === wanted + "/index.html");
          if (!file) return next();
          if (file.path !== wanted) {
            // /work/gtid without its slash: send the browser to the address the page's own links use
            res.statusCode = 307;
            res.setHeader("location", path + "/");
            return res.end();
          }
          res.setHeader("content-type", `${TYPES[file.path.split(".").pop() ?? ""] ?? "text/plain"}; charset=utf-8`);
          res.end(file.body);
        } catch (err) {
          next(err);
        }
      });
    },
  };
}
