// Generates README.md, docs/PROOF.md and docs/EVIDENCE.md from docs/FACTS.json, so no number is typed by hand.
//   node scripts/readme.mjs          write the files
//   node scripts/readme.mjs --check  fail if a committed file differs from what FACTS says (CI)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const FACTS = JSON.parse(read("docs/FACTS.json"));
if (!FACTS.mainnet) throw new Error("FACTS.json has no mainnet data. Run node scripts/facts.mjs first.");
const m = FACTS.mainnet, S = m.summary, Q = FACTS.quality, S_A = FACTS.assurance;
const runsDir = path.join(ROOT, "docs/runs");
const latest = (prefix) => { const f = fs.readdirSync(runsDir).filter((x) => x.startsWith(prefix)).sort().pop(); return f ? JSON.parse(fs.readFileSync(path.join(runsDir, f), "utf8")) : null; };
const FIND = latest("findings-");
const LINKS = JSON.parse(read("docs/links.json"));
const EXP = "https://mainnet.qie.digital";
const GH = "https://github.com/0xkinno/muster/blob/main";

const short = (a) => (a ? `${a.slice(0, 6)}...${a.slice(-4)}` : "");
const tx = (t, label) => `[${label ?? t.label}](${t.url ?? `${EXP}/tx/${t.hash}`})`;
const usdc = (u) => (Number(u) / 1e6).toFixed(2);
const pct = (a, b) => `${((100 * a) / b).toFixed(1)}%`;
const sc = Object.fromEntries(m.scenarios.map((s) => [s.id, s]));
const usd = (x) => (x == null ? "" : x < 0.01 ? `$${x.toFixed(6)}` : `$${x.toFixed(2)}`);

// file:line for the "will not do" table, found by pattern so the link never goes stale
function line(file, pattern) { const ls = read(file).split("\n"); const i = ls.findIndex((l) => l.includes(pattern)); if (i < 0) throw new Error(`pattern not found in ${file}: ${pattern}`); return `[${path.basename(file)}:${i + 1}](${GH}/${file}#L${i + 1})`; }

const observed = {
  S1: (o) => `Muster paid ${o.muster.paid}, held ${o.muster.held}. Naive paid ${o.naive.paid}.`,
  S2: (o) => `Muster held it (${o.muster.held[0].reason}). Naive paid ${short(o.naive.paidTo)}.`,
  S13: (_o, s) => `Refused: ${refusal(s)}.`,
  S3: (o) => `Released ${usdc(o.amount)} QUSDC to ${short(o.releasedTo)} and moved the seal.`,
  S4: (o) => `Muster held it and sent ${usdc(o.muster.qusdcToAttacker)} QUSDC to the attacker address. Naive sent ${usdc(o.naive.qusdcToAttacker)}.`,
  S14: (_o, s) => `Refused: ${refusal(s)}.`,
  S5: (o) => `Refunded ${usdc(o.refund)} QUSDC exactly.`,
  S15: (_o, s) => `Refused: ${refusal(s)}.`,
  S6: (o) => `Paid ${usdc(o.gained)} QUSDC to the live address and resealed.`,
  S10: (o) => `Muster held it (${o.muster.held[0].reason}). Naive paid it.`,
  S8: (_o, s) => `Refused at seal: ${refusal(s)}.`,
  S9: () => `Attacker wallet has no reverse name. A reverse-trusting check says no.`,
  S11: (o) => `Swapped ${(Number(o.qieSpentOnSwap) / 1e18).toFixed(4)} QIE for ${usdc(o.paid)} QUSDC, inside the oracle bound of ${(Number(o.bound) / 1e18).toFixed(4)} QIE.`,
  S12: (o) => `Keeper triggered it, ${usdc(o.paid)} QUSDC paid.`,
  S7: () => `Fork only. Muster held it (OWNER_CHANGED); naive paid it.`,
};
function refusal(s) { const t = s.txs.find((x) => x.status === "failed"); return t?.refusedWith ?? "reverted"; }
const order = ["S1", "S2", "S13", "S3", "S4", "S14", "S5", "S15", "S6", "S10", "S8", "S9", "S11", "S12", "S7"];

const T = {};
T.scenarios = ["| # | Scenario | Muster | Naive contract | Observed | Transactions |", "|---|---|---|---|---|---|",
  ...order.map((id) => { const s = sc[id]; if (!s) return null; const txs = s.txs.filter((t) => !/approve|fund keeper|cleanup|stopStanding/.test(t.label)).filter((t) => t.status === "success" || t.refusedWith).map((t) => tx(t, t.status === "failed" ? `refused` : t.label)).slice(0, 4).join(", ");
    return `| ${id} | ${s.title} | ${s.expectMuster} | ${s.expectNaive} | ${s.observed ? observed[id](s.observed, s) : ""} | ${id === "S7" ? "fork and unit tests" : id === "S9" ? "view calls" : txs} |`; }).filter(Boolean)].join("\n");
