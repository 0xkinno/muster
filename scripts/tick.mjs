// Tick a task.md checkbox by a unique substring of its line. Usage: node scripts/tick.mjs "substring"
import fs from "node:fs";
const f = new URL("../task.md", import.meta.url);
const key = process.argv[2];
const lines = fs.readFileSync(f, "utf8").split("\n");
const hits = lines.map((l, i) => [l, i]).filter(([l]) => l.startsWith("- [ ]") && l.includes(key));
if (hits.length !== 1) { console.error(`expected 1 open match for "${key}", got ${hits.length}`); process.exit(1); }
lines[hits[0][1]] = hits[0][0].replace("- [ ]", "- [x]");
fs.writeFileSync(f, lines.join("\n"));
console.log("ticked:", lines[hits[0][1]].slice(0, 90));
