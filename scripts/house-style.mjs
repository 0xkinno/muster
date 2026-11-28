// House style gate: no emoji, no en or em dashes, no hype words, in committed prose and UI strings.
// Usage: node scripts/house-style.mjs [paths...]   (defaults to README, root docs, docs/, web/src strings)
import fs from "node:fs";
import path from "node:path";

const BANNED = ["revolutionary", "seamless", "cutting-edge", "world-class", "military-grade", "game-changing"];
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{1F900}-\u{1F9FF}]/u;
const DASH = /[–—]/;
const root = new URL("..", import.meta.url).pathname;
const SKIP_DIRS = new Set(["node_modules", ".git", "reference", "out", "cache", "dist", "lib", "broadcast", "runs", "abis", "screenshots", "fonts", ".vercel"]);
const EXT = new Set([".md", ".ts", ".tsx", ".json", ".html", ".mjs", ".sol", ".yml", ".yaml", ".css"]);
// Files whose text is data or generated, not prose.
const SKIP_FILES = new Set(["package-lock.json", "FACTS.json", "tsconfig.json"]);

function walk(p, out = []) {
  const st = fs.statSync(p);
  if (st.isFile()) { out.push(p); return out; }
  for (const e of fs.readdirSync(p)) {
    if (SKIP_DIRS.has(e)) continue;
    walk(path.join(p, e), out);
  }
  return out;
}

const args = process.argv.slice(2);
const targets = args.length ? args : [root];
const files = targets.flatMap((t) => walk(path.resolve(t))).filter((f) => EXT.has(path.extname(f)) && !SKIP_FILES.has(path.basename(f)));
// Source code is checked only in string literals that reach the UI (web/src) and in prose files.
const prose = (f) => f.endsWith(".md") || f.includes(`${path.sep}web${path.sep}src${path.sep}`) || f.endsWith(".html");

let bad = 0;
for (const f of files) {
  if (!prose(f)) continue;
  const lines = fs.readFileSync(f, "utf8").split("\n");
  lines.forEach((line, i) => {
    const rel = path.relative(root, f);
    if (EMOJI.test(line)) { console.log(`${rel}:${i + 1} emoji`); bad++; }
    if (DASH.test(line)) { console.log(`${rel}:${i + 1} en or em dash`); bad++; }
    const lower = line.toLowerCase();
    for (const w of BANNED) if (lower.includes(w)) { console.log(`${rel}:${i + 1} banned word "${w}"`); bad++; }
  });
}
if (bad) { console.log(`house-style: ${bad} problem(s)`); process.exit(1); }
console.log(`house-style: ok (${files.filter(prose).length} prose files)`);
