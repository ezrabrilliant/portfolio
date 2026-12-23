# Training Procedure Videos: first chapter, new name, and the render-speed report

Asked by Ezra on 23 Dec 2026. Short design; the work is a change to one chapter of the home page plus one new note.

## Why

A session in the video project swapped its renderer and a full video now renders in 16.5 minutes instead of 61.
Ezra wants that result on his website, wants the video project shown first (before GTID), and wants "SOP" out of its
name.

## What Ezra decided

- **Name:** "Training Procedure Videos". It replaces "SOP training videos" on the chapter, the hero ring and the
  timeline.
- **Order:** this chapter first, then GTID, then the rest as now.
- **Report:** a race in the chapter, plus a full write-up as a fourth build note with its own `/notes/` page.
- **Frontend:** use the `design-taste-frontend` skill to raise the quality.

## The measured result (from the video project's session, 23 Dec 2026)

One 31-minute video (55,536 frames, 30 frames a second), same laptop:

| | Before (browser photographed frame by frame) | Now (drawn directly, no browser) |
|---|---|---|
| Render time | 61 minutes | 16.5 minutes (about 3.7x) |
| Picture | the approved video | every frame compared: similarity 0.985 average, 0.963 lowest |
| Sound | | copied from the approved video, not made by the new renderer |

Earlier steps, for the note: three tools were measured on a test scene (the current one at about 15 frames a second,
a second browser-based one at 9 to 16, the direct one at about 64); a 1-minute test with the real scenes ran at 51.6
frames a second. The existing drawing code was kept; only the part that photographs the browser was replaced.

## Approaches for showing the result in the chapter

1. **A drawn race (chosen, my call; Ezra left the how to me).** Two lanes on the chapter's animation paper, "before"
   and "now", each filling at its measured speed. No new footage.
2. Real frames from both renderers under a split line. Dropped: the frames show the company's flowchart and procedure
   text, which Ezra ruled out on 22 Dec 2026 ("the animation only").
3. A number chip only. Dropped: nothing to see, against the visible-first rule.

## Design

**Chapter order and name**

- The section moves above GTID in `prototypes/flat/index.html`. Everything that fixes the order follows: the
  `chapters` list, the nav's "Work" link (now points at this chapter), the hero ring (this project's object first).
- The anchor becomes `#videos`. An old `/#sop` link still lands on the chapter.
- The hero canvas's description still lists an armchair; the ring has had a clapperboard since 22 Dec. Fix it.
- Timeline page: the entry's name, and its link to the chapter.
- Internal names (`sp` classes, `media/sop/`) stay; visitors do not see them.
- `docs/linkedin-projects.md` is Ezra's own file and is not changed.

**The race**

- In minutes, not frames a second: "Rendering a 31-minute video: before 61 min, now 16.5 min". A visitor understands
  minutes; Ezra himself asked what "54 fps" meant.
- Starts when scrolled into view, the "now" lane finishing while "before" is still crawling; a replay button. With
  reduced motion it shows the finished state.
- Sits in the chapter's left column under the three small loops. The three facts (19 gestures, 12 videos, 90 planned)
  stay as a smaller line.
- One link: "Read the render note".
- Copy stays short and in visitor terms. No tool names in the chapter.

**The note**

- `content/notes/` gets a fourth note, built like the other three (title, summary, date; served under `/notes/`).
  Contents: why rendering was slow, the tools measured and their numbers, how the swap kept the drawing code, how
  sameness was checked frame by frame, and what is still untested or open.
- The home page's notes section becomes "Build notes on four hard parts" with a fourth item and a picture of the race.
- No procedure codes, no company names, no frames of procedure content. Tool names are fine here: notes are where
  build stories live.

**Frontend pass**

- Scope: this chapter, the race, the note page. Known fault: at 1440 wide a floating pencil overlaps the chapter's
  tag. Check 390 wide too.
- Faults found in other chapters are listed for Ezra, not changed.

## Not in this work

- No change to the video project (read only). No rig source on the portfolio; rendered clips only.
- No change to the 3D world or to `/work/` pages.
- No rewrite of the hero's lead sentence.

## Checks before it is called done

- Tests pass (`pages/home.test.ts` pins counts and links; update what the change moves).
- Screenshots at 1440x900 and 390x844: chapter is first, no sideways scroll, no console errors, race plays and
  replays, the note page opens from both links, `/timeline/` link lands on the chapter.
- Ezra sees the screenshots before anything is deployed. Deploy only when he says so; then update the artifact and
  `docs/flat-portfolio-todo.md`.

## My calls, for Ezra to overrule

- The anchor rename to `#videos`.
- Minutes instead of frames a second in the race.
- Naming the measured tools in the note.
- Keeping the three facts as a smaller line instead of dropping them.
