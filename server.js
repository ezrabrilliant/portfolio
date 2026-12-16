import express from "express";
import cors from "cors";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { registerGtidRoutes } from "./server/gtidProxy.js";
import { registerBuildRoutes } from "./server/buildProxy.js";

// The Workshop's Gemini key (GEMINI_API_KEY) lives in .env.local, never in the repo. Without the file the Workshop rests.
try { process.loadEnvFile(".env.local") } catch {}

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;
const GITHUB_USERNAME = "ezrabrilliant";
const CACHE_TTL = 60 * 60 * 1000; // 1 jam

// In-memory cache (per year key)
const cache = new Map(); // key: year string, value: { data, timestamp }

// CORS for dev mode
app.use(cors());

// API endpoint - GitHub data with server-side cache
app.get("/api/github", async (req, res) => {
  const year = req.query.y || "last"; // "last", "2024", "2025", etc.
  const cacheKey = `github_${year}`;

  // Return cache if still fresh
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return res.json(cached.data);
  }

  try {
    const [repoResult, contribResult] = await Promise.allSettled([
      fetch(
        `https://api.github.com/users/${GITHUB_USERNAME}/repos?per_page=100&sort=updated`
      ).then((r) => (r.ok ? r.json() : Promise.reject())),
      fetchContributions(year),
    ]);

    let totalRepos = 0,
      totalStars = 0,
      totalForks = 0;
    if (repoResult.status === "fulfilled") {
      const repos = repoResult.value;
      totalRepos = repos.length;
      totalStars = repos.reduce((acc, r) => acc + r.stargazers_count, 0);
      totalForks = repos.reduce((acc, r) => acc + r.forks_count, 0);
    }

    let contributions = [];
    let totalContributions = 0;
    if (contribResult.status === "fulfilled") {
      contributions = contribResult.value.levels;
      totalContributions = contribResult.value.total;
    }

    const data = {
      totalRepos,
      totalStars,
      totalForks,
      totalContributions,
      contributions,
    };

    // Update cache for this year
    cache.set(cacheKey, { data, timestamp: Date.now() });

    console.log(
      `[GitHub Cache] Fresh data (y=${year}) fetched at ${new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}`
    );

    res.json(data);
  } catch (err) {
    console.error("[GitHub Cache] Fetch error:", err);

    // Return stale cache if available
    if (cached) {
      return res.json(cached.data);
    }

    res.status(500).json({ error: "Failed to fetch GitHub data" });
  }
});

// GTID live prices + mods for the portfolio's GTID island (cached proxy of gtid.pro)
registerGtidRoutes(app);

// The Workshop: GET /api/build, POST /api/build and /api/build/improve, over an in-memory ledger. The limit lets an
// Improve it request (its picture is at most 400,000 characters) through; a body over it, or one that is not JSON,
// answers a JSON 400, as on the Worker.
app.use("/api/build", express.json({ limit: "600kb" }));
registerBuildRoutes(app);

// Unknown API routes answer a JSON 404, not the SPA's index.html
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// Vite's hashed build files never change under the same name: cache them for a year. A missing one is a 404
// (a stale tab asking for an old chunk), not index.html served as JavaScript.
app.use("/assets", express.static(join(__dirname, "dist", "assets"), { maxAge: "1y", immutable: true, fallthrough: false }));

// Everything else in the build (index.html, public/ files) keeps the default revalidated caching
app.use(express.static(join(__dirname, "dist")));

// SPA fallback - serve index.html for all non-API routes
app.get("/{*path}", (_req, res) => {
  res.sendFile(join(__dirname, "dist", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`GitHub cache TTL: ${CACHE_TTL / 1000 / 60} minutes`);
});

// --- Helper: fetch contributions from GitHub ---
async function fetchContributions(year = "last") {
  try {
    const res = await fetch(
      `https://github-contributions-api.jogruber.de/v4/${GITHUB_USERNAME}?y=${year}`
    );

    if (!res.ok) throw new Error("contributions api failed");
    const data = await res.json();
    const contributions = [];
    let total = 0;

    if (data.contributions && Array.isArray(data.contributions)) {
      for (const day of data.contributions) {
        const count = day.count || 0;
        total += count;
        let level = 0;
        if (count >= 10) level = 4;
        else if (count >= 6) level = 3;
        else if (count >= 3) level = 2;
        else if (count >= 1) level = 1;
        contributions.push(level);
      }
    }

    // For specific years, use the year key from total object
    const totalCount = year === "last"
      ? (data.total?.lastYear || total)
      : (data.total?.[year] || total);

    return { levels: contributions, total: totalCount };
  } catch {
    return { levels: [], total: 0 };
  }
}
