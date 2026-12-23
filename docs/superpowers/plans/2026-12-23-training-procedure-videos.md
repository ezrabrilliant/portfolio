# Training Procedure Videos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The video project becomes the home page's first chapter under the name "Training Procedure Videos", shows a render race (61 min against 16.5 min), and gets a fourth build note with the full report.

**Architecture:** The home page is one hand-written file, `prototypes/flat/index.html` (markup, styles and script together), built into the site by `pages/home.ts`. Notes are markdown files in `content/notes/`, built by `pages/site.ts` into `/notes/<slug>/`. The chapter's id is also its zone key (body class `in-<id>`, backdrop `#zone-<id>`, the 3D object set, the ground colour), so renaming the anchor means renaming that key everywhere.

**Tech Stack:** Plain HTML/CSS/JS in one file, vitest for `pages/*.test.ts`, Playwright scripts in `.shots/` (not in git) for looking at the page.

**Spec:** `docs/superpowers/specs/2026-12-23-training-procedure-videos-design.md`

## Global Constraints

- Name, exactly: `Training Procedure Videos`. The string `SOP training videos` must not remain on the home page or the timeline.
- Numbers, exactly: 31-minute video; before `61 min`; now `16.5 min`; `3.7x`. In the note also: 55,536 frames; similarity 0.985 average, 0.963 lowest; test scene speeds 15, 9–16 and 64 frames a second; 1-minute test 51.6 frames a second.
- No procedure codes (nothing like "PMS"), no company name, no frames of procedure content, anywhere.
- No tool names (Remotion, Skia, HyperFrames) in the chapter; they are allowed in the note.
- Copy is short: two or three words per fact, no dates on the home page.
- The video project (`Documents/Code/react/Video Procedure`) is read only. `docs/linkedin-projects.md` is not changed.
- Internal names stay: the `sp` / `sp-*` classes and the `media/sop/` folder.
- Work on branch `proto/flat-portfolio`. Commit after every task and push. No deploy: Ezra sees screenshots first.

## Review Focus

- An old link `/#sop` must still land on the chapter (Task 1 test, Task 5 browser check).
- With reduced motion, or with scripts off, the race shows its finished state: both bars full length, both times shown (Task 3 markup is the finished state; script only replays it).
- Replay pressed while the race is running restarts it once; no second timer keeps running (Task 5 browser check: press replay three times fast, the "now" time ends at 16.5 exactly).
- At 390 wide the race fits: no sideways scroll, times not cut off (Task 5).
- The notes section's script and height assume three notes (`* 3`, `0, 2`, `200svh`); with four, the fourth must open by scrolling and by clicking (Task 4 test, Task 5 browser check).

---

### Task 1: Order, name and anchor

**Files:**
- Modify: `prototypes/flat/index.html`, `prototypes/flat/timeline/index.html`
- Test: `pages/home.test.ts`

**Interfaces:**
- Produces: the chapter is `<section id="videos" class="sp" aria-labelledby="videos-title">`; zone key `videos` (`body.in-videos`, `#zone-videos`, `ZONES.videos`, `THINGS` set `videos`).

- [ ] **Step 1: Write the failing test** (new `describe` at the end of `pages/home.test.ts`)

```ts
describe("Training Procedure Videos, the first chapter", () => {
  const timeline = files.find((f) => f.path === "timeline/index.html")?.body as string;

  it("comes before GTID under its new name and address", () => {
    expect(page.indexOf('<section id="videos"')).toBeGreaterThan(-1);
    expect(page.indexOf('<section id="videos"')).toBeLessThan(page.indexOf('<section id="gtid"'));
    expect(page).toContain("Training Procedure Videos");
    for (const old of ["SOP training videos", 'id="sop"', "in-sop", "zone-sop"]) expect(page, old).not.toContain(old);
    expect(page).toMatch(/const chapters = \["videos", "gtid",/);
    expect(page).toContain('<a href="#videos">Work</a>');
    expect(page).toContain('location.hash === "#sop"'); // an old link still lands on the chapter
  });

  it("is named the same on the timeline, which links to it", () => {
    expect(timeline).toContain("<h3>Training Procedure Videos</h3>");
    expect(timeline).not.toContain("SOP training videos");
    expect(timeline).toContain('href="/#videos"');
  });

  it("is in the hero's description as a clapperboard, first", () => {
    const label = /<canvas id="island"[^>]*aria-label="([^"]*)"/.exec(page)?.[1] ?? "";
    expect(label).toContain("a clapperboard");
    expect(label).not.toContain("armchair");
    expect(label.indexOf("clapperboard")).toBeLessThan(label.indexOf("a lock"));
  });
});
```

- [ ] **Step 2: Run it.** `npx vitest run pages/home.test.ts` — the three new tests fail.

