# Tilt and shake (#21) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On a phone with a motion sensor, the world reacts to the phone in your hand. Tilt it and the balls roll, flowers and Ezra lean, lanterns swing and clouds drift. Shake it for a small quake. Turn it upside down and loose things float up. Desktop is unchanged, apart from a new ball on the hero island.

**Architecture:**
- **One shared signal.** `tilt` in `src/world/state/tilt.ts` sits in the WorldCanvas chunk and stays at zero unless something is sensed. World objects read it in the frame callbacks they already have, one short hook each.
- **One lazy chunk, `Tilt-*.js` + `Tilt-*.css`.** Everything else lives in `src/world/tilt/`. It loads only where `canTilt()` allows it, and only after the world is ready. The module `Tilt.tsx` has two mount points:
  - `TiltScene` (default export) is mounted inside the Canvas by `World.tsx`. It runs the phone's lifecycle, turns sensor readings into the signal each frame, fires the quake and flip effects, and adds the camera tremble.
  - `TiltChip` is mounted by `WorldCanvas.tsx` beside the Canvas and portalled to `<body>`. It is mounted only where Apple's permission popup exists.
- **Pure maths, each in its own `.ts` with tests:**
  - `sensor.ts`: readings → relative tilt in the screen's frame, upside down, shake;
  - `motion.ts`: the signal, frame by frame;
  - `float.ts`: a ball's float and return;
  - `phone.ts`: listening, asking, a hidden tab, and the chip's rules.

**Tech Stack:** React 19, TypeScript strict (`verbatimModuleSyntax`, `erasableSyntaxOnly`), React Three Fiber v9, three 0.186, zustand, Vite 7, Vitest (node environment), and playwright-core for the headless checks.

**Spec:** `docs/superpowers/specs/2026-12-18-tilt-and-shake-design.md`. The model to port from is `docs/previews/21/index.html`: `readTilt`, `flipCheck`, `onOri`, `onMot` (sign vote, shake peaks), `quake`, `stepBall`'s float state and the camera tremble in `frame`. The spec changes one thing in it: the rest angle now follows the phone on its own.

## Global Constraints

- Branch `feat/tilt-shake`. Never deploy, never touch `main`, and never print or commit `.env.local`.
- **Size limits**, measured against `main` built the same way, with the three `VITE_EMAILJS_*` values. The branch holds only docs on top of `main`, and on 18 Dec it measured:
  - `index-*.js` 98,165 B, `WorldCanvas-*.js` 224,704 B, `index-*.css` 18,626 B;
  - static imports: `index` imports `vendor-react`, and `WorldCanvas` imports `index, mine, vendor-r3f, vendor-react, vendor-three`.

  The limits:
  - the entry chunk `index-*.js` may grow by at most 1 kB raw (1,000 B);
  - `WorldCanvas-*.js` may grow by at most 3 kB raw (3,000 B);
  - `index-*.css` stays the same size.
- **Lazy only.** Sensor reading, the chip and the effect logic load only on a `pointer: coarse` device with a motion sensor. Desktop downloads none of it.
- **The chunk rule.** Neither the entry nor the WorldCanvas chunk may import a `src/world/tilt/` module, except with `import type`. `Tilt.tsx` is reached only through `import()` from `World.tsx` and `WorldCanvas.tsx`.
- **When it is off:**
  - under reduced motion (`world.reducedMotion`): no listening and no chip;
  - while the tab is hidden: no listening, and it starts again when the tab is visible.
- **Tour and Play are unchanged** when the phone is still, and unchanged on desktop, except for the hero island's new ball. On desktop, in Play, the new ball can be kicked like the plaza ball.
- **No way to get stuck.** A quake or a flip never leaves a panel, the camera or Ezra in a broken state, and every floated object comes back.
- **Cheap.** No allocations per frame in new code. The low quality tier gets fewer effects (Note 14).
- **Privacy.** Readings stay on the phone; nothing is sent anywhere.
- **Sound** respects mute and reuses an existing sound. No new audio files.
- **Copy** is in English. The chip reads exactly "Tilt your phone — tap to turn on".
- **Dependencies:** no new runtime dependency, and no physics engine.
- **House rules** for the world code:
  - logic lives in `.ts` files, each with a `*.test.ts` beside it;
  - a `.tsx` file exports only components;
  - tests run in node, so fake whatever they need;
  - British spelling, comments say why, and exports carry JSDoc;
  - animate through refs, and never call `setState` per frame.
- **Every task ends the same way:**
  - `npm test`, `npm run lint` and `npm run build` all pass (run `npm test` from PowerShell if Git Bash fails);
  - commit by exact paths, with the message `feat(tilt): …` and your own session's `Co-Authored-By` trailer;
  - `git push`.
- Tasks run strictly in order, one at a time. 1 kB means 1,000 B.

## Notes on the spec (decisions the builder was left)

1. **Who gets it.** `canTilt()` needs all of these:
   - `matchMedia("(pointer: coarse)")` matches;
   - `isSecureContext`;
   - `!world.reducedMotion`;
   - `DeviceMotionEvent` or `DeviceOrientationEvent` exists.

   It returns `"ask"` when either constructor has a `requestPermission` function (iPhone, iPad), and `"listen"` otherwise. `TiltScene` mounts once `ready` is true; on `"ask"`, `TiltChip` mounts too.
