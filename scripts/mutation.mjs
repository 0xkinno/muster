// Mutation testing for MusterPayroll.sol.
// Generates single-edit mutants (operator swaps, negated guards, deleted statements, flipped booleans, constants),
// compiles and tests each in an isolated copy of contracts/, and records killed / survived / invalid.
// usage: node scripts/mutation.mjs [--max 140] [--workers 4] [--full] [--only <id,id>] [--out file] [--list]
//   default test settings are light (fuzz 64, invariant 16). --full uses the repo's own (fuzz 512, invariant 512x128).
import fs from "node:fs";
import path from "node:path";
import { spawn, execSync } from "node:child_process";

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const MAX = Number(opt("--max", 140)), WORKERS = Number(opt("--workers", 4));
const FULL = args.includes("--full"), LIST = args.includes("--list");
const ONLY = opt("--only", "") ? opt("--only", "").split(",").map(Number) : null;
const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "contracts/src/MusterPayroll.sol");
const OUT = path.resolve(opt("--out", path.join(ROOT, "docs/runs/mutation.json")));
const orig = fs.readFileSync(SRC, "utf8").split("\n");

// ---------- generate ----------
const start = orig.findIndex((l) => /^contract MusterPayroll/.test(l));
const isCode = (l) => { const t = l.trim(); return t && !t.startsWith("//") && !t.startsWith("*") && !t.startsWith("/*") && !/^(pragma|import|error|event|struct|enum|using)\b/.test(t); };
const mutants = [];
const add = (line, cls, desc, newLine) => { if (newLine !== orig[line]) mutants.push({ line: line + 1, cls, desc, newLine }); };
const swaps = [[" > ", " >= ", "compare"], [" >= ", " > ", "compare"], [" < ", " <= ", "compare"], [" <= ", " < ", "compare"], [" == ", " != ", "compare"], [" != ", " == ", "compare"],
  [" + ", " - ", "arith"], [" - ", " + ", "arith"], [" * ", " / ", "arith"], [" / ", " * ", "arith"], [" && ", " || ", "logic"], [" || ", " && ", "logic"]];
