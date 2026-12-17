# Window view (#13) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a "Window view" mode for desktop. The real archipelago is fitted to the visitor's monitor, and each browser window renders its own rectangle of it. Ezra walks the whole world on a shared wall clock, out of one window and into the next.

**Architecture:** Everything new lives in `src/world/window/` and loads lazily, in two chunks. Both chunks are imported only from the WorldCanvas chunk.
- **The scene chunk** is `WindowScene.tsx`, mounted by `World.tsx` inside the Canvas. It fits one fixed camera to the monitor with `setViewOffset`. It drives Ezra from a journey that is a pure function of time, and publishes what it sees in a small feed.
- **The UI chunk** is `WindowView.tsx`, mounted by `WorldCanvas.tsx` beside the Canvas and portalled to `<body>`. It holds the panel, the screen map, the marker and the window finder (`BroadcastChannel`).

The shared files get only switches: a store flag, guards in the cameras and input, and Sky/Lights/fog reading one `runtime.windowFrame`. The entry gets only the flag, the HUD button and three one-line guards.

**Tech Stack:** React 19, TypeScript strict (`verbatimModuleSyntax`, `erasableSyntaxOnly`), React Three Fiber v9, three 0.186, zustand, Vite 7, Vitest (node environment), and playwright-core for the headless checks.

**Spec:** `docs/superpowers/specs/2026-12-17-window-view-design.md`. The prototype to port from is `docs/previews/13/index.html`: `fitMonitor`, `measure`, `marker()`, the peers code, and the second-window placement.

## Global Constraints

- Branch `feat/window-view`. Never deploy, never touch `main`, and never print or commit `.env.local`.
- Size limits, measured against `main` built the same way (same `.env.local`: 93.36 kB raw without the EmailJS values, 97.26 kB with them):
  - the entry chunk `index-*.js` may grow by at most 1 kB raw (1,000 B);
  - `WorldCanvas-*.js` may grow by at most 6 kB raw (6,000 B).

  Task 1 records the baseline before any code changes.
- No new runtime dependency. Nothing is sent to any server, and window rectangles stay in the visitor's browser.
- Tour and Play behave exactly as today when Window view was never opened, and after leaving it.
- Follow the rules of the rest of the world:
  - logic lives in `.ts` files, each with a `*.test.ts` beside it;
  - a `.tsx` file exports only components;
  - tests run in node, so fake whatever they need;
  - British spelling; comments say why; JSDoc on exports.
- Animate through refs: `useFrame` in the scene, and one `requestAnimationFrame` loop in the panel. Never call `setState` per frame.
- The mode is for desktop only. That means:
  - `matchMedia("(hover: hover) and (pointer: fine)")` matches;
  - `screen.width ≥ 1024`;
  - `screen.height ≥ 700`.
- The deep link `?window` is ignored wherever the button would be hidden.
- Numbers:
  - the view eases at 30/s;
  - peers send their rectangle when it changes (at most every 40 ms) and at least once a second;
  - a peer silent for 2.6 s is dropped;
  - a window says goodbye on `pagehide`;
  - the field of view is 30;
  - Ezra walks at Play's 4.5 blocks/s.
- Reduced motion: no ease, and Ezra stands still on the hero island.
- **The chunk rule keeps the size limits.**
  - Neither the entry nor the WorldCanvas chunk may import a `src/world/window/` module, except with `import type`.
  - The two Window view chunks are lazy imports from the WorldCanvas chunk, so they may import anything.
  - Any other arrangement risks a shared chunk that every visitor downloads. That is how `mine-*.js` appeared for the Workshop.
- Every task ends the same way:
  - `npm test`, `npm run lint` and `npm run build` all pass;
  - commit by exact paths, with the message `feat(window): …` and your own session's `Co-Authored-By` trailer;
  - `git push`.
- Tasks run strictly in order, one at a time.

## Notes on the spec (guesses that matter)

1. **CSS.** All Window view CSS goes in `src/world/window/window.css`, which the lazy UI chunk imports. `world.css` is left untouched. The spec's Constraints say "plain CSS in `src/world/world.css`", but its anti-goal caps first-load growth at 1 kB, and that cap wins.
2. **Camera.** FOV 30, pitch 0.5 rad below horizontal, and turned 0.2 rad from front-on toward the tour's view. The archipelago fills 90% of the monitor's tighter side. Measured on the real layout at 1920×1080:
   - the camera sits 231 blocks away;
   - one block is 8.5 px (the spec says "roughly 9");
   - the islands sit at x = 155 … 1701 px, strictly left to right.
3. **Fog.** The fog runs from the fit distance + 6 to + 150, as in the preview's refit code. The spec's "fog 120–300 past the fit distance" is read as describing that preview. Measured: the islands lie from 7 blocks nearer to 22 blocks farther than the fit distance, so the farthest gets at most 0.18 fog.
4. **Cloud fade and clip planes.**
   - The cloud fade runs from distance − 10 to min(distance + 140, horizontal distance + 204). This keeps the clouds' wrap seam faded out; the seam sits 224 blocks from their centre.
   - Near plane 5. Far plane max(450, distance + 200), so it is always beyond the sky dome (radius 400).
5. **Position unknown.** `screenX` and `screenY` are both 0 while the window does not nearly fill the screen. Once a non-zero position has been seen, the window counts as known for good.
6. **Zoom.** The zoom counts as "not 100%" when `|outerWidth − innerWidth| > 24` px. A DevTools panel docked at the side also shows the note.
7. **Into the cart.** In Window view, Ezra hops into the cart from the station (apex 0.5, as the hop out). Play puts him in at once.
8. **Hidden tour UI.** "Island labels" are the island title cards (`.title-card`). The help button stays.
9. **The map.** Picking an island in the map while in Window view leaves Window view, then travels.
10. **The HUD button** toggles, and it shows as pressed while Window view is on. Leaving in any way closes a popup window: the button, Esc, the panel, or a map pick.
11. **Leaving after a deep link.** After a `?window` deep link, "Back to the tour" plays the tour's opening descent, because the tour has not started yet.
12. **Second-window placement.** It also travels in the popup's URL (`&place=l,t,w,h`) and is applied with `moveTo`/`resizeTo`, for browsers that ignore `window.open` features.
13. **Copy the spec does not fix:**
    - position unknown: "Your browser doesn't share where this window is, so the whole archipelago fits inside it."
    - squeezed: "There was no room beside this window, so the new one is on the right half of your screen. Line the two up side by side."
    - a chunk that fails to load: "Window view couldn't load"
    - three or more windows: "N windows, one world"
14. **Keys.** Esc leaves Window view; the panel listens for it. Move keys and ←/→ do nothing.
15. **Sizes.** 1 kB means 1,000 B, and 6 kB means 6,000 B. A rough measure of the planned entry switches came to about 800 B, so the HUD button's icon must stay a single short path.

## Review Focus

1. **A monitor left of or above the primary** (negative `availLeft`/`availTop`, negative `screenX`): the rectangle is measured from that monitor's corner, and moving onto it refits the world. Test in Task 1 (`measure.test.ts`).
2. **A browser that always reports the window at (0, 0)**, as some Linux setups do, or a window that really starts there: the fixed framing and no invitation to drag, until a real position shows up; from then on, dragging works. Test in Task 1 (`measure.test.ts`).
3. **Storage blocked, or no `BroadcastChannel`** (private modes, old Safari): the finder neither throws nor stops the view, and the count stays "Only this window". Test in Task 1 (`peers.test.ts`).
4. **Real clock values** (about 1.8 × 10⁹ s), with two windows reading the clock a few milliseconds apart: Ezra is in the same place to the pixel, with no jumps. Test in Task 2 (`journey.test.ts`).
5. **Leaving after the window was resized in Window view:** the tour camera comes back with the canvas's aspect and no view offset, so the tour is not stretched or cropped. Test in Task 1 (`fit.test.ts`).

## File map

Paths under `window/` are in `src/world/window/`. Paths under `scene/` and `crossings/` are in `src/world/scene/`.

| File | Responsibility | Task |
|---|---|---|
| `window/measure.ts`, `debug.ts` | the window's monitor and content rectangle, the zoom and position-unknown rules, debug overrides | 1 |
| `window/fit.ts` | the fixed camera: fit to a monitor, view offset, monitor projection, camera snapshot | 1 |
| `window/marker.ts`, `peers.ts`, `copy.ts` | marker placement, the window finder, every string | 1 |
| `window/journey.ts`, `crossings/geometry.ts`, `crossings/ride.ts`, `crossings/Minecart.tsx` | Ezra's route as a function of time; one shared cart rail | 2 |
| `state/store.ts`, `state/runtime.ts`, `ui/windowOffer.ts`, `scene/windowSwitch.ts` | the flag, the desktop test, the deep link, the failure fallback | 3 |
| `window/frame.ts`, `drive.ts`, `feed.ts`, `WindowScene.tsx` | backdrop numbers, writing Ezra, the feed to the UI, the scene | 3 |
| `scene/{World,WorldCanvas,TourCamera,CloseupCamera,PlayerController,Sky,Lights,daylight,InteractionController,useTourNav,useTabCycling}`, `crossings/BouncePad.tsx`, `ui/MapOverlay.tsx`, `scripts/shot.mjs` | the switches | 3 |
| `window/popup.ts`, `screenMap.ts`, `WindowView.tsx`, `ScreenMap.tsx`, `window.css`, `ui/Hud.tsx`, `engine/audio/core.ts` | panel, map, marker, second window, button, silent popups | 4 |
| `scripts/window-shots.mjs`, `scripts/lib/pixels.mjs`, `docs/brief-fitur-baru.md` | the headless checks and the note for Ezra | 5 |