T.refusals = ["| Reason (decoded) | What was tried | Transaction |", "|---|---|---|",
  ...m.scenarios.flatMap((s) => s.txs.filter((t) => t.status === "failed").map((t) => `| \`${t.refusedWith}\` | ${s.title} | ${tx(t, "open on the explorer")} |`))].join("\n");
const b = S.bothErrorDirections;
T.errors = ["| Direction | Muster | Naive pay-to-name contract |", "|---|---|---|",
  `| Wrong pays prevented: runs with a changed name | ${b.wrongPaysPrevented.musterRunsWithAChangedName} runs, **${b.wrongPaysPrevented.musterPaidToChangedAddress} paid to the changed address** | ${b.wrongPaysPrevented.naiveRunsWithAChangedName} runs, **${b.wrongPaysPrevented.naivePaidToChangedAddress} paid to the changed address** |`,
  `| Legitimate changes delayed: payee really moved wallets, released by countersign | ${b.legitimateChangesDelayed.releaseByCountersignSeconds} seconds from hold to release | not applicable |`,
  `| Legitimate changes delayed: released by the payer after the cooling period | ${b.legitimateChangesDelayed.releaseByReconfirmSeconds} seconds (the demo cooling is ${b.legitimateChangesDelayed.reconfirmCoolingSeconds / 60} minutes, the default is 24 hours) | not applicable |`].join("\n");
const c = S.costPerUnit;
T.cost = ["| Action | Gas | QIE | USD |", "|---|---|---|---|",
  ...[["Seal one name (batch of 50)", c.seal], ["Pay one line", c.paidLine], ["Hold one line", c.heldLine], ["Release a hold (countersign)", c.countersign], ["Refund a hold (cancel)", c.cancel]].map(([n, x]) => `| ${n} | ${x.gas.toLocaleString("en-US")} | ${x.qie.toFixed(6)} | ${usd(x.usd)} |`)].join("\n");
T.surface = ["| Component | Job | Where | Status |", "|---|---|---|---|", ...JSON.parse(read("web/src/config/surface.json")).map((r) => `| ${r.title} | ${r.job} | [${path.basename(r.file)}:${r.line}](${GH}/${r.file}#L${r.line}) | ${r.status} |`)].join("\n");
T.wontdo = ["| Muster will not | How it is enforced |", "|---|---|",
  `| Pay a name whose owner or payout address differs from what the payer confirmed | the decision in ${line("contracts/src/MusterPayroll.sol", "function _reason")} |`,
  `| Let anyone, the owner included, move held funds | the only exits are ${line("contracts/src/MusterPayroll.sol", "function countersign")}, ${line("contracts/src/MusterPayroll.sol", "function reconfirm")} and ${line("contracts/src/MusterPayroll.sol", "function cancel")} |`,
  `| Pay a fee on holds, releases or refunds, or charge more than 0.5% | ${line("contracts/src/MusterPayroll.sol", "if (bps > FEE_CAP_BPS)")} and fee taken only on paid lines |`,
  `| Use the oracle to decide a payout | the oracle is read only in ${line("contracts/src/MusterPayroll.sol", "function payWithQie")} |`,
  `| Trust a reverse name | ${line("contracts/src/MusterPayroll.sol", "function reverseClaim")} is a view and nothing calls it to decide |`,
  `| Accept a token that keeps part of a transfer | ${line("contracts/src/MusterPayroll.sol", "function _pull")} checks the balance change |`,
  `| Revert because QIE ID misbehaves | ${line("contracts/src/lib/QieIdLens.sol", "function _string")} reads every record without reverting |`,
  `| Let a keeper do anything but start a run you signed | ${line("contracts/src/MusterPayroll.sol", "function runStanding")} takes only an id |`].join("\n");
T.fh = FIND ? `Of ${FIND.scanned.toLocaleString("en-US")} public QIE ID names read on mainnet (${FIND.scannedPaid} paid, ${FIND.scannedFree.toLocaleString("en-US")} free), ${FIND.q1.onlyCurrencyRecord} (${pct(FIND.q1.onlyCurrencyRecord, FIND.scanned)}) have only the mint-time currency record, so QIE's Snap and QIE's Wallet MCP can return different addresses for them. ${FIND.q4.namesWhosePayoutRecordChangedAtLeastOnce} of the ${FIND.q4.namesWithAnEvent} paid names with a record event had their payout record changed at least once. Free-name records leave no event at all, so for them no history can be recovered from the chain.` : "";

