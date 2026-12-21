# Handoff: redo the tilt and shake effects (#21) so people actually see them

Written 21 Dec 2026, when the previous session ended.

## Paste this into the new session

> Read `docs/handoff-2026-12-21-tilt-redo.md` first; it is the whole context. Then redo feature #21's effects as it
> describes. Build the most visible version first and show me a phone screenshot and a private preview link early,
> before tests and reviews. Reply in English.

## 1. Why this exists

Feature #21 ("tilt and shake your phone") has been live on ezrabrilliant.com since 21 Dec 2026, and it failed. On his own phone Ezra
could barely see anything:
- tilting 20° moves a ball about 18 px;
- flowers, lanterns and Ezra lean a little;
- a shake makes the title letters tumble, a few leaves fall, birds take off, and the camera trembles for 0.8 s.

His verdict: the effects are "so minim, barely people can notice". He was also angry at the slow process: days of plans,
subagents, reviews and headless checks, with nothing visible to show.

**"Effect" means what visibly happens, not how fast or strong it is.** The previous session answered "too subtle" by
raising speeds and strengths, and Ezra rejected that firmly. The goal is new, clearly visible effects.

## 2. What Ezra chose (21 Dec 2026)

**Shake** (he picked all three):
1. **Snow globe.** Hundreds of flakes or petals swirl over the island, then drift down and fade over about 5 s.
2. **Earthquake crack.** A glowing crack splits the island, the ground jolts, and dust bursts out. The crack closes after
   about 1.5 s.
3. **Island breaks apart.** The whole island (ground, tree, signs) bursts into its voxel blocks. They hang for a moment,
   then fly back and rebuild.

**Tilt left/right** (he picked both):
- **Day and night.** Tilt left is morning, level is today's normal look, and tilt right goes through sunset into night:
  a dark sky, stars, and lanterns glowing. The night holds while the tilt is held.
- **Diorama view.** The camera swings around the island about 20° with the tilt, as if you were looking into a small 3D
  model. Forward and back swing it up and down.

**My proposals that Ezra did NOT approve** (he ended the session first). Confirm them with him, or let him see them working:
- Each shake plays the next effect in turn: snow globe → crack → break apart → snow globe…
- Day/night and the diorama run together on the same left/right tilt.
- The existing small effects stay as extras: title tumble, leaves, birds, ball roll, float when upside down.

## 3. How to work with Ezra (read this)

- **Visible first.** Build the most striking version of one effect quickly. Show a phone screenshot, then a private
  preview link, within the first hour. Tests and reviews come after he likes what he sees.
- **Process.** Keep it light. No long multi-round subagent pipelines unless he asks for them.
- **When he says "weak"**, offer concrete visible options. Do not just turn numbers up.
- **Language.** Reply in English, in plain language; business first, code last.
- **Git.**
  - Commit and push every change without asking.
  - At the end, `git status` must be clean and `git log origin/<branch>..` must be empty.
  - Never commit `.env.local` or keys.
- **Deploying.**
  - Deploy yourself when he asks for something live. Do not deploy what he hasn't asked to release.
  - He has no `gh` CLI; PRs are made in the browser.

## 4. State of the code

| Where | What |
|---|---|
| `main` (`9387d35`), live | #21 as shipped: subtle effects. Also live: #14 (curl card), #23 (Workshop), #13 (Window view). |
| branch `feat/tilt-bigger` (`a9dbf23`) | Stopped work. **Keep:** `viewSwing`/`VIEW` in `src/world/tilt/motion.ts`, and the camera swing plus restore pattern in `src/world/tilt/Tilt.tsx` (a start on the diorama). **Throw away:** the stronger numbers in `ball.ts` (roll 1.5), `state/tilt.ts` (EZRA_LEAN), `voxelTitleSim.ts` (QUAKE 0.8), `sensor.ts` (shakeA 10) and `motion.ts` (leanGain, quakeKick, tremble). 8 tests fail there because they pin the old numbers. |
| branch `debug/tilt-check` (`d8903cc`) | `public/tilt-check.html`: a phone page showing whether tilt would turn on (reduce motion, touch, saved "off"), raw angles and shake strength. Not on `main`. Ezra never used it. |

## 5. How #21 is built (what to reuse)