---

### Task 1: Window maths

**Files:**
- Create: `src/world/window/measure.ts`, `debug.ts`, `fit.ts`, `marker.ts`, `peers.ts`, `copy.ts`
- Test: `src/world/window/measure.test.ts`, `debug.test.ts`, `fit.test.ts`, `marker.test.ts`, `peers.test.ts`, `copy.test.ts`

**Interfaces:**
- Consumes: `buildLayout` and `WorldLayout` (`engine/gen/layout`); `Vec3` (`engine/types`); three's `PerspectiveCamera`.
- Produces:
```ts
// measure.ts
export interface Rect { x: number; y: number; w: number; h: number }
export interface Monitor extends Rect { key: string }
export interface WindowSample { screenX: number; screenY: number; outerWidth: number; outerHeight: number; innerWidth: number; innerHeight: number; availLeft: number; availTop: number; screenWidth: number; screenHeight: number }
export interface View { mon: Monitor; rect: Rect; posKnown: boolean; zoomOff: boolean; fills: boolean }
export const EASE_RATE = 30;
export function sampleWindow(w: Window): WindowSample;          // availLeft/availTop default to 0 where the browser lacks them
export function monitorOf(s: WindowSample): Monitor;           // key `${availLeft},${availTop},${w}x${h}`
export function contentRect(s: WindowSample, mon: Monitor): Rect;
export function zoomLooksOff(s: WindowSample): boolean;        // |outerWidth − innerWidth| > 24
export function nearlyFills(r: Rect, mon: Rect): boolean;      // r.w > 0.9·mon.w && r.h > 0.8·mon.h
export function readView(s: WindowSample, watch: { known: boolean }, debug: WindowDebug): View;
export function easeRect(cur: Rect, target: Rect, dt: number, reduced: boolean): Rect;   // eases cur in place and returns it
// debug.ts
export interface WindowDebug { at: Rect | null; screen: { w: number; h: number } | null; t: number | null; bare: boolean }
export function readDebug(search: string): WindowDebug;        // ?window&at=x,y,w,h&screen=WxH&t=S&bare
// fit.ts
export const WINDOW_FOV = 30, WINDOW_PITCH = 0.5, WINDOW_TURN = 0.2, FIT_FILL = 0.9;
export interface Fit { mon: Monitor; target: Vec3; position: Vec3; dist: number; near: number; far: number; shift: { x: number; y: number }; points: Vec3[] }
export function fitPoints(layout: WorldLayout): Vec3[];
export function windowForward(layout: WorldLayout): { x: number; z: number };   // unit, horizontal
export function frontHeading(layout: WorldLayout): number;     // Ezra's heading (atan2(x, z)) that faces the camera
export function fitMonitor(mon: Monitor, layout: WorldLayout): Fit;
export function toMonitor(fit: Fit, p: Vec3): { x: number; y: number };
export function applyFit(camera: PerspectiveCamera, fit: Fit, rect: Rect): void;
export interface CameraSnapshot { fov: number; near: number; far: number; position: Vec3; quaternion: [number, number, number, number] }
export function snapshotCamera(c: PerspectiveCamera): CameraSnapshot;
export function restoreCamera(c: PerspectiveCamera, s: CameraSnapshot, aspect: number): void;
// marker.ts
export const MARKER_PAD = 10, MARKER_MARGIN = 12;
export type MarkerPlace = { shown: false } | { shown: true; text: string; x: number; y: number; angle: number };
export function placeMarker(o: { ezra: { x: number; y: number }; view: { w: number; h: number }; size: { w: number; h: number }; others: Rect[]; avoid: Array<{ left: number; top: number; right: number; bottom: number }> }): MarkerPlace;
// peers.ts
export const CHANNEL = "ezra-window-view", PEER_TIMEOUT_MS = 2600, HEARTBEAT_MS = 1000, MIN_GAP_MS = 40;
export type PeerMessage = { kind: "rect"; id: string; mon: string; rect: Rect } | { kind: "bye"; id: string };   // rect in absolute screen px
export type PeerTable = Map<string, { mon: string; rect: Rect; seen: number }>;
export function receive(table: PeerTable, msg: PeerMessage, now: number, self: string): boolean;   // true: a new window, answer at once
export function prune(table: PeerTable, now: number): boolean;                                     // true when one was dropped
export function outgoing(last: { rect: Rect; at: number } | null, rect: Rect, now: number): boolean;
export interface ChannelEnv { BroadcastChannel?: typeof BroadcastChannel; storage?: Pick<Storage, "setItem">; listen?: (fn: (e: { key: string | null; newValue: string | null }) => void) => () => void }
export interface PeerChannel { post(m: PeerMessage): void; close(): void }
export function openChannel(onMessage: (m: PeerMessage) => void, env?: ChannelEnv): PeerChannel;   // env defaults to the browser's
// copy.ts: COPY.{title, leadDrag, leadShrink, leadFixed, countOne, screen, openSecond, back, close, blocked, squeezed, zoom, markerOther, marker}
export function countLine(n: number): string;
export function leadLine(v: { posKnown: boolean; fills: boolean }): string;
```

- [ ] **Step 1: Record the `main` baseline before any code changes.** The branch holds only docs on top of `main`, so this build is `main`.

```bash
grep -c '^VITE_EMAILJS_' .env.local      # expect 3; never print the file itself
npm run build
mkdir -p .superpowers/window-view .shots/main
ls -l dist/assets > .superpowers/window-view/sizes-main.txt
for c in index WorldCanvas; do echo "$c:"; grep -o 'from"\./[^"]*"' dist/assets/$c-*.js | sed -E 's/-[A-Za-z0-9_-]{8}\.js"$//' | sort -u; done > .superpowers/window-view/imports-main.txt
npm run shots && cp .shots/stop-*.png .shots/main/
```
Expected:
- `index-*.js` is 97,257 B. Without the EmailJS values it is about 93,360 B; write down which.
- `imports-main.txt` lists `index: vendor-react` and `WorldCanvas: index, mine, vendor-r3f, vendor-react, vendor-three`.
- `.shots/main/` holds 20 PNGs.

`.superpowers/` and `.shots/` are not tracked.

- [ ] **Step 2: Write the failing tests for `measure.ts` and `debug.ts`.** Use the sample `s = (o = {}) => ({ screenX: 100, screenY: 50, outerWidth: 1216, outerHeight: 839, innerWidth: 1200, innerHeight: 760, availLeft: 0, availTop: 0, screenWidth: 1920, screenHeight: 1080, ...o })`.

```ts
expect(contentRect(s(), monitorOf(s()))).toEqual({ x: 108, y: 121, w: 1200, h: 760 });       // border 8, bar 71
expect(contentRect(s({ outerWidth: 1300, outerHeight: 1200 }), monitorOf(s())).x).toBe(110);   // border clamps at 10 (bar at 140)
expect(monitorOf(s({ availLeft: -1920 })).key).toBe("-1920,0,1920x1080");
// Review Focus 1: a monitor left of the primary
const v = readView(s({ availLeft: -1920, screenX: -1500 }), { known: false }, readDebug(""));
expect(v.mon).toMatchObject({ x: -1920, y: 0, w: 1920, h: 1080 }); expect(v.rect.x).toBe(-1500 + 8 + 1920); expect(v.posKnown).toBe(true);
expect(zoomLooksOff(s())).toBe(false); expect(zoomLooksOff(s({ innerWidth: 1105 }))).toBe(true);   // 110%
// Review Focus 2: (0, 0) is unknown until a real position is seen, then known for good
const watch = { known: false };
expect(readView(s({ screenX: 0, screenY: 0 }), watch, readDebug(""))).toMatchObject({ posKnown: false, mon: { key: "window 1200x760", x: 0, y: 0, w: 1200, h: 760 }, rect: { x: 0, y: 0, w: 1200, h: 760 } });
expect(readView(s({ screenX: 40 }), watch, readDebug("")).posKnown).toBe(true);
expect(readView(s({ screenX: 0, screenY: 0 }), watch, readDebug("")).posKnown).toBe(true);
expect(readView(s({ screenX: 0, screenY: 0, innerWidth: 1920, innerHeight: 1009, outerWidth: 1920, outerHeight: 1080 }), { known: false }, readDebug("")).posKnown).toBe(true);   // maximised at 0,0
expect(readView(s(), { known: false }, readDebug("?window&at=640,0,640,1080&screen=1920x1080"))).toEqual({ mon: { key: "debug 1920x1080", x: 0, y: 0, w: 1920, h: 1080 }, rect: { x: 640, y: 0, w: 640, h: 1080 }, posKnown: true, zoomOff: false, fills: false });
expect(easeRect({ x: 0, y: 0, w: 100, h: 100 }, { x: 100, y: 0, w: 100, h: 100 }, 1 / 60, false).x).toBeCloseTo(100 * (1 - Math.exp(-0.5)), 6);
expect(easeRect({ x: 0, y: 0, w: 100, h: 100 }, { x: 100, y: 0, w: 100, h: 100 }, 1 / 60, true).x).toBe(100);
expect(readDebug("?window&at=640,0,640,1080&screen=1920x1080&t=12.5&bare")).toEqual({ at: { x: 640, y: 0, w: 640, h: 1080 }, screen: { w: 1920, h: 1080 }, t: 12.5, bare: true });
expect(readDebug("?window")).toEqual({ at: null, screen: null, t: null, bare: false });
for (const q of ["?at=1,2,3", "?at=0,0,0,10", "?at=a,0,10,10"]) expect(readDebug(q).at).toBeNull();
for (const q of ["?screen=1920", "?screen=0x1080"]) expect(readDebug(q).screen).toBeNull();
expect(readDebug("?t=abc").t).toBeNull();
```