- [ ] **Step 3: Change `prototypes/flat/index.html`**
  - Move the whole `<section id="sop" …>…</section>` block to sit directly before `<section id="gtid"`.
  - Rename the key `sop` → `videos`: section `id`, `aria-labelledby`/`id="sop-title"` → `videos-title`, every `#zone-sop` and `body.in-sop` rule, `<div id="zone-sop">`, the `chapters` list (now `["videos", "gtid", "glyph", …]`), `ZONES`, the `THINGS` set key, the hero ring's `STOPS` entry.
  - `STOPS`: the entry becomes `["videos", 0, "Training Procedure Videos", "videos"]` and moves to the front of the list.
  - `.sp-tag` text → `Training Procedure Videos`. Code comments that say "SOP training videos" → the new name.
  - Nav: `<a href="#gtid">Work</a>` → `<a href="#videos">Work</a>`.
  - Hero canvas `aria-label`: list the clapperboard first, drop the armchair; the list must match `STOPS` (clapperboard, lock, sword, ringed planet, robot's head, drumstick, pair of scales, hut).
  - At the top of the main script: `if (location.hash === "#sop") location.replace("#videos");`
  - Line 101–102 rule list (`#gtid, #orbit, … { min-height: 100svh … }`) is untouched; `.sp` has its own.

- [ ] **Step 4: Change `prototypes/flat/timeline/index.html`**: the entry's `<h3>` → `Training Procedure Videos`; its link → `../index.html#videos`.

- [ ] **Step 5: Run all tests.** `npx vitest run pages` — all pass.

- [ ] **Step 6: Commit** — `feat(flat): Training Procedure Videos is the first chapter, at #videos`

### Task 2: The note

**Files:**
- Create: `content/notes/faster-renders.md`
- Test: `pages/site.test.ts`

**Interfaces:**
- Produces: the page `/notes/faster-renders/`, title `Rendering 3.7x faster by leaving the browser out`.

- [ ] **Step 1: Write the failing test** (in `pages/site.test.ts`, beside the other note checks, using that file's `file()` helper)

```ts
it("has the render-speed note, with its numbers and without company detail", () => {
  const html = file("notes/faster-renders/index.html");
  expect(html).toContain("<h1>Rendering 3.7x faster by leaving the browser out</h1>");
  for (const fact of ["61 minutes", "16.5 minutes", "55,536", "0.985", "0.963", "51.6"]) expect(html, fact).toContain(fact);
  expect(html).not.toMatch(/PMS|Samator|2QP/i);
});
```

- [ ] **Step 2: Run it** — fails, no such page.

- [ ] **Step 3: Write `content/notes/faster-renders.md`.** Front matter: `title` as above; `summary`: `A 31-minute training video took 61 minutes to render. Drawing the frames directly, without a browser, brought that to 16.5 minutes, with the same picture.`; `date: 2026-12-23`. Sections, in the plain voice of the other three notes (short paragraphs, numbers stated, what fails stated):
  1. Opening: what the videos are (one sentence) and the problem: 61 minutes for one 31-minute video, about 90 videos planned.
  2. `## Why it was slow`: the renderer opens a browser, shows one frame, photographs it, 55,536 times.
  3. `## Three tools, measured`: a table of the test-scene speeds (Remotion about 15, HyperFrames 9–16, Skia about 64 frames a second), stated as one laptop, one test scene; the second tool also photographs a browser, which is why it was no faster.
  4. `## Keeping the drawing code`: the first plan was to rewrite every drawing; instead the existing React components run in Node and their output is drawn by Skia. Only the camera changed. First try 9.7 frames a second; caching what does not change between frames (the still background, the flowchart while the camera holds, a panel at rest) and blurring at quarter size brought the 1-minute test to 51.6.
  5. `## Is it the same video?`: every frame of the full video compared with the approved one, similarity 0.985 average, 0.963 lowest; the differences seen are soft edges of letters and lines; same length, 55,536 frames.
  6. `## The result`: 61 minutes → 16.5 minutes, about 3.7x, same laptop.
  7. `## What is not proven`: one video so far; the sound was copied from the approved video, not made by the new renderer; one laptop; the old renderer stays as the fallback.

- [ ] **Step 4: Run all tests.** `npx vitest run pages` — pass.

- [ ] **Step 5: Commit** — `feat(notes): the render-speed note`

### Task 3: The race in the chapter

**Files:**
- Modify: `prototypes/flat/index.html` (the `.sp-more` block, the `.sp` styles, the chapter's script)
- Test: `pages/home.test.ts`

**Interfaces:**
- Consumes: Task 1's `#videos`; Task 2's `/notes/faster-renders/`.
- Produces: `<div class="sp-race" id="sp-race">` with two lanes (`data-min="61"`, `data-min="16.5"`), a replay button `#sp-replay`.

- [ ] **Step 1: Load the `design-taste-frontend` skill** and follow it for this block and for Task 5's pass.

- [ ] **Step 2: Write the failing test** (inside Task 1's `describe`)

```ts
it("shows the render race in minutes, and links to its note", () => {
  const race = /<div class="sp-race"[\s\S]*?<\/div>\s*<ul class="sp-facts">/.exec(page)?.[0] ?? "";
  expect(race).toContain("Rendering a 31-minute video");
  expect(race).toContain('data-min="61"');
  expect(race).toContain('data-min="16.5"');
  expect(race).toContain("61 min");
  expect(race).toContain("16.5 min");
  expect(race).toContain("3.7x faster");
  expect(race).toContain('href="https://ezrabrilliant.com/notes/faster-renders/"');
  expect(race).not.toMatch(/Remotion|Skia|HyperFrames|fps/i);
});
```

- [ ] **Step 3: Run it** — fails.

- [ ] **Step 4: Build the race.**
  - Markup, between `.sp-tiles` and `.sp-facts`, written in its finished state (bars at their final lengths, times shown) so it reads right with scripts off: a heading `Rendering a 31-minute video`, lane `Before` (`61 min`, bar full width), lane `Now` (`16.5 min`, bar 27% of the width, i.e. 16.5 / 61), a result `3.7x faster`, a replay button (44px target, `aria-label="Replay the race"`), the link `Read the render note`. A visually hidden sentence states the result for screen readers; the animated counters are `aria-hidden`.
  - Look: same animation paper as the tiles (`--s-paper`, blue pencil rule lines), "before" bar in pencil blue outline, "now" bar solid navy; mono lane labels like the `rig` / `final` labels.
  - Script: when the block is 60% in view for the first time, and on replay, both bars grow from zero at the same pace (1 minute of render = 0.16 s), so "now" stops at 16.5 after about 2.6 s and "before" keeps going to 61 at about 9.8 s; each lane's time counts up with its bar; `3.7x faster` appears when "now" stops. One `requestAnimationFrame` loop with a run id, so a replay cancels the run before it. `prefers-reduced-motion` and the page's motion pause leave the finished state.
  - `.sp-facts` becomes the smaller line under it (13px, muted).
  - The chapter must still fit one screen at 1440x900; if it does not, tighten the tiles' size before anything else.

- [ ] **Step 5: Run all tests.** `npx vitest run pages` — pass (the existing "reach written pages that exist" test now covers the note link).

- [ ] **Step 6: Commit** — `feat(flat): the render race in the Training Procedure Videos chapter`

### Task 4: The fourth build note on the home page

**Files:**
- Create: `prototypes/flat/media/render-race.png` (a picture of the race, taken from the built chapter at 2x)
- Modify: `prototypes/flat/index.html` (the `#notes` section, its styles, its script)
- Test: `pages/home.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
it("is one of four build notes on the home page", () => {
  const notes = /<section id="notes"[\s\S]*?<\/section>/.exec(page)?.[0] ?? "";
  expect(notes).toContain("Build notes on four hard parts");
  expect(notes.match(/<li class="chapter/g)).toHaveLength(4);
  expect(notes.match(/<img[^>]*>/g)?.length).toBe(8); // one in each note, one each in the frame
  expect(notes).toContain('href="https://ezrabrilliant.com/notes/faster-renders/"');
  expect(page).not.toMatch(/\* 3\), 0, 2\)/); // the script no longer assumes three notes
});
```

- [ ] **Step 2: Run it** — fails.

- [ ] **Step 3: Take the picture.** Serve the page, screenshot the finished race block alone at device scale 2, save as `prototypes/flat/media/render-race.png`.

- [ ] **Step 4: Change the notes section.** Heading → `Build notes on four hard parts`. New first item: title `A 61-minute render, now 16.5`, body `Training videos were drawn by photographing a browser, frame by frame. Drawing them directly is 3.7x faster, with the same picture.`, the picture, link `Read the render note`; it carries the `on` class the curl item had. Matching first `<img>` in `.chapter-frame`. Script: every `3` / `2` that means "number of notes" becomes `chapters.length` / `chapters.length - 1`. Pinned height `200svh` → `250svh`. The script's heading comment says "four".

- [ ] **Step 5: Run all tests.** `npx vitest run pages` — pass.

- [ ] **Step 6: Commit** — `feat(flat): the render note is the fourth build note`

### Task 5: Frontend pass and the look in a real browser

**Files:**
- Modify: `prototypes/flat/index.html`, `pages/site.css` only if the note page needs it
- Modify: `docs/flat-portfolio-todo.md`

- [ ] **Step 1: Run the `design-taste-frontend` checker / finish gate** on the chapter, the race and `/notes/faster-renders/`. Fix what it finds inside that scope. Known: at 1440 wide a floating pencil overlaps the chapter's tag; keep the drifting objects clear of the text column.
- [ ] **Step 2: Look, at 1440x900 and 390x844** (Playwright, the built site served locally): the chapter is first after the hero; no console errors; no sideways scroll; the race plays once on view, replays, survives three fast replays; reduced motion shows the finished state; `/#sop` lands on the chapter; the Work link and the hero's clapperboard land on it; the four notes open by scrolling and by clicking; the note page reads well; `/timeline/` names the project and its link lands on the chapter.
- [ ] **Step 3: Save screenshots** to `.shots/videos/` for Ezra: chapter at both widths, race finished, notes section, note page.
- [ ] **Step 4: Update `docs/flat-portfolio-todo.md`**: a section 7 for this work (what changed, where the numbers come from, that it is not deployed, faults seen in other chapters and left alone).
- [ ] **Step 5: Run everything.** `npx vitest run` and `npm run build` — pass.
- [ ] **Step 6: Commit and push** — `git status` clean, `git log origin/proto/flat-portfolio..` empty.
