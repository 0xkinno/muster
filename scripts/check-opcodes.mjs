// Fails if compiled or deployed bytecode contains Cancun opcodes that QIE does not support.
// 0x5c TLOAD, 0x5d TSTORE, 0x5e MCOPY. Walks the code and skips PUSH immediates, so data bytes never false-trigger.
// Usage: node scripts/check-opcodes.mjs [artifact.json ...]   or   --address 0x... --rpc URL
import fs from "node:fs";
import path from "node:path";

const FORBIDDEN = new Map([[0x5c, "TLOAD"], [0x5d, "TSTORE"], [0x5e, "MCOPY"]]);

export function scan(hex) {
  const code = Buffer.from(hex.replace(/^0x/, ""), "hex");
  const found = [];
  for (let i = 0; i < code.length; ) {
    const op = code[i];
    if (FORBIDDEN.has(op)) found.push({ pc: i, op: FORBIDDEN.get(op) });
    i += op >= 0x60 && op <= 0x7f ? op - 0x5f + 1 : 1; // PUSH1..PUSH32 carry data bytes
  }
  return found;
}

async function main() {
  const args = process.argv.slice(2);
  let targets = [];
  const ai = args.indexOf("--address");
  if (ai >= 0) {
    const ri = args.indexOf("--rpc");
    const rpc = ri >= 0 ? args[ri + 1] : "https://rpc1mainnet.qie.digital/";
    const r = await fetch(rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getCode", params: [args[ai + 1], "latest"] }) });
    targets.push({ name: args[ai + 1], hex: (await r.json()).result });
  } else {
    const out = new URL("../contracts/out", import.meta.url).pathname;
    const files = args.length ? args : fs.readdirSync(out).filter((d) => d.endsWith(".sol") && !d.endsWith(".t.sol") && !d.endsWith(".s.sol") && d !== "Naive.sol").flatMap((d) => fs.readdirSync(path.join(out, d)).filter((f) => f.endsWith(".json")).map((f) => path.join(out, d, f)));
    for (const f of files) {
      const j = JSON.parse(fs.readFileSync(f, "utf8"));
      const hex = j.deployedBytecode?.object;
      if (hex && hex.length > 2) targets.push({ name: path.basename(f, ".json"), hex });
    }
  }
  let bad = 0;
  for (const t of targets) {
    const f = scan(t.hex);
    if (f.length) { bad++; console.log(`FAIL ${t.name}: ${f.slice(0, 5).map((x) => `${x.op}@${x.pc}`).join(", ")}`); }
    else console.log(`ok   ${t.name} (${(t.hex.length - 2) / 2} bytes)`);
  }
  if (bad) process.exit(1);
}
if (import.meta.url === `file://${process.argv[1]}`) await main();