- [ ] **Step 3: Run them to make sure they fail.** Run: `npm test -- src/world/window/measure.test.ts src/world/window/debug.test.ts`. Expected: FAIL, because the modules do not exist yet.

- [ ] **Step 4: Implement `measure.ts` and `debug.ts`** with the signatures above.
  - Port the preview's `measure`:
    - `border = clamp((outerW − innerW)/2, 0, 10)`;
    - `bar = clamp(outerH − innerH − border, 0, 140)`;
    - `rect = (screenX + border − mon.x, screenY + bar − mon.y, innerW, innerH)`.
  - `readView` works in this order:
    1. Set `watch.known ||= screenX ≠ 0 || screenY ≠ 0 || nearlyFills(contentRect)`.
    2. If the position is known, use the measured monitor and rectangle. Otherwise use a window-sized monitor keyed `window WxH`, and the whole window.
    3. `debug.screen` replaces the monitor with `debug WxH` at 0,0.
    4. `debug.at` replaces the rectangle and sets `posKnown`.
    5. `zoomOff` is false whenever a debug value is set.
    6. `fills = nearlyFills(rect, mon)`.

- [ ] **Step 5: Run them to make sure they pass.** Run the same command. Expected: PASS.

- [ ] **Step 6: Write the failing `fit.test.ts`.** Set up `layout = buildLayout(worldProjects)` and a 1920×1080 monitor `{ key: "m", x: 0, y: 0, w: 1920, h: 1080 }`.
  - `it("keeps every island inside the monitor with a margin")`: for 1920×1080, 1080×1920 and 1280×720, every `toMonitor(fit, p)` for `p` in `fit.points` lies within `[0.04w, 0.96w] × [0.04h, 0.96h]`.
  - `it("fills 90% of the tighter side, centred")`: the projected bounding box has `max(bw/w, bh/h)` in `[0.895, 0.905]`, and its centre is within 1 px of the monitor's centre.
  - `it("runs the tour left to right")`: the x of each tour island's top centre `(origin.x + 0.5, origin.y + 1, origin.z + 0.5)` strictly increases along `layout.tourOrder`.
  - `it("is about 9 px per block at 1920×1080")`:
    - take the strip axis: the unit vector from the first to the last tour island;
    - measure the px distance between `toMonitor(target)` and `toMonitor(target + 10 · axis)`, and divide it by 10;
    - it lies in `[7.5, 10.5]` (measured: 8.5).
  - `it("lines windows up without a seam")`:
    - for the rects `{0,0,640,1080}`, `{640,0,640,1080}`, `{1280,0,640,1080}` and `{560,240,800,600}`, and every island top `p`;
    - run `applyFit(cam, fit, r)`, then `cam.updateMatrixWorld()`, then `n = p.clone().project(cam)`;
    - `r.x + (n.x + 1)/2·r.w` and `r.y + (1 − n.y)/2·r.h` equal `toMonitor(fit, p)` within 0.01.
  - `it("faces Ezra's front heading toward the camera")`: `(sin h, cos h)` has a dot product > 0.999 with the unit horizontal vector from `target` to `position`.
  - Review Focus 5, `it("gives the tour camera back after a resize")`:
    - start with `cam = new PerspectiveCamera(40, 1.6, 0.1, 600)` at some pose, and take `snap = snapshotCamera(cam)`;
    - run `applyFit(cam, fit, {0,0,640,1080})`, then `restoreCamera(cam, snap, 1.25)`;
    - then `cam.view === null || !cam.view.enabled`;
    - fov 40, near 0.1, far 600 and aspect 1.25;
    - the position and quaternion equal the snapshot;
    - `cam.projectionMatrix` equals that of `new PerspectiveCamera(40, 1.25, 0.1, 600)`.

- [ ] **Step 7: Run it to make sure it fails.** Run: `npm test -- src/world/window/fit.test.ts`. Expected: FAIL.

- [ ] **Step 8: Implement `fit.ts`.**
  - `fitPoints`: for each island, 8 rim points at `1.25 · radius` around `(origin.x + 0.5, origin.z + 0.5)`, each taken at two heights: `origin.y + 1 + 8` and `origin.y − depth`.
  - `windowForward`: with `a` the strip axis (first → last tour island), the heading is `φ = atan2(a.z, −a.x) − WINDOW_TURN`, and forward is `(sin φ, cos φ)`.
  - `fitMonitor`:
    - `target` is the centre of the points' bounding box;
    - `position = target − forward·cos(PITCH)·d + up·sin(PITCH)·d`;
    - find `d` by bisection on [10, 4000], 40 rounds, until the projected box is ≤ `FIT_FILL·w` × `FIT_FILL·h` at aspect `w/h`;
    - `shift` = the box centre − the monitor centre, in px;
    - `near` is 5, and `far` is `max(450, d + 200)`.
  - `toMonitor`: project with a camera posed as the fit over the whole monitor (cache it on the `Fit`), then subtract `shift`.
  - `applyFit`, in order:
    1. Set fov, near and far.
    2. Set the position, then `lookAt(target)` with up +y.
    3. Call `setViewOffset(mon.w, mon.h, rect.x + shift.x, rect.y + shift.y, rect.w, rect.h)`.
    4. Call `updateProjectionMatrix()`.
  - `restoreCamera`: write the snapshot back, then `clearViewOffset()`, set the aspect, and call `updateProjectionMatrix()`.

- [ ] **Step 9: Run it to make sure it passes.** Run: `npm test -- src/world/window/fit.test.ts`. Expected: PASS.

- [ ] **Step 10: Write the failing `marker.test.ts` and `copy.test.ts`.** Use `base = { view: { w: 800, h: 600 }, size: { w: 90, h: 28 }, others: [], avoid: [] }`.

```ts
expect(placeMarker({ ...base, ezra: { x: 300, y: 300 } })).toEqual({ shown: false });
expect(placeMarker({ ...base, ezra: { x: 805, y: 300 } })).toEqual({ shown: false });            // within the 10 px pad
expect(placeMarker({ ...base, ezra: { x: 2000, y: 300 } })).toEqual({ shown: true, text: "Ezra", x: 698, y: 286, angle: 0 });
expect(placeMarker({ ...base, ezra: { x: 2000, y: 300 }, others: [{ x: 1500, y: 0, w: 800, h: 600 }] })).toMatchObject({ text: "Ezra is in your other window" });
expect(placeMarker({ ...base, ezra: { x: 2000, y: 300 }, avoid: [{ left: 600, top: 260, right: 800, bottom: 330 }] })).toMatchObject({ y: 338 });   // steps below the panel
expect(placeMarker({ ...base, ezra: { x: 400, y: -5000 } })).toMatchObject({ x: 355, y: 12, angle: -Math.PI / 2 });
expect(countLine(1)).toBe("Only this window"); expect(countLine(2)).toBe("2 windows, one world"); expect(countLine(3)).toBe("3 windows, one world");
expect(leadLine({ posKnown: true, fills: false })).toBe("Drag this window around your screen.");
expect(leadLine({ posKnown: true, fills: true })).toBe("Make this window smaller, then drag it around your screen.");
expect(leadLine({ posKnown: false, fills: false })).toBe(COPY.leadFixed);
```

- [ ] **Step 11: Run them to make sure they fail, implement, and run them to make sure they pass.** Run: `npm test -- src/world/window/marker.test.ts src/world/window/copy.test.ts`. Expected: FAIL, then PASS.
  - `placeMarker` ports the preview's `marker()`:
    - pad 10 and margin 12;
    - the edge point uses `k = min(hx/|dx|, hy/|dy|)`, and the result is clamped;
    - when it overlaps an avoid rectangle (with a 6 px gap), it moves 8 px below or above it;
    - `angle = atan2(dy, dx)`.
  - `copy.ts` holds the spec's strings verbatim:
    - "Window view"
    - "Drag this window around your screen."
    - "Make this window smaller, then drag it around your screen."
    - "Only this window"
    - "Your screen"
    - "Open a second window"
    - "Back to the tour"
    - "Close this window"
    - "Your browser blocked the new window. Allow pop-ups for this site, then try again."
    - "Set the page zoom to 100% to line the windows up."
    - "Ezra is in your other window"
    - "Ezra"

    It also holds the position-unknown and squeezed strings from Note 13.

