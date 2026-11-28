// Copies build-time inputs from the repo root into web/src/generated so the Vercel root can be web/ alone.
// When the sources are not reachable (a build with only web/), the committed copies are used.
import fs from "node:fs";
import path from "node:path";
const here = path.dirname(new URL(import.meta.url).pathname);
const web = path.resolve(here, "..");
const repo = path.resolve(web, "..");
const out = path.join(web, "src/generated");
fs.mkdirSync(out, { recursive: true });
const pairs = [
  ["contracts/deployments/1990.json", "deployment-1990.json"],
  ["contracts/deployments/31990.json", "deployment-31990.json", true],
  ["docs/FACTS.json", "facts.json"],
  ["docs/FINDINGS.md", "findings.md"],
];
for (const [src, dst, optional] of pairs) {
  const s = path.join(repo, src);
  if (fs.existsSync(s)) { fs.copyFileSync(s, path.join(out, dst)); console.log("synced", dst); }
  else if (!optional && !fs.existsSync(path.join(out, dst))) { console.error("missing", src); process.exit(1); }
}
