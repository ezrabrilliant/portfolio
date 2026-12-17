# The Workshop: say anything, it appears (feature 23)

Date: 2026-12-16. Branch `feat/workshop`. Prototype: `docs/previews/23/index.html`. Test record: `docs/brief-fitur-baru.md` §9.

Status: written while Ezra was away. He decided the AI approach (below, "Decided by Ezra"). Everything under "Claude's
calls" is a proposal he has not seen yet and may overturn.

## Intent

A visitor types a few words ("a red dragon", "a bakso cart") and watches the world build that thing out of its own
blocks, in front of them. It is the flagship of the theme "a site that does not behave like a site": the visitor's words
become an object in Ezra's world. It should make someone say "I have not seen a portfolio do that" and show it to a friend.

## Goals, non-goals, anti-goals

- **Goals.** One new island with an empty plinth. Type, wait about 8 seconds, watch blocks fly in and assemble. Results
  look like they belong to this world. Runs within about $10 a year with a cap that cannot be exceeded.
- **Non-goals (this version).** A public gallery. Accounts. Placing objects elsewhere in the world. Editing an object by
  hand. Sharing links to an object.
- **Anti-goals.** A bill that can grow without limit. A text box that shows a stranger's words to other visitors. A
  long silent wait. A world that breaks when the AI is down, slow or switched off.

## Decided by Ezra (16 Dec 2026)

- The AI builds live, on request: `gemini-3.5-flash-lite`, thinking on (`thinkingLevel: "medium"`), answer locked by a
  schema, in the "recipe" format: a list of simple solid parts (box, ball, rod, cone) in a 16 × 16 × 16 grid. Our code
  turns parts into blocks, so the style comes from the engine and not from the AI.
- The first result appears after one call (measured: 8.1 s average, 16.0 s worst, $0.0073 average, over 30 requests).
- An **Improve it** button: the AI is shown a picture of its own result and repairs it. Only when pressed (measured: one
  more call, about 9 s and $0.0073 more).
- Budget about $10 a year, starting on Gemini's free tier, with a hard cap. The site has its own key, never the bot's.

## Claude's calls (Ezra may overturn each)

1. **Creations are private.** A visitor's objects are kept on their own device only (the last 8). No public gallery,
   so nothing a stranger types is ever shown to anyone else and no storage or moderation queue is needed.
2. **Words the AI builds badly** (bicycle, becak, wayang in the tests): no hand-made library. The visitor gets the AI's
   attempt and the Improve it button. The six ready-made objects (call 3) are the only hand-checked ones.
3. **A shelf of six ready-made objects**, shipped with the site, used as the suggestion chips and as what the workshop
   offers when the AI is unavailable. They cost nothing and build instantly. Each is labelled "from the shelf"; an AI
   result is labelled "built just now".
4. **Where it is:** a new island, the Workshop, as the last stop of the tour, one bridge past the last Web & Apps island.
5. **Limits** (all changeable without a code change, see §4): 6 builds per visitor per day (Improve it counts as one),
   25 builds a day for everyone together, $0.80 a month for everyone together (about 110 builds a month). Spend is
   counted at the paid price even while the free tier makes the real bill zero, so the cap is already right on the day
   billing is switched on. While on the free tier Ezra may raise the monthly figure.
6. **Ezra's reaction:** in Play, Ezra (the player) waves when a build finishes. In Tour he sits on the first island, far
   away, so there is no reaction there. No speech bubble in this version.
7. **Save picture** is included, as the last and smallest task; drop it first if the build runs long.
8. **A built object stays on the plinth** after the panel closes, so the visitor can walk around it in Play. After a
   reload the plinth shows the visitor's newest saved object (standing, no animation), or stays empty.
9. **No gold block on the Workshop** (the count stays 9, so nobody who finished loses their crown). It does get a map
   board, like every island.
