# curl-card

Answer `curl yoursite.com` with a small animated pixel picture instead of page source.

```sh
curl ezrabrilliant.com
```

That command draws a voxel island that builds itself, block by block, in the terminal of whoever typed it. This is
the library behind it. You bring a picture; it turns the pixels into characters, works out what changed between one
frame and the next, and streams the frames so the visitor's own terminal plays the animation. A browser at the same
address still gets your site.

- No dependencies. One file, about 200 lines.
- Runs in a Cloudflare Worker, Node 18+, Deno and Bun.
- 256 colours, which nearly every terminal has had for decades.
- Leaves the terminal as it found it, also when the visitor presses Ctrl-C halfway.

There is a longer write-up, with the card replayed in the page, at
[ezrabrilliant.com/notes/curl-card](https://ezrabrilliant.com/notes/curl-card/).

## Install

```sh
npm install curl-card
```

Until the first release is on npm, copy `index.js` into your project: it imports nothing.

## A card in thirty lines

```js
import { bold, fg, film, HEADERS, isTerminal, stream } from "curl-card";

// 1. Name your colours. Each is an xterm 256-colour index.
const palette = { s: 117, o: 215, g: 71 };

// 2. Draw pictures. A row is a string when every colour name is one character; "." is nothing.
const W = 16, H = 8;
const scene = (sunY) =>
  Array.from({ length: H }, (_, y) =>
    Array.from({ length: W }, (_, x) => (y >= 6 ? "g" : (x - 8) ** 2 + (y - sunY) ** 2 <= 5 ? "o" : "s")).join(""));

// 3. String them into a film, then print your lines under it.
const card = film({ width: W, height: H, palette });
for (let sunY = 7; sunY >= 2; sunY--) card.draw(scene(sunY), { wait: 120 });
card.print(["", "  " + bold("Your name"), "  " + fg(245, "web  ") + "https://example.com", ""], { first: 400, wait: 80 });
const frames = card.frames(); // build once, when the server starts

// 4. Send it to terminals; everyone else gets the site.
export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (request.method === "GET" && pathname === "/" && isTerminal(request.headers.get("user-agent"))) {
      return new Response(stream(frames), { headers: HEADERS });
    }
    return env.ASSETS.fetch(request);
  },
};
```

On Cloudflare, the Worker must see `/` before the static assets do. In `wrangler.jsonc`:

```jsonc
"assets": { "directory": "./dist", "binding": "ASSETS", "run_worker_first": ["/"] }
```

### Node

```js
import { createServer } from "node:http";
import { HEADERS, isTerminal, play } from "curl-card";

createServer(async (req, res) => {
  if (req.url === "/" && isTerminal(req.headers["user-agent"])) {
    res.writeHead(200, HEADERS);
    for await (const text of play(frames)) res.write(text);
    return res.end();
  }
  // ... your site
}).listen(8787);
```

`examples/node.js` is this, complete: run `node examples/node.js`, then `curl localhost:8787` in another terminal.

## How it works

A terminal draws characters, not pixels. But a character cell is about twice as tall as it is wide, and `▀` fills
only the top half of its cell. Printed with one colour as the text colour and another as the background, one
character is two square pixels, one above the other. So a picture `height` pixels tall takes `height / 2` rows of
text, and `height` must be even.

Each frame redraws only the rows that changed since the one before, and a colour code is written only where the colour
changes along a row. The island on ezrabrilliant.com is 60 × 42 pixels, 86 frames and 37 KB in all.

The frames are sent with a wait before each. curl prints whatever arrives as it arrives, so no program runs on the
visitor's side.

## API

### `film({ width, height, palette, indent = 2 })`

Returns a film with:

- **`draw(picture, { wait = 0, label })`** shows a picture `wait` milliseconds after the one before. `picture` is
  `height` rows of `width` cells; a cell is a palette name, or `null`, `" "` or `"."` for nothing. `label` writes a
  word over the picture: `{ row, x, text, colour }`, with the row and column in text cells and the colour a palette
  name. A picture that changes nothing sends nothing, and its wait is added to the next frame.
- **`print(lines, { first, wait = 0 })`** writes lines under the picture, the first after `first` milliseconds and
  the rest `wait` apart. Call it once, after the last `draw`.
- **`frames()`** gives `[{ wait, data }]`: wait that many milliseconds, then write that text.
- **`rows`**, the rows of text the picture takes.

### `stream(frames, { sleep })`

A web `ReadableStream` for `new Response(...)`. It makes a frame only when the client has taken the last one, and
stops when the client has gone. `sleep` replaces the clock, for tests.

### `play(frames, { sleep })`

The same as an async generator of strings, for servers without web streams.

### `isTerminal(userAgent)`

True for curl, Wget, HTTPie and xh, recognised by the start of the User-Agent, so a browser that merely mentions one
is not caught.

### `HEADERS`

`text/plain`, `cache-control: no-store` and `vary: user-agent`. The same address now has two answers, and a shared
cache that kept the card could hand it to a browser.

### `bold(text)`, `fg(index, text)`

For the lines under the picture: bold, and one of the 256 colours.

## Show it in a web page

`curl-card/player` replays the same frames on a `<canvas>`, for visitors without a terminal:

```js
import { mount } from "curl-card/player";

const card = mount(document.querySelector("canvas"), frames);
card.play();
```

It returns `{ play, showAll, resize }`. Use `showAll()` for a visitor who asks for reduced motion. It draws on a
canvas, not with text, because block characters set in a web font leave gaps between the rows.

## Things a terminal taught me

These are all handled for you; they are here because each one was a real fault first.

- **A window shorter than the picture.** Going back to the top with "cursor up" and coming down with newlines works
  only while the whole picture fits. In a shorter window the climb stops at the top edge, the newlines scroll, and
  every frame lands under the last. The film remembers the picture's corner once and reaches each row from there with
  "cursor down", which never scrolls. A short window shows the top of the picture, standing still.
- **Ctrl-C.** The cursor is never hidden. If it were, a visitor who stops the animation halfway would never receive
  the code that shows it again.
- **curl on Linux and macOS writes a line at a time.** A frame with no newline in it waits for the next one. Every
  frame carries one, on the only row where it cannot scroll anything.
- **`curl example.com` asks over plain http.** If your host redirects http to https before your code runs, the bare
  command gets a redirect, and curl does not follow redirects unless told to (`-L`). On Cloudflare: turn "Always Use
  HTTPS" off and add one redirect rule that redirects everything except these clients asking for `/`.
- **Windows PowerShell's `curl`** is a different program with the same name and gets your ordinary page.
  `curl.exe` gets the card.

## Not included

- 24-bit colour. 256 colours look the same in an old terminal as in a new one.
- Measuring the terminal. A window narrower than the picture wraps it.
- A plain-text version. Serve your own at another path (`/plain`) for pipes and logs.

## Licence

MIT
