# How `../glyph-blade.js` is built

`glyph-blade.js` is the real Glyph Blade game (github.com/ezrabrilliant/glyph-blade, commit `7cb6501`) compiled into
one script the portfolio page can mount inside a section. Nothing in the game was rewritten: the rig, cloth, combat,
spirit brain, shaders and world are its own modules.

## What was added to the game's source

- `src/embed.ts` (here as `embed.ts`): a second entry next to `main.ts`. It builds the same scene in the same order,
  leaves out the menu, pickers, records and settings, and returns `{ play, exit, dash, mode, setLive, still, freed }`.
- `vite.embed.config.ts`: a library build to one IIFE file, `window.GlyphBlade`, with three.js bundled in.
- `upstream.patch`: four small changes to existing files, each harmless to the full game:
  - `ui/dom.ts`: HUD lookups can be scoped to a host element as `[data-gb="id"]`, so the game's ids never meet the page's.
  - `render/pipeline.ts`: the canvas' own size sets the picture size (in the full game the canvas is the window, so nothing changes).
  - `ui/screens.ts` and `input/input.ts`: a `wantsKeys()` hook, so the keyboard handler leaves the page alone unless a run is on.

The game's 32 tests pass with the patch applied.

## Rebuild

```bash
git clone https://github.com/ezrabrilliant/glyph-blade && cd glyph-blade
git apply path/to/upstream.patch
cp path/to/embed.ts src/ && cp path/to/vite.embed.config.ts .
npm ci && npx vite build -c vite.embed.config.ts     # -> dist-embed/glyph-blade.js (593 kB, 158 kB gzipped)
```

## What the page must supply

One host element holding `<canvas data-gb="gl">` and the HUD elements `data-gb="freed"`, `"vigor"`, `"hpNum"`, `"hp"`
and `"combo"`. Then `GlyphBlade.mount(host, { onMode, offset })`.

## Known

- The page already loads three.js r128 for the hero island, so three.js is on the page twice and logs
  "Multiple instances of Three.js". It is harmless here. If this is built into the real site, move the hero to the
  same three.js or load the game only when its chapter is near.
- A finished run saves the visitor's totals in `localStorage` under `glyphblade.v1`, on the portfolio's own origin.
- The better home for `embed.ts` and the patch is the glyph-blade repository itself, published as a build of its own.
