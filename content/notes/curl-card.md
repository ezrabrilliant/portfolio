---
title: curl ezrabrilliant.com prints an island
summary: Ask this site for its home page from a terminal and it draws a small voxel island instead of sending HTML. How that works, and the bug a short window found on the first day.
date: 2026-12-21
---

Open a terminal and type this:

```sh
curl ezrabrilliant.com
```

A browser at that address gets a 3D world. A terminal cannot show one, so it gets a card instead: an island builds
itself block by block, a tree grows, I drop in and wave, and my links print underneath. This is what arrives:

::terminal

## Two pixels in every character

A terminal draws characters, not pixels. But one character is about twice as tall as it is wide, and Unicode has a
character that fills only the top half of its cell: `▀`. Print it with one colour as the text colour and another as the
background colour, and one character becomes two square pixels, one above the other.

The picture is 60 pixels wide and 42 tall, so it needs 21 rows of text. Each pixel is one of the 256 colours nearly
every terminal has had for decades. I left 24-bit colour out on purpose: the card should look the same in an old
terminal as in a new one.

A row is written from left to right, and a colour code is sent only when the colour changes. A stretch of sky is one
code followed by a run of spaces.

## Sending it slowly

An ordinary web answer is sent as fast as the network allows. This one is sent in 86 pieces with a short wait before
each, 6.7 seconds of waiting in all, so the visitor watches the island being built. curl prints whatever arrives as it
arrives, which makes the terminal the player. No program runs on the visitor's side.

Each piece redraws only the rows that changed since the last one. The whole animation is 37 KB.

The site runs on a Cloudflare Worker, where a stream is a few lines:

```js
function stream(frames, { sleep = clock } = {}) {
  const encoder = new TextEncoder();
  let next = 0;
  let gone = false;
  return new ReadableStream({
    async pull(controller) {
      if (next === frames.length) return controller.close();
      const { wait, data } = frames[next++];
      await sleep(wait);
      if (!gone) controller.enqueue(encoder.encode(data));
    },
    cancel() {
      gone = true;
    },
  });
}
```

Two things about it matter. The free plan allows 10 milliseconds of processor time for one request, and waiting does
not count, so seven seconds of animation fit. And the frames are built once when the Worker starts, not for each
visitor, because they are the same for everyone.

## Who gets the card

The Worker looks at how the visitor's program introduces itself. If the name starts with `curl/`, `Wget/`, `HTTPie/`
or `xh/`, it sends the card. Everything else gets the site exactly as before. Only the start of the name is checked,
so a browser that happens to mention curl somewhere is not caught.

The same address now has two answers, which is dangerous near a cache: a cache that kept the card could hand it to a
browser. So the card is marked as never to be stored, and as depending on who asked.

## The bug a short window found

The first version went live on 17 December. The same day I tried it in a small terminal window, and every frame
printed under the one before it, a tower of half-built islands.

The cause was how the cursor went back to the top of the picture. After drawing a frame, the first version told the
cursor to move up 21 rows, then drew the next frame on the way down, ending each row with a new line. That is correct
only while the whole picture fits in the window. In a shorter window, "move up" stops at the top edge, but a new line
at the bottom edge scrolls the screen. So each frame started a little lower than the last.

The fix uses two of the oldest terminal codes there are: remember where the cursor is, and go back there. The corner
of the picture is remembered once. Each row is then reached from that corner with "move down", which stops at the
bottom edge and never scrolls. In a short window you now see the top of the picture, standing still, instead of a
tower.

## Leaving the terminal as it was

The preview I built first hid the cursor while the animation played and showed it again at the end. I took that out.
If a visitor presses Ctrl-C halfway, the code that shows the cursor again never arrives, and they are left with a
terminal that has no cursor.

Every frame also carries a new line, and for an odd reason: on Linux and macOS, curl hands text to the terminal one
line at a time, so a frame without a new line would wait for the next one. That new line is written on the one row
where it cannot scroll anything.

## Making the bare command work

At first the command was `curl -L ezrabrilliant.com`. Without `-L`, curl asks over plain http, Cloudflare's "Always
Use HTTPS" answered with a redirect before my code ever ran, and curl does not follow redirects unless told to.

Nobody types `-L` for fun. So I switched that setting off and wrote one redirect rule in its place: send every plain
http request to https, except these four programs asking for the home page. A browser on http is still redirected.
The bare command now works.

## The plain version

`ezrabrilliant.com/plain` is the same card in plain characters, with no colour codes, for a pipe, a log file or a
program that cannot draw colour:

::plain-card

## What it does not do

- Windows PowerShell's `curl` is a different program with the same name, and gets the ordinary page. `curl.exe` gets
  the card.
- It does not measure the terminal. A window narrower than 62 columns will wrap the picture.
- There is no switch to skip the animation. `/plain` is the still version.

## Use it on your own site

The part that is not about my island, turning pixels into half blocks, redrawing only what changed, moving the
cursor safely and streaming the frames, is a small library with no dependencies:
[curl-card](https://github.com/ezrabrilliant/portfolio/tree/main/packages/curl-card). You bring a picture; it gives
you the frames and the stream. The terminal on this page is its browser player.

This site's own picture and timing are in
[worker/terminal.js](https://github.com/ezrabrilliant/portfolio/blob/main/worker/terminal.js).
