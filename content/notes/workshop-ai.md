---
title: Type a thing, and a cheap model builds it from blocks
summary: The Workshop island turns a few typed words into a voxel model in about eight seconds, for under a cent. It took four rounds of testing to get there, and some things still fail.
date: 2026-12-21
---

The last island of the tour is a workshop. You type a few words, "a cat" or "a lighthouse", and the thing rises out of
blocks on a stand while you watch. [Go and try it](/world/?stop=9).

Behind it is one call to one of Google's smallest Gemini models. This note is about how a model that small was made
good enough, with the numbers from every round of testing. The answers below are the real ones from those tests.

::voxels

## Ask for a recipe, not for blocks

The stand is a cube of 16 × 16 × 16 blocks, 4,096 places. The obvious request is "tell me the colour of each block".
I did not ask for that. A language model writes one token after another; it has no picture of the cube to check its
work against, and a long list of blocks drifts.

So the model writes a recipe instead: a short list of simple parts, each a box, a ball, a rod or a cone, with a
position, a size and a colour. The program turns the parts into blocks. This is the start of a real answer for "a cat":

```json
{ "label": "body",     "s": "ball", "center": [8, 5, 8],      "radii": [3.5, 3.5, 5], "c": "orange" }
{ "label": "head",     "s": "ball", "center": [8, 9.5, 11.5], "radii": [3, 2.5, 2.5], "c": "orange" }
{ "label": "left ear", "s": "cone", "a": [6, 12, 11.5], "b": [5.5, 15, 11.5], "r": 1, "c": "orange" }
{ "label": "tail",     "s": "rod",  "a": [8, 5, 3],     "b": [8, 11, 2],      "r": 1, "c": "orange" }
```

A dozen lines like these are something a model can reason about: a body, a head in front of it and higher, ears on the
head. It is also cheap, because the answer is short.

## Rounds one and two: readable, fast, and half right

The test was 30 requests, from "a mushroom" to "a UFO abducting a cow", each drawn from two sides on one sheet.
Among the models tried, `gemini-3.5-flash-lite` was the fastest and gave the best shapes. One model failed every call
with timeouts, and one was closed to new accounts.

| | First instructions | Longer instructions |
|---|---|---|
| Answers that could be read | 29 of 30 | 27 of 30 |
| Time, average / slowest | 2.6 s / 4.6 s | 3.4 s / 6.9 s |
| Parts in one object, average | 13 | 24 |
| Price of one object, average | $0.0016 | $0.0024 |

Price was clearly not the problem. Shape was. Looking down the sheets, about half of the objects could be recognised.
Solid, simple things worked: a mushroom, a snowman, a turtle, a lighthouse. Things with legs or thin parts did not: a
dragon, a bicycle, a giraffe, a sword.

The longer instructions made the objects bigger and more detailed, and not one bit more recognisable. That was the
useful result of round two: more words in the prompt were not going to fix it.

Two smaller faults showed up as well. Three answers in 30 were broken JSON. And the model invented colours that were
not on the list, such as "glass", "steel" and "ruby".

## Round three: let it think

The result files showed something I had missed: the model had used zero thinking tokens in every call so far. It was
answering straight off.

Round three changed several things at once:

- **Thinking switched on**, at the medium level.
- **The shape of the answer locked with a schema**, so broken JSON and invented colours cannot happen.
- **Every part starts with a label**, written before its numbers, so the model says what it is about to place.
- **Rods and cones may point in any direction**, from one point to another. Before, they could only follow one of
  the three axes, so a slanted tail or leg could not be said at all.
- **Two worked examples** in the instructions, a rocket and a duck, both drawn and looked at before they went in.
- **A repair in the program**: an object that sinks below the floor is lifted back onto it. That costs no call.

| | Before | Thinking on | A larger model |
|---|---|---|---|
| Answers that could be read | 27 of 30 | 30 of 30 | 15 of 16, then the free quota ran out |
| Time, average / slowest | 3.4 s / 6.9 s | 8.1 s / 16.0 s | 21.8 s / 56.6 s |
| Thinking tokens, average | 0 | 1,942 | 3,496 |
| Price of one object, average | $0.0024 | $0.0073 | $0.0391 |
| Objects for $10 | about 4,100 | about 1,370 | about 255 |

Recognisable objects went from roughly 13 or 14 of 30 to roughly 20 to 22. That count is by eye from the sheets, so
take it as rough. The cat, the giraffe, the elephant, the sailboat, the helicopter and the piano now worked. The bakso
cart, the bicycle, the becak and the windmill still did not, and the castle tower and the treasure chest got worse.

The larger model made more detailed objects, not reliably better ones, and nobody waits 22 seconds for a block cat.

One honest limit: everything changed in the same round, so I cannot say which change did the most.

## Round four: show it its own work

The last idea was to draw the result, hand the picture back to the same model, and ask it to fix what it sees.

| | One call | After seeing its own picture |
|---|---|---|
| Answers that could be read | 30 of 30 | 30 of 30 |
| Time in all, average / slowest | 8.1 s / 16.0 s | 17.2 s / 30.8 s |
| Price of one object in all | $0.0073 | $0.0146 |

Some objects got clearly better. The rocket became white and red, the lighthouse got its stripes, the windmill got its
blades. About half did not change. The piano got worse: it lost its white keys. The bicycle and the becak still
failed. In all, two or three more objects became recognisable, for twice the time and twice the price.

That is not worth making every visitor wait for. So on the island it is a button, **Improve it**, that the visitor
presses when the first result is not good enough. The cost exists only when someone asks for it.

## What went live

- One call to `gemini-3.5-flash-lite` with thinking on and the answer locked to the schema. The instructions are
  round three's, character for character, because the test describes exactly that text. Change a word and the numbers
  above no longer describe what a visitor gets.
- A shelf of six ready-made objects that need no AI at all, so the island still works when the model does not.
- **Improve it**, as above, and **Save picture**, which saves the object as a 1024 × 1024 image.

## Keeping the bill small

A public text box wired to a paid model is an open wallet, so most of the server code is about saying no.

- The key stays on the server. The browser talks to the site, and the site talks to Google.
- A ledger counts every build before it is made: 6 for one visitor in a day, 25 a day for everyone together, and
  $0.80 a month. When any of the three is reached, the workshop says it is resting, and the shelf still works.
- A visitor is their network address hashed together with the date. The address itself is never stored, and the same
  person is a different visitor tomorrow.
- A build that fails is given back to the visitor, but what it cost still counts toward the month.
- If a visitor closes the tab while a build is running, the build is still finished and its real price recorded.
  Otherwise the money set aside for it would stay set aside until the end of the month.
- A request sent from another website is refused before the ledger or Google hears of it.

## What still fails

Thin things and things with many legs. A bicycle is two circles and some sticks; in a cube of 16 blocks a stick is
one block thick, and the model does not make that read as a bicycle. It answers anyway.

The scripts, the instructions and every answer from rounds three and four are in the repository, in
[docs/workshop-eval](https://github.com/ezrabrilliant/portfolio/tree/main/docs/workshop-eval), so the numbers here can
be checked.
