---
title: Rendering 3.7x faster by leaving the browser out
summary: A 31-minute training video took 61 minutes to render. Drawing the frames directly, without a browser, brought that to 16.5 minutes, with the same picture.
date: 2026-12-23
---

At work I build training videos from written procedures: a guide walks through a flowchart one step at a time while a
voice reads the script. A video is made by a program, not edited by hand, so a new one costs a script and a render.

The render was the slow part. One 31-minute video took 61 minutes on my laptop. Twelve videos are done and about 90
are planned, and every correction to a script means rendering again.

## Why it was slow

The videos are drawn as web pages. To turn a page into a video, the renderer opens a browser, shows one frame, takes a
picture of it, and moves to the next. A 31-minute video at 30 frames a second is 55,536 frames, so that is 55,536
pictures of a browser window. At 61 minutes, the laptop was finishing about 15 frames a second.

## Three tools, measured

Before changing anything I compared three tools on the same laptop. The one in use is measured on the whole video; the
other two on one test scene taken from it.

| Tool | Frames a second | How it draws |
|---|---|---|
| Remotion, the one in use | about 15 | photographs a browser |
| HyperFrames | 9 to 16 | photographs a browser |
| Skia | about 64 | draws directly, no browser |

The second tool was no faster here, and the reason is in the last column: it does the same slow thing. Skia is the
drawing library inside Chrome itself. Using it directly skips the browser and keeps the part that paints.

That first test was generous to Skia. It was one scene, with simplified motion, no blurred panel behind the text and
no sound.

## Keeping the drawing code

The plan I expected was a rewrite: the flowchart, the panels, the guide, the slides and the subtitles are all React
components, written for a browser, and a renderer without a browser cannot run them.

It can, as it turns out. The components run in Node as they are, and a small layer turns what they produce into Skia
drawing calls. Only the camera was replaced. Nothing about how a video looks had to be written again, and the twelve
finished videos need no changes.

The first full minute rendered this way was slower than the browser: 9.7 frames a second. Of 230 milliseconds a
frame in each process, 200 went to painting. Three things were being redone on every frame that had not changed since the last one:

- **The background**, which never moves. It is now painted once and kept.
- **The flowchart**, which only changes when the camera moves. It is kept for as long as it holds still: 149 frames of
  150 in one stretch.
- **A panel at rest**, with its shadow and blur. Kept the same way, and the blur is computed at a quarter of the size.

With those, the same minute ran at 51.6 frames a second on six processes.

## Is it the same video?

Faster is worth nothing if the video changes: this one had already been watched and approved.

So every frame of the new render was compared with the same frame of the approved video, using a similarity score
where 1 means identical.

| | The 1-minute test | The whole video |
|---|---|---|
| Frames compared | 1,800 | 55,536 |
| Similarity, average | 0.978 | 0.985 |
| Similarity, lowest | 0.969 | 0.963 |

The differences I looked at were soft edges on letters and lines. No text or box was missing or out of place.

Getting there took a few rounds. Some labels sat 3 or 4 pixels off, a two-line subtitle box was too narrow, and the
clock icon needed a colour font. The first try at the whole video stopped in its first half minute: the guide's wave
puts her hand behind her head with a drawing instruction the new layer did not have yet.

One scare was my own mistake. The worst-scoring frames were all during camera moves, which looked like a real fault.
The two videos were right; the comparison was reading them one frame apart.

## The result

The whole video, on the same laptop:

| | Before | Now |
|---|---|---|
| Render time | 61 minutes | 16.5 minutes |
| Length | 55,536 frames | 55,536 frames |

That is about 3.7 times faster.

## What is not proven

- **One video.** The others use the same parts, but they have not been rendered this way yet.
- **The sound was copied** from the approved video. The new renderer draws pictures only; making the sound still goes
  the old way, and its time is not in the 16.5 minutes.
- **One laptop.** The numbers would differ on another machine, though both renderers were measured on this one.
- **The old renderer stays as the fallback.** The next video is the first to be made the new way.
