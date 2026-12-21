// A Cloudflare Worker that answers a terminal with the card and everyone else with the site.
// In wrangler.jsonc, let the Worker see "/" before the static assets do:  "assets": { "run_worker_first": ["/"] }
import { HEADERS, isTerminal, stream } from "curl-card";
import { sunrise } from "./sunrise.js";

const frames = sunrise(); // built when the Worker starts, not for each request

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (request.method === "GET" && pathname === "/" && isTerminal(request.headers.get("user-agent"))) {
      return new Response(stream(frames), { headers: HEADERS });
    }
    return env.ASSETS.fetch(request);
  },
};
