# Window view: the browser window is a telescope (idea #13)

Date: 17 Dec 2026. Branch `feat/window-view`, from `main` (`23099aa`, the Workshop live).

## Intent

The whole archipelago is pinned to the visitor's monitor, and the browser window is only a frame to peek through. Drag
the window to the right and you see the islands to the right; make it bigger and you see more. Open a second window and
Ezra walks out of the edge of one and into the other. Nobody expects a web page to know where its window sits on the
screen; that surprise is the point (the goal of the whole idea list: "impress many people", "something they have never
experienced").

The preview `docs/previews/13/index.html` (16 Dec) proved the mechanism with a small stand-in world: one camera for the
whole screen, each window rendering its own rectangle of it (`setViewOffset`), window position read from
`screenX`/`screenY`, windows finding each other over `BroadcastChannel`. This design brings it to the real world.

## Goals, non-goals, anti-goals

- Goal: a "Window view" mode on desktop. The real archipelago (all ten islands, crossings, props, critters, sky) is
  fitted to the monitor; the window shows its own part of it and follows the window as it is dragged or resized.
- Goal: Ezra walks the whole archipelago, end to end and back, the way a visitor travels it in Play: bridges walked,
  minecarts ridden, bounce pads jumped. Every open window agrees where he is, without talking to the others.
- Goal: a button opens a second window beside the first, so the walk-across happens without any setup knowledge.
- Goal: when Ezra is outside the window, a small tag at the window's edge points to him ("Ezra is in your other
  window" when another window shows him).
- Non-goal: phones and tablets. The mode is not offered there (they get #21, tilt, later).
- Non-goal: interaction in Window view. No hover, clicks, closeups, Play controls or tour scroll. It is a view.
- Non-goal: windows in different browsers or on different machines.
- Anti-goal: anything that changes Tour or Play for a visitor who never opens Window view, or grows the first load by
  more than 1 kB raw.
- Anti-goal: a mode a visitor can get stuck in. Leaving must always be one obvious click or Esc.

## Decided by Ezra

- Build #13 next, after the Workshop (17 Dec 2026: "continue with the next feature, #13"); the recommended order and
  "build the rest without waiting for my preview reactions" (16 Dec).

## Claude's calls (Ezra may overturn each)

These settle the three questions the preview left open for Ezra ("world size, does Ezra leave the window, the gap
between windows") and the rest a builder would otherwise guess.

1. **World size: the whole archipelago fits the monitor.** It is a strip about 188 blocks wide and 36 deep
   (x −6…182, z −26…10, islands 0…14 high). It is framed from the front so the islands run left to right across the
   screen, with a margin of sky and clouds all round, like the preview. On a 1920×1080 monitor that is roughly 9 px per
   block: an island of radius 4 is about 75 px across, readable as an island with its props.
2. **Ezra leaves the window: yes.** That is the moment the feature exists for.
3. **The gap between windows** is simply the part of the world nobody is looking at; Ezra walks through it and appears
   in the next window when he reaches its edge. No special handling.
4. **Ezra's journey is a pure function of a shared clock.** Every window computes his position, pose and heading from
   the wall clock (`Date.now()`) modulo the journey's length. No leader, no messages for Ezra. The journey is built
   once from the layout: walk legs over island ground and bridges, and the minecart and bounce-pad legs reuse the same
   rail and ballistic maths as Play (`engine/traversal/rail.ts`, `ballistic.ts`, `crossings/ride.ts`), so the cart
   moves with him and he lands as he does in Play. One way, hero to Workshop, then back; at each island he crosses its
   middle on his way. Walking speed as in Play. A short pause at the Workshop and at the hero island before turning.
5. **Window view has its own fixed camera.** Tour and Play cameras are paused while it is on, and resume exactly where
   they were when it is left (the tour at its stop, Play is left for the tour, as the map does today).
6. **How to enter: a button in the HUD**, beside the map and sound buttons, labelled with an icon and the tooltip
   "Window view", shown only on desktop: a fine pointer that can hover, no touch as the primary input, and a screen at
   least 1024×700. Also the deep link `?window` (ignored where the button would be hidden).
7. **The panel**: a small card at the top left, as in the preview: title "Window view", a lead line ("Drag this window
   around your screen." or, when the window nearly fills the screen, "Make this window smaller, then drag it around
   your screen."), the count ("Only this window" / "2 windows, one world"), a "Your screen" map (monitor outline,
   islands, every window as a rectangle, Ezra as a dot), and two actions: "Open a second window" and "Back to the
   tour". It can be folded to a small "Window view" pill so it doesn't hide the world.
8. **The second window** opens with `window.open` as a popup beside the current one (left of it when there is no room
   on the right; on the right half of the screen as a last resort, with a note to line them up). It opens straight into
   Window view with its panel folded, keeps the sound off, and offers "Close this window" instead of "Back to the
   tour". If the browser blocks the popup, the panel says so plainly ("Your browser blocked the new window. Allow
   pop-ups for this site, then try again.").
9. **Windows find each other over `BroadcastChannel`** (falling back to `localStorage` events), sending their content
   rectangle in screen pixels when it changes and at least once a second; a window silent for 2.6 s is dropped; a
   window says goodbye on `pagehide`. This feeds the count, the map and the marker text only.
10. **Sound**: the first window keeps the soundscape as it is; windows opened by the button stay silent. No new sounds.
11. **Page zoom**: the view lines up at 100% zoom. At any other zoom it still works but drifts; the panel shows one line,
    "Set the page zoom to 100% to line the windows up." when the zoom is detectably not 100%. The builder decides how to
    detect it (for example the ratio of the window's outer width, less its border, to `innerWidth`).
12. **Several monitors**: the world fits the monitor the window is on (`screen.availLeft`, `availTop`, `width`,
    `height`). Dragging the window to another monitor refits the world there; the jump is accepted.
13. **When the position cannot be read** (some Linux setups report `screenX` 0 always), the view still works as a fixed
    framing of the whole archipelago scaled to the window, and the lead line does not invite dragging. The builder
    decides the detection (for example, no change of `screenX`/`screenY` while the window is known to have moved).
14. **Motion**: a short ease (the preview's 30/s) smooths the jumps a window makes while dragged. Under reduced motion:
    no ease, and Ezra stands still on the hero island instead of walking.
15. **Cost**: the Window view code loads on first entry (a lazy chunk, like the Workshop panel). While a window is
    hidden (`document.hidden`) it stops rendering. Quality is the site's existing setting; a second window renders the
    whole world again, so on a weak GPU the visitor may see a lower frame rate. Accepted.
16. **The backdrop agrees across windows too.** In Window view the daylight cycle and the cloud drift are driven by
    the same wall clock as Ezra (not each window's own load time), so a window opened a minute later shows the same
    sky colour, sun and clouds, and side-by-side windows join without a seam. The shadow box covers the whole
    archipelago instead of following the active island. Fog and the cloud fade are pushed out to suit the far camera
    (the preview used fog 120–300 past the fit distance), so distant islands do not dissolve into sky. Small per-window
    motion (critters, particles, grass sway, fireflies) may differ between windows: accepted.
17. **The island tour UI** (the ‹ › buttons, scroll hint, island labels, Play button) is hidden in Window view; the map
    and sound buttons stay.

## Constraints

- Same stack and rules as the rest of the world: React 19 + TypeScript strict, React Three Fiber, zustand, Vite,
  Vitest (node environment), plain CSS in `src/world/world.css`. Logic lives in `.ts` files with tests; a `.tsx` file
  exports only components; British spelling; comments say why.
- One WebGL canvas per window (the existing one). The fixed camera uses `PerspectiveCamera.setViewOffset` with the full
  monitor as the "full" view and the window's content rectangle as the "sub" view, as in the preview.
- No new runtime dependency.
- Nothing is sent to any server. Window rectangles stay in the visitor's browser.
- Size, measured against `main` built the same way (same `.env.local`: 93.36 kB raw without the EmailJS values,
  97.26 kB with them): the entry chunk `index-*.js` grows by at most 1 kB raw; the `WorldCanvas-*.js` chunk, which every
  visitor also downloads, grows by at most 6 kB raw. Everything else (the journey builder, the panel, the map, the
  window finder) lives in the lazy Window view chunk; the shared scene files get only small switches.
- Tour and Play behave exactly as today when Window view was never opened, and after leaving it.

## Approaches considered

1. **Chosen: the preview's mechanism on the real world, Ezra from a shared clock.** One fixed camera per monitor, each
   window renders its rectangle; Ezra's journey is deterministic, so windows need no coordination for him.
2. **One window simulates Ezra with Play's physics and broadcasts his position.** Reuses physics fully but needs a
   leader, hand-over when the leader closes, and 60 messages a second; windows drift when a message is late. Rejected:
   more moving parts for the same picture.
3. **A separate small world for Window view** (the preview's stand-in islands). Simpler and lighter, but it would not be
   Ezra's portfolio, and the point is that the real islands are on your screen. Rejected.

## Left to the builder

- The exact camera yaw, pitch and field of view (front-on, islands left to right, the preview's 30° field of view as a
  start), and the margin.
- The journey's exact legs and pauses, and how island ground height is read for walk legs.
- How the HUD button looks (an icon in the style of the map and sound buttons).
- Debug hooks for headless screenshots, for example `?window&at=<x>,<y>,<w>,<h>&screen=<w>x<h>` to render a given
  rectangle of a given monitor without moving a real window, and a fixed clock for Ezra.

## What must be checked before it is called done

- Screenshots at several window rectangles on a 1920×1080 "monitor" (left, middle, right, a small window, a window
  filling the screen): adjacent rectangles must join without a seam when placed side by side.
- Ezra in two side-by-side rectangles at the moment he crosses between them: half in each, lined up.
- Tour and Play unchanged after entering and leaving Window view (the existing tour-stop screenshots compared).
- The first-load size against `main`.
- Not checkable headless and to be reported as such: dragging a real window, two real windows, page zoom, two
  monitors, Firefox and Safari.
