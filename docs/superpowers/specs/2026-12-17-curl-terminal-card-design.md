# `curl ezrabrilliant.com`: a terminal card (idea #14)

Date: 17 Dec 2026. Branch `feat/curl`, from `main`, separate from the Workshop so it can go live on its own.

## Intent

A developer who types `curl ezrabrilliant.com` in a terminal gets, instead of page source, a small floating voxel
island that builds itself in coloured block characters, Ezra dropping in and waving, one line of introduction and a
list of links. Ezra asked (17 Dec) to deploy it so he can test it for real, including the plain version.

## Goals, non-goals, anti-goals

- Goal: the animated card for terminal clients at `/`; a plain version with no escape codes at `/plain`.
- Goal: browsers get exactly the site they get today, at the same speed.
- Non-goal: PowerShell's `curl` alias (`Invoke-WebRequest`), which cannot show a stream. `curl.exe` works.
- Non-goal: 24-bit colour, terminal size detection, a `--no-animation` switch.
- Anti-goal: anything that changes or slows the page for a browser, or leaves a visitor's terminal in a bad state.

## Decided by Ezra

- Build it for real and deploy it so `curl ezrabrilliant.com` and the plain version can be tested (17 Dec 2026).

## Claude's calls (Ezra may overturn each)

1. The picture, timing, text and links are the preview's (`docs/previews/15-14/index.html`, module `CURL`), unchanged.
2. The cursor is **not** hidden during the animation. The preview hid it (`ESC[?25l`); a visitor who presses Ctrl-C
   mid-stream would be left with an invisible cursor.
3. `/plain` answers every client with the plain card, browsers included. It is a text business card; nothing links to it.
4. Terminal clients are recognised by the start of `User-Agent`: `curl/`, `Wget/`, `HTTPie/`, `xh/` (case-insensitive).
5. Only `GET` gets the card. `curl -I` (HEAD) and everything else get what they get today.
6. The email address is not in the link list (as in the preview).
7. The bare command over http keeps getting Cloudflare's 301 until Ezra changes a zone setting (below). Until then the
   command is `curl -L ezrabrilliant.com`.

## Constraints

- The site is a Cloudflare Worker (`portfolio-beta`) with static assets; `worker/index.js` runs only for the paths in
  `assets.run_worker_first` (today `/api/*`). For the card, `/` and `/plain` must reach the Worker first. Every page
  load of `/` then counts as one Worker request (Workers Free: 100,000 a day).
- Workers Free allows 10 ms of CPU per request. Waiting between frames is not CPU time; building the frames must be cheap.
- `http://ezrabrilliant.com` is answered by Cloudflare's "Always Use HTTPS" with a 301 before the Worker runs
  (measured 17 Dec 2026). `https://` reaches the Worker.

## Approaches

- **A. In the Worker, streamed (chosen).** `/` goes through the Worker; a terminal client gets a streamed text response
  with a short wait before each frame, others get the asset. The generator already exists and uses no DOM.
- **B. A static text file.** No animation, and `/` cannot serve two things without the Worker anyway.
- **C. A separate subdomain (`sh.ezrabrilliant.com`).** Keeps `/` untouched but the command is no longer the domain,
  which is the whole point.

## Design

- `worker/terminal.js` (no imports):
  - `isTerminal(userAgent: string | null): boolean`
  - `cardFrames(): { wait: number, data: string }[]`: the preview's `stream()` at 256 colours, without the two cursor
    codes. About 87 frames, 37 KB, 6.7 s of waits in total. Built once and kept (module scope).
  - `plainCard(): string`: the preview's `plain()`.
- `worker/index.js`, `createHandler(proxy, { sleep } = {})`, before the asset fallback:
  - `GET /plain` → 200, the plain card.
  - `GET /` with a terminal `User-Agent` → 200, a `ReadableStream` that for each frame awaits `sleep(wait)` then sends
    the frame as UTF-8. A client that disconnects stops the stream.
  - Both: `content-type: text/plain; charset=utf-8`, `cache-control: no-store`, `vary: user-agent`,
    `x-content-type-options: nosniff`.
  - Everything else is unchanged.
- `wrangler.jsonc`: `run_worker_first: ["/api/*", "/", "/plain"]`.
- `README.md`: two lines on the card and on `/plain`.

## Tests and proof

- Unit: `isTerminal` cases; frames have no cursor-hide code, widest visible line ≤ 62 columns, the output equals the
  preview generator's apart from the two cursor codes; the plain card has zero escape bytes and no line over 80 columns.
- Handler: curl at `/` → the stream, read to the end with an instant `sleep`, equals the frames joined; a browser at
  `/` → `env.ASSETS.fetch`; `/plain` → the plain card for any client; `HEAD /` with curl → the asset; the GTID routes
  as before.
- Real: `npm run build`, `npx wrangler dev`, then real `curl.exe` against it: bytes, seconds, first and last lines;
  a browser `User-Agent` gets the page; an asset under `/assets/` still loads.

## After the build (17 Dec 2026)

- Deployed by Claude at Ezra's instruction; a display fault in short windows was found by Ezra and fixed the same day
  (the card no longer scrolls while it draws: `worker/terminal.js`).
- Ezra made the zone change below, so the bare `curl ezrabrilliant.com` works without `-L`. Measured after it: the bare
  command and `/plain` return the cards over http; a browser over http, any other path, and `beta.` still get a 301
  to https.
- The rule's expression: `(not ssl and not (http.host in {"ezrabrilliant.com" "www.ezrabrilliant.com"} and
  http.request.uri.path in {"/" "/plain"} and (starts_with(http.user_agent, "curl/") or
  starts_with(http.user_agent, "Wget/") or starts_with(http.user_agent, "HTTPie/") or
  starts_with(http.user_agent, "xh/"))))`, redirecting to `concat("https://", http.host, http.request.uri.path)`,
  301, query string kept.

## Not part of the build (needs Ezra)

1. Deploying: `npm run deploy` (needs `wrangler login` on this machine).
2. Optional, for the bare `curl ezrabrilliant.com` without `-L`: in the Cloudflare dashboard, replace "Always Use
   HTTPS" with a redirect rule that skips terminal clients. Not needed for `curl -L ezrabrilliant.com` or
   `curl https://ezrabrilliant.com`.