2. **Rest angle.**
   - Both roll and pitch follow the phone with a time constant of 9 s.
   - The dead zone is 2.5°, and full tilt is 26° past it (the preview's `DEAD` and `MAXD`).
   - The rest angle snaps to the current reading:
     - on the first reading;
     - when the screen's rotation angle changes;
     - after a gap of more than 5 s between readings (a tab coming back);
     - 0.5 s after a flip ends.
   - Goal 4's "settles to calm within a couple of seconds" is read this way: a hand's tremor stays inside the dead zone, and the 8/s smoothing settles within about 2 s. A deliberate change of posture settles on the 9 s constant, as the Behaviour details ask. The real-phone test judges both.
3. **Upside down** means the top of the *screen*, after mapping through the screen's rotation, points at the floor:
   - it starts when the screen-frame `y` of gravity is above 0.7 for 250 ms;
   - it ends when that `y` is below 0.3 for 250 ms.
4. **Shake.** The preview's numbers: linear-acceleration peaks above 12 m/s², at least 60 ms apart, three of them within 900 ms. The cooldown is 3 s, where the preview used 1.5 s, so the title's rebuild (about 3 s) finishes before the next quake.
5. **iPhone, later visits.**
   - `TiltScene` listens first. If readings arrive within 1 s (Safari still remembers the grant), no chip is shown. Otherwise the chip shows again.
   - `requestPermission` is called only from a tap on the chip.
   - Denied, or ×, writes `localStorage["voxel.tilt"] = "off"`. Unanswered writes nothing, so the chip shows on the next visit.
6. **Flowers** lean through the shared wind material, with no split from the merged mesh. A `uLean` uniform shears every swaying block whose centre sits below one block, in proportion to its height. Tree crowns (higher) do not lean. This reaches every island's low swaying blocks, a small addition.
7. **Lanterns.** Petak Umpet's two lanterns swing toward the downhill side by the lean spring, on top of their sway. The plaza and Workshop lamps stay fixed.
8. **Ezra.** His body group, which pivots at the feet, leans by 0.25 × the lean spring, capped at 0.1 rad. This applies seated too. His movement and collisions are untouched.
9. **Clouds.** The tour's drift gains `1.5 × (tilt.x, tilt.z)` blocks/s. Window view's drift is untouched.
10. **Balls.**
    - **Rolling.** On the ground, a ball gets a sloped gravity of `BALL.gravity × 0.5 × slope`. Below a slope of 0.08 (about 4.6°), a resting ball stays put whatever the frame rate.
    - **The hero ball.** `PlazaBall.tsx` becomes `IslandBall.tsx` (same look), with homes `PLAZA.ball = { x: 1.6, z: 1.6 }` (as today) and `HERO.ball = { x: -2.6, z: 2.2 }`.
    - **Why that spot.** On 18 Dec the real world measured:
      - the ball rests exactly there;
      - it is 3.08 blocks from Ezra's seat (local (−2, 5.22)) and 3.41 from the landing column (0, 0);
      - its NDC at stop 0 is (−0.02, −0.32) on desktop and (−0.44, −0.31) in the portrait frame.
11. **The quake:**
    - the camera trembles 0.12 blocks, decaying as e^(−4t), for 0.8 s;
    - 6 leaves fall from each tree within 45 blocks of the camera (3 on the low tier);
    - perched birds take off, and fly back after 14 s, as their code already does;
    - the hero's title scatters at 0.45 power and rebuilds through its existing simulation;
    - balls on the ground hop;
    - the lean spring is kicked;
    - the sound is the existing `"whump"`.
12. **Calm.** While a closeup, the map, the bot chat or the Workshop panel is open, there is no quake and no flip, and tilt is scaled by 0.35. A shake in that state is dropped, not queued.
13. **The float.**
    - **Timing.** `lift` ramps from 0 to 1 over 1.5 s and from 1 to 0 over 3 s, smoothstepped. It ends after at most 12 s upside down, and turning upright re-arms it.
    - **Balls** rise 3 blocks from where they were, then come down onto their home.
    - **Butterflies** rise 4 to 6 blocks.
    - **Leaves** rise as particles (gravity −3). When the phone is upright again, leaves drift down from above the crowns. Leaves float only on the high tier.
14. **Low tier:** half the quake's leaves, and no floating leaves. Everything else stays, because it is cheap by construction.
15. **The chip:**
    - text "Tilt your phone — tap to turn on", with a 16 px phone outline before it (one SVG path, `aria-hidden`);
    - a × button with `aria-label="Don't show this again"`;
    - `.hud-chip` styling, centred, `bottom: calc(max(20px, env(safe-area-inset-bottom)) + 128px)`, `z-index: 11`.
16. **Trying it on a real phone.** `wrangler.jsonc` has `preview_urls: true`, so Ezra tries a Worker preview version. No `?tilt` flag is built.
17. **The debug probe.** `window.__tilt` exists only with `?tiltprobe` in the URL, for the headless checks.

## Review Focus

1. **The screen rotates mid-session** (portrait to landscape, or the visitor lies on their side). Expected: there is no spike. The first reading in the new rotation retakes the rest, so tilt is 0 right after, and downhill stays downhill on screen. Test in Task 1 (`sensor.test.ts`).
2. **Storage is blocked** (private browsing: `localStorage` is null or throws). Expected: the chip still shows, and tapping or dismissing it throws nothing. It simply shows again next visit. Test in Task 2 (`phone.test.ts`).
3. **Events carry nulls, or there is motion only.** Some phones send `beta: null` orientations, motion without `accelerationIncludingGravity`, or only `devicemotion`. Expected:
   - nulls are not data, so the 2 s rule still turns tilt off;
   - a motion-only phone still tilts.

   Tests in Task 1 (`sensor.test.ts`, motion-only) and Task 2 (`phone.test.ts`, nulls).
4. **The tab comes back after minutes, or one frame is very long.** Expected: no jump.
   - The rest retakes after a gap of more than 5 s.
   - `stepTilt` clamps `dt` to 0.1 s and stays finite.
   - The float's time limit counts only time spent upside down.

   Tests in Task 1 (`sensor.test.ts`, `motion.test.ts`).
5. **The phone flips while a ball is in the air, or already falling off the island.** Expected: the ball is caught, floats, and comes down exactly on its home, and is never left held. Test in Task 1 (`float.test.ts`).

## File map

Paths under `tilt/` are in `src/world/tilt/`. Paths under `ball/`, `critters/` and `islands/` are in `src/world/scene/`.

| File | Responsibility | Task |
|---|---|---|
| `state/tilt.ts` | the shared signal, `canTilt`, `ezraLean` (WorldCanvas chunk) | 1 |
| `tilt/sensor.ts`, `tilt/motion.ts`, `tilt/float.ts` | readings → tilt, flip and shake; the signal per frame; a ball's float | 1 |
| `ball/ball.ts` | the sloped gravity, and a held ball | 1 |
| `tilt/phone.ts`, `tilt/Tilt.tsx`, `tilt/tilt.css` | the lifecycle, the chip, the lazy scene, the probe | 2 |
| `ball/IslandBall.tsx` (renamed from `PlazaBall.tsx`), `islands/layouts.ts`, `scene/World.tsx`, `scene/WorldCanvas.tsx` | two balls, the two lazy mounts | 2 |
| `islands/shared/wind.ts`, `scene/Sky.tsx`, `islands/PetakUmpet.tsx`, `scene/Ezra.tsx` | flowers, clouds, lanterns, Ezra | 2 |
| `islands/voxelTitleSim.ts`, `islands/VoxelTitle.tsx`, `islands/Hero.tsx`, `critters/{Critters.tsx,Ambient.tsx,places.ts}`, `engine/particles/particles.ts` | the quake and float hooks | 3 |
| `scripts/tilt-shots.mjs`, `docs/brief-fitur-baru.md` | the headless checks, and the note for Ezra | 3 |

---

### Task 1: The tilt maths and the shared signal

**Files:**
- Create:
  - `src/world/state/tilt.ts`, `tilt.test.ts`;
  - `src/world/tilt/sensor.ts`, `sensor.test.ts`;
  - `src/world/tilt/motion.ts`, `motion.test.ts`;
  - `src/world/tilt/float.ts`, `float.test.ts`.
- Modify: `src/world/scene/ball/ball.ts`, `ball.test.ts`.

**Interfaces:**
- Consumes: `Vec3` (`engine/types`), `useWorld` (`state/store`).
- Produces:
```ts
// state/tilt.ts (WorldCanvas chunk)
export interface TiltSignal {
  x: number; z: number;         // world slope: unit downhill xz × sin(angle); 0 when nothing is sensed
  leanX: number; leanZ: number; // radians, world xz: rooted things lean toward it, hanging things swing toward it
  lift: number;                 // 0..1, smoothstepped: how far loose things have floated up
  lifting: boolean;             // loose things should be up (lift follows)
  quakes: number;               // quakes since load; objects remember the count they last reacted to
  balls: Array<{ ball: Ball; home: Vec3 }>;   // registered for the float (Task 3)
}
export const tilt: TiltSignal;
export type TiltKind = "listen" | "ask";
export interface TiltEnv { coarse: boolean; secure: boolean; reduced: boolean; motion?: { requestPermission?: unknown }; orientation?: { requestPermission?: unknown } }
export function canTilt(env?: TiltEnv): TiltKind | null;      // env defaults to the browser's (null outside one)
export const EZRA_LEAN = { gain: 0.25, max: 0.1 } as const;
export function ezraLean(lx: number, lz: number, heading: number, out: { x: number; z: number }): { x: number; z: number };   // x: add to body.rotation.x; z: body.rotation.z
// tilt/sensor.ts
export const SENSOR = { maxDeg: 26, deadDeg: 2.5, restTau: 9, gapMs: 5000, recalMs: 500, flipIn: 0.7, flipOut: 0.3, flipHoldMs: 250, shakeA: 12, peakGapMs: 60, peaks: 3, peakWindowMs: 900, cooldownMs: 3000, oriFreshMs: 300, oriStaleMs: 500, lowPass: 0.15, minG: 4, voteMax: 10, voteFlip: -3 } as const;
export interface Sensor { tx: number; ty: number; flip: boolean; shook: boolean; events: number; /* + internals: rest angles, angle, timestamps, gravity vectors, low-pass, vote, peak ring */ }
export function createSensor(): Sensor;
export function screenFrame(d: Vec3, angleDeg: number, out: Vec3): Vec3;     // phone frame → screen frame (x right, y up, z out)
export function readDown(s: Sensor, d: Vec3, now: number, angleDeg: number): void;   // unit gravity in the phone frame → tx, ty
export function readOrientation(s: Sensor, beta: number, gamma: number, now: number, angleDeg: number): void;
export function readMotion(s: Sensor, accG: Vec3, acc: Vec3 | null, now: number, angleDeg: number): void;
export function checkFlip(s: Sensor, now: number): void;   // once a frame
export function resumeSensor(s: Sensor): void;             // after a hidden tab
// tilt/motion.ts
export const MOTION = { smooth: 8, calm: 0.35, leanGain: 0.8, leanK: 60, leanC: 4.5, step: 1 / 120, maxDt: 0.1, quakeKick: 3, rise: 1.5, fall: 3, liftMax: 12, tremble: 0.12, trembleTime: 0.8, trembleDecay: 4 } as const;
export interface ViewAxes { rx: number; rz: number; fx: number; fz: number }
export interface TiltState { sx: number; sy: number; vx: number; vz: number; ramp: number; flipFor: number }
export function createTiltState(): TiltState;
export function viewAxes(forward: Vec3, out: ViewAxes): ViewAxes;
export function stepTilt(st: TiltState, out: TiltSignal, input: Pick<Sensor, "tx" | "ty" | "flip" | "shook">, axes: ViewAxes, calm: boolean, dt: number, rng: () => number): boolean;   // true when a quake starts
export function tremble(since: number, out: Vec3): Vec3;
export function resetSignal(out: TiltSignal): void;        // x, z, lean, lift 0; lifting false; keeps quakes and balls
// tilt/float.ts
export const LIFT_H = 3;
export interface BallLift { phase: "free" | "up" | "down"; from: Vec3; peak: number }
export function createBallLift(): BallLift;
export function stepBallLift(st: BallLift, ball: Ball, home: Vec3, lift: number, lifting: boolean): void;
// ball/ball.ts (changed)
export const BALL = { /* as today */ roll: 0.5, rollStart: 0.08 } as const;
export interface Ball { pos: Vec3; vel: Vec3; onGround: boolean; spin: number; held: boolean }
export interface BallWorld { isSolid: IsSolid; props?: ColliderSet; ramps?: RampSet; killY: number; slope?: { x: number; z: number } }
```

- [ ] **Step 1: Record the `main` baseline before any code changes.**

```bash
grep -c '^VITE_EMAILJS_' .env.local      # expect 3; never print the file itself
npm run build
mkdir -p .superpowers/tilt .shots/main
ls -l dist/assets > .superpowers/tilt/sizes-main.txt
for c in index WorldCanvas; do echo "$c:"; grep -o 'from"\./[^"]*"' dist/assets/$c-*.js | sed -E 's/-[A-Za-z0-9_-]{8}\.js"$//' | sort -u; done > .superpowers/tilt/imports-main.txt
npm run shots && cp .shots/stop-*.png .shots/main/
```
Expected: the numbers in Global Constraints, and 20 PNGs in `.shots/main/`. `.superpowers/` and `.shots/` are not tracked.

- [ ] **Step 2: Write the failing `state/tilt.test.ts`.** Use `env = (o = {}) => ({ coarse: true, secure: true, reduced: false, motion: {}, orientation: {}, ...o })`.

```ts
expect(canTilt(env())).toBe("listen");
expect(canTilt(env({ motion: { requestPermission: () => {} } }))).toBe("ask");
expect(canTilt(env({ motion: undefined, orientation: { requestPermission: () => {} } }))).toBe("ask");
for (const o of [{ coarse: false }, { secure: false }, { reduced: true }, { motion: undefined, orientation: undefined }]) expect(canTilt(env(o))).toBeNull();
const o = { x: 0, z: 0 };
ezraLean(0, 0.2, 0, o); expect(o.x).toBeCloseTo(0.05, 12); expect(o.z).toBeCloseTo(0, 12);   // facing +z, lean forward (z may be −0: no toEqual)
expect(ezraLean(0.2, 0, Math.PI / 2, o).x).toBeCloseTo(0.05, 12);      // facing +x, lean forward
expect(ezraLean(0.2, 0, 0, o).z).toBeCloseTo(-0.05, 12);               // facing +z, lean to his left (+x): top toward +x
expect(Math.hypot(...Object.values(ezraLean(0, 1, 0, o)))).toBeCloseTo(0.1, 12);   // capped
ezraLean(0, 0, 1.3, o); expect(Math.abs(o.x) + Math.abs(o.z)).toBe(0);  // desktop: nothing
expect(tilt).toMatchObject({ x: 0, z: 0, leanX: 0, leanZ: 0, lift: 0, lifting: false, quakes: 0, balls: [] });
```

- [ ] **Step 3: Write the failing `sensor.test.ts`.**
  - **Helper.** `phone(r, p)` is gravity in the phone frame for roll `r` and pitch `p` in degrees: `(sin r, −cos r·sin p, −cos r·cos p)`. Readings are at angle 0 unless stated.
  - `it("takes the first reading as rest")`: `readDown(phone(5, 45), 0)` gives `tx = ty = 0`.
  - `it("tilts right when the right edge goes down")`: after that, `phone(15, 45)` at 100 ms gives `tx ≈ 0.284` (within 0.001) and `ty = 0`. Follow first, then the difference: `k = 1 − e^(−0.1/9)`.
  - `it("tilts away when the top edge goes down")`: `phone(0, 45)`, then `phone(0, 35)` at 100 ms, gives `ty ≈ 0.284` and `tx = 0`.
  - `it("ignores a hand's tremor")`: `phone(0, 45)`, then `phone(2, 46)`, gives `tx = ty = 0`.
  - `it("caps the tilt at full")`: `phone(0, 45)`, then `phone(60, 45)`, gives `tx ≈ 1` (1e-9). Then `phone(40, 10)` gives `hypot(tx, ty) ≈ 1`.
  - `it("lets the rest follow in about 9 s")`:
    - set up: `phone(0, 45)` at 0, then `phone(10, 45)` every 50 ms from 50 ms;
    - at 9 s, `tx` is in [0.035, 0.06] (the formula gives 0.046);
    - at 13 s, `tx = 0` (it crosses the dead zone at about 12.5 s).
  - `it("maps through the screen's rotation")`:
    - the rest is `(0, 0, −1)` at 0 ms, and then `d = (0, −sin 10°, −cos 10°)` at 100 ms;
    - at angle 90 this gives `tx ≈ 0.284` and `ty = 0`;
    - at angle 0 it gives `tx = 0` and `ty ≈ −0.284`.
  - **Review Focus 1,** `it("retakes the rest when the screen rotates")`:
    - the rest is `phone(0, 45)` at angle 0, and the same vector is then read at angle 90: `tx = ty = 0`;
    - a further +10° screen roll at angle 90 gives `tx > 0.2`.
  - **Review Focus 4,** `it("retakes the rest after a gap")`:
    - `phone(0, 45)` at 0, then `phone(20, 70)` at 600,000 ms: `tx = ty = 0`;
    - but `phone(20, 45)` at 4,000 ms gives `tx > 0.5`.
  - `it("turns upside down only after a quarter second, with hysteresis")`:
    - `readOrientation(−90, 0)`, then `checkFlip` at 0 and at 260: `flip` is true, and `tx = ty = 0`;
    - `beta −30` (screen `y` 0.5) neither ends the flip nor, from upright, starts one;
    - `readOrientation(45, 0)` with `checkFlip` at 300 and 560 ends the flip;
    - a reading `(30, 10)` at 1,100 gives `tx = ty = 0`: the rest was retaken 500 ms after the flip ended.
  - `it("recognises a shake, not walking")`. The base is `accG = (0, 9.8, 0)`.
    - `acc = (15, 0, 0)` at 0, 100 and 200 ms sets `shook` on the third reading, not before.
    - With `shook` cleared, peaks at 1,000, 1,100 and 1,200 do not set it (cooldown). Peaks at 3,300, 3,400 and 3,500 do.
    - 15 at 0, 30 and 50 ms counts as one peak, so there is no shake.
    - Magnitude 6 every 500 ms for 10 s never sets it.
    - With `acc = null` and base readings every 16 ms, three single readings of `accG.x = 18`, 100 ms apart, set `shook`. The low-pass updates first, then the magnitude is `|accG − lp|`.
  - `it("learns which way the phone reports gravity")`:
    - three rounds, 100 ms apart, of `readOrientation(90, 0)` at `t`, then `readMotion((0, −9.8, 0), null)` at `t + 10` (Apple's sign);
    - after them, 40 motion-only readings 16 ms apart of `(0, +9.8, 0)`, starting at `t + 1000` (the low-pass needs them), then `checkFlip` twice 260 ms apart: `flip` is true;
    - on a fresh sensor (Android's sign), the same readings mean upright, so there is no flip.
  - **Review Focus 3,** `it("tilts from motion alone")`:
    - set up: 60 readings 16 ms apart of `accG = −9.8·phone(0, 45)`, then 60 of `−9.8·phone(10, 45)`, with no orientation readings at all;
    - `tx` is in [0.2, 0.3].
  - `it("resumes after a hidden tab")`: after `resumeSensor`, `flip` is false, no peaks are kept, and the next reading at any pose gives `tx = ty = 0`.

- [ ] **Step 4: Write the failing `motion.test.ts`.**
  - **Setup.** Axes come from `viewAxes((0, −0.5, −1))`, which gives `R = (1, 0)` and `F = (0, −1)`. Steps are 1/60 s, and `rng` is seeded.
  - `it("keeps a still phone's world exactly calm")`: 10 s with zero input leaves `x, z, leanX, leanZ, lift` all exactly 0, and `lifting` false.
  - `it("rolls downhill along the camera's axes")`:
    - after 2 s of `tx = 1`, `x ≈ sin 26° = 0.438` (0.005) and `z ≈ 0`;
    - with `viewAxes((1, −1, 0))` (`R = (0, 1)`), it gives `z ≈ 0.438`;
    - `ty = 1` gives `z ≈ −0.438`.
  - `it("keeps tilt subtle while a panel is open")`: with `calm`, `tx = 1` gives `x ≈ sin(0.35·26°) = 0.158`.
  - `it("leans with a spring")`:
    - `leanX` settles to `0.8 · x` within 0.01 by 3 s;
    - it overshoots on the way, so `leanX > 0.8·x` at some step;
    - at `dt = 0.1`, every value stays finite and `|lean| < 1`.
  - `it("starts a quake only when allowed")`:
    - `shook` returns true once, `quakes` goes 0 → 1, and `shook` is cleared;
    - `lean` then wobbles: it is non-zero at 0.2 s and back below 0.01 by 3 s;
    - with `calm` it returns false, `quakes` is unchanged and `shook` is cleared (dropped, not queued);
    - while `flip` it also returns false.
  - `it("floats and brings things back")`:
    - with `flip`, `lifting` is true, `lift = 0.5` at 0.75 s and exactly 1 at 1.5 s;
    - released, `lift = 0.5` 1.5 s later and exactly 0 at 3 s;
    - it is monotone throughout;
    - `x, z → 0` while `flip`.
  - **Review Focus 4,** `it("ends a float after 12 s and is re-armed by turning upright")`:
    - with `flip` held, `lifting` is false from 12 s and `lift` reaches 0 by 15 s;
    - one 5 s frame counts as 0.1 s;
    - `flip` false, then true again, gives `lifting` true;
    - `calm` gives `lifting` false.
  - `it("trembles briefly")`:
    - `tremble(−0.1)` and `tremble(0.8)` are `(0, 0, 0)`;
    - `tremble(0.05)` is non-zero;
    - every `|tremble(q)|` for `q` in [0, 0.8) is ≤ 0.12·√2.49.
  - `it("keeps the last axes when looking straight down")`: `viewAxes((0, −1, 0), prev)` returns `prev` unchanged.
  - `resetSignal` zeroes the values and keeps `quakes` and `balls`.

- [ ] **Step 5: Write the failing `float.test.ts` and the ball tests.**
  - **Setup for `float.test.ts`.** `home = (0, 1.25, 0)`. The ball starts at `(1, 1.25, 1)`. `lift` is stepped in 20 equal steps.
  - `it("floats the ball up from where it was")`:
    - with `lifting` true and `lift` 0 → 1, the ball ends at `(1, 4.25, 1)`;
    - `held` is true throughout, and `vel` is 0.
  - `it("brings it down onto its home and lets go")`:
    - with `lifting` false and `lift` 1 → 0, each step moves it at most `|from − home|/20 + 1e-9`;
    - at the end, `pos` equals `home` exactly, `vel` is 0, `held` is false and `phase` is `"free"`.
  - `it("turns round mid-way without a jump")`: down to `lift` 0.5, then up again. Consecutive positions are ≤ 0.2 apart, and it ends 3 above the turning point's base.
  - `it("leaves a free ball alone")`: with `lift` 0 and `lifting` false, `pos` and `vel` stay identical.
  - **Review Focus 5,** `it("catches a ball that is falling off the island")`: the ball starts at `y = home.y − 20` with `vel.y = −15`. After a full cycle it is at `home` exactly, with `held` false and `vel` 0.
  - **`ball.test.ts`**, on the existing `ground()`:
    - `it("rolls downhill, the same at 60 and 120 fps")`:
      - set up: a ball settled at `(0.5, 1.25, 0.5)`, then 1 s with `slope = { x: 0, z: -0.3 }`;
      - it moves in −z by between 0.85 and 1.2 (the formula gives 1.03), with `|Δx| < 0.01`;
      - at 1/120 s the distance is within 5% of the 1/60 s run.
    - `it("stays put on a slope below the start")`: with `slope = { x: 0.06, z: 0 }`, `pos` is unchanged after 2 s.
    - `it("holds still while held")`: a `held` ball does not move over 60 steps, `stepBall` returns `null`, and `kickBall` returns false.
    - The existing tests stay as they are. `createBall` sets `held: false`.

- [ ] **Step 6: Run them to make sure they fail.** Run: `npm test -- src/world/state/tilt.test.ts src/world/tilt src/world/scene/ball/ball.test.ts`. Expected: FAIL.

- [ ] **Step 7: Implement.** Port the preview's maths; the tests fix the rest. The decisions the tests leave open:
  - **`canTilt`'s browser env** reads `matchMedia("(pointer: coarse)")`, `isSecureContext`, `useWorld.getState().reducedMotion` and the two constructors on `window`.
  - **`ezraLean`:** `fwd = lx·sin h + lz·cos h` and `side = lx·cos h − lz·sin h`. Then `x = 0.25·fwd` and `z = −0.25·side`, scaled down to a length ≤ 0.1.
  - **`sensor.ts`:**
    - **Clocks.** Timestamps start at `−Infinity`, and "not counting" is `null`. The preview used 0 for both, which drops a peak or a flip that happens at time 0.
    - **`readDown`:** `roll = asin(sx)` and `pitch = atan2(−sy, −sz)`. The rest either snaps (Note 2) or follows with `k = 1 − e^(−Δt/9)`, the pitch through `angD`. Follow first, then take the difference against the rest, apply the dead zone, divide by 26, and cap the length at 1. Both values are 0 while `flip`, and while waiting to retake the rest.
    - **`downY`.** It is the screen-frame `y` of gravity. It comes from motion whenever motion is fresh, and from orientation only when motion is older than 300 ms. Tilt is fed from motion only when orientation is older than 500 ms.
    - **Peaks** live in a fixed array of 3, with no allocation per event.
  - **`stepTilt`:**
    1. Clamp `dt` to 0.1.
    2. Smooth toward `(tx, ty)·(calm ? 0.35 : 1)`, or toward 0 while `flip`, with `k = 1 − e^(−8 dt)`.
    3. Slope: `out = dir·sin(min(1, L)·26°)`, where `dir = (sx·R + sy·F)/L`. It is 0 when `L < 1e-4`.
    4. Quake.
    5. Lean: 1/120 s sub-steps of semi-implicit Euler, toward `0.8·(x, z)·(1 − lift)`.
    6. Float: `flipFor` resets whenever `flip` is false. The ramp is linear, and `lift = ramp²(3 − 2·ramp)`.

    `tremble` is `0.12·e^(−4q)·(sin 61q, 0.7·sin(47q + 1), sin(53q + 2))`. `viewAxes` gives `R = (−F.z, F.x)`.
  - **`stepBallLift`:**
    - **free:** on `lifting && lift > 0`, set `from = pos`, set `held`, zero `vel`, and go to **up**.
    - **up:** while `lifting`, `pos = from + (0, 3·lift, 0)` and `peak = lift`. When `lifting` ends, set `from = pos`, keep `peak`, and carry on as **down** in the same step.
    - **down:** if `lifting` comes back, set `from = pos − (0, 3·lift, 0)` and go to **up**. Otherwise `pos = home + (from − home)·lift/peak`. At `lift = 0`, snap to `home`, zero `vel`, clear `held` and `onGround`, and go to **free**.
  - **`ball.ts`:** use the previous step's `onGround`. Before the sideways move, add `22·0.5·slope·h` when `|slope| ≥ 0.08`, or when the speed is ≥ 0.03. The existing "below 0.03 stops" rule applies only when `|slope| < 0.08`.

- [ ] **Step 8: Run them to make sure they pass.** Run the Step 6 command. Expected: PASS.

- [ ] **Step 9: Run the whole suite, lint and build, then commit.**

```bash
npm test && npm run lint && npm run build
git add src/world/state/tilt.ts src/world/state/tilt.test.ts src/world/tilt/{sensor,motion,float}.ts src/world/tilt/{sensor,motion,float}.test.ts src/world/scene/ball/ball.ts src/world/scene/ball/ball.test.ts
git commit -m "feat(tilt): tilt maths: relative sensor tilt, flip and shake, the shared signal, a ball's slope and float"   # + your trailer
git push
```

---

### Task 2: The lazy phone chunk, the chip, and the world leaning with the phone

**Files:**
- Create:
  - `src/world/tilt/phone.ts`, `phone.test.ts`;
  - `src/world/tilt/Tilt.tsx`, `tilt.css`.
- Rename: `src/world/scene/ball/PlazaBall.tsx` → `IslandBall.tsx`, with `git mv`.
- Modify:
  - `src/world/scene/islands/layouts.ts`: `HERO.ball`, `PLAZA.ball`;
  - `src/world/scene/ball/ball.test.ts`;
  - `src/world/scene/World.tsx`, `src/world/scene/WorldCanvas.tsx`;
  - `src/world/scene/islands/shared/wind.ts`, `src/world/scene/Sky.tsx`, `src/world/scene/islands/PetakUmpet.tsx` (`Lanterns`), `src/world/scene/Ezra.tsx`.

**Interfaces:**
- Consumes: everything Task 1 produced; `useWorld` (`ready`, `quality`, `closeupId`, `mapOpen`, `botOpen`, `workshopOpen`); `WorldBoundary`.
- Produces:
```ts
// tilt/phone.ts
export const PHONE = { noDataMs: 2000, chipDelayMs: 1000, storeKey: "voxel.tilt", off: "off" } as const;
export const CHIP_COPY = { text: "Tilt your phone — tap to turn on", close: "Don't show this again" } as const;
export type PhoneState = "waiting" | "ask" | "on" | "off";
export interface PhoneEnv {
  target: Pick<Window, "addEventListener" | "removeEventListener">;
  doc: Pick<Document, "hidden" | "addEventListener" | "removeEventListener">;
  now(): number;                      // performance.now() in the browser
  angle(): number;                    // screen.orientation?.angle ?? window.orientation ?? 0
  storage: Pick<Storage, "getItem" | "setItem"> | null;
  ask(): Promise<boolean>;            // both requestPermission()s; true when every answer is "granted"
}
export interface Phone { readonly sensor: Sensor; state: PhoneState; listening: boolean; start(): void; allow(): Promise<void>; dismiss(): void; dispose(): void; subscribe(fn: () => void): () => void }
export function browserPhoneEnv(): PhoneEnv;
export function createPhone(kind: TiltKind, env?: PhoneEnv): Phone;
export function chipShown(state: PhoneState, ui: { closeupId: string | null; mapOpen: boolean; botOpen: boolean; workshopOpen: boolean }): boolean;
// tilt/Tilt.tsx (the lazy chunk)
export default function TiltScene(props: { kind: TiltKind }): null;
export function TiltChip(): JSX.Element | null;
// layouts.ts
HERO.ball = { x: -2.6, z: 2.2 }; PLAZA.ball = { x: 1.6, z: 1.6 };
// ball/IslandBall.tsx
export function IslandBall(props: { island: string; at: { x: number; z: number } }): JSX.Element;
// islands/shared/wind.ts
export const leanUniform: { value: THREE.Vector2 };
// probe, only with ?tiltprobe
window.__tilt = { sensor(): { state; listening; tx; ty; flip; events }; signal(): Omit<TiltSignal, "balls">; balls(): Array<{ held: boolean; pos: Vec3; home: Vec3 }>; screen(p: Vec3): { x: number; y: number }; title: Vec3 };
```

- [ ] **Step 1: Write the failing `phone.test.ts`.**
  - **The fake env.**
    - `target` and `doc` record their listeners in maps, and `fire(type, e)` calls them.
    - `now = () => Date.now()` under `vi.useFakeTimers()`, and `angle = () => 0`.
    - `storage` is a `Map`-backed object.
    - `ask` is a `vi.fn` that resolves as each test says.
  - `it("listens on Android and goes quiet without data")`:
    - `start()` adds both listeners, and `state` is `"waiting"`;
    - with no event, at 2,000 ms `state` is `"off"`, both listeners are removed and `listening` is false.
  - `it("turns on with the first reading")`: an orientation `{ beta: 40, gamma: 0 }` at 500 ms gives `"on"`, and it is still `"on"` at 5,000 ms.
  - **Review Focus 3,** `it("does not count nulls as data")`: `{ beta: null, gamma: null }`, and motion without `accelerationIncludingGravity`, at 500 ms. At 2,000 ms it is `"off"`, and `sensor.events` is 0.
  - `it("asks on iPhone only from the chip")`:
    - `kind "ask"`: `"waiting"`, then `"ask"` at 1,000 ms;
    - `ask` has not been called;
    - `allow()` with `ask → true` gives `"waiting"`;
    - a reading then gives `"on"`;
    - nothing is stored.
  - `it("remembers a no")`. Each of these gives `"off"`, sets `storage[voxel.tilt] = "off"` and removes the listeners:
    - `ask → false`;
    - `ask` rejecting;
    - `dismiss()`, which also leaves `ask` uncalled.
  - `it("skips the chip when the grant is remembered")`: a reading at 400 ms gives `"on"`, and `state` is never `"ask"`.
  - `it("stays off after a no")`: with `"off"` stored, `start()` gives `"off"` and adds no listener.
  - `it("asks once for two quick taps")`: two `allow()` calls before `ask` resolves call `ask` once.
  - `it("stops while the tab is hidden")`:
    - `doc.hidden = true` and `visibilitychange` remove the listeners, and `listening` is false;
    - `doc.hidden = false` adds them back;
    - the next reading at a different pose gives `sensor.tx = sensor.ty = 0`.
  - **Review Focus 2,** `it("works with storage blocked")`. With `storage: null`, or with `getItem` and `setItem` throwing:
    - the chip shows (`"ask"`);
    - `dismiss()` and a denied `allow()` throw nothing and end `"off"`.
  - `it("notifies on every change")`: `subscribe` is called on each state change, and its returned function unsubscribes.
  - `chipShown`:
    - true only for `"ask"` with nothing open;
    - false with `closeupId`, `mapOpen`, `botOpen` or `workshopOpen` set.
  - `CHIP_COPY.text` equals `"Tilt your phone — tap to turn on"`.

- [ ] **Step 2: Run it to make sure it fails, implement `phone.ts`, and run it to make sure it passes.** Run: `npm test -- src/world/tilt/phone.test.ts`. Expected: FAIL, then PASS.
  - Readings:
    - orientation with numeric `beta` and `gamma` calls `readOrientation`;
    - motion with all three `accelerationIncludingGravity` values calls `readMotion`, with `acceleration` only when all three of its values are numbers.
  - Every storage access is in `try`/`catch`.
  - `browserPhoneEnv().ask` runs `Promise.all` over whichever of the two `requestPermission` functions exist.

- [ ] **Step 3: Write the failing hero-ball test in `ball.test.ts`.** Extend "in the built world" to both balls, using `PLAZA.ball` and `HERO.ball` from `layouts.ts`. For the hero ball, with the seat as `World.tsx` finds it (`findSeat` toward `tourStopFor(hero).camera`):
  - it rests within 0.05 of its home after 4 s;
  - it is ≥ 2.5 blocks (xz) from the seat and from `landingColumn(built.blocked, hero, centre)`;
  - its NDC through a `PerspectiveCamera(TOUR_FOV, …)` posed at `tourStopFor(hero)` (aspect 16/9) and at `portraitStop(hero, base, 520/940)` lies within ±0.8;
  - `kickBall(b, { x: home.x − 0.45, y: frameY, z: home.z }, { x: 4.5, y: 0, z: 0 })` is true.

  Run it: FAIL. Add `ball` to `HERO` and `PLAZA` in `layouts.ts`, and run it again: PASS.

- [ ] **Step 4: Build the lazy chunk and its mounts.**
  - **`World.tsx`:**
    - `const TiltScene = lazy(() => import("@/world/tilt/Tilt"))`;
    - a small `TiltSlot` component reads `ready` itself, so `World` does not re-render when the world becomes ready;
    - it reads `kind` once with `useState(canTilt)`;
    - while ready and `kind`, it renders `<WorldBoundary onError={noop}><Suspense fallback={null}><TiltScene kind={kind} /></Suspense></WorldBoundary>`;
    - it is the **last** child, after the Window view slot, so its priority-0 frame runs after every camera;
    - replace `<PlazaBall />` with `<IslandBall island="web-plaza" at={PLAZA.ball} />` and `<IslandBall island="hero" at={HERO.ball} />`.
  - **`WorldCanvas.tsx`:**
    - `const TiltChip = lazy(() => import("@/world/tilt/Tilt").then((m) => ({ default: m.TiltChip })))`;
    - a `TiltChipSlot` beside `WindowViewSlot` reads `canTilt()` once (`useState`) and renders the chip only when it is `"ask"` and the world is `ready`, inside the same boundary and Suspense.
  - **`IslandBall.tsx`:**
    - `PlazaBall` with the island and home as props;
    - it passes `slope: tilt` into `stepBall`'s world;
    - the geometry's label becomes `"an island ball"`.
  - **`Tilt.tsx`:**
    - **The shared phone.** A module-level `getPhone(kind)` creates one `Phone` on first use, with `browserPhoneEnv()`.
    - **`TiltScene` on mount:**
      - `phone.start()`;
      - with `?tiltprobe`, set `window.__tilt`.
    - **`TiltScene` on unmount:**
      - `phone.dispose()`, and drop the phone;
      - `resetSignal(tilt)`;
      - delete the probe.
    - **Each frame**, in `useFrame` at priority −1 (no allocations: module-level vectors and axes):
      1. Call `checkFlip(sensor, performance.now())`.
      2. `viewAxes(camera.getWorldDirection(v), axes)`.
      3. `calm = !!closeupId || mapOpen || botOpen || workshopOpen`, read with `useWorld.getState()`.
      4. `stepTilt(st, tilt, phone.sensor, axes, calm, dt, Math.random)`.
    - **`TiltChip`:**
      - `useSyncExternalStore(phone.subscribe, () => phone.state)`, and a store selector for the four "open" flags;
      - when `chipShown`, `createPortal(…, document.body)`.
      - Its content:
        - a `.tilt-chip` row;
        - a `.hud-chip` button holding the phone icon and `CHIP_COPY.text`, whose `onClick` is `() => void phone.allow()`;
        - a `.hud-icon` × button with `aria-label={CHIP_COPY.close}`, whose `onClick` is `phone.dismiss`.
  - **`tilt.css`:**
    - `.tilt-chip`: fixed, `left: 50%`, `translateX(-50%)`, `bottom` and `z-index` as in Note 15, a flex row with a 6 px gap, and `max-width: calc(100vw - 32px)`;
    - the chip's text does not wrap.
  - **The world's hooks.** Each is one or two lines, and each is a no-op while the signal is 0.
    - **`wind.ts`:**
      - add `leanUniform`, and `uniform vec2 uLean;` to the vertex header;
      - replace `#include <project_vertex>` with `THREE.ShaderChunk.project_vertex`, where `"mvPosition = modelViewMatrix"` becomes:
        ```glsl
        mvPosition.xz += (vec4(uLean.x, 0.0, uLean.y, 0.0) * modelMatrix).xz * mvPosition.y * step(0.01, aSway) * step(instanceMatrix[3].y, 1.0);
        mvPosition = modelViewMatrix
        ```
        After instancing, `mvPosition.y` is the height above the island's grass. The row-vector product turns world xz into the mesh's frame.
    - **`Sky.tsx`:**
      - where `windUniform` is set, `leanUniform.value.set(tilt.leanX, tilt.leanZ)`;
      - the tour's drift adds `tilt.x·1.5·delta` and `tilt.z·1.5·delta` (the Window view branch is unchanged).
    - **`PetakUmpet.tsx` `Lanterns`:** `rotation.z = sway + tilt.leanX` and `rotation.x = −tilt.leanZ`, so the bottom swings toward the downhill side.
    - **`Ezra.tsx`:**
      - after the pose: `ezraLean(tilt.leanX, tilt.leanZ, root.rotation.y, lean)`;
      - `body.rotation.x = pose.lean + lean.x` and `body.rotation.z = lean.z`;
      - `lean` is a module-level object.

- [ ] **Step 5: Run the whole suite, lint and build.** Run: `npm test && npm run lint && npm run build`. Expected: all green.

- [ ] **Step 6: Measure the sizes and the chunk graph so far.**

```bash
ls -l dist/assets | grep -E " (index|WorldCanvas|Tilt)-"
for c in index WorldCanvas; do echo "$c:"; grep -o 'from"\./[^"]*"' dist/assets/$c-*.js | sed -E 's/-[A-Za-z0-9_-]{8}\.js"$//' | sort -u; done | diff .superpowers/tilt/imports-main.txt -
grep -o 'import("\./Tilt-' dist/assets/WorldCanvas-*.js | wc -l     # 2
```
Expected:
- `index-*.js` and `index-*.css` are unchanged;
- `WorldCanvas-*.js` is ≤ main + 2,200 B. Task 3 adds about 600 B.
- the `diff` prints nothing;
- `Tilt-*.js` and `Tilt-*.css` exist.

If WorldCanvas is over, shorten in this order:
1. the GLSL line: drop the `modelMatrix` turn, because island frames are unrotated;
2. `canTilt`'s browser env;
3. the slots' JSX.

- [ ] **Step 7: Look at the new ball.** Run: `npm run shots -- 0`. Open `.shots/stop-0-desktop.png` and `stop-0-phone.png`. Expected: a small white and orange ball on the grass left of the info board, below the title, clear of seated Ezra and of the flowers.

- [ ] **Step 8: Commit.**

```bash
git add src/world/tilt/phone.ts src/world/tilt/phone.test.ts src/world/tilt/Tilt.tsx src/world/tilt/tilt.css src/world/scene/ball/IslandBall.tsx src/world/scene/ball/ball.test.ts src/world/scene/islands/layouts.ts src/world/scene/{World,WorldCanvas,Sky,Ezra}.tsx src/world/scene/islands/shared/wind.ts src/world/scene/islands/PetakUmpet.tsx
git commit -m "feat(tilt): the lazy phone chunk and iPhone chip; balls roll, flowers and Ezra lean, lanterns swing, clouds drift; a ball on the hero island"   # + your trailer
git push
```

---

### Task 3: Quake and float, the headless checks, and the note for Ezra

**Files:**
- Modify:
  - `src/world/scene/islands/voxelTitleSim.ts` + `voxelTitleSim.test.ts`;
  - `src/world/engine/particles/particles.ts` + `particles.test.ts`;
  - `src/world/scene/islands/VoxelTitle.tsx`, `Hero.tsx`;
  - `src/world/scene/critters/Critters.tsx`, `Ambient.tsx`, `places.ts`;
  - `src/world/scene/ball/IslandBall.tsx`;
  - `src/world/tilt/Tilt.tsx`;
  - `docs/brief-fitur-baru.md`.
- Create: `scripts/tilt-shots.mjs`.

**Interfaces:**
- Consumes:
  - Task 1: `stepTilt`'s quake return, `tremble`, `stepBallLift`, `createBallLift`, `LIFT_H` and `MOTION`;
  - Task 2: the probe, `TiltScene` and `getPhone`;
  - `openCapture` and `scripts/lib/pixels.mjs`'s `openPixels().meanDiff`;
  - `playSfx` (`engine/audio/sfx`).
- Produces:
```ts
// voxelTitleSim.ts
export const QUAKE = 0.45;
export function scatterTitle(sim: TitleSim, rng: Rng, power?: number): void;   // power (default 1) scales every velocity and spin
// particles.ts (entry: keep it to this one option)
burst(at, preset, opts?: { color?; count?; ring?; speedScale?; gravity?: number }): void;
// critters/places.ts (moved out of Ambient.tsx, same trees)
export function leafTrees(): Vec3[];   // world crown centres: hero, Petak's trees, the plaza
// VoxelTitle.tsx
VoxelTitle({ …, quake?: boolean })     // Hero passes `quake`
```

- [ ] **Step 1: Write the failing tests.**
  - **`voxelTitleSim.test.ts`:**
    - `it("tumbles gently on a quake")`: with two sims and the same seed, `scatterTitle(a, rng1, QUAKE)` gives every `vel` and `spin` value equal to 0.45 × `scatterTitle(b, rng2)`'s, within 1e-6;
    - `it("rebuilds after a quake")`: at 60 fps, a quake scatter is `"rest"` by 2.2 s, with every `off` and `ang` at 0.
  - **`particles.test.ts`:** two pools with `mulberry32(1)`, a `"leaves"` burst of 1 at the origin, one with `gravity: -3`, stepped 1 s. The `gravity: -3` particle ends higher than the default one, and higher than 0.

- [ ] **Step 2: Run them to make sure they fail, implement, and run them to make sure they pass.** Run: `npm test -- src/world/scene/islands/voxelTitleSim.test.ts src/world/engine/particles/particles.test.ts`. Expected: FAIL, then PASS. In `particles.ts`, `grav[i] = opts.gravity ?? P.gravity`.

- [ ] **Step 3: Wire the quake and the float.**
  - **`places.ts` / `Ambient.tsx`:** move `LEAF_TREES` and its `worldOf` into `leafTrees()`. Ambient's behaviour is unchanged.
  - **`VoxelTitle.tsx`:** `seen = useRef(tilt.quakes)`. Before the `"rest"` early return:
    - if `quake && seen.current !== tilt.quakes`, take the new count;
    - unless the title is mid-`"scatter"`, call `scatterTitle(s, mulberry32(hashString(id) ^ tilt.quakes), QUAKE)`;
    - there is no punch sound and no debris.

    `Hero.tsx` passes `quake`.
  - **`Critters.tsx`:**
    - **Birds:** `const q = seen !== tilt.quakes; seen = tilt.quakes;`, then `stepBird(bird.state, q ? 0 : d, …)`. The existing chirp plays on take-off.
    - **Butterflies:** after the flee offset, `pos.y += tilt.lift * (4 + (i % 3))`.
  - **`IslandBall.tsx`:** in an effect, push `{ ball, home }` onto `tilt.balls`, and splice it out on cleanup. A held ball needs nothing more: `stepBall` and `kickBall` already skip it.
  - **`Tilt.tsx`, `TiltScene`:**
    - **At priority −1, first:** `camera.position.sub(applied)` and `applied.set(0, 0, 0)`.
    - **When `stepTilt` returns true:**
      - `quakeAt = clock.elapsedTime`;
      - `playSfx("whump", { volume: 0.8 })`;
      - for each of `leafTrees()` within 45 blocks of the camera, a `"leaves"` burst of 6 (3 on the low tier) at the crown ± 1 in x and z;
      - each registered ball that is not held and is on the ground: `vel.y = 2.4`, plus a random horizontal 1.2, and `onGround = false`.
    - **Each frame:**
      - `stepBallLift` for each registered ball, with one `BallLift` per ball in a `WeakMap`;
      - on the high tier, while `lifting`, one leaf with `gravity: -3` per nearby tree every 0.3 s;
      - on the frame `lifting` turns false, 3 leaves per nearby tree from 3 blocks above the crown, at the default gravity.
    - **In a second `useFrame` at priority 0** (it runs last, because the slot is World's last child): `tremble(clock.elapsedTime − quakeAt, applied)` and `camera.position.add(applied)`.
    - **On unmount, in addition:**
      - remove `applied`;
      - put every held ball at its home, with `vel` 0 and `held` false.
    - **Probe:** `title` is `worldOf(hero, HERO.title.x, 0.6, HERO.title.z)`.

- [ ] **Step 4: Run the whole suite, lint and build.** Run: `npm test && npm run lint && npm run build`. Expected: all green.

- [ ] **Step 5: Write `scripts/tilt-shots.mjs`.**
  - **As in `window-shots.mjs`:**
    - it serves `dist/` with `vite preview`;
    - it writes to `.shots/tilt/`;
    - it prints one line per check (PASS or FAIL, the value, the limit) and exits 1 on any FAIL;
    - it takes check names as arguments, and runs all of them by default.
  - **The phone context:** `{ viewport: 520×940, hasTouch: true, isMobile: true }`, at `?stop=0&tiltprobe`. Wait for `window.__tilt`.
  - **The fake sensor**, an `addInitScript`:
    - `window.__fake = { on, beta, gamma }` sends a `DeviceOrientationEvent` every 50 ms while `on`;
    - a `shake(peaks, gapMs, a)` helper sends `DeviceMotionEvent`s with `acceleration = (a, 0, 0)` and `accelerationIncludingGravity = (a, 9.8, 0)`;
    - for the iPhone, `requestPermission` on both constructors counts calls in `window.__asked` and resolves `window.__answer`.
  - **The checks:**
    1. **`desktop`** (1280×720, no touch): no request for a `Tilt-` asset, and no `window.__tilt`.
    2. **`reduced`** (phone, `reducedMotion: "reduce"`): no `Tilt-` request and no `.tilt-chip`.
    3. **`android`:**
       - within 2 s of the probe, the state is `"on"`;
       - hold the rest at `beta 45, gamma 0` for 1 s, then `gamma 20`;
       - sampling every 100 ms for 2 s, at some sample the hero ball has moved ≥ 0.5 blocks, its `screen()` x has grown by ≥ 10 px, and `hypot(signal.x, signal.z) > 0.15` (the maths gives 0.197 for this pose);
       - reload, rest, then `beta 33` (the top edge down): the ball's `screen()` y shrinks by ≥ 10 px;
       - shot `android-tilt.png`.
    4. **`still`:** 6 s at `beta 45 ± 1.5°` and `gamma 0 ± 1.5°` (random each event). Every signal value stays exactly 0, and the hero ball stays within 0.02 of its home.
    5. **`nodata`:** with `__fake.on = false`, after 2.5 s the state is `"off"`, `listening` is false, and there is no `.tilt-chip`.
    6. **`shake`:**
       - shot `before.png`;
       - `shake(3, 100, 15)` makes `quakes` 1 within 0.3 s;
       - shots `quake-1.2s.png` and `quake-8s.png`;
       - in a box 0.5·W × 0.12·H centred on `screen(title)`, `meanDiff(before, 1.2 s)` is ≥ 4 and `meanDiff(before, 8 s)` is ≤ 3;
       - another `shake` 1 s after the first leaves `quakes` at 1;
       - 5 s of single 6 m/s² peaks every 500 ms adds none;
       - with the map open (`[aria-label="Island map"]`), a shake after the cooldown adds none.
    7. **`flip`:**
       - `beta −90` makes `flip` true within 0.5 s;
       - at +2 s, `lift` is ≥ 0.99 and every ball is held, at ≥ its start y + 2.9;
       - `beta 45` again: at +4 s, `lift` is 0, no ball is held, and each is within 0.05 of its home;
       - held upside down for 16 s: `lifting` is false by 12.5 s, and `lift` is 0 by 15.8 s while still upside down;
       - shot `flip.png`.
    8. **`iphone`:**
       - **Appearing:** with `__answer = "granted"` and `__fake.on = false`, within 2 s of the probe `.tilt-chip` shows with the exact text, and `__asked` is 0.
       - **Not in the way:** its box intersects none of `.hud-steps`, `.mc-rest` or `.mc-buttons`, in the tour and after entering Play.
       - **Out of the way of panels:** opening the map hides it, and closing the map shows it again.
       - **Allowing:** a tap sets `__asked` to 1 and hides the chip, and with `__fake.on = true` the state becomes `"on"`.
       - **Denying:** with `"denied"`, a tap hides the chip and `localStorage["voxel.tilt"]` is `"off"`; after a reload there is no chip after 3 s.
       - **Dismissing:** × hides the chip, `__asked` is 0, and the flag is `"off"`.
       - **Unanswered:** a reload with nothing tapped shows the chip again.
       - **A remembered grant:** with `__fake.on = true` from the start, no chip ever shows, and the state is `"on"`.
    9. **`hidden`:**
       - redefine `document.hidden` and dispatch `visibilitychange`: `listening` is false;
       - back to visible: `listening` is true.
    10. **`tour`:**
        - run `npm run shots` on the next port;
        - each `.shots/stop-*.png` against `.shots/main/` has a mean ≤ 3;
        - open `stop-0-*`: the only change is the ball.

- [ ] **Step 6: Run the checks.** Run: `npm run build && node scripts/tilt-shots.mjs`. Expected: every line PASS. If a pixel check fails, look at the PNGs side by side before changing a limit, and say so in the report.

- [ ] **Step 7: Measure the sizes and the chunk graph.**

```bash
ls -l dist/assets > .superpowers/tilt/sizes-branch.txt
for c in index WorldCanvas; do echo "$c:"; grep -o 'from"\./[^"]*"' dist/assets/$c-*.js | sed -E 's/-[A-Za-z0-9_-]{8}\.js"$//' | sort -u; done | diff .superpowers/tilt/imports-main.txt -
```
Expected:
- `index-*.js` ≤ 99,165 B;
- `WorldCanvas-*.js` ≤ 227,704 B;
- `index-*.css` 18,626 B;
- the `diff` prints nothing.

Write down the sizes of `Tilt-*.js` and `Tilt-*.css`.

- [ ] **Step 8: Write section 12 of `docs/brief-fitur-baru.md`,** right after section 11 (before section 8).
  - Write it in Indonesian, in the plain style of section 11. Business first; technical terms stay in English.
  - Title: "## 12. Nomor 21 sudah dibangun, belum tayang (18 Des 2026)".
  - It covers:
    - **Isinya.** What a phone visitor sees: tilt, shake, upside down, and the iPhone chip. The new ball shows for everyone.
    - **Yang benar-benar diuji.** The Step 6 lines with their numbers, and the sizes against `main` from Step 7.
    - **Yang belum diuji, dan harus dicoba di HP sungguhan:**
      - Apple's popup;
      - how tilting feels, and how fast the rest angle follows (9 s);
      - whether walking or scrolling sets off a quake (12 m/s²);
      - landscape;
      - a cheap Android.
    - **Cara mencobanya:**
      1. `npm run build` with the three `VITE_EMAILJS_*` values;
      2. `npx wrangler versions upload`;
      3. open the preview URL it prints on Ezra's phone;
      4. after that, merge and deploy as usual.

- [ ] **Step 9: Run the whole suite, lint and build; commit; push; and check that nothing is left.**

```bash
npm test && npm run lint && npm run build
git add src/world/scene/islands/{voxelTitleSim.ts,voxelTitleSim.test.ts,VoxelTitle.tsx,Hero.tsx} src/world/engine/particles/{particles.ts,particles.test.ts} src/world/scene/critters/{Critters.tsx,Ambient.tsx,places.ts} src/world/scene/ball/IslandBall.tsx src/world/tilt/Tilt.tsx scripts/tilt-shots.mjs docs/brief-fitur-baru.md
git commit -m "feat(tilt): quake and float: title, leaves, birds, butterflies, balls; headless sensor checks; note for Ezra"   # + your trailer
git push
git status --short && git log origin/feat/tilt-shake..
```
Expected: nothing to commit and nothing unpushed. The report lists the check lines, the sizes, and what is left to the real phone.

---

## Self-review

- **Spec coverage:**
  - **Goals:**
    - 1, Tilt → Task 1 (maths, ball slope) and Task 2 (hooks: balls, flowers, lanterns, clouds, Ezra).
    - 2, Shake → Task 1 (detection, cooldown) and Task 3 (tremble, leaves, birds, title).
    - 3, Upside down → Task 1 (flip, lift, float) and Task 3 (balls, butterflies, leaves).
    - 4, Relative tilt → Task 1 (rest follows at 9 s).
    - 5, Tour and Play → Task 2: one scene for both modes. Ezra's lean is visual only.
  - **Decided by Ezra:**
    - always on → Task 2 (`canTilt`, mounted once the world is ready);
    - the iPhone chip → Task 2 (`phone.ts`, `TiltChip`);
    - the hero ball for everyone → Task 2 (`HERO.ball`, `IslandBall`).
  - **Constraints:**
    - sizes → Global Constraints, Task 2 Step 6 and Task 3 Step 7;
    - reduced motion, hidden tab, secure origin → Tasks 1–2, with checks 2 and 9;
    - unchanged tour → Task 3, check 10;
    - kickable hero ball → Task 2 Step 3;
    - no way to get stuck → `float.test.ts`, the unmount cleanup, the tremble removed each frame, calm;
    - cheap and low tier → Note 14 and Task 3;
    - sound → `"whump"` through `playSfx`;
    - copy → `CHIP_COPY`.
  - **Behaviour details:**
    - who gets it, the chip, a later visit → Notes 1 and 5, Task 2;
    - rest angle, screen rotation, shake, upside down → Task 1;
    - panels → Note 12, `stepTilt`'s `calm`, `chipShown`;
    - what reacts, island by island → Notes 6 to 11.
  - **Testing:** headless → Task 3 Step 5. The real phone → the brief's "Cara mencobanya" (a Worker preview version).
- **Not covered on purpose:** how it feels on a real phone (thresholds, the rest angle's speed, Apple's popup, landscape in the hand). The brief hands these to Ezra.
