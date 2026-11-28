// Builds docs/FACTS.json from the recorded mainnet campaign, the gas measurement and the chain itself.
// README, UI and submission numbers all come from this file. Run: node scripts/facts.mjs
import fs from "node:fs";
import path from "node:path";
import { createPublicClient, http, fallback, parseEventLogs, formatEther } from "viem";
import { ROOT, artifact } from "./lib/chain.mjs";

const rpcs = [1, 2, 3, 4].map((i) => `https://rpc${i}mainnet.qie.digital/`);
const client = createPublicClient({ transport: fallback(rpcs.map((u) => http(u, { timeout: 30000 })), { rank: false }) });
const dep = JSON.parse(fs.readFileSync(path.join(ROOT, "contracts/deployments/1990.json"), "utf8"));
const runsDir = path.join(ROOT, "docs/runs");
const proofFile = fs.readdirSync(runsDir).filter((f) => f.startsWith("proof-mainnet-")).sort().pop();
if (!proofFile) throw new Error("no mainnet proof run recorded yet");
const proof = JSON.parse(fs.readFileSync(path.join(runsDir, proofFile), "utf8"));
const gasFile = fs.readdirSync(runsDir).filter((f) => f.startsWith("gas-")).sort().pop();
const gas = gasFile ? JSON.parse(fs.readFileSync(path.join(runsDir, gasFile), "utf8")) : null;
const abi = artifact("MusterPayroll.sol").abi;

// 1. verify every recorded transaction against the chain
let verified = 0, mismatched = 0; const times = {};
for (const s of proof.scenarios) for (const t of s.txs) {
  const r = await client.getTransactionReceipt({ hash: t.hash });
  const ok = (r.status === "success") === (t.status === "success");
  ok ? verified++ : mismatched++;
  const b = await client.getBlock({ blockNumber: r.blockNumber });
  times[t.hash] = Number(b.timestamp);
}
if (mismatched) throw new Error(`${mismatched} recorded transactions do not match the chain`);

// 2. all events from the deploy block
const head = await client.getBlockNumber();
const events = [];
for (let s = BigInt(dep.deployBlock); s <= head; s += 5000n) {
  const e = s + 4999n > head ? head : s + 4999n;
  events.push(...parseEventLogs({ abi, logs: await client.getLogs({ address: dep.muster, fromBlock: s, toBlock: e }), strict: false }));
}
const count = (n) => events.filter((e) => e.eventName === n).length;
const held = events.filter((e) => e.eventName === "Held");
const changedHolds = held.filter((e) => e.args.reason === 1 || e.args.reason === 2);
const paidTx = new Map(); for (const e of events.filter((e) => e.eventName === "Paid")) paidTx.set(e.transactionHash, [...(paidTx.get(e.transactionHash) || []), e.args]);
const paidToChanged = changedHolds.filter((h) => (paidTx.get(h.transactionHash) || []).some((p) => p.nameKey === h.args.nameKey && p.to.toLowerCase() === h.args.observedPayTo.toLowerCase() && h.args.observedPayTo.toLowerCase() !== h.args.sealedPayTo.toLowerCase())).length;
const team = new Set(Object.values(proof.wallets).map((a) => a.toLowerCase()));
const people = new Set(events.filter((e) => e.eventName === "Paid").map((e) => e.args.to.toLowerCase()));
const organic = [...people].filter((a) => !team.has(a));

// 3. both error directions
const by = Object.fromEntries(proof.scenarios.map((s) => [s.id, s]));
const naiveChanged = ["S2", "S4"].filter((id) => by[id]?.pass).length;
const musterChangedRuns = ["S2", "S4", "S15"].filter((id) => by[id]).length;
const tHold = Math.min(...by.S2.txs.slice(1).map((t) => times[t.hash]));
const holdTx = by.S2.txs.find((t) => t.label === "muster run"); const releaseTx = by.S3.txs[0];
const secondsToRelease = times[releaseTx.hash] - times[holdTx.hash];
const holdTx3 = by.S15.txs.find((t) => t.label.startsWith("muster run")); const reconfirmTx = by.S6.txs[0];
const secondsToReconfirm = times[reconfirmTx.hash] - times[holdTx3.hash];

// 4. cost per unit at the measured mainnet gas price and the oracle price at run time
const allTx = proof.scenarios.flatMap((s) => s.txs);
const totGas = allTx.reduce((a, t) => a + BigInt(t.gasUsed), 0n);
const totQie = allTx.reduce((a, t) => a + Number(t.costQie), 0);
const qiePerGas = totQie / Number(totGas);
const price = by.S11?.observed?.oraclePrice ?? null;
const unit = (label) => { const r = gas?.rows.find((x) => x.label === label); if (!r) return null; const per = r.gasPerLine ?? Number(r.gasUsed); const qie = per * qiePerGas; return { gas: per, qie, usd: price ? qie * price : null }; };

const facts = {
  generatedAt: new Date().toISOString(),
  note: "Written by scripts/facts.mjs from chain and run files. Never edited by hand.",
  mainnet: {
    network: "QIE Mainnet (chain 1990)", muster: dep.muster, naive: dep.naive, deployBlock: dep.deployBlock, deployTx: dep.deployTx, proofFile,
    scenarios: proof.scenarios.map((s) => ({ id: s.id, title: s.title, expectMuster: s.expectMuster, expectNaive: s.expectNaive, pass: s.pass, txs: s.txs.map((t) => ({ label: t.label, hash: t.hash, status: t.status, url: t.url })), observed: s.observed, notes: s.notes })),
    summary: {
      scenariosRun: proof.scenarios.filter((s) => /^S\d+/.test(s.id) && s.pass !== null).length,
      scenariosMatched: proof.scenarios.filter((s) => /^S\d+/.test(s.id) && s.pass === true).length,
      refusalsOnChain: allTx.filter((t) => t.status === "failed").length,
      transactions: allTx.length, transactionsVerifiedAgainstChain: verified,
      qusdcMovedUnits: proof.totalMovedUnits, qieSpentOnGas: totQie.toFixed(6),
      chain: { runs: count("RunExecuted"), paidLines: count("Paid"), holds: held.length, changedHolds: changedHolds.length, released: count("Countersigned") + count("Reconfirmed"), refunded: count("Cancelled"), paidToChangedName: paidToChanged, peoplePaid: people.size, organicPayees: organic.length },
      bothErrorDirections: {
        wrongPaysPrevented: { musterRunsWithAChangedName: musterChangedRuns, musterPaidToChangedAddress: paidToChanged, naiveRunsWithAChangedName: 2, naivePaidToChangedAddress: naiveChanged },
        legitimateChangesDelayed: { releaseByCountersignSeconds: secondsToRelease, releaseByReconfirmSeconds: secondsToReconfirm, reconfirmCoolingSeconds: 600, note: "the demo cooling is 10 minutes; the default is 24 hours" },
      },
      costPerUnit: { seal: unit("sealBatch 50"), paidLine: unit("pay 50 paid lines"), heldLine: unit("pay 50 held lines"), countersign: unit("countersign 1 hold"), cancel: unit("cancel 1 hold"), qiePriceUsd: price, qiePerGasMeasured: qiePerGas },
      oracle: { ageSecondsAtS11: by.S11?.observed?.oracleAgeSeconds ?? null, priceUsd: price, qieSpentOnSwap: by.S11?.observed?.qieSpentOnSwap ?? null },
    },
  },
};
fs.writeFileSync(path.join(ROOT, "docs/FACTS.json"), JSON.stringify(facts, null, 2));
console.log(JSON.stringify(facts.mainnet.summary, null, 1));
