// Round 4: the model is shown a picture of what its parts rendered to and asked to repair them (one extra call).
// Usage: node run4.mjs <path-to-.env.local> <out.json>
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { pathToFileURL, fileURLToPath } from "node:url";
import { SYSTEM3, SCHEMA } from "./v3prompt.mjs";

const [envPath, outPath] = process.argv.slice(2);
const key = readFileSync(envPath, "utf8").split(/\r?\n/).map((l) => l.match(/^GEMINI_API_KEY=(.*)$/)?.[1]).find(Boolean)?.trim().replace(/^["']|["']$/g, "");
if (!key) throw new Error("GEMINI_API_KEY not found");

const MODEL = "gemini-3.5-flash-lite", PRICE = [0.3, 2.5], COL = "3.5-flash-lite, thinking on";
const here = fileURLToPath(new URL(".", import.meta.url));
const v3 = JSON.parse(readFileSync(new URL("./results-v3.json", import.meta.url), "utf8"));
const first = v3.columns[COL].results;
const PROMPTS = v3.prompts;

// 1. pictures of the first-pass models, cut from the round-3 sheet (the two views of one model, side by side)
mkdirSync(`${here}/pics`, { recursive: true });
const { chromium } = await import(pathToFileURL("c:/Users/SAMATOR/Documents/Code/react/portfolio/node_modules/playwright-core/index.mjs").href);
const browser = await chromium.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", headless: true });
const pics = {};
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  await page.goto(pathToFileURL(`${here}/sheet-round3.html`).href);
  for (const [i, prompt] of PROMPTS.entries()) {
    if (!first[prompt]?.ok) continue;
    const box = await page.evaluate(([m, idx]) => {
      const cs = [...document.querySelectorAll("canvas")].filter((c) => c.dataset.m === m && +c.dataset.i === idx);
      if (!cs.length) return null;
      const r = cs.map((c) => c.getBoundingClientRect());
      const x = Math.min(...r.map((b) => b.left)) + scrollX, y = Math.min(...r.map((b) => b.top)) + scrollY;
      return { x, y, width: Math.max(...r.map((b) => b.right)) + scrollX - x, height: Math.max(...r.map((b) => b.bottom)) + scrollY - y };
    }, [COL, i]);
    if (!box) continue;
    const file = `${here}/pics/${i}.png`;
    await page.screenshot({ path: file, fullPage: true, clip: box });
    pics[prompt] = readFileSync(file).toString("base64");
  }
} finally { await browser.close(); }
console.log(`pictures: ${Object.keys(pics).length}`);

// 2. the repair call
async function repair(prompt) {
  const t0 = Date.now();
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM3 }] },
      contents: [{ role: "user", parts: [
        { text: `Build: ${prompt}\n\nYour first attempt was:\n${JSON.stringify(first[prompt].recipe)}\n\nThe picture shows how those parts actually rendered as blocks. Left: the model seen from its front-right. Right: the same model seen from its front-left.` },
        { inlineData: { mimeType: "image/png", data: pics[prompt] } },
        { text: `Look at the picture as a stranger would: would they say "${prompt}" within two seconds? Name what is wrong (buried or invisible details, parts merged into a lump, missing identifying features, wrong proportions, floating pieces, too small for the grid), then return the complete corrected model. Keep what already works; change or add parts where the picture shows a problem.` },
      ] }],
      generationConfig: { responseMimeType: "application/json", responseSchema: SCHEMA, maxOutputTokens: 24000, thinkingConfig: { thinkingLevel: "medium" } },
    }),
    signal: AbortSignal.timeout(120000),
  });
  const ms = Date.now() - t0;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, status: res.status, error: (body.error?.message ?? "").slice(0, 300), ms };
  const text = (body.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("");
  const u = body.usageMetadata ?? {};
  let recipe = null, parseError = null;
  try { recipe = JSON.parse(text); } catch (e) { parseError = e.message; }
  if (recipe && !Array.isArray(recipe.parts)) { parseError = "no parts array"; recipe = null; }
  // cost and time shown for this column are for BOTH calls together
  const a = first[prompt];
  return { ok: !!recipe, status: 200, ms: ms + a.ms, secondMs: ms, parseError, tokens: { in: (u.promptTokenCount ?? 0) + a.tokens.in, out: (u.candidatesTokenCount ?? 0) + a.tokens.out, thoughts: (u.thoughtsTokenCount ?? 0) + a.tokens.thoughts }, recipe };
}

const prior = existsSync(outPath) ? JSON.parse(readFileSync(outPath, "utf8")).columns?.["after seeing its own picture"]?.results ?? {} : {};
const second = { ...prior };
const save = () => writeFileSync(outPath, JSON.stringify({
  title: "Voxel recipe test, round 4: does looking at its own result help?",
  intro: "Left: one call (round 3). Right: the same model was then shown a picture of that result and asked to repair it. Time, tokens and cost on the right are for both calls together.",
  prompts: PROMPTS,
  columns: {
    "one call": { price: PRICE, ground: true, note: "3.5-flash-lite, thinking on", results: first },
    "after seeing its own picture": { price: PRICE, ground: true, note: "one extra call with the picture", results: second },
  },
}, null, 1));

for (const prompt of PROMPTS) {
  if (second[prompt]?.ok || !pics[prompt]) continue;
  let r = await repair(prompt).catch((e) => ({ ok: false, status: 0, error: e.message, ms: 0 }));
  for (let i = 0; i < 2 && !r.ok && [429, 500, 503, 0].includes(r.status); i++) {
    await new Promise((s) => setTimeout(s, 35000));
    r = await repair(prompt).catch((e) => ({ ok: false, status: 0, error: e.message, ms: 0 }));
  }
  second[prompt] = r;
  save();
  console.log(`${prompt.padEnd(28)} ${r.ok ? `ok parts=${r.recipe.parts.length}` : `FAIL ${r.status} ${r.error ?? r.parseError ?? ""}`.slice(0, 130)} second call ${r.secondMs ?? 0}ms`);
  if (!r.ok && r.status === 429) { console.log("rate limit reached, stopping"); break; }
  await new Promise((s) => setTimeout(s, 4000));
}
save();
console.log("done");
