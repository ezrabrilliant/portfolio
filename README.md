# ezrabrilliant.com

Ezra Brilliant's portfolio: a playable voxel archipelago. Each island holds one project with its real program UI
(GTID, Petak Umpet, Orbit Store, Ezra Bot and more). Walk around in Play mode or let the Tour carry you from island to
island.

Live at [ezrabrilliant.com](https://ezrabrilliant.com).

## Stack

React + TypeScript, React Three Fiber / three.js, zustand, Vite, Vitest. The site runs as a Cloudflare Worker
(`wrangler.jsonc`): `dist/` as static assets, and `worker/index.js` answering `/api/gtid/*` (a cached proxy to
gtid.pro), the Workshop's `/api/build` (below) and the terminal card.

`curl ezrabrilliant.com` (also Wget, HTTPie and xh) prints a small animated voxel
island and the links instead of the page source: `worker/terminal.js`, streamed frame by frame by `worker/index.js`.
`ezrabrilliant.com/plain` is the same card with no escape codes, for any client; browsers still get the site at `/`.

The bare command (plain http, no `-L`) depends on two settings of the Cloudflare zone that are not in this repository
(set 17 Dec 2026): "Always Use HTTPS" is **off**, and a Redirect Rule named `http to https, except the curl card` sends
every plain-http request to https except curl, Wget, HTTPie and xh asking for `/` or `/plain` on the apex and `www`.
If "Always Use HTTPS" is switched back on, the bare command gets a 301 again and needs `-L`.

## Develop

```sh
npm install
npm run dev          # the site, on Vite
npm run start:dev    # the local /api server (server.js) the dev site proxies to
npm test             # Vitest
npm run lint
```

`.env.example` lists the EmailJS keys the contact form in Ezra Bot's chat needs (copy it to `.env.local`).

## Deploy

```sh
npm run deploy       # build, the ledger Worker, then the site: beta.ezrabrilliant.com, ezrabrilliant.com and www
```

The Workshop's ledger Worker (below) goes first every time: the site's Worker binds to it, so the site cannot be uploaded
before it exists, and a change to the ledger's rules must not reach the site without reaching the ledger that enforces
them.

## Workshop

The last island of the tour: a visitor types a few words, Google's Gemini designs the object as a list of simple parts,
and the site builds it from blocks. The browser calls `/api/build` (`GET` for the builds left, `POST /api/build` and
`POST /api/build/improve`); the key never leaves the server. Every call first asks the ledger, a Durable Object that
caps what the site may spend. It runs as its own Worker, `portfolio-ledger` (`worker/ledger/`), because Cloudflare
gives no per-version preview URLs to a Worker that implements a Durable Object, and the site's Worker keeps them on.

It is off until it has a key and a ledger: until then typed requests answer "resting" and the shelf of ready-made objects
still works. To turn it on:

```sh
npx wrangler secret put GEMINI_API_KEY # once, by hand: the site's own Gemini key
npm run deploy                         # the ledger Worker and its Durable Object, then the site
```

`npm run deploy:ledger` deploys the ledger alone (to change its limits, below).

The limits are variables of the ledger Worker (in `worker/ledger/wrangler.jsonc`, not the site's `wrangler.jsonc`),
because the ledger is what enforces them. Unset, they are the defaults:

| Variable | Default | Meaning |
|---|---|---|
| `BUILD_PER_VISITOR_DAY` | 6 | builds per visitor per day (Improve it counts as one) |
| `BUILD_PER_DAY` | 25 | builds per day for everyone together |
| `BUILD_MONTH_USD` | 0.80 | dollars per month for everyone together, at Gemini's paid price |

A build the AI declines or that fails is given back, but its cost still counts toward the month, and every call counts
as an attempt: each visitor, and the day, stop at three times their builds in attempts.

In development `npm run start:dev` reads `GEMINI_API_KEY` from `.env.local` and keeps the ledger in memory (it starts
afresh with the server, with the default limits).

## Layout

- `src/world/engine` – voxel grid, physics, camera math, audio, particles
- `src/world/scene` – the 3D world: islands, Ezra, critters, cameras, tour
- `src/world/ui` – HUD, phone controls, map, Ezra Bot chat
- `src/config/portfolio.ts` – projects, milestones and copy
- `worker/`, `server/` – the `/api` proxy for the Worker and for local dev
