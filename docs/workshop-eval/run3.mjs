// Round 3: thinking on, schema-locked answers, labels, two-point parts, verified examples, program-side ground repair.
// Usage: node run3.mjs <path-to-.env.local> <out.json>
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { SYSTEM3, SCHEMA } from "./v3prompt.mjs";

const [envPath, outPath] = process.argv.slice(2);
const key = readFileSync(envPath, "utf8").split(/\r?\n/).map((l) => l.match(/^GEMINI_API_KEY=(.*)$/)?.[1]).find(Boolean)?.trim().replace(/^["']|["']$/g, "");
if (!key) throw new Error("GEMINI_API_KEY not found");
const before = JSON.parse(readFileSync(new URL("./results-v2.json", import.meta.url), "utf8"));
const PROMPTS = before.prompts;

const LANES = {
  "3.5-flash-lite, thinking on": { model: "gemini-3.5-flash-lite", price: [0.3, 2.5], thinking: "medium", note: "new instructions · $0.30 / $2.50 per 1M" },
  "4-hydrogen": { model: "gemini-4-hydrogen", price: [1.5, 7.5], thinking: "medium", note: "new instructions · $1.50 / $7.50 per 1M" },
};

async function ask(lane, prompt, useSchema) {
  const t0 = Date.now();
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${lane.model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM3 }] },
      contents: [{ role: "user", parts: [{ text: `Build: ${prompt}` }] }],
      generationConfig: { responseMimeType: "application/json", ...(useSchema ? { responseSchema: SCHEMA } : {}), maxOutputTokens: 24000, thinkingConfig: { thinkingLevel: lane.thinking } },
    }),
    signal: AbortSignal.timeout(120000),
  });
  const ms = Date.now() - t0;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, status: res.status, error: (body.error?.message ?? "").slice(0, 300), ms };
  const text = (body.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("");
  const u = body.usageMetadata ?? {};
  let recipe = null, parseError = null;
  try { recipe = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch (e) { parseError = e.message; }
  if (recipe && !Array.isArray(recipe.parts)) { parseError = "no parts array"; recipe = null; }
  return { ok: !!recipe, status: 200, ms, parseError, schema: useSchema, finish: body.candidates?.[0]?.finishReason, tokens: { in: u.promptTokenCount ?? 0, out: u.candidatesTokenCount ?? 0, thoughts: u.thoughtsTokenCount ?? 0 }, recipe, raw: recipe ? undefined : text.slice(0, 300) };
}

const prior = existsSync(outPath) ? JSON.parse(readFileSync(outPath, "utf8")).columns : {};
const columns = {
  "before: 3.5-flash-lite, no thinking": { price: [0.3, 2.5], note: "round 2, improved instructions", results: before.results["improved instructions"] },
  ...Object.fromEntries(Object.entries(LANES).map(([n, l]) => [n, { price: l.price, ground: true, note: l.note, results: prior[n]?.results ?? {} }])),
};
const save = () => writeFileSync(outPath, JSON.stringify({ title: "Voxel recipe test, round 3", intro: "Left: the round-2 result. Middle and right: thinking switched on, answers locked to a schema, every part labelled, bars and cones in any direction, two checked examples, and a program-side repair that stands the model on the ground. Under each: blocks, parts, time, tokens (including thinking) and the paid-rate cost of that one answer.", prompts: PROMPTS, columns }, null, 1));

await Promise.all(Object.entries(LANES).map(async ([name, lane]) => {
  const out = columns[name].results;
  let useSchema = true;
  for (const prompt of PROMPTS) {
    if (out[prompt]?.ok) continue;
    let r = await ask(lane, prompt, useSchema).catch((e) => ({ ok: false, status: 0, error: e.message, ms: 0 }));
    if (!r.ok && r.status === 400 && useSchema) { console.log(`${name}: schema rejected (${r.error.slice(0, 120)}), continuing without it`); useSchema = false; r = await ask(lane, prompt, false).catch((e) => ({ ok: false, status: 0, error: e.message, ms: 0 })); }
    for (let i = 0; i < 2 && !r.ok && [429, 500, 503, 0].includes(r.status); i++) {
      await new Promise((s) => setTimeout(s, 35000));
      r = await ask(lane, prompt, useSchema).catch((e) => ({ ok: false, status: 0, error: e.message, ms: 0 }));
    }
    out[prompt] = r;
    save();
    console.log(`${name.padEnd(28)} ${prompt.padEnd(28)} ${r.ok ? `ok parts=${r.recipe.parts.length}` : `FAIL ${r.status} ${r.error ?? r.parseError ?? ""}`.slice(0, 130)} ${r.ms}ms ${r.tokens ? `out=${r.tokens.out} think=${r.tokens.thoughts}` : ""}`);
    if (!r.ok && r.status === 429) { console.log(`${name}: rate limit reached, stopping this lane`); break; }
    await new Promise((s) => setTimeout(s, 4500));
  }
}));
save();
