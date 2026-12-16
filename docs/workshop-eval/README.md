# Workshop AI test record (feature 23, 16 Dec 2026)

The scripts and results behind `docs/brief-fitur-baru.md` section 9, kept so the numbers can be checked again.

- `voxel.mjs`: recipe (list of parts) to blocks. `v3prompt.mjs`: the instructions, schema and two worked examples.
- `run3.mjs`: round 3 (thinking on, schema). `run4.mjs`: round 4 (the model repairs its result from a picture).
- `results-v3.json`, `results-v4.json`: every answer, with time and token counts.
- `sheet-round3.png`, `sheet-round4.png`: every result drawn from two sides. `examples.png`: the two worked examples.
- `sheet2.mjs`: draws a sheet from a results file.

The scripts were run from a temp folder and read the key from `.env.local`; paths inside them are as they were then.
