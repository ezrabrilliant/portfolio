// Run:  node examples/node.js   then, in another terminal:  curl localhost:8787
// A browser at the same address gets a web page; curl, Wget, HTTPie and xh get the card.
import { createServer } from "node:http";
import { HEADERS, isTerminal, play } from "../index.js";
import { sunrise } from "./sunrise.js";

const frames = sunrise(); // built once: the card is the same for every visitor
const PORT = Number(process.env.PORT ?? 8787);

createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/" && isTerminal(req.headers["user-agent"])) {
    res.writeHead(200, HEADERS);
    let gone = false;
    res.on("close", () => { gone = true; }); // Ctrl-C: stop writing to nobody
    for await (const text of play(frames)) {
      if (gone) return;
      res.write(text);
    }
    return res.end();
  }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8", vary: "user-agent" });
  res.end("<!doctype html><title>curl-card</title><p>This is the web page. Now try <code>curl localhost:" + PORT + "</code> in a terminal.</p>");
}).listen(PORT, () => console.log(`curl-card example on http://localhost:${PORT}  (try: curl localhost:${PORT})`));