10. **The ledger runs as its own small Worker** (`portfolio-ledger`), so the site's Worker does not itself implement a
    Durable Object: Cloudflare stops generating per-version preview URLs for a Worker that does, and `wrangler.jsonc`
    keeps those on deliberately. Whether a Worker that only *binds* to one keeps them is not documented; check after the
    first deploy.

## Constraints

- **The key never reaches the browser.** It lives only as the Worker secret `GEMINI_API_KEY` (and in `.env.local` for
  local development). No `VITE_` name, nothing in the repo.
- **On the free tier Google may use the text to improve its products**, so the panel says, in one line, that the words
  are sent to Google's Gemini and asks the visitor not to type anything private.
- **The feature is off by default.** Without the secret or the ledger the API answers "resting" and the shelf still works.
- Site text is English. No Tailwind in the world UI (plain CSS in `src/world/world.css`). TypeScript is strict with
  `verbatimModuleSyntax` and `erasableSyntaxOnly`. A `.tsx` file exports only components; logic lives in tested `.ts`.
- Nothing may change for visitors who never open the panel, beyond one more island on the tour and map.

## Approaches considered

- **A. AI fills the block grid directly.** Rejected: 4,096 cells per answer, slow, expensive, and the style drifts.
- **B. Hand-made library plus a cheap AI to match and recolour.** The conclusion after test round 2, when only about
  half the objects were recognisable. Dropped after round 3 (thinking on: about 20–22 of 30 recognisable).
- **C. Live recipe builds, with a second look on request.** Chosen by Ezra. Round 4 showed the second look helps some
  objects (+2–3 of 30) at double the time and cost, so it is a button, not a mandatory step.

## Design

### 1. The island
- Id `workshop`, name "Workshop", kind `hub`, district `web`, radius 7, depth 5 (7 so the plinth and chalkboard fit
  inside the 78%-of-radius rule the island tests enforce): the last link of the web chain, so it
  is reached by a plank bridge from the last mini and is the final tour stop. It follows the Plaza as the model for an
  island with no project (`islands/Plaza.tsx`, `layouts.ts`, `colliders.ts`, `framing.ts`, `index.ts`, `project.ts`).
- Props, in island-local coordinates with the front facing +z: a stone **plinth** 6 × 1 × 6 blocks in the middle; a
  **chalkboard** on two posts behind it to the left, which shows the current words; a small **lectern** in front of the
  plinth; a workbench with a few loose blocks; a lantern; a map board. One `PropBlocks` batch, as on every island.
- The lectern is an `Interactable` labelled "Build something". Activating it (click in Tour, E or tap in Play) opens
  the panel while the Workshop is the active island; from another tour stop a click on it does nothing. It stands in
  front of the plinth so that in Play the follow camera, behind Ezra, looks at the model. No closeup camera (a closeup
  hides Ezra, and he waves).
- Colliders: the plinth and a fixed box above it (6 × 6 × 6 blocks) so Ezra cannot walk through a model. Static, in
  `PROP_BOXES`; nothing is added to the world at runtime.

