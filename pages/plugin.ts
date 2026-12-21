// Vite plugin for the written pages (pages/site.ts). On build it adds their files to dist/, where Cloudflare serves
// /work/gtid/ from work/gtid/index.html before the single-page fallback is tried. In development it answers the same
// addresses itself, rebuilding on every request so an edit to content/ shows on reload.

import type { Plugin } from "vite";
import { buildSite } from "./site";

const TYPES: Record<string, string> = { html: "text/html", css: "text/css", js: "text/javascript", xml: "application/xml" };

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