- [ ] **Step 12: Write the failing `peers.test.ts`.**
  - `receive`:
    - a new `rect` message from `"b"` at `now = 1000` is stored with `seen: 1000` and returns `true`;
    - the same peer again returns `false`;
    - a message whose `id` equals `self` is ignored;
    - a `bye` deletes the peer.
  - `prune(table, 3600)` keeps the peer, and `prune(table, 3601)` drops it and returns `true`.
  - `outgoing`:
    - `(null, r, 0)` is `true`;
    - `({ rect: r, at: 0 }, r, 500)` is `false`;
    - `({ rect: r, at: 0 }, r2, 30)` is `false`;
    - `(…, r2, 40)` is `true`;
    - `(…, r, 1000)` is `true`.
  - With a fake `BroadcastChannel` class, `openChannel` posts to it, an incoming `message` reaches `onMessage`, and `close()` closes it.
  - Review Focus 3:
    - With `BroadcastChannel: undefined`, `post` writes the key `"ezra-window-view"`, and a fake storage event with that key and a JSON `newValue` reaches `onMessage`.
    - When `setItem` throws, `post` does not throw.
    - With neither transport, `openChannel` returns a channel whose `post` and `close` do nothing and do not throw.

- [ ] **Step 13: Run it to make sure it fails, implement `peers.ts`, and run it to make sure it passes.** Run: `npm test -- src/world/window/peers.test.ts`. Expected: FAIL, then PASS. Storage messages carry a nonce, so two identical messages in a row still fire `storage`.

- [ ] **Step 14: Run the whole suite, lint and build, then commit.** Run: `npm test && npm run lint && npm run build`. Expected: all green.

```bash
git add src/world/window/{measure,debug,fit,marker,peers,copy}.ts src/world/window/{measure,debug,fit,marker,peers,copy}.test.ts
git commit -m "feat(window): window maths: monitor fit, measurement, marker, window finder"   # + your trailer
git push
```

---

### Task 2: Ezra's journey, and one cart rail for both

**Files:**
- Create: `src/world/window/journey.ts`, `src/world/window/journey.test.ts`
- Modify, all under `src/world/scene/crossings/`:
  - `geometry.ts`: add `cartRail` and `cartDuration`.
  - `geometry.test.ts`.
  - `ride.ts`: export `SEAT` and `HOP_APEX`.
  - `Minecart.tsx`: lines 32–33 use the two new functions.

**Interfaces:**
- Consumes:
  - `landingColumn(isSolid, p, aim)` (`scene/modes.ts`);
  - `characterCollides`, `DEFAULT_PARAMS` (`engine/physics/character`);
  - `railPoint`, `railTangent`, `rideProgress` (`engine/traversal/rail`);
  - `solveLaunch`, `positionAt` (`engine/traversal/ballistic`);
  - `padPair`, `railEnds`, `bridgeRamp` (`crossings/geometry`);
  - `rampHeight` (`engine/physics/ramps`).
- Produces:
```ts
// geometry.ts
/** The minecart's rail for crossing c: one object per crossing and solidity test, so Minecart and Window view share it (the cart follows a ride by rail identity). */
export function cartRail(c: Crossing, from: IslandPlacement, to: IslandPlacement, isSolid: IsSolid): Rail;
export function cartDuration(rail: Rail): number;              // min(6, max(4, railLength(rail) / 6))
// ride.ts
export const SEAT = 0.35; export const HOP_APEX = 0.5;
// journey.ts
export type JourneyWorld = Pick<BuiltWorld, "grid" | "props" | "blocked">;
export const WALK = 4.5, END_PAUSE = 3, PAD_APEX = 3;
export type Leg =
  | { kind: "walk"; t0: number; t1: number; path: Vec3[]; dist0: number; len: number }   // len, dist0: horizontal blocks
  | { kind: "pause"; t0: number; t1: number; at: Vec3; inHeading: number; outHeading: number }
  | { kind: "arc"; t0: number; t1: number; from: Vec3; to: Vec3; vel: Vec3 }
  | { kind: "rail"; t0: number; t1: number; rail: Rail; reverse: boolean; exit: Vec3; exitHeading: number };
export interface Journey { legs: Leg[]; duration: number; front: number; fallbacks: number; middles: Vec3[] }   // middles in tour order
export interface EzraPose { leg: number; pos: Vec3; velY: number; onGround: boolean; heading: number; speed: number; phase: number; airTime: number; sinceLanding: number }
export function buildJourney(world: JourneyWorld, layout: WorldLayout, front: number): Journey;
export function sampleJourney(j: Journey, t: number): EzraPose;        // t in wall seconds; uses t modulo duration
export function restPose(j: Journey): EzraPose;                         // hero middle, standing, facing `front`
export function islandPath(world: JourneyWorld, island: IslandPlacement, from: Vec3, to: Vec3): { path: Vec3[]; fallback: boolean };
```

- [ ] **Step 1: Write the failing cart tests in `geometry.test.ts`.** Build the real world as `src/world/scene/gold/gold.test.ts` lines 15–24 do.
  - `cartRail(c, from, to, built.blocked)` called twice returns the same object (`toBe`).
  - Called with a different `isSolid`, it returns a new object.
  - Its points equal `minecartRail(railEnds(c, from, to), built.blocked).points`.
  - `cartDuration` is 4.00 for petak-umpet → orbit-store (rail 17.1) and 5.25 for ezra-bot → web-plaza (rail 31.5).