### 2. The model on the plinth
- One object block is 0.33 world blocks, so a full 16-block object is about 5.3 blocks across and 2.6 times Ezra's
  height (the prototype's scale).
- **Recipe → cells:** a port of the tested voxeliser (parts in order, later parts overwrite, "air" carves, a cell is
  filled when its centre is inside the part). The repair step stays: a model that floats or sinks is slid onto the
  floor, and one that sticks out sideways is slid back in when it fits. Cells outside the grid are dropped.
- **Hard limits on a recipe**, applied on the server and again on the client: at most 40 parts, every number finite and
  clamped to −8…24, only the 24 colour names plus "air". An answer with no usable part is a failure.
- **Colours:** the 24 names map to muted hex values (the table used in the tests, which reuses the world's own block
  colours where the names match). Each block gets the same ±4% jitter as terrain.
- **Rendering:** one dynamic `InstancedMesh` with the terrain's rounded-box geometry. Only cells with an exposed face
  are drawn.
- **Assembly:** a pure simulation stepped in `useFrame`, modelled on `voxelTitleSim.ts` and the prototype
  (`docs/previews/23/index.html` `build` / `stepBuild`): blocks arrive bottom layer first along a curved path from above,
  squash slightly on landing, one pop sound per layer with rising pitch, about 4 seconds in total whatever the size.
  With reduced motion, layers fade in with no flight.
- **Replacing a model:** the old one lifts and fades for about 0.6 s, then the new one assembles.

### 3. The panel and its states
A DOM panel, a bottom sheet on phones. Unlike the bot chat it is **not a modal**: no backdrop, the world stays visible
and it must not cover the plinth (on desktop it sits at the left or bottom edge). While it is open, world clicks and
the interaction prompt are off (its own `workshopOpen` guard; today's `botOpen` checks do not cover clicks). Tour
navigation stays on: leaving the Workshop by any means (scroll, the arrows, a swipe, the map, walking away) closes the
panel, and a request in flight keeps running (changed 17 Dec 2026: a frozen tour under a small corner panel would
confuse, and a panel left open over another island made that island dead to clicks). A scroll or swipe that starts on
the panel does not move the tour. Keys are swallowed only while focus is inside the panel; Esc always closes it. With the panel open and the
input not focused, a Play visitor can walk around the model.

On opening, the panel asks the server how things stand (`GET /api/build`), so "builds left" and "resting" are known
before anything is typed.

```
┌ Workshop ─────────────────────────── × ┐
│ Type a thing. The world builds it.     │
│ [ a red dragon                ] [Build]│
│ From the shelf: (duck)(rocket)(…)      │
│ Your words go to Google's Gemini to    │
│ design the object. Nothing private.    │
│ 5 builds left today                    │
└────────────────────────────────────────┘
```

| State | What the visitor sees |
|---|---|
| idle | Input, Build, shelf chips, their own earlier objects (if any), builds left. |
| asking | Chalkboard shows the words. A line "Thinking about a red dragon…" with a quiet progress bar that fills over 10 s and then waits. Input locked. A few ghost blocks circle the plinth (still, with reduced motion). |
| assembling | Blocks fly in. Panel shows the object's name. |
| done | Label "built just now" or "from the shelf". Buttons: **Improve it** (AI results only, once per object, not when no builds are left today), **Build another**, **Save picture**. |
| improving | Same as asking, with the current model left standing. Then assembling → done, with Improve it gone. If the server says to wait first (the seconds between builds), done with Improve it still on offer. |
| declined | "I'd rather not build that one. Try something else." Costs the visitor nothing. |
| failed | "That one fell apart. Try again?" Costs the visitor nothing. |
| resting | "The workshop is resting." plus when it reopens (tomorrow, or next month), and the shelf. |

- Input: 3 to 60 characters after trimming; letters, digits, spaces and basic punctuation.
- The shelf and the visitor's own earlier objects rebuild from the stored recipe with no request.
- The visitor's objects are stored under one localStorage key (`voxel.workshop.v1`), newest first, at most 8, wrapped
  in try/catch like `gold/progress.ts`. An improved object takes the place of the one it improves (changed 17 Dec 2026:
  two entries under the same words used two of the eight places).

### 4. The API
Three routes, answered by the Worker in production and by `server.js` in development, from one shared core
(`server/buildProxy.js`, dependency-injected like `gtidProxy.js`).

- `GET /api/build` → 200 `{ "open": true, "left": number }` or `{ "open": false, "scope": "you" | "workshop",
  "until": ISO time }`. It spends nothing and counts nothing.
- `POST /api/build` with `{ "prompt": string }`
- `POST /api/build/improve` with `{ "prompt": string, "recipe": Recipe, "picture": string }` (a PNG as base64, at most
  300 KB)

| Answer | Body | When |
|---|---|---|
| 200 | `{ "recipe": { "name", "features", "parts" }, "left": number }` | built |
| 400 | `{ "error": "bad-request" }` | malformed body, prompt or picture |
| 422 | `{ "error": "declined" }` | the model or Google's filter refused |
| 429 | `{ "error": "resting", "scope": "you" \| "workshop", "until": ISO time }` | a limit is reached, or the feature is off |
| 502 | `{ "error": "failed" }` | the AI call failed, timed out (25 s) or returned no usable part |

- **The instructions and schema** are the round-3 set (`SYSTEM3`, `SCHEMA`, the two worked examples), moved into the
  repo unchanged, plus one paragraph: for a hateful, sexual or gory request, or one about a real person, answer with an
  empty parts list (→ 422); for a named character or brand, build a generic object of that kind.
- **Improve** sends the prompt, the first recipe and the picture with the round-4 wording.
- One retry, only after a 500 or 503 from Google. Never after a timeout.
- `maxOutputTokens` is 8,000 (thinking included; the tests' largest answer used 5,244), so one call costs at most about
  $0.022. The tests ran at 24,000, where a runaway answer could cost $0.06.
- The server checks an answer's structure only; it never voxelises (the Workers free plan allows 10 ms of CPU).
- **The ledger** is one SQLite-backed Durable Object (available on the Workers free plan), so the caps are exact even
  when requests arrive together. Before each AI call the route asks it for permission:
  - per visitor: `BUILD_PER_VISITOR_DAY` (default 6) and at least 8 s between calls. A visitor is the SHA-256 of their
    IP address (for IPv6, its /64) and the date; raw addresses are never stored and the table is emptied every day;
  - everyone: `BUILD_PER_DAY` (default 25);
  - everyone: `BUILD_MONTH_USD` (default 0.80). Spend is counted from the token counts Google returns, at the paid
    price ($0.30 in, $2.50 out per million, thinking included), even while the free tier makes the real bill zero.
    Permission reserves $0.025; the real figure replaces the reservation when the call returns.
  - A declined or failed call gives the visitor their build back, up to three times their daily builds in attempts; its
    real cost still counts toward the month.
  - Days and months are UTC.
- Development uses the same ledger logic over an in-memory store, and reads the key from `.env.local`.

### 5. The picture for Improve it, and Save picture
- A small painter draws the cells as an isometric picture on a 2D canvas (painter's algorithm, three shaded faces per
  block): the same projection, shading and two views (front-right, front-left) as the test sheets of round 4, drawn at
  512 × 256 (the test's picture was about 292 × 150). PNG.
- **Save picture** uses the same painter at 1024 × 1024, one view, on the sky gradient, with a small
  "ezrabrilliant.com" mark, and downloads `my-voxel-<name>.png`.

### 6. Sound, motion, phones
- New sounds in `sfx.ts`: a block pop (pitch rises per layer) and a short finish chime. Both respect mute.
- Reduced motion: no flight, no circling ghosts, no lift; fades only.
- Phones: bottom sheet, 44 px targets, the keyboard must not hide the input.

### 7. The shelf
Six recipes in `workshop/shelf.ts`: the two verified examples (rocket, duck) and four more generated once with the real
model, picked and fixed by eye from rendered pictures. Each has a display name and a chip colour.

## Left to the builder
File and function names, the exact prop layout and camera framing of the island, CSS, the ledger's storage layout, the
wording of small UI text, and how the many island tests are extended.

## Not part of the build: turning it on (needs Ezra)
1. `npx wrangler secret put GEMINI_API_KEY` with the site's own key.
2. `npm run deploy`: it builds, deploys the ledger Worker, then the site, in that order, every time.
3. Optional: change the three limits as Worker variables.
Until then the island and the shelf work, and typed requests answer "resting".

## Build order
1. Recipe, colours, voxeliser, picture painter (pure, tested).
2. API core, ledger, Worker and dev routes (tested with fakes; one real call in development as the proof).
3. Island, plinth, chalkboard, registries and their tests.
4. Model mesh and assembly; shelf.
5. Panel, states, storage; Improve it.
6. Sounds, reduced motion, phone pass, Ezra's wave, Save picture.
