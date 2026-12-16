// Contact sheet for column-style results: { prompts, columns: { name: { price:[in,out], ground:bool, note, results:{prompt: r} } } }
// Usage: node sheet2.mjs <results.json> <out.html> [out.png]
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { voxelise, N } from "./voxel.mjs";

const [inPath, outHtml, outPng] = process.argv.slice(2);
const data = JSON.parse(readFileSync(inPath, "utf8"));
const names = Object.keys(data.columns);
const cols = {};
for (const n of names) {
  const col = data.columns[n], [pin, pout] = col.price;
  cols[n] = data.prompts.map((p) => {
    const r = col.results[p];
    if (!r) return { state: "not run" };
    if (!r.ok) return { state: `failed (${r.status || "error"})`, note: (r.error || r.parseError || "").slice(0, 90) };
    const v = voxelise(r.recipe, { ground: !!col.ground });
    const out = (r.tokens?.out ?? 0) + (r.tokens?.thoughts ?? 0);
    return { state: "ok", cells: v.cells, parts: r.recipe.parts.length, ms: r.ms ?? 0, out, cost: ((r.tokens?.in ?? 0) * pin + out * pout) / 1e6, unknown: v.unknown, bad: v.bad, lost: v.lost };
  });
}

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${data.title ?? "Voxel recipe test"}</title><style>
body{margin:0;padding:20px;font:13px/1.4 system-ui,sans-serif;background:#dfe9ee;color:#23292d}
h1{font-size:18px;margin:0 0 4px} p{margin:0 0 14px;max-width:900px}
table{border-collapse:separate;border-spacing:8px} th{font-size:12px;text-align:left;padding:2px 4px;vertical-align:bottom;max-width:300px}
th small{display:block;font-weight:400;color:#4a555c}
td.cell{background:linear-gradient(#c5dae6,#e6eef1);border-radius:8px;padding:6px;vertical-align:top;width:300px}
td.p{font-weight:600;width:110px;vertical-align:middle} canvas{display:inline-block;width:146px;height:150px}
.m{font-size:11px;color:#4a555c} .warn{color:#9a4a1c} .fail{padding:50px 8px;color:#8a3a30}
</style></head><body><h1>${data.title ?? "Voxel recipe test"}</h1>
<p>${data.intro ?? "Each cell shows what was built from the request on the left, drawn from two sides, with block count, parts, time, tokens and the paid-rate cost of that one answer."}</p>
<table><tr><th></th>${names.map((n) => `<th>${n}<small>${data.columns[n].note ?? ""}</small></th>`).join("")}</tr>
${data.prompts.map((p, i) => `<tr><td class="p">${p}</td>${names.map((n) => {
  const c = cols[n][i];
  if (c.state !== "ok") return `<td class="cell"><div class="fail">${c.state}<br><span class="m">${c.note ?? ""}</span></div></td>`;
  return `<td class="cell"><canvas data-m="${n}" data-i="${i}" data-v="0" width="292" height="300"></canvas><canvas data-m="${n}" data-i="${i}" data-v="1" width="292" height="300"></canvas>
<div class="m">${c.cells.length} blocks · ${c.parts} parts · ${(c.ms / 1000).toFixed(1)} s · ${c.out} tokens · $${c.cost.toFixed(4)}${c.lost ? ` <span class="warn">· ${c.lost} blocks outside the grid</span>` : ""}${c.unknown.length ? ` <span class="warn">· unknown colours: ${c.unknown.join(", ")}</span>` : ""}${c.bad ? ` <span class="warn">· ${c.bad} unreadable parts</span>` : ""}</div></td>`;
}).join("")}</tr>`).join("\n")}
</table><script>
const S=${JSON.stringify(cols)},N=${N};
function shade(hex,f){const n=parseInt(hex.slice(1),16);const c=[n>>16,n>>8&255,n&255].map(v=>Math.max(0,Math.min(255,Math.round(v*f))));return "rgb("+c+")"}
for(const cv of document.querySelectorAll("canvas")){
  const cell=S[cv.dataset.m][cv.dataset.i],view=+cv.dataset.v,g=cv.getContext("2d");
  // view 0: the front (+z) and right (+x) sides face the viewer; view 1: the model turned to show its front and left
  const pts=cell.cells.map(([x,y,z,c])=>view?[z,y,N-1-x,c]:[x,y,z,c]);
  const key=(x,y,z)=>x+","+y+","+z,has=new Set(pts.map(p=>key(p[0],p[1],p[2])));
  const T=8,H=8.5,ox=cv.width/2,base=cv.height-6;
  pts.sort((a,b)=>(a[0]+a[2])-(b[0]+b[2])||a[1]-b[1]);
  const P=(x,y,z)=>[ox+(x-z)*T,base-N*T+(x+z)*T/2-y*H];
  const face=(q,fill)=>{g.beginPath();q.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();g.fillStyle=fill;g.fill();g.strokeStyle="rgba(0,0,0,.13)";g.lineWidth=.6;g.stroke()};
  for(const [x,y,z,c] of pts){
    if(!has.has(key(x,y+1,z)))face([P(x,y+1,z),P(x+1,y+1,z),P(x+1,y+1,z+1),P(x,y+1,z+1)],shade(c,1.1));
    if(!has.has(key(x,y,z+1)))face([P(x,y+1,z+1),P(x+1,y+1,z+1),P(x+1,y,z+1),P(x,y,z+1)],shade(c,.93));
    if(!has.has(key(x+1,y,z)))face([P(x+1,y+1,z),P(x+1,y+1,z+1),P(x+1,y,z+1),P(x+1,y,z)],shade(c,.78));
  }
}
</script></body></html>`;
writeFileSync(outHtml, html);
console.log(`wrote ${outHtml}`);

if (outPng) {
  const { chromium } = await import(pathToFileURL("c:/Users/SAMATOR/Documents/Code/react/portfolio/node_modules/playwright-core/index.mjs").href);
  const browser = await chromium.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 130 + 316 * names.length + 40, height: 900 } });
    await page.goto(pathToFileURL(outHtml).href);
    await page.screenshot({ path: outPng, fullPage: true });
    console.log(`wrote ${outPng}`);
    const rows = await page.$$eval("tr", (trs) => trs.map((t) => { const b = t.getBoundingClientRect(); return [b.top + scrollY, b.bottom + scrollY]; }));
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    if (rows.length > 11) for (let i = 1, n = 1; i < rows.length; i += 8, n++) {
      const top = rows[i][0] - 6, bottom = rows[Math.min(i + 7, rows.length - 1)][1] + 6;
      const part = outPng.replace(/\.png$/, `-${n}.png`);
      await page.screenshot({ path: part, fullPage: true, clip: { x: 0, y: top, width, height: bottom - top } });
      console.log(`wrote ${part}`);
    }
  } finally { await browser.close(); }
}