- [ ] **Step 2: Run it to make sure it fails.** Run: `npm test -- src/world/scene/crossings/geometry.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement the cart rail and switch Minecart to it.**
  - Implement `cartRail` with a `WeakMap<Crossing, { isSolid, rail }>` that recomputes when `isSolid` differs.
  - Implement `cartDuration`.
  - Export `SEAT` and `HOP_APEX` from `ride.ts`.
  - In `Minecart.tsx`, use `cartRail(crossing, from, to, runtime.built?.blocked ?? (() => false))` and `cartDuration(rail)`.

  Run the geometry test again. Expected: PASS.

- [ ] **Step 4: Write the failing `journey.test.ts`.** Use the real world built as in Step 1, with `j = buildJourney(built, layout, 0.3)`.
  - **No fallbacks.** `fallbacks` is 0. A probe of the real world found every island's walkable cells connected from its middle to its crossing ends.
  - **Contiguous legs:**
    - `legs[0].t0 === 0`;
    - each `t1` equals the next `t0`;
    - the last `t1` equals `duration`;
    - each leg's end position equals the next leg's start within 1e-6.
  - **Continuity:** sampling every 1/60 s over a whole cycle, consecutive positions are ≤ 0.5 blocks apart, and `sampleJourney(j, duration − 1e-6)` is at `sampleJourney(j, 0)`.
  - **Walk speed:** every walk leg has `len / (t1 − t0) === 4.5` within 1e-9.
  - **Middles:** each `middles[i]` is visited within 0.01, outbound in `layout.tourOrder` order, then inbound in reverse. A middle is `landingColumn(built.blocked, island, {origin.x + 0.5, origin.z + 0.5})` at `y = origin.y + 1`.
  - **Pauses:** exactly two pause legs of 3 s, at the hero middle (starting at t = 0) and at the workshop middle.
  - **No collisions:** sample every 0.05 s in walk and pause legs; every sample has `characterCollides(built.grid.isSolid, x, y, z, DEFAULT_PARAMS, built.props) === false`.
  - **Bridges:** on bridge walk legs, `y` equals `rampHeight(bridgeRamp(c.a, c.b), x, z)` within 1e-6.
  - **Rail legs:**
    - each rail leg's `rail` is `cartRail(c, from, to, built.blocked)` (`toBe`);
    - at its midpoint, the position is `railPoint(rail, u) + SEAT` up, with `u = rideProgress(t − t0, cartDuration(rail))`, mirrored when `reverse`.
  - **Bounce pads:** the orbit-store → ezra-bot arc starts at `padPair(...).a`, with `vel` equal to `solveLaunch(a, b, DEFAULT_PARAMS.gravity, 3).vel`, and ends at `b`. The return arc goes `b → a`.
  - **Headings:**
    - at the middle of each pause: `front`;
    - at the middle of each bridge leg: `atan2(b.x − a.x, b.z − a.z)` within 0.01 (reversed on the way back);
    - on rail legs: the rail tangent in the direction of travel.
  - **Rest pose:** `restPose(j)` is at the hero middle, with `onGround` true, `speed` 0 and `heading` equal to `front`.
  - **Review Focus 4:** for 1,000 seeded-random `t` in [1.7e9, 1.9e9]:
    - `sampleJourney(j, t + j.duration).pos` equals `sampleJourney(j, t).pos` within 1e-6;
    - `|pos(t + 0.004) − pos(t)| ≤ 0.06`.
  - **`islandPath` on a synthetic world.**
    - The world:
      - a real `VoxelGrid` with a 9×9 floor of solid cells at y 0, x and z 0…8;
      - a wall of cells at y 1–2 across x = 4, open only at z = 6;
      - `new ColliderSet([])`;
      - the island `{ origin: { x: 4, y: 0, z: 4 }, radius: 4 }`.
    - The path from (1.5, 1, 1.5) to (7.5, 1, 1.5) passes through the gap, and every segment is clear.
    - With the gap closed, `fallback` is `true`.

- [ ] **Step 5: Run it to make sure it fails.** Run: `npm test -- src/world/window/journey.test.ts`. Expected: FAIL.

- [ ] **Step 6: Implement `journey.ts`.**
  - **Route.** Each consecutive tour pair has exactly one crossing; throw if not. The journey runs:
    1. A pause at the hero middle.
    2. For each pair, a walk from the middle to the crossing's start, then the crossing:
       - **bridge:** walk `a → b`, with y linear along the ramp;
       - **bounce pads:** an arc `padA → padB` (`solveLaunch`, apex `PAD_APEX`);
       - **minecart:**
         1. Walk to `stationA`.
         2. Arc to `railPoint(rail, 0)` + `SEAT` (apex `HOP_APEX`).
         3. Ride the rail leg (`cartDuration`; exit `standB`; `exitHeading` as in Minecart's `startRide`).
         4. Arc from `railPoint(rail, 1)` + `SEAT` to `standB`.

       Then a walk to the next middle.
    3. A pause at the workshop middle.
    4. The route back, mirrored:
       - bridges `b → a`;
       - pads `padB → padA`;
       - minecart: `stationB` → seat at 1 → the reverse rail → `standA`.
  - **Island walks (`islandPath`).**
    - Run A* over the cells inside the island's reach box (`ceil(1.25·r) + 1`).
    - A cell is walkable when `grid.isSolid(x, origin.y, z)` holds and there is no `characterCollides` at its centre with `y = origin.y + 1`.
    - Move in 8 directions with no corner cutting.
    - String-pull the result: keep the farthest point visible from the current one, testing clearance every 0.2 blocks.
    - When there is no path, use the straight segment and mark `fallback`.
  - **Sampling.**
    - Find the leg by binary search on `t mod duration`.
    - Walk speed is horizontal. `phase` = the cumulative horizontal distance walked × 1.7, which is Play's `animPhase` rate.
    - Walk heading comes from `pos(t − 0.25) → pos(t + 0.25)` when the two are more than 0.05 apart.
    - In a pause, the heading eases (smoothstep, shortest arc) from `inHeading` to `front` over the first 0.8 s, holds, then eases to `outHeading` over the last 0.8 s.
    - Arc heading is `from → to`. Rail heading is as `rideHeading`.
    - `speed` is 4.5 on walk legs and 0 elsewhere.
    - `onGround` is false only on arcs.
    - On arcs, `velY = vel.y − g·(t − t0)`, and `airTime` is the time into the arc.
    - `sinceLanding` is the time since the last arc ended, wrapping with the cycle.

- [ ] **Step 7: Run them to make sure they pass.** Run: `npm test -- src/world/window/journey.test.ts src/world/scene/crossings/geometry.test.ts`. Expected: PASS. Write the journey's `duration` in the task report.

- [ ] **Step 8: Run the whole suite, lint and build, then commit.**

```bash
npm test && npm run lint && npm run build
git add src/world/window/journey.ts src/world/window/journey.test.ts src/world/scene/crossings/{geometry.ts,geometry.test.ts,ride.ts,Minecart.tsx}
git commit -m "feat(window): Ezra's journey as a function of time; Minecart shares its rail"   # + your trailer
git push
```

---

### Task 3: The Window view scene, and the switches that pause Tour and Play

**Files:**
- Create:
  - `src/world/ui/windowOffer.ts` + `windowOffer.test.ts`
  - `src/world/scene/windowSwitch.ts` + `windowSwitch.test.ts`
  - `src/world/window/feed.ts` + `feed.test.ts`
  - `frame.ts` + `frame.test.ts`
  - `drive.ts` + `drive.test.ts`
  - `WindowScene.tsx`
- Modify:
  - `src/world/state/store.ts` + `store.test.ts`
  - `state/runtime.ts`
  - `scene/daylight.ts` + `daylight.test.ts`
  - `scene/Lights.tsx`, `Sky.tsx`, `TourCamera.tsx`, `CloseupCamera.tsx`, `PlayerController.tsx`, `World.tsx`, `WorldCanvas.tsx`, `InteractionController.tsx`, `useTourNav.ts`, `useTabCycling.ts`
  - `crossings/Minecart.tsx`, `crossings/BouncePad.tsx`
  - `ui/MapOverlay.tsx`
  - `scripts/shot.mjs`

**Interfaces:**
- Consumes: Task 1's `readView`, `sampleWindow`, `easeRect`, `readDebug`, `fitMonitor`, `applyFit`, `toMonitor`, `frontHeading`, `snapshotCamera` and `restoreCamera`; Task 2's `buildJourney`, `sampleJourney`, `restPose`, `Leg` and `EzraPose`.
- Produces:
```ts
// store.ts (entry)
windowView: boolean;
setWindowView(on: boolean): void;   // on: { windowView: true, mode: "tour", mapOpen: false, botOpen: false, workshopOpen: false }; off: { windowView: false }; no set when unchanged
// setMode("play") is ignored while windowView
// runtime.ts (entry)
export interface WindowFrame { now: number; fog: { near: number; far: number }; cloudFade: { near: number; far: number }; cloudCentre: { x: number; z: number }; shadow: { centre: Vec3; half: { x: number; y: number }; sunDistance: number } }
runtime.windowFrame: WindowFrame | null   // written each frame by WindowScene, read by Sky and Lights
// ui/windowOffer.ts (entry from Task 4, via Hud; keep it to this one function)
export function canOfferWindowView(hoverFine?: boolean, w?: number, h?: number): boolean;   // defaults: the media query, screen.width, screen.height
// scene/windowSwitch.ts (WorldCanvas chunk)
export function enterFromDeepLink(search: string, offer?: boolean): boolean;   // ?window and offer (default canOfferWindowView()) → setWindowView(true)
export function windowViewFailed(): void;                                       // setWindowView(false); announceCard("Window view couldn't load", "")
// daylight.ts (moved from Lights.tsx unchanged)
export const SUN_DIR: THREE.Vector3, SUN_AXIS_X: THREE.Vector3, SUN_AXIS_Y: THREE.Vector3;
// window/feed.ts (read by the UI)
export interface WindowFeed { live: boolean; mon: Monitor; target: Rect; shown: Rect; posKnown: boolean; zoomOff: boolean; fills: boolean; ezra: { x: number; y: number }; islands: Array<{ id: string; x: number; y: number; r: number }> }   // monitor px
export const windowFeed: WindowFeed;
export function resetFeed(): void;
// window/frame.ts
export function windowFrameFor(fit: Fit, now: number, out?: WindowFrame): WindowFrame;
export function shadowBox(points: Vec3[]): WindowFrame["shadow"];
// window/drive.ts
export type EzraRuntime = Pick<typeof runtime, "player" | "heading" | "seated" | "standUp" | "ride" | "speed" | "moving" | "animPhase" | "landTimer" | "airTime" | "teeter" | "stepOffset" | "dropping" | "hidden" | "cameraPos">;
export function driveEzra(rt: EzraRuntime, j: Journey, pose: EzraPose, rides: Map<number, Ride>): void;
export interface EzraSnapshot { /* deep copies of every EzraRuntime field */ }
export function snapshotEzra(rt: EzraRuntime): EzraSnapshot;
export function restoreEzra(rt: EzraRuntime, s: EzraSnapshot): void;
// window/WindowScene.tsx: export function WindowScene(); export default WindowScene
```

- [ ] **Step 1: Write the failing store, offer and switch tests.**
  - **`store.test.ts`:**
    - From Play, with the map, bot and workshop open, `setWindowView(true)` gives mode `"tour"`, all three closed, and `windowView` true.
    - `setMode("play")` then leaves the mode at `"tour"`.
    - `setWindowView(false)` gives `windowView` false with the mode still `"tour"`.
    - A second identical call notifies no subscriber.
  - **`windowOffer.test.ts`:**
    - `canOfferWindowView(true, 1024, 700)` is true;
    - `(true, 1023, 700)` and `(true, 1024, 699)` are false;
    - `(false, 1920, 1080)` is false.
  - **`windowSwitch.test.ts`**, with `announceCard` mocked:
    - `enterFromDeepLink("?window", true)` returns true and turns the flag on;
    - `("?window", false)` and `("?stop=3", true)` return false and leave it off;
    - `windowViewFailed()` turns it off and calls `announceCard("Window view couldn't load", "")`.

- [ ] **Step 2: Run them to make sure they fail, implement, and run them to make sure they pass.** Run: `npm test -- src/world/state/store.test.ts src/world/ui/windowOffer.test.ts src/world/scene/windowSwitch.test.ts`. Expected: FAIL, then PASS.

- [ ] **Step 3: Write the failing `frame.test.ts`, `drive.test.ts` and `feed.test.ts`.**
  - **`frame.test.ts`**, with the real layout and `fitMonitor` at 1920×1080 and 1080×1920:
    - every point in `fit.points` has a fog factor `(d − fog.near)/(fog.far − fog.near) ≤ 0.2`, where `d` is the distance from `fit.position`;
    - `fog.near = dist + 6` and `fog.far = dist + 150`;
    - `cloudFade.near = dist − 10` and `cloudFade.far = min(dist + 140, dist·cos(WINDOW_PITCH) + 204)`;
    - `cloudCentre` is the target's xz;
    - every fit point lies inside `shadow`:
      - `|(p − centre)·SUN_AXIS_X| ≤ half.x`, and the same for y;
      - the depth `(centre + SUN_DIR·sunDistance − p)·SUN_DIR` is in `[1, 2·sunDistance]`;
    - `now` is passed through.
  - **`drive.test.ts`**, on a fake `EzraRuntime` built with `createCharacter`, with hand-made legs:
    - A walk pose gives:
      - `ride === null`, `seated === false`, `hidden === false`;
      - the pose's `pos` and `heading`;
      - `speed` 4.5 and `moving` true;
      - `animPhase === pose.phase`;
      - `landTimer === max(0, 0.14 − sinceLanding)`.
    - A rail pose sets `runtime.ride` to `{ kind: "rail", t: tLeg, duration: t1 − t0, rail, reverse, exit, exitHeading }`. Two calls in the same leg reuse the same object, with `t` updated.
    - An arc pose sets `{ kind: "arc", t, from, to, vel, time: t1 − t0 }`, with `onGround` false and `vel.y` equal to `velY`.
    - `restoreEzra(rt, snapshotEzra(rt))` after driving brings back every field exactly, with nothing aliased to the snapshot. That includes `player.pos`, `vel`, `lastSafe`, `ride` (null) and `cameraPos`.
  - **`feed.test.ts`:** `resetFeed()` sets `live` false and empties `islands`.

- [ ] **Step 4: Run them to make sure they fail, then implement.** Run: `npm test -- src/world/window/frame.test.ts src/world/window/drive.test.ts src/world/window/feed.test.ts`. Expected: FAIL.
  - Move `SUN_DIR` and the two axes (`AXIS_X`, `AXIS_Y`) unchanged from `Lights.tsx` into `daylight.ts`, as `SUN_DIR`, `SUN_AXIS_X` and `SUN_AXIS_Y`.
  - Add to `daylight.test.ts`: `SUN_DIR` has length 1 and `y > 0`, and the axes are orthonormal.
  - `shadowBox` is the points' light-space box, padded by 2 blocks, with `sunDistance` = half its depth + 10.

  Run again. Expected: PASS.

- [ ] **Step 5: Add the switches.** Each is one guard, and nothing changes while `windowView` is false.
  - **`TourCamera.tsx`:** return at the top of `useFrame` if `windowView`. The tour stays where it was, and its opening descent waits.
  - **`CloseupCamera.tsx`:** return at the top of `useFrame` if `windowView`. Otherwise it resets `camera.near` to 0.1 every frame.
  - **`PlayerController.tsx`:** skip `frame(dt)` while `windowView`. Both `setLoop`s still run, with 0.
  - **`Minecart.tsx`:** the tour branch also requires `!world.windowView`, so the cart parks or follows `runtime.ride`.
  - **`BouncePad.tsx`:** while `windowView`, if `runtime.ride` is an arc that is not `st.flight`, and its `from` is within 0.65 (xz) and 0.3 (y) of pad `i`:
    - set `st.flight = ride`, `st.landsOn = 1 − i` and `st.squash[i] = 1`;
    - the existing end-of-arc branch then squashes the landing pad.
  - **`Sky.tsx`:**
    - CloudSea's fade becomes a `uCloudFade` vec2 uniform (default `(60, 200)`), used in place of the two GLSL constants.
    - With `runtime.windowFrame` set:
      - the centre is `cloudCentre`, and the fade is `cloudFade`;
      - the wind is `wrapTile(VIEW_R.x·WIND_SPEED·now)` and the same for z, held under reduced motion as today;
      - Daylight uses `daylightK(now)`;
      - `scene.fog` takes its near and far from the frame.
    - Without it, everything goes back to the camera, `(60, 200)`, `clock.elapsedTime` and 70/210.
  - **`Lights.tsx`:**
    - With a frame:
      - the target sits at `shadow.centre`, and the sun at `centre + SUN_DIR·sunDistance`;
      - the shadow camera bounds are `±half`, with `far = 2·sunDistance`;
      - then `updateProjectionMatrix()`.
    - On the first frame without one: restore `±SHADOW_EXTENT` and `SUN_DISTANCE + 50`, and set `scratch.started = false` so the box snaps back to the island.
  - **`InteractionController.tsx`:** no hover and no click while `windowView`. Clear the hover on entry.
  - **`useTabCycling.ts`:** `if (s.mode !== "tour" || s.windowView) return;`. The panel's own Tab must not cycle islands.
  - **`useTourNav.ts`:** `idle()` is also false while `windowView`.
  - **`MapOverlay.tsx`:** when an island is picked while `windowView`, call `setWindowView(false)` before `startTravel`.
  - **`useModeTransitions.ts` is unchanged.** Move keys ask for Play, which the store ignores, and Esc is the panel's (Task 4).
  - **`World.tsx`:**
    - `const WindowScene = lazy(() => import("@/world/window/WindowScene"))`;
    - as the last child, `{windowView && <WorldBoundary onError={windowViewFailed}><Suspense fallback={null}><WindowScene /></Suspense></WorldBoundary>}`.
  - **`WorldCanvas.tsx`:** a mount effect `useEffect(() => { enterFromDeepLink(window.location.search); }, [])`.
  - **`scripts/shot.mjs`:** `SHOT_SCREEN=WxH` passes `contextOptions: { screen: { width, height } }` to `capture`. Headless Chrome's screen is the viewport by default, so narrow rectangles would otherwise fail the desktop test.

- [ ] **Step 6: Implement `WindowScene.tsx`.** It renders nothing.
  - **On mount** (`useLayoutEffect`):
    - snapshot the camera and Ezra;
    - build the journey once, with `buildJourney(runtime.built!, runtime.layout, frontHeading(runtime.layout))`;
    - set `watch = { known: false }` and `debug = readDebug(location.search)`;
    - listen to `visibilitychange`: hidden calls `setFrameloop("never")`, and visible calls `setFrameloop("always")`.
  - **Each frame**, in `useFrame` at priority −1 (it runs before every other subscriber and does not take over rendering):
    1. `now = debug.t ?? Date.now() / 1000`.
    2. `view = readView(sampleWindow(window), watch, debug)`.
    3. If there is no fit yet, or `view.mon.key` changed:
       - `fit = fitMonitor(view.mon, layout)`;
       - `shown = { ...view.rect }`, a snap with no ease;
       - refresh `windowFeed.islands`: each island's centre, and `1.25·radius` in px.

       Otherwise, `easeRect(shown, view.rect, dt, reducedMotion)`.
    4. `applyFit(camera, fit, shown)`, then copy `fit.position` into `runtime.cameraPos`.
    5. `pose = reducedMotion ? restPose(j) : sampleJourney(j, now)`, then `driveEzra(runtime, j, pose, rides)`.
    6. `runtime.windowFrame = windowFrameFor(fit, now, frame)`.
    7. Write the feed: `live`, `mon`, `target` (`view.rect`), `shown`, `posKnown`, `zoomOff`, `fills`, and `ezra = toMonitor(fit, pos + (0, 1.9, 0))`.
  - **On unmount:**
    - `restoreCamera(camera, snap, size.width / size.height)`;
    - `restoreEzra`;
    - `runtime.windowFrame = null`;
    - `resetFeed()`;
    - `setFrameloop("always")`;
    - remove the listener.

- [ ] **Step 7: Run the whole suite, lint and build.** Run: `npm test && npm run lint && npm run build`. Expected: all green.

- [ ] **Step 8: Look at the scene.**

```bash
SHOT_SCREEN=1920x1080 npm run shot -- "?window&at=0,0,1920,1080&screen=1920x1080&t=0" .shots/window/t3-full.png 1920x1080
SHOT_SCREEN=1920x1080 npm run shot -- "?window&at=640,0,640,1080&screen=1920x1080&t=0" .shots/window/t3-middle.png 640x1080
SHOT_SCREEN=1920x1080 npm run shot -- "?window&at=0,0,1920,1080&screen=1920x1080&t=40" .shots/window/t3-t40.png 1920x1080
npm run shot -- "?stop=3" .shots/window/t3-stop3.png 1280x720
```
Open each PNG. Expected:
- **`t3-full`:**
  - ten islands from left to right, with the Workshop at the right;
  - sky and clouds on every side;
  - the far islands are not washed out by fog;
  - Ezra stands on the hero island's middle, facing the camera.
- **`t3-middle`:** the middle third of `t3-full`.
- **`t3-t40`:** Ezra is somewhere else on the route.
- **`t3-stop3`:** looks like `.shots/main/stop-3-desktop.png`.

The tour's buttons still show; Task 4 hides them.

- [ ] **Step 9: Measure the size so far.** Run: `ls -l dist/assets/index-*.js dist/assets/WorldCanvas-*.js`. Expected against `sizes-main.txt`: index ≤ +400 B, and WorldCanvas ≤ +6,000 B. Task 4 still adds about 550 B to the entry: the button, and `canOfferWindowView`, which moves into the entry once `Hud.tsx` imports it.

- [ ] **Step 10: Commit.**

```bash
git add src/world/ui/windowOffer.ts src/world/ui/windowOffer.test.ts src/world/scene/windowSwitch.ts src/world/scene/windowSwitch.test.ts src/world/window/{feed,frame,drive}.ts src/world/window/{feed,frame,drive}.test.ts src/world/window/WindowScene.tsx src/world/state/{store.ts,store.test.ts,runtime.ts} src/world/scene/{daylight.ts,daylight.test.ts,Lights.tsx,Sky.tsx,TourCamera.tsx,CloseupCamera.tsx,PlayerController.tsx,World.tsx,WorldCanvas.tsx,InteractionController.tsx,useTourNav.ts,useTabCycling.ts} src/world/scene/crossings/{Minecart.tsx,BouncePad.tsx} src/world/ui/MapOverlay.tsx scripts/shot.mjs
git commit -m "feat(window): the Window view scene: fixed camera, Ezra on the wall clock, one sky across windows"   # + your trailer
git push
```

---

### Task 4: The panel, the map, the marker and the second window

**Files:**
- Create:
  - `src/world/window/popup.ts` + `popup.test.ts`
  - `screenMap.ts` + `screenMap.test.ts`
  - `WindowView.tsx`, `ScreenMap.tsx`, `window.css`
- Modify:
  - `src/world/ui/Hud.tsx`: the button, in `.hud-tools` between the map and sound buttons.
  - `src/world/scene/WorldCanvas.tsx`: the UI slot.
  - `src/world/engine/audio/core.ts` + `core.test.ts`.

**Interfaces:**
- Consumes:
  - Task 1: `COPY`, `countLine`, `leadLine`, `placeMarker`, `openChannel`, `receive`, `prune`, `outgoing`, `HEARTBEAT_MS`, `readDebug` and `Rect`.
  - Task 3: `windowFeed`, `canOfferWindowView`, `windowViewFailed` and `setWindowView`.
  - `isTypingTarget` (`input/keyboard`).
- Produces:
```ts
// popup.ts
export const POPUP_PREFIX = "ezra-window-";
export function isWindowPopup(name?: string): boolean;               // default window.name
export interface Place { left: number; top: number; width: number; height: number }   // outer, absolute screen px
export function placeSecond(cur: Place, mon: Rect): Place & { squeezed: boolean };
export function popupUrl(href: string, p: Place): string;            // origin + pathname + "?window&place=l,t,w,h"
export function readPlace(search: string): Place | null;
export function popupFeatures(p: Place, frame: { dw: number; dh: number }): string;   // "popup=yes,left=…,top=…,width=…,height=…" (inner size = outer − frame)
// screenMap.ts
export const MAP_W = 220, MAP_H = 124;
export function mapScale(mon: { w: number; h: number }, box?: { w: number; h: number }): number;
export function toMap(k: number, r: Rect): Rect;
// core.ts
export function setMuted(next: boolean, persist?: boolean): void;   // persist defaults to true; false leaves voxel.sound alone
```

- [ ] **Step 1: Write the failing tests.**
  - **`isWindowPopup`:** `"ezra-window-k2"` is true, and `""` is false.
  - **`placeSecond` on the monitor `{0,0,1920,1080}`:**
    - `cur {100,50,800,700}` gives `{900,50,800,700, squeezed: false}`;
    - `cur {1000,50,800,700}` gives `{200,…}`, to the left;
    - `cur {200,50,1600,900}` gives `{960,0,960,900, squeezed: true}`.
  - **`placeSecond` on the monitor `{-1920,0,1920,1080}`:** `cur {-1800,0,800,600}` gives `left` −1000.
  - **`popupUrl`:** `("https://ezra.dev/?stop=3#x", {900,50,800,700})` gives `"https://ezra.dev/?window&place=900,50,800,700"`.
  - **`readPlace`:** round-trips that search, and gives `null` for `?place=1,2` and `?place=a,b,c,d`.
  - **`popupFeatures`:** `({900,50,800,700}, {dw: 16, dh: 79})` gives `"popup=yes,left=900,top=50,width=784,height=621"`.
  - **`mapScale`:** `({w:1920,h:1080})` gives `220/1920`.
  - **`toMap`:** `(0.5, {10,20,100,50})` gives `{5,10,50,25}`.
  - **`core.test.ts`:**
    - `setMuted(true, false)` leaves `localStorage` `voxel.sound` unchanged, and `isMuted()` is true;
    - `setMuted(true)` writes `"0"`.

- [ ] **Step 2: Run them to make sure they fail, implement, and run them to make sure they pass.** Run: `npm test -- src/world/window/popup.test.ts src/world/window/screenMap.test.ts src/world/engine/audio/core.test.ts`. Expected: FAIL, then PASS.
  - `placeSecond`:
    - try the right of the window first, then the left, keeping `top` within the monitor;
    - otherwise take the right half: `left = mon.x + mon.w/2`, `width = mon.w/2`, `top = mon.y`, `height = min(cur.height, mon.h)`.

- [ ] **Step 3: Build the UI.**
  - **`WorldCanvas.tsx`:**
    - `const WindowView = lazy(() => import("@/world/window/WindowView"))`;
    - return a fragment: the Canvas, then, while `windowView`, `<WorldBoundary onError={windowViewFailed}><Suspense fallback={null}><WindowView /></Suspense></WorldBoundary>`.
  - **`Hud.tsx`:**
    - render the button only when `canOfferWindowView()` (read once with `useMemo`): a `hud-icon` button with `aria-label="Window view"`, `title="Window view"` and `aria-pressed={windowView}`;
    - `disabled={!ready || !!closeupId}`, and `onMouseDown={keepFocus}`;
    - `onClick={() => setWindowView(!windowView)}`;
    - the icon is one short SVG path of two overlapping window frames, drawn like the map and sound icons. Keep it short: the entry budget is tight.
  - **`WindowView.tsx`** renders through `createPortal(…, document.body)`, above the HUD and clear of the canvas wrapper's keys.
    - **On mount:**
      - add `html.world-window`, plus `world-window-bare` when `readDebug(location.search).bare`;
      - in a popup, call `setMuted(true, false)`, and apply `readPlace` with `moveTo`/`resizeTo` when the window is more than 8 px off;
      - open the channel with a random `id`;
      - add a `keydown` listener that calls `setWindowView(false)` on Escape, unless the map is open or the target is a text field.
    - **On unmount:**
      - post `bye`, close the channel, and remove the classes, the listeners and the loop;
      - in a popup, call `window.close()`, so leaving by any route (button, Esc, panel, map pick) closes it.
    - **The panel**, top left:
      - "Window view";
      - the lead line and the count line;
      - the "Your screen" `ScreenMap`;
      - one note line: zoom, blocked or squeezed;
      - "Open a second window";
      - "Back to the tour", or "Close this window" in a popup; both call `setWindowView(false)`.
    - **Folding:** a fold button turns the panel into a "Window view" pill, and the pill unfolds it. Popups start folded: `useState(isWindowPopup())`.
    - **"Open a second window":**
      - compute `placeSecond(outer rect from screenX/screenY/outerWidth/outerHeight, windowFeed.mon)`;
      - call `window.open(popupUrl(...), POPUP_PREFIX + id, popupFeatures(...))`;
      - if it returns `null`, show `COPY.blocked`; if the placement was squeezed, show `COPY.squeezed`.
    - **The marker:** a small tag with an arrow.
    - **One `requestAnimationFrame` loop** writes the DOM through refs:
      - nothing shows until `windowFeed.live`;
      - lead and count text are written only when they change;
      - the zoom note;
      - `prune` the peers, and post our rectangle when `outgoing` says so, in absolute coordinates: `mon.x + target.x`, …;
      - the map: monitor outline, islands, our rectangle highlighted, peers with the same `mon` key, and Ezra's dot;
      - the marker: `placeMarker` with:
        - Ezra in window px: `ezra − shown`;
        - the view: `innerWidth`/`innerHeight`;
        - the tag's measured size;
        - the peers' rectangles in window px;
        - avoiding the panel's and `.hud-tools`' boxes.
    - **A `setInterval(HEARTBEAT_MS)`** keeps posting while the frame loop is throttled.
    - **Visibility and peers:**
      - `pagehide` and `visibilitychange` to hidden post `bye`;
      - becoming visible posts the rectangle again;
      - a new window is answered at once.
  - **`window.css`:**
    - `html.world-window, html.world-window body { overflow: hidden; }`;
    - under `html.world-window`, hide `.hud-bar, .hud-steps, .hud-hint, .title-card`;
    - under `html.world-window-bare`, hide `.hud` and every Window view element;
    - style the panel, pill, map and marker in the look of the existing HUD cards: copy their colours, radius and font from `world.css`;
    - z-index above `.hud` (10); the panel stays clear of `.hud-tools`.

- [ ] **Step 4: Run the whole suite, lint and build.** Run: `npm test && npm run lint && npm run build`. Expected: all green.

- [ ] **Step 5: Look at the panel.**

```bash
SHOT_SCREEN=1920x1080 npm run shot -- "?window&at=560,240,800,600&screen=1920x1080&t=0" .shots/window/t4-small.png 800x600
SHOT_SCREEN=1920x1080 npm run shot -- "?window&at=0,0,1920,1080&screen=1920x1080&t=0" .shots/window/t4-full.png 1920x1080
```
Expected:
- **`t4-small`:**
  - a panel at the top left with "Window view", "Drag this window around your screen." and "Only this window";
  - the map: the monitor, ten dots, this window, and Ezra;
  - both actions;
  - the marker "Ezra" at the edge toward the hero island;
  - no ‹ ›, no hint and no Play button, while the map and sound buttons are still there.
- **`t4-full`:** the lead reads "Make this window smaller, then drag it around your screen."

- [ ] **Step 6: Measure the size.** Run: `ls -l dist/assets/index-*.js dist/assets/index-*.css dist/assets/WorldCanvas-*.js`. Expected against `sizes-main.txt`:
  - index ≤ +1,000 B;
  - the index CSS is unchanged;
  - WorldCanvas ≤ +6,000 B.

  If the index is over, shorten the button's icon and attributes first.

- [ ] **Step 7: Commit.**

```bash
git add src/world/window/{popup,screenMap}.ts src/world/window/{popup,screenMap}.test.ts src/world/window/{WindowView,ScreenMap}.tsx src/world/window/window.css src/world/ui/Hud.tsx src/world/scene/WorldCanvas.tsx src/world/engine/audio/{core.ts,core.test.ts}
git commit -m "feat(window): the Window view panel, screen map, marker and second window"   # + your trailer
git push
```

---

### Task 5: Debug probe, the checks the spec asks for, and the note for Ezra

**Files:**
- Modify:
  - `src/world/window/WindowScene.tsx`: the probe.
  - `docs/brief-fitur-baru.md`: a new section 11, right after section 10.
- Create: `scripts/window-shots.mjs`, `scripts/lib/pixels.mjs`

**Interfaces:**
- Consumes: `openCapture` and its `shot` options from `scripts/lib/capture.mjs`, which accepts `contextOptions`; the journey and fit inside `WindowScene` (Task 3).
- Produces:
```ts
// only when debug.at is set
window.__windowView = { duration: number; ezraAt(t: number): { x: number; y: number }; ezraNow(): { x: number; y: number } };   // Ezra's head in monitor px
// scripts/lib/pixels.mjs: a headless Chrome page with a 2D canvas, no new dependency
export async function openPixels(): Promise<{ meanDiff(a: string, b: string, box?: { x: number; y: number; w: number; h: number }): Promise<number>; composite(parts: Array<{ file: string; x: number; y: number }>, w: number, h: number, out: string): Promise<string>; crop(file: string, box: object, out: string): Promise<string>; close(): Promise<void> }>;   // meanDiff: mean absolute difference per channel, 0..255
```

- [ ] **Step 1: Add the probe and the scripts.**
  - Add the probe in `WindowScene.tsx`, removed again on unmount.
  - Add `scripts/lib/pixels.mjs` and `scripts/window-shots.mjs`.
  - The shots script:
    - serves `dist/` with `vite preview`, as `shoot-stops.mjs` does;
    - writes to `.shots/window/`;
    - runs the checks below and prints one line per check: the value, the limit, and PASS or FAIL;
    - honours `SHOT_SETTLE_MS`;
    - after each shot, checks that the canvas's backing width equals its CSS width. If it does not, quality dropped under SwiftShader: retake once, then report.

- [ ] **Step 2: Run the checks.** Run: `npm run build && node scripts/window-shots.mjs`. Expected: every line PASS.
  1. **Seams.** All shots `bare`, `t=30`, `screen=1920x1080`.
     - Shoot the full rect `0,0,1920,1080`, the thirds `0,0,640,1080`, `640,0,640,1080` and `1280,0,640,1080`, and the small rect `560,240,800,600`.
     - The composite of the thirds against the full shot: mean ≤ 2.
     - Inside ±3 px of x = 640 and x = 1280: ≤ 4.
     - The small rect against the same crop of the full shot: ≤ 2.
  2. **Ezra crossing.**
     - From the full page's probe, find `t*`: the first `t`, stepping 0.02 s, at which `ezraAt(t).x` crosses 960.
     - Shoot the halves `0,0,960,1080` and `960,0,960,1080`, and the full rect, at `t*`.
     - The composite against the full shot, in a 160×200 box around `ezraAt(t*)`: ≤ 4.
     - Open the composite: Ezra is split by the seam and lined up.
  3. **Two windows.** Open two pages in one browser context, not bare: `at=0,0,960,1080` and `at=960,0,960,1080`, at a `t` where `ezraAt(t).x` lies in (1100, 1800).
     - Within 3 s, both `.wv-count` read "2 windows, one world".
     - The left page's marker reads "Ezra is in your other window"; the right page has no marker.
     - Close the right page: within 3.5 s the left page reads "Only this window".
  4. **Second window.** Click "Open a second window".
     - A new page opens:
       - its URL contains `?window&place=`;
       - `window.name` starts with `ezra-window-`;
       - it shows the folded pill, and once unfolded it offers "Close this window";
       - its sound button has `aria-pressed="false"`.
     - The opener's `localStorage["voxel.sound"]` is unchanged.
     - Clicking "Close this window" closes the page.
     - With `window.open = () => null`, a click shows exactly "Your browser blocked the new window. Allow pop-ups for this site, then try again."
  5. **Tour and Play unchanged.**
     - Run `npm run shots`: each `.shots/stop-*.png` against `.shots/main/` has mean ≤ 3.
     - At `?stop=3`:
       - click `[aria-label="Window view"]`, wait 2 s, press Escape, wait 3 s, then shoot; against `main`'s `stop-3-desktop` the mean is ≤ 3;
       - then KeyW adds `html.world-playing`, and Escape removes it.
  6. **Reduced motion.** With `reducedMotion: "reduce"` and no `t`, two `ezraNow()` reads 2 s apart are equal, and equal to the hero middle's monitor px.
  7. **Desktop only.** In a phone context (520×940, `hasTouch`, `isMobile`):
     - there is no `[aria-label="Window view"]`;
     - `?window` leaves `html` without `world-window`.

  If a pair goes over its limit, check first whether one shot dropped quality. Then look at the two PNGs side by side before calling it a seam.

- [ ] **Step 3: Measure the sizes and the chunk graph.**

```bash
ls -l dist/assets > .superpowers/window-view/sizes-branch.txt
for c in index WorldCanvas; do echo "$c:"; grep -o 'from"\./[^"]*"' dist/assets/$c-*.js | sed -E 's/-[A-Za-z0-9_-]{8}\.js"$//' | sort -u; done > .superpowers/window-view/imports-branch.txt
diff .superpowers/window-view/imports-main.txt .superpowers/window-view/imports-branch.txt
```
Expected:
- `index-*.js` ≤ main + 1,000 B;
- `WorldCanvas-*.js` ≤ main + 6,000 B;
- `index-*.css` the same size;
- `diff` prints nothing, meaning no new chunk is statically imported by the entry or by WorldCanvas.

Write down the Window view chunks' sizes: WindowView, WindowScene, any shared chunk, and the CSS.

- [ ] **Step 4: Write section 11 of `docs/brief-fitur-baru.md`.**
  - Write it in Indonesian, in the form of section 10 ("Nomor 23 sudah dibangun, belum tayang").
  - Title: "## 11. Nomor 13 sudah dibangun, belum tayang (17 Des 2026)".
  - It covers:
    - **Isinya**, in plain words.
    - **Yang benar-benar diuji**, with the numbers from Steps 2–3: the seam differences, the sizes against `main`, and the journey's length.
    - **Yang belum diuji**:
      - dragging a real window;
      - two real windows;
      - page zoom;
      - two monitors;
      - Firefox;
      - Safari.
    - **Cara menyalakannya**: merge, then deploy. The build needs the three `VITE_EMAILJS_*` values.

- [ ] **Step 5: Run the whole suite, lint and build, commit, and check that nothing is left.**

```bash
npm test && npm run lint && npm run build
git add src/world/window/WindowScene.tsx scripts/window-shots.mjs scripts/lib/pixels.mjs docs/brief-fitur-baru.md
git commit -m "feat(window): headless checks for seams, two windows and sizes; note for Ezra"   # + your trailer
git push
git status --short && git log origin/feat/window-view..
```
Expected:
- nothing to commit and nothing unpushed;
- the report lists the check lines, the sizes, and the not-checkable list.

---

## Self-review

- **Spec coverage:**
  - Calls 1 and 3 (the fit, the gap) → Tasks 1 and 3.
  - Calls 2 and 4 (Ezra leaves; the shared-clock journey) → Tasks 2 and 3.
  - Call 5 (the fixed camera, pausing and resuming) → Task 1 (snapshot) and Task 3.
  - Call 6 (the button, desktop only, `?window`) → Tasks 3 and 4.
  - Calls 7 and 8 (the panel, the second window, the blocked note) → Task 4.
  - Call 9 (the finder) → Tasks 1 and 4.
  - Call 10 (sound) → Task 4.
  - Calls 11, 12 and 13 (zoom, monitors, position unknown) → Task 1.
  - Call 14 (ease, reduced motion) → Tasks 1, 2 and 3.
  - Call 15 (lazy loading, hidden windows) → Tasks 3 and 4.
  - Call 16 (the backdrop) → Task 3.
  - Call 17 (the hidden tour UI) → Task 4.
  - Constraints and "must be checked" → Task 5.
- **Not covered on purpose:** dragging a real window, two real windows, page zoom, two monitors, Firefox and Safari. These are reported as not checkable headless.