for (let i = start; i < orig.length; i++) {
  const l = orig[i]; if (!isCode(l)) continue;
  const code = l.replace(/\/\/.*$/, "");
  for (const [a, b, cls] of swaps) {
    let idx = -1;
    while ((idx = code.indexOf(a, idx + 1)) >= 0) {
      if (cls === "compare" && /\bmapping\b|=>/.test(code) && a.trim() === ">") continue;
      add(i, cls, `${a.trim()} -> ${b.trim()}`, l.slice(0, idx) + b + l.slice(idx + a.length));
    }
  }
  for (const [a, b] of [["true", "false"], ["false", "true"]]) {
    const m = new RegExp(`\\b${a}\\b`).exec(code);
    if (m) add(i, "bool", `${a} -> ${b}`, l.slice(0, m.index) + b + l.slice(m.index + a.length));
  }
  const g = /^(\s*)if \((.+)\) (revert|return)\b(.*)$/.exec(l);
  if (g) add(i, "guard", "negate guard", `${g[1]}if (!(${g[2]})) ${g[3]}${g[4]}`);
  const g2 = /^(\s*)if \((.+)\) \{\s*$/.exec(l);
  if (g2) add(i, "guard", "negate branch", `${g2[1]}if (!(${g2[2]})) {`);
  const t = l.trim();
  const isDecl = /^(uint\d*|int\d*|bool|address|bytes\d*|string|Hold|Seal|Standing|Snapshot|IERC20|[A-Z]\w+(\[\])?)\s+(memory\s+|storage\s+|calldata\s+)?\w+\s*(=|;)/.test(t) && !/^(emit|revert)\b/.test(t);
  const stmt = t.endsWith(";") && !t.startsWith("return") && !t.startsWith("revert") && !isDecl &&
    (/^[A-Za-z_][\w.\[\]()]*\s*(=|\+=|-=)\s/.test(t) || /^(emit\s|_[A-Za-z]+\(|[A-Za-z_.]+\.(safeTransfer|safeTransferFrom|sendValue|swapETHForExactTokens|forceApprove|approve)\()/.test(t) || /^\w+\+\+;|^\+\+\w+;/.test(t));
  if (stmt) add(i, "delete", "delete statement", l.replace(/\S.*$/, "// MUTANT: removed"));
  if (/\bconstant\b/.test(l)) { const m = /=\s*(\d+)\s*;/.exec(l); if (m) add(i, "const", `${m[1]} -> ${Number(m[1]) + 1}`, l.replace(m[0], `= ${Number(m[1]) + 1};`)); }
}
// seeded shuffle, keep up to MAX, balanced across classes
let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const byCls = {}; mutants.forEach((m) => (byCls[m.cls] ||= []).push(m));
Object.values(byCls).forEach((a) => a.sort(() => rnd() - 0.5));
let chosen = [];
if (mutants.length <= MAX) chosen = mutants.slice();
else { const classes = Object.keys(byCls); let k = 0; while (chosen.length < MAX) { const c = byCls[classes[k++ % classes.length]]; if (c.length) chosen.push(c.pop()); else if (classes.every((x) => !byCls[x].length)) break; } }
chosen.sort((a, b) => a.line - b.line).forEach((m, i) => (m.id = i + 1));
console.log(`generated ${mutants.length} mutants, testing ${chosen.length}: ` + Object.entries(chosen.reduce((o, m) => ((o[m.cls] = (o[m.cls] || 0) + 1), o), {})).map(([k, v]) => `${k} ${v}`).join(", "));
if (LIST) { chosen.forEach((m) => console.log(m.id, m.line, m.cls, m.desc, "|", orig[m.line - 1].trim())); process.exit(0); }

// ---------- run ----------
const WORK = "/tmp/muster-mut";
fs.rmSync(WORK, { recursive: true, force: true }); fs.mkdirSync(WORK, { recursive: true });
const env = { ...process.env, FOUNDRY_OPTIMIZER: "false", FOUNDRY_FUZZ_RUNS: FULL ? "512" : "64", FOUNDRY_INVARIANT_RUNS: FULL ? "512" : "16", FOUNDRY_PROFILE: "default" };
function setup(n) {
  const d = path.join(WORK, "w" + n); fs.mkdirSync(d, { recursive: true });
  for (const f of ["foundry.toml", "src", "test", "script"]) execSync(`cp -r ${path.join(ROOT, "contracts", f)} ${d}/`);
  for (const l of ["lib", "node_modules"]) fs.symlinkSync(path.join(ROOT, "contracts", l), path.join(d, l));
  if (fs.existsSync(path.join(ROOT, "contracts/deployments"))) execSync(`cp -r ${path.join(ROOT, "contracts/deployments")} ${d}/`);
  return d;
}
const run = (d, timeout = 600000) => new Promise((res) => {
  const p = spawn("forge", ["test", "--no-match-contract", "Fork", "-q"], { cwd: d, env });
  let out = ""; p.stdout.on("data", (b) => (out += b)); p.stderr.on("data", (b) => (out += b));
  const t = setTimeout(() => { p.kill("SIGKILL"); res({ code: 124, out }); }, timeout);
  p.on("close", (code) => { clearTimeout(t); res({ code, out }); });
});
const dirs = Array.from({ length: WORKERS }, (_, i) => setup(i));
console.log("baseline (unmutated) ...");
const base = await run(dirs[0]);
if (base.code !== 0) { console.log("baseline FAILED, aborting\n" + base.out.slice(-1500)); process.exit(1); }
console.log("baseline passes");
const todo = chosen.filter((m) => !ONLY || ONLY.includes(m.id));
const results = [];
let next = 0, done = 0;
async function worker(d) {
  while (next < todo.length) {
    const m = todo[next++];
    const lines = orig.slice(); lines[m.line - 1] = m.newLine;
    fs.writeFileSync(path.join(d, "src/MusterPayroll.sol"), lines.join("\n"));
    const t0 = Date.now(); const r = await run(d);
    let status = "killed";
    if (r.code === 0) status = "survived";
    else if (r.code === 124) status = "timeout";
    else if (/Compiler run failed|Error \(\d+\)|ParserError|DeclarationError|TypeError/.test(r.out) && !/\[FAIL/.test(r.out)) status = "invalid";
    const failing = (r.out.match(/\[FAIL[^\]]*\]\s*(\w+)\(?/g) || []).slice(0, 2).map((s) => s.replace(/\[FAIL[^\]]*\]\s*/, ""));
    results.push({ id: m.id, line: m.line, cls: m.cls, mutation: m.desc, original: orig[m.line - 1].trim(), mutated: m.newLine.trim(), status, killedBy: failing, seconds: Math.round((Date.now() - t0) / 1000) });
    console.log(`[${++done}/${todo.length}] #${m.id} L${m.line} ${m.cls} ${m.desc}: ${status}`);
  }
}
await Promise.all(dirs.map(worker));
results.sort((a, b) => a.id - b.id);
const cnt = (s) => results.filter((r) => r.status === s).length;
const valid = results.length - cnt("invalid");
const summary = { contract: "MusterPayroll.sol", tool: "scripts/mutation.mjs", settings: FULL ? "fuzz 512, invariant 512x128" : "fuzz 64, invariant 16", generated: mutants.length, tested: results.length, killed: cnt("killed") + cnt("timeout"), survived: cnt("survived"), invalid: cnt("invalid"), score: valid ? Number(((100 * (cnt("killed") + cnt("timeout"))) / valid).toFixed(1)) : 0 };
fs.writeFileSync(OUT, JSON.stringify({ summary, results }, null, 1));
console.log(JSON.stringify(summary));
