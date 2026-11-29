// Collects the transactions of the real QIE Wallet pass from the explorer and writes docs/runs/wallet-pass-<date>.json.
// The human signs with the real extension; this only reads what landed on chain from the given wallets since a time.
//   node scripts/wallet-pass.mjs --since 2026-11-29T05:00:00Z
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { ROOT } from "./lib/chain.mjs";
dotenv.config({ path: path.join(ROOT, ".env.local"), quiet: true });
const since = Date.parse(process.argv[process.argv.indexOf("--since") + 1] || "1970-01-01");
const dep = JSON.parse(fs.readFileSync(path.join(ROOT, "contracts/deployments/1990.json"), "utf8"));
const wallets = { payer: process.env.PAYER_ADDRESS, payeeA: process.env.PAYEE_A_ADDRESS, payeeB: process.env.PAYEE_B_ADDRESS, keeper: process.env.KEEPER_ADDRESS };
const targets = [dep.muster.toLowerCase(), "0x3f43da82ec9a4f5285f10faf1f26eca7319e5da5"];
const out = [];
for (const [role, addr] of Object.entries(wallets)) {
  const j = await (await fetch(`https://mainnet.qie.digital/api/v2/addresses/${addr}/transactions?filter=from`)).json();
  for (const t of j.items ?? []) {
    if (Date.parse(t.timestamp) < since || !targets.includes((t.to?.hash ?? "").toLowerCase())) continue;
    out.push({ wallet: role, address: addr, time: t.timestamp, method: t.method || t.decoded_input?.method_call?.split("(")[0] || "call", to: t.to.hash === dep.muster ? "MusterPayroll" : "QUSDC", status: t.status, hash: t.hash, url: `https://mainnet.qie.digital/tx/${t.hash}` });
  }
}
out.sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
fs.writeFileSync(path.join(ROOT, `docs/runs/wallet-pass-${new Date().toISOString().slice(0, 10)}.json`), JSON.stringify({ since: new Date(since).toISOString(), note: "Signed by the owner in the real QIE Wallet extension on QIE Mainnet.", txs: out }, null, 1));
console.log(out.map((t) => `${t.time.slice(11, 19)} ${t.wallet.padEnd(6)} ${String(t.method).padEnd(14)} ${t.status} ${t.hash}`).join("\n") || "no transactions yet");