const DEP = JSON.parse(read("contracts/deployments/1990.json"));
const tokens = {
  PAYDAY: DEP.payday?.address ?? "", PAYDAY_SHORT: short(DEP.payday?.address ?? ""),
  LIVE: LINKS.live, VIDEO: LINKS.video, MUSTER: m.muster, NAIVE: m.naive, MUSTER_SHORT: short(m.muster), DEPLOY_TX: `${EXP}/tx/${m.deployTx}`,
  RUNS: S.chain.runs, PAID_LINES: S.chain.paidLines, HOLDS: S.chain.holds, CHANGED_HOLDS: S.chain.changedHolds, RELEASED: S.chain.released, REFUNDED: S.chain.refunded, PAID_TO_CHANGED: S.chain.paidToChangedName,
  PEOPLE: S.chain.peoplePaid, ORGANIC: S.chain.organicPayees,
  SCEN_RUN: S.scenariosRun, SCEN_MATCHED: S.scenariosMatched, TXS: S.transactions, REFUSALS: S.refusalsOnChain, MOVED: usdc(S.qusdcMovedUnits), GAS_QIE: Number(S.qieSpentOnGas).toFixed(4),
  RELEASE_S: b.legitimateChangesDelayed.releaseByCountersignSeconds, RECONFIRM_S: b.legitimateChangesDelayed.releaseByReconfirmSeconds,
  PAID_LINE_USD: usd(c.paidLine.usd), SEAL_USD: usd(c.seal.usd), HELD_USD: usd(c.heldLine.usd),
  SL_N: S_A.slither.results, SL_H: S_A.slither.high, SL_M: S_A.slither.medium, SL_L: S_A.slither.low, SL_I: S_A.slither.informational, MUT_GEN: S_A.mutation.generated, MUT_TESTED: S_A.mutation.tested, MUT_FIRST: S_A.mutation.killedFirstPass, MUT_FIRST_PCT: S_A.mutation.scoreFirstPass, MUT_KILLED: S_A.mutation.killedFinal, MUT_PCT: S_A.mutation.scoreFinal, MUT_SURV: S_A.mutation.survivedFinal, MUT_TESTS_ADDED: S_A.mutation.testsAdded, MUT_GAPS: S_A.mutation.gapsFound,
  T_CONTRACT: Q.contractTests, T_OFFLINE: Q.contractTestsOffline, T_FORK: Q.forkTests, T_WEB: Q.webTests, T_E2E: Q.e2eChecks, T_GATES: Q.gateChecks, AXE: Q.axeViolations, LCP: Q.lcpMs, COV_L: Q.coverageLines, COV_B: Q.coverageBranches, SIZE_KB: (Q.runtimeBytes / 1024).toFixed(1),
  TABLE_SCENARIOS: T.scenarios, TABLE_REFUSALS: T.refusals, TABLE_ERRORS: T.errors, TABLE_COST: T.cost, TABLE_SURFACE: T.surface, TABLE_WONTDO: T.wontdo, FINDINGS_HEADLINE: T.fh,
  ORACLE_AGE_H: ((S.oracle.ageSecondsAtS11 ?? 0) / 3600).toFixed(1), S11_QIE: (Number(S.oracle.qieSpentOnSwap) / 1e18).toFixed(4),
};
const render = (tpl) => tpl.replace(/\{\{([A-Z0-9_]+)\}\}/g, (_, k) => { if (!(k in tokens)) throw new Error(`unknown token ${k}`); return String(tokens[k]); });

const files = [["README.template.md", "README.md"], ["docs/PROOF.template.md", "docs/PROOF.md"], ["docs/EVIDENCE.template.md", "docs/EVIDENCE.md"]];
let drift = 0;
for (const [tpl, out] of files) {
  if (!fs.existsSync(path.join(ROOT, tpl))) continue;
  const text = render(read(tpl));
  const target = path.join(ROOT, out);
  if (process.argv.includes("--check")) { const cur = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : ""; if (cur !== text) { console.error(`${out} differs from FACTS. Run node scripts/readme.mjs`); drift++; } }
  else { fs.writeFileSync(target, text); console.log("wrote", out, text.length, "chars"); }
}
if (drift) process.exit(1);
if (process.argv.includes("--check")) console.log("README, PROOF and EVIDENCE match FACTS");