- **Shared signal:** `src/world/state/tilt.ts`, in the WorldCanvas chunk.
  - `tilt.{x,z}` is the slope, `leanX/leanZ` the lean, `lift`/`lifting` the float, and `quakes` a counter that objects
    compare with what they last saw.
  - `canTilt()` decides whether a device gets tilt at all: a touch screen, a secure page, no reduced motion, and a sensor.
- **Lazy chunk:** `src/world/tilt/*`, loaded only on phones, through `lazy()` in `src/world/scene/World.tsx` (`TiltSlot`).
  - `sensor.ts` reads the angles. The rest angle follows the phone with τ = 9 s, so a held tilt fades. Day/night may want
    the absolute roll (`gamma`) instead.
  - `motion.ts` steps the signal each frame. `phone.ts` and `phoneHost.ts` handle the permission lifecycle and the iPhone
    chip. `float.ts` floats things.
  - `Tilt.tsx` is the scene. It works at priority −1, and its second `useFrame` puts camera offsets on after every camera
    and restores them first thing next frame.
- **Chunk rule:** the entry and WorldCanvas chunks must not import `src/world/tilt/` except with `import type`.
  Measured size headroom vs. the 18 Dec main:
  - entry `index-*.js`: +11 B of +1,000 B;
  - WorldCanvas: +2,499 B of +3,000 B. New effects should live in the lazy chunk, or the limit needs Ezra's OK.
- **Reusable pieces for the new effects:**
  - **Day/night:** `src/world/scene/daylight.ts` already has `daylight.k` (0 = day, 1 = golden hour), the `DAY` colour
    pairs and `SUN_DIR`. `Sky.tsx` writes `daylight.k` each frame; `Lights.tsx` and the fog read it. There is no night
    palette, no stars and no moon yet. `engine/audio/ambient.ts` already fades crickets in with `night`.
  - **Island break-apart:** the terrain is instanced (`src/world/scene/IslandTerrain.tsx`, `InstanceBatch`). A
    vertex-shader burst (a uniform plus a per-instance random offset) is likely cheaper than moving matrices on the CPU.
  - **Dust and leaves:** `runtime.particles.burst(pos, preset, { count, gravity })`. A snow globe probably needs its own
    `THREE.Points` system with a few hundred flakes.
  - **Title scatter:** `voxelTitleSim.ts` (`scatterTitle(sim, rng, power)`).

## 6. Testing and showing

- **Unit tests:** `npm test` from PowerShell; it was 1,557 passing on `main`. From Git Bash, `npm test -- <path>` works.
- **Phone checks with a fake sensor:**
  - `npm run build`, then `node scripts/tilt-shots.mjs [android iphone desktop nodata shake flip …]`.
  - Screenshots go to `.shots/tilt/`. The probe is `window.__tilt`, only with `?tiltprobe`.
  - It runs on the laptop's GPU (`openCapture({ gpu: true })` in `scripts/lib/capture.mjs`).
- **Screenshots for Ezra:** `scripts/lib/capture.mjs` `openCapture().shot({url,out,width,height,settleMs,contextOptions,after})`.
- **Private preview:** `npm run build`, then `npx wrangler versions upload --message "…"`. It prints a
  `https://<id>-portfolio-beta.<subdomain>.workers.dev` link and does not change the live site. On that link, a page
  `/x.html` is served at `/x`.
- **Going live:**
  - `npm run deploy` from `main`.
  - The build needs `VITE_EMAILJS_SERVICE_ID`, `VITE_EMAILJS_TEMPLATE_ID` and `VITE_EMAILJS_PUBLIC_KEY` in `.env.local`.
    Check the names only; never print the values. After the build, `grep -c service_ dist/assets/index-*.js` must be 1.
  - To verify, curl the site with a browser User-Agent (curl's own UA gets the curl card): all three hosts
    (`ezrabrilliant.com`, `www.`, `beta.`) must serve the new `index-*.js`.

## 7. After this

The order Ezra decided on 18 Dec: #34 (endless zoom), then #1 + #19 (voxel self and mirror), then #15 (Ezra in the tab).

Before #34, make the tour screenshot check deterministic: freeze the cloud time or mask the cloud band, then reshoot
`.shots/main/`. Today the clouds drift, so even an unchanged `main` differs from its own shots by up to 6.8, against a
limit of 3. See `docs/brief-fitur-baru.md` §3.

Ezra's notes per feature are in `docs/brief-fitur-baru.md` (Indonesian); the full idea bank is in `docs/ideas.md`.
