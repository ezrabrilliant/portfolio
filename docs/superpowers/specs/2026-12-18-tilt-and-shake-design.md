# #21 Tilt and shake your phone: design

Date: 18 Dec 2026. Status: written for Ezra's approval. Idea #21 in `docs/ideas.md`; notes in
`docs/brief-fitur-baru.md` §5; a working sensor model in `docs/previews/21/index.html`.

## Intent

The site is a playable voxel archipelago meant to impress people: "a site that doesn't behave like a site". Desktop
visitors already get Window view (#13). This is the phone's counterpart: the world feels the phone in your hand. Tilt it
and loose things roll and sway; shake it and there is a small quake; turn it upside down and loose things fall into the
sky. Success is a visitor who tilts their phone by accident while reading, notices the ball roll, and starts playing
with it on purpose.

## Decided by Ezra

- **Always on** (option A, 18 Dec). It is not a mode behind a button: on a phone the world reacts from the moment it
  loads, with no extra step on Android.
- **iPhone: a small chip** (18 Dec, "your pick seems reasonable"). iPhones only let a site read the motion sensor after
  the visitor taps Allow on Apple's own popup, and that popup can only follow a tap. So iPhone visitors see a small chip,
  "Tilt your phone — tap to turn on". Tapping it brings up Apple's popup. The chip can be dismissed, and it never surprises
  anyone with a popup they didn't ask for.
- **A ball on the first island, for everyone** (option 2, 18 Dec). Phone visitors start on the hero island, where
  nothing could roll; the only ball was on the plaza, six stops later. The hero island gets a small ball of its own, the
  plaza ball's twin, on desktop and phone alike. Where it sits is the builder's call: on the grass, in view at the first
  stop, clear of Ezra's landing spot and the signs.
- **Build order:** #21 comes next, then #34, then #1 + #19, then #15.

## Goals

1. **Tilt.** The balls on the hero island and the plaza roll downhill, the hero island's flowers lean, hanging lanterns swing, clouds drift a little,
   and Ezra leans.
2. **Shake.** A small quake: the camera trembles briefly, leaves fall from the trees, birds take off, and the hero
   island's title letters ("EZRA BRILLIANT") tumble and then rebuild themselves.
3. **Upside down.** The top of the phone points at the floor for a moment: loose things (the ball, leaves, butterflies)
   float up into the sky. When the phone comes back upright they drift down slowly, and the ball returns home.
4. **Tilt is relative.** The world reacts to tilting *away* from how the visitor is holding the phone, not to the raw
   angle. Everyone reads at a different angle; the rest angle follows slowly, so a phone held still settles to calm
   within a couple of seconds.
5. **It works in both Tour and Play** on a phone.

## Non-goals

- Desktop, and anything without a motion sensor: nothing changes there. Window view stays desktop-only.
- Steering with tilt. Ezra leans but never slides; in Play the joystick still moves him.
- New loose objects beyond the hero island's ball (decided above). Otherwise it uses what is already in the world.
- A physics engine.

## Anti-goals (a failure even if it technically works)

- The world wobbling or sliding while someone is just reading. A visitor holding still must see a calm world.
- Making Play annoying: Ezra sliding, the camera fighting the joystick, or a quake firing from normal walking or
  scrolling.
- A popup nobody asked for, or a permission prompt on Android.
- Motion sickness: big camera moves. The quake is short and small.
- Anything leaving the device: sensor readings are used on the phone and never sent anywhere.
- A slower first load for everyone.

## Constraints

- **First load:** the entry chunk adds at most 1 kB raw, measured against `main` built the same way (with the EmailJS
  values). The world chunk (`WorldCanvas`, which every visitor downloads, desktop included) adds at most 3 kB raw
  (*my call*). The sensor reading, the chip and the effect logic load lazily, only on a phone (`pointer: coarse`) that
  has a motion sensor. The world chunk gets only small hooks: objects read a shared tilt value that stays at zero when
  nothing is sensed. Desktop downloads none of the lazy part.
- **Off under reduced motion** (`world.reducedMotion`): no listening, no chip.
- **Off while hidden:** stop listening when the tab is hidden; start again when it is visible.
- **Tour and Play unchanged** when the phone is still, and unchanged on desktop, except the hero island's new ball.
  The tour screenshots against `main` must show the same scenes, apart from that ball at the first stop. On desktop,
  in Play, the new ball can be kicked like the plaza ball.
- **No way to get stuck:** a quake or a flip never leaves a panel, the camera or Ezra in a broken state, and every
  floated object comes back.
- **Cheap:** no allocations per frame, and on the low quality tier fewer effects (the builder decides which).
- **Secure origin only:** motion sensors need https. The live site is https; local headless checks use simulated sensor
  events.
- **Sound** respects mute. A quake may reuse an existing sound; no new audio files are required.
- **Copy** is in English, like the rest of the site.

## Approaches

The how was handed to me ("your pick seems reasonable"); these are the ones I weighed:

1. **A shared tilt signal that existing objects read (chosen).** One small module turns sensor events into three values:
   tilt (relative x/y), a shake pulse, and upside-down. The ball's own physics gets a sloped gravity. Lanterns, flowers,
   clouds and Ezra's lean read the tilt. The quake reuses the leaves, birds and title letters that already exist. No
   library, and it is small enough for the budget.
2. **A physics engine** (for example Rapier) for loose objects. Rejected: hundreds of kB for a ball and some leaves, and
   it would fight the existing hand-written ball and collision code.
3. **A separate set of loose props** just for tilting (pebbles, crates). Rejected as the main approach: it adds clutter to
   islands that were composed by hand, and the delight is the *existing* world reacting.

## Behaviour details

- **Who gets it:** a coarse pointer plus `DeviceMotionEvent`/`DeviceOrientationEvent` in the browser.
  - If `DeviceMotionEvent.requestPermission` exists (iPhone and iPad Safari), show the chip.
  - Otherwise (Android), start listening once the world has loaded.
  - If no events arrive within a couple of seconds (a laptop with touch, or a phone that blocks sensors), do nothing and
    show nothing.
- **The chip (iPhone):** small, in the HUD's style, near the bottom, above the tour arrows and the Play joystick and not
  covering them. Tap: Apple's popup. Allowed: the chip goes and the world reacts. Denied, or closed with ×: the chip goes
  and stays gone on later visits (a flag in `localStorage`). Unanswered: it shows again next visit. It hides while a
  closeup, the map or a panel is open.
- **A visitor who allowed it before (iPhone)** still has to tap once per page load, because Apple requires a tap. The
  builder decides how: the chip again, or asking on the visitor's first tap anywhere only when they have already allowed
  it once, so no popup appears.
- **Rest angle (*my call*):** follows the phone slowly, a time constant of about 8 to 10 seconds, so a deliberately held
  tilt keeps the ball rolling for several seconds while a change of posture (sitting down, lying back) settles to calm
  on its own. Tilt is the difference from it, clamped. A flip resets it. The preview's model
  (`docs/previews/21/index.html`: `pitch0`, recalibration, sign vote) is a starting point; it never follows on its own,
  which suits a demo but not an always-on world. The real-phone test judges the feel.
- **Screen rotation:** sensor axes are mapped through the screen's current orientation, so "downhill" on screen is
  downhill in the world in portrait and in landscape.
- **Shake:** acceleration peaks, a few within a short window. There is a cooldown between quakes. Walking with the phone
  or scrolling must not trigger it (the threshold is set from the preview's model and checked on a real phone).
- **Upside down:** the top of the phone points at the floor for about a quarter of a second. Floated things rise slowly
  and float; they come back when the phone is upright, or after a time limit at most.
- **While a closeup, panel or the Workshop sheet is open:** no quake and no flip. Tilt stays subtle.
- **What reacts, island by island:** a ball on the hero island (new) and one on the plaza (web-plaza). Hanging lanterns are only on Petak Umpet,
  where they already sway, so tilt adds to their swing; the plaza and Workshop lamps are fixed posts and stay fixed. The
  hero's flowers are baked into one merged mesh with the tree and flagpole, so leaning them means splitting them out
  (or bending them in the shared wind material), the builder's choice. Clouds, Ezra's lean, falling leaves, birds and
  the title letters cover the rest.
- **In Play:** Ezra leans by at most a small angle, purely visually; his movement and collisions are unchanged. The ball
  can still roll off an island; the existing "comes back after a fall" handles it.

## Testing

- **Headless:** simulated sensor events cover tilt, shake, upside down, Android start, the iPhone chip, reduced motion,
  desktop (nothing loads) and the first-load size.
- **A real phone is required** before going live. Ezra tries it from a private link (a Worker preview version, or a
  `?tilt` test flag on the live site if previews are not available), on his own phone.

## Left to the builder

All numbers: thresholds, time constants, angles, the cooldown, and how long things float. Which effects drop on the low
tier. The chip's exact look and icon. The quake's sound. How the iPhone re-ask works on later visits (see above). Small
additions where an island has nothing loose to react. The order of the build tasks.
