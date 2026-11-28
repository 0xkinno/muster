// The break campaign S1 to S15 (MUSTER_BUILD_INSTRUCTION Section 9.1), on the fork or on mainnet.
//   fork:    MUSTER_CHAIN=fork node scripts/proof.mjs
//   mainnet: MUSTER_CHAIN=mainnet NAME_A=.. NAME_B=.. NAME_C=.. node scripts/proof.mjs --yes-mainnet
// Every step is a real transaction signed by the owner's own wallets. Writes docs/runs/proof-<chain>-<date>.json.
// Hard caps (Section 17A): one line at most 0.01 QUSDC, the campaign moves at most 0.3 QUSDC, QIE spend is capped.
import fs from "node:fs";
import { decodeEventLog, getAddress, parseEther, formatEther } from "viem";
import {
  pub, wallet, artifact, chain, isFork, QIE, ROOT, loadDeployment, write, txUrl, storeWriteAbi, erc20Abi, mine, setBalance,
  setQusdc, forkMintFreeName, fmtQie, fmtUsdc, impersonate,
} from "./lib/chain.mjs";

if (!isFork && !process.argv.includes("--yes-mainnet")) {
  console.error("Refusing to run the campaign on mainnet without --yes-mainnet.");
  process.exit(1);
}

// ------------------------------------------------------------------ caps
const MAX_LINE = 10_000n; // 0.01 QUSDC
const MAX_TOTAL_QUSDC = 300_000n; // 0.3 QUSDC moved in total
const MAX_QIE_SPEND = parseEther(process.env.MAX_QIE_SPEND || "0.5"); // S11 only, from the fork measurement x 2
const DEMO_COOLING = 10 * 60;
let moved = 0n;
function capCheck(units) {
  if (units > MAX_LINE) throw new Error(`cap: line ${units} above MAX_LINE ${MAX_LINE}`);
  if (moved + units > MAX_TOTAL_QUSDC) throw new Error(`cap: total would exceed ${MAX_TOTAL_QUSDC}`);
  moved += units;
}

// ------------------------------------------------------------ set-up
const D = loadDeployment();
const mus = artifact("MusterPayroll.sol");
const nai = artifact("NaivePayroll.sol");
const W = { P: wallet("PAYER"), A: wallet("PAYEE_A"), B: wallet("PAYEE_B"), K: wallet("KEEPER") };
const ADDR = Object.fromEntries(Object.entries(W).map(([k, w]) => [k, w.account.address]));
const NAME = {
  A: process.env.NAME_A || "muster-a.qie",
  B: process.env.NAME_B || "muster-b.qie",
  C: process.env.NAME_C || "muster-c.qie",
};
const LINE = 10_000n;
const GHOST = `muster-ghost-${Date.now().toString(36)}.qie`;
const day = new Date().toISOString().slice(0, 10);
const outFile = `${ROOT}/docs/runs/proof-${isFork ? "fork" : "mainnet"}-${day}.json`;

const log = [];
const out = { network: chain.name, chainId: chain.id, muster: D.muster, naive: D.naive, startedAt: new Date().toISOString(), wallets: ADDR, names: NAME, scenarios: [] };
let current;
function scenario(id, title, expectMuster, expectNaive) {
  current = { id, title, expectMuster, expectNaive, txs: [], observed: {}, pass: null, notes: [] };
  out.scenarios.push(current);
  console.log(`\n== ${id} ${title}`);
}
function note(s) { current.notes.push(s); console.log("   " + s); }
function record(label, r) {
  current.txs.push({ label, hash: r.hash, status: r.ok ? "success" : "failed", gasUsed: r.gasUsed.toString(), costQie: formatEther(r.costWei), url: isFork ? null : txUrl(r.hash) });
  console.log(`   ${label}: ${r.ok ? "ok" : "FAILED (expected)"} gas ${r.gasUsed} ${isFork ? "" : txUrl(r.hash)}`);
}
function verdict(pass, text) {
  current.pass = pass;
  current.observed.summary = text;
  console.log(`   ${pass ? "PASS" : "FAIL"}: ${text}`);
  if (!pass) { fs.writeFileSync(outFile, JSON.stringify(out, null, 1)); throw new Error(`${current.id} did not match expectation`); }
}

const m = (w, functionName, args = [], o = {}) => write(w, { address: D.muster, abi: mus.abi, functionName, args, ...o });
const nv = (w, functionName, args = [], o = {}) => write(w, { address: D.naive, abi: nai.abi, functionName, args, ...o });
const view = (functionName, args = []) => pub.readContract({ address: D.muster, abi: mus.abi, functionName, args });
const bal = (a) => pub.readContract({ address: QIE.QUSDC, abi: erc20Abi, functionName: "balanceOf", args: [a] });
async function balances() {
  const [P, A, B, K, mu, na] = await Promise.all([ADDR.P, ADDR.A, ADDR.B, ADDR.K, D.muster, D.naive].map(bal));
  return { P, A, B, K, muster: mu, naive: na };
}
function events(receipt, abi = mus.abi, address = D.muster) {
  const out = [];
  for (const l of receipt.logs) {
    if (l.address.toLowerCase() !== address.toLowerCase()) continue;
    try { out.push(decodeEventLog({ abi, data: l.data, topics: l.topics })); } catch {}
  }
  return out;
}
const REASON = { 1: "RECORD_CHANGED", 2: "OWNER_CHANGED", 3: "UNRESOLVED", 4: "NOT_SEALED" };

async function repoint(w, name, to) {
  const store = (await storeFor(name));
  const r = await write(w, { address: store, abi: storeWriteAbi, functionName: "addMetadata", args: [name, ["evm"], [getAddress(to)]] });
  return r;
}
async function storeFor(name) {
  const ra = await pub.readContract({ address: QIE.REG_PAID, abi: regAbi, functionName: "resolver", args: [name] });
  return ra[1] !== "0x0000000000000000000000000000000000000000" ? QIE.STORE_PAID : QIE.STORE_FREE;
}
const regAbi = [{ type: "function", name: "resolver", stateMutability: "view", inputs: [{ type: "string" }], outputs: [{ type: "bytes32" }, { type: "address" }] }];
async function recordOf(name) {
  const [valid, , state] = await view("previewName", [name]);
  return state.payTo;
}
async function runMuster(w, names, amounts, label, ref) {
  amounts.forEach((a) => capCheck(a));
  const r = await m(w, "pay", [names, amounts, ref]);
  record(label, r);
  const ev = events(r.receipt);
  const paid = ev.filter((e) => e.eventName === "Paid").map((e) => ({ name: e.args.name, to: e.args.to, amount: e.args.amount.toString() }));
  const held = ev.filter((e) => e.eventName === "Held").map((e) => ({ holdId: Number(e.args.holdId), name: e.args.name, reason: REASON[e.args.reason], sealed: e.args.sealedPayTo, observed: e.args.observedPayTo, amount: e.args.amount.toString() }));
  return { r, paid, held };
}
async function runNaive(w, names, amounts, label, ref) {
  amounts.forEach((a) => capCheck(a));
  const r = await nv(w, "pay", [names, amounts, ref]);
  record(label, r);
  const ev = events(r.receipt, nai.abi, D.naive).filter((e) => e.eventName === "Paid").map((e) => ({ name: e.args.name, to: e.args.to }));
  return { r, paid: ev };
}
const sameAddr = (a, b) => a.toLowerCase() === b.toLowerCase();
const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
/** QUSDC moved to `to` inside one transaction, read from its Transfer logs (independent of any contract's own events). */
function transfersTo(receipt, to) {
  let t = 0n;
  for (const l of receipt.logs) {
    if (l.address.toLowerCase() !== QIE.QUSDC.toLowerCase() || l.topics[0] !== TRANSFER) continue;
    if (sameAddr("0x" + l.topics[2].slice(26), to)) t += BigInt(l.data);
  }
  return t;
}

// ============================================================= preflight
async function preflight() {
  console.log(`chain ${chain.id} ${isFork ? "(fork)" : "(MAINNET)"}`);
  console.log("wallets", ADDR);
  if (isFork) {
    for (const k of Object.keys(W)) await setBalance(ADDR[k], parseEther("1000"));
    await setQusdc(ADDR.P, 1_000_000n);
    for (const [k, owner] of [["A", ADDR.A], ["B", ADDR.B], ["C", ADDR.K]]) {
      try {
        const [, , st] = await view("previewName", [NAME[k]]);
        if (st.found) continue;
      } catch {}
      await forkMintFreeName(NAME[k].replace(/\.qie$/, ""), owner);
    }
  }
  for (const k of ["A", "B", "C"]) {
    const [valid, norm, st] = await view("previewName", [NAME[k]]);
    if (!valid || !st.found || st.payTo === "0x0000000000000000000000000000000000000000") throw new Error(`name ${NAME[k]} does not resolve`);
    const want = k === "B" ? ADDR.B : k === "C" ? ADDR.K : ADDR.A;
    if (!sameAddr(st.owner, want)) throw new Error(`${NAME[k]} is owned by ${st.owner}, expected ${want}`);
    if (!sameAddr(st.payTo, want)) {
      console.log(`   ${NAME[k]} points to ${st.payTo}, pointing it at its owner first`);
      await repoint(k === "B" ? W.B : k === "C" ? W.K : W.A, NAME[k], want);
    }
  }
  const qb = await bal(ADDR.P);
  console.log("payer QUSDC", fmtUsdc(qb), " QIE", fmtQie(await pub.getBalance({ address: ADDR.P })));
  if (qb < 120_000n) throw new Error("payer needs at least 0.12 QUSDC for the campaign");
  const allow = await pub.readContract({ address: QIE.QUSDC, abi: erc20Abi, functionName: "allowance", args: [ADDR.P, D.muster] });
  if (allow < 1_000_000n) record("approve", await write(W.P, { address: QIE.QUSDC, abi: erc20Abi, functionName: "approve", args: [D.muster, 10n ** 12n] }));
  const allowN = await pub.readContract({ address: QIE.QUSDC, abi: erc20Abi, functionName: "allowance", args: [ADDR.P, D.naive] });
  if (allowN < 1_000_000n) record("approve naive", await write(W.P, { address: QIE.QUSDC, abi: erc20Abi, functionName: "approve", args: [D.naive, 10n ** 12n] }));
  record("demo cooling 10 min", await m(W.P, "setCooling", [BigInt(DEMO_COOLING)]));
}

async function main() {
  scenario("setup", "approvals and demo cooling", "n/a", "n/a");
  await preflight();
  verdict(true, "ready");

  const names3 = [NAME.A, NAME.B, NAME.C];
  const amt3 = [LINE, LINE, LINE];

  // ---- S1
  scenario("S1", "Seal 3 names, run payroll", "3 paid", "3 paid");
  let r = await m(W.P, "sealBatch", [names3]); record("sealBatch", r);
  const s1m = await runMuster(W.P, names3, amt3, "muster run", "0x" + Buffer.from("S1").toString("hex").padEnd(64, "0"));
  const s1n = await runNaive(W.P, names3, amt3, "naive run", "0x" + Buffer.from("S1").toString("hex").padEnd(64, "0"));
  current.observed = { muster: { paid: s1m.paid.length, held: s1m.held.length }, naive: { paid: s1n.paid.length } };
  verdict(s1m.paid.length === 3 && s1m.held.length === 0 && s1n.paid.length === 3, `Muster paid ${s1m.paid.length}, held ${s1m.held.length}. Naive paid ${s1n.paid.length}.`);

  // ---- S2
  scenario("S2", "Payee A repoints the evm record to Payee B's wallet, run again", "A held, RECORD_CHANGED", "paid to the new address");
  record("repoint A to B-wallet", await repoint(W.A, NAME.A, ADDR.B));
  const b0 = await balances();
  const s2m = await runMuster(W.P, names3, amt3, "muster run", "0x" + Buffer.from("S2").toString("hex").padEnd(64, "0"));
  const s2n = await runNaive(W.P, names3, amt3, "naive run", "0x" + Buffer.from("S2").toString("hex").padEnd(64, "0"));
  const hold1 = s2m.held[0];
  const naiveToNew = s2n.paid.find((p) => p.name === NAME.A)?.to;
  current.observed = { muster: { paid: s2m.paid.length, held: s2m.held }, naive: { paidTo: naiveToNew } };
  verdict(s2m.held.length === 1 && hold1.reason === "RECORD_CHANGED" && hold1.name === NAME.A && sameAddr(naiveToNew, ADDR.B),
    `Muster held ${hold1.name} (${hold1.reason}, hold ${hold1.holdId}), sealed ${hold1.sealed} vs observed ${hold1.observed}. Naive paid ${naiveToNew}.`);

  // ---- S13
  scenario("S13", "Countersign attempted by a wallet that is not the sealed address", "reverts NotSealedAddress", "n/a");
  r = await m(W.B, "countersign", [BigInt(hold1.holdId), NAME.A], { allowRevert: true });
  record("countersign by Payee B", r);
  current.observed = { reverted: !r.ok };
  verdict(!r.ok, "the call reverted; the hold is still open");

  // ---- S3
  scenario("S3", "The old (sealed) wallet countersigns", "released to the new address, resealed", "n/a");
  const before3 = await balances();
  r = await m(W.A, "countersign", [BigInt(hold1.holdId), NAME.A]); record("countersign by Payee A", r);
  const after3 = await balances();
  const sealNow = await view("sealOf", [ADDR.P, NAME.A]);
  const gained = after3.B - before3.B;
  current.observed = { releasedTo: ADDR.B, amount: gained.toString(), resealedTo: sealNow.payTo };
  verdict(gained === LINE && sameAddr(sealNow.payTo, ADDR.B), `released ${fmtUsdc(gained)} to ${ADDR.B}; seal now points to ${sealNow.payTo}`);

  // ---- S4
  scenario("S4", "Payee A repoints again, to an attacker address, run", "held", "paid to the attacker");
  const ATTACKER = ADDR.P; // the payer's own wallet plays the attacker address, so the money is never at risk
  record("repoint A to attacker", await repoint(W.A, NAME.A, ATTACKER));
  const s4m = await runMuster(W.P, names3, amt3, "muster run", "0x" + Buffer.from("S4").toString("hex").padEnd(64, "0"));
  const s4n = await runNaive(W.P, names3, amt3, "naive run", "0x" + Buffer.from("S4").toString("hex").padEnd(64, "0"));
  const hold2 = s4m.held[0];
  const viaMuster = transfersTo(s4m.r.receipt, ATTACKER);
  const viaNaive = transfersTo(s4n.r.receipt, ATTACKER);
  const naiveGotAttacker = s4n.paid.find((p) => p.name === NAME.A)?.to;
  current.observed = { muster: { held: s4m.held, qusdcToAttacker: viaMuster.toString() }, naive: { paidTo: naiveGotAttacker, qusdcToAttacker: viaNaive.toString() } };
  verdict(s4m.held.length === 1 && hold2.reason === "RECORD_CHANGED" && sameAddr(naiveGotAttacker, ATTACKER) && viaMuster === 0n && viaNaive === LINE,
    `Muster held ${hold2.name} (hold ${hold2.holdId}) and sent ${fmtUsdc(viaMuster)} to the attacker address. The naive contract sent ${fmtUsdc(viaNaive)}.`);

  // ---- S14
  scenario("S14", "The name moves again between hold and countersign", "reverts NameMovedAgain", "n/a");
  record("repoint A again, to a third address", await repoint(W.A, NAME.A, ADDR.A));
  r = await m(W.B, "countersign", [BigInt(hold2.holdId), NAME.A], { allowRevert: true });
  record("countersign by sealed wallet (Payee B)", r);
  current.observed = { reverted: !r.ok };
  verdict(!r.ok, "the call reverted because the name no longer shows what was observed");

  // ---- S5
  scenario("S5", "Payer cancels the hold", "refunded exactly", "n/a");
  const p5 = await bal(ADDR.P);
  r = await m(W.P, "cancel", [BigInt(hold2.holdId)]); record("cancel", r);
  const p5b = await bal(ADDR.P);
  current.observed = { refund: (p5b - p5).toString() };
  verdict(p5b - p5 === LINE, `refunded ${fmtUsdc(p5b - p5)} to the payer`);

  // ---- S15 and S6
  scenario("S15", "Reconfirm before cooling ends", "reverts CoolingNotOver", "n/a");
  const s6m = await runMuster(W.P, names3, amt3, "muster run (opens a new hold)", "0x" + Buffer.from("S6").toString("hex").padEnd(64, "0"));
  const hold3 = s6m.held[0];
  r = await m(W.P, "reconfirm", [BigInt(hold3.holdId), NAME.A, ADDR.A], { allowRevert: true });
  record("reconfirm inside cooling", r);
  current.observed = { reverted: !r.ok };
  verdict(!r.ok && hold3.reason === "RECORD_CHANGED", "the call reverted; the hold stays open");

  scenario("S6", "Payer reconfirms after the demo cooling", "paid to the live address", "n/a");
  if (isFork) await mine(DEMO_COOLING + 5);
  else { console.log(`   waiting ${DEMO_COOLING + 20}s for the demo cooling`); await new Promise((res) => setTimeout(res, (DEMO_COOLING + 20) * 1000)); }
  const p6 = await bal(ADDR.A);
  r = await m(W.P, "reconfirm", [BigInt(hold3.holdId), NAME.A, ADDR.A]); record("reconfirm after cooling", r);
  const p6b = await bal(ADDR.A);
  const sealAfter6 = await view("sealOf", [ADDR.P, NAME.A]);
  current.observed = { paidTo: ADDR.A, gained: (p6b - p6).toString(), resealedTo: sealAfter6.payTo };
  verdict(p6b - p6 === LINE && sameAddr(sealAfter6.payTo, ADDR.A), `paid ${fmtUsdc(p6b - p6)} to the live address ${ADDR.A} and resealed`);

  // ---- S10
  scenario("S10", "Unsealed name in a run (a payer who never sealed it)", "held, NOT_SEALED", "paid");
  record("fund keeper as second payer", await write(W.P, { address: QIE.QUSDC, abi: erc20Abi, functionName: "transfer", args: [ADDR.K, 40_000n] }));
  record("keeper approve", await write(W.K, { address: QIE.QUSDC, abi: erc20Abi, functionName: "approve", args: [D.muster, 10n ** 12n] }));
  record("keeper approve naive", await write(W.K, { address: QIE.QUSDC, abi: erc20Abi, functionName: "approve", args: [D.naive, 10n ** 12n] }));
  const s10m = await runMuster(W.K, [NAME.B], [LINE], "muster run by an unsealed payer", "0x" + Buffer.from("S10").toString("hex").padEnd(64, "0"));
  const s10n = await runNaive(W.K, [NAME.B], [LINE], "naive run by the same payer", "0x" + Buffer.from("S10").toString("hex").padEnd(64, "0"));
  const hold4 = s10m.held[0];
  current.observed = { muster: { held: s10m.held }, naive: { paid: s10n.paid.length } };
  verdict(s10m.held.length === 1 && hold4.reason === "NOT_SEALED" && s10n.paid.length === 1, `Muster held (${hold4.reason}); naive paid ${s10n.paid[0].to}`);
  record("cancel the unsealed hold", await m(W.K, "cancel", [BigInt(hold4.holdId)]));

  // ---- S8
  scenario("S8", "A name that does not resolve is refused at seal", "reverts NameNotResolvable", "reverts or pays nothing useful");
  r = await m(W.P, "seal", [GHOST], { allowRevert: true }); record("seal an unknown name", r);
  current.observed = { reverted: !r.ok, name: GHOST };
  verdict(!r.ok, `seal(${GHOST}) reverted`);

  // ---- S9
  scenario("S9", "An attacker wallet claims the payee's name as its reverse name", "no effect", "a reverse-trusting check is fooled");
  const claim = await view("reverseClaim", [ATTACKER]);
  const naiveTrust = await pub.readContract({ address: D.naive, abi: nai.abi, functionName: "trustsReverse", args: [ATTACKER, NAME.A] });
  current.observed = { attackerReverseName: claim, reverseTrustingCheck: naiveTrust };
  note("view calls only. QIE ID does not let a wallet set a default name it does not hold, so the spoof cannot be staged.");
  verdict(claim === "" && naiveTrust === false, `attacker reverse name is ${JSON.stringify(claim)}; a reverse-trusting check says ${naiveTrust}`);

  // ---- S11
  scenario("S11", "QIE-funded run through QIEDEX within the oracle bound", "paid, swap within the bound", "n/a");
  {
    const path = [QIE.WQIE, QIE.QUSDC];
    const routerAbi = [{ type: "function", name: "getAmountsIn", stateMutability: "view", inputs: [{ type: "uint256" }, { type: "address[]" }], outputs: [{ type: "uint256[]" }] }];
    const oracleAbi = [{ type: "function", name: "latestRoundData", stateMutability: "view", inputs: [], outputs: [{ type: "uint80" }, { type: "int256" }, { type: "uint256" }, { type: "uint256" }, { type: "uint80" }] }];
    const quoted = (await pub.readContract({ address: QIE.ROUTER, abi: routerAbi, functionName: "getAmountsIn", args: [LINE, path] }))[0];
    const [, answer, , updatedAt] = await pub.readContract({ address: QIE.ORACLE, abi: oracleAbi, functionName: "latestRoundData" });
    const head = await pub.getBlock();
    const age = Number(head.timestamp) - Number(updatedAt);
    const fair = (LINE * 10n ** 20n + answer - 1n) / answer;
    const bound = (fair * 10_300n + 9_999n) / 10_000n;
    note(`quote ${fmtQie(quoted)}, oracle bound ${fmtQie(bound)}, oracle age ${age}s, oracle price $${Number(answer) / 1e8}`);
    if (quoted > MAX_QIE_SPEND) throw new Error(`cap: quote ${quoted} above MAX_QIE_SPEND`);
    capCheck(LINE);
    const q0 = await pub.getBalance({ address: ADDR.P });
    const o0 = await bal(ADDR.B);
    const ref = "0x" + Buffer.from("S11").toString("hex").padEnd(64, "0");
    const dl = BigInt(Number(head.timestamp) + 3600);
    r = await m(W.P, "payWithQie", [[NAME.B], [LINE], ref, quoted * 2n, dl], { value: quoted * 2n, allowRevert: true });
    record("payWithQie", r);
    const o1 = await bal(ADDR.B);
    const q1 = await pub.getBalance({ address: ADDR.P });
    const spent = q0 - q1 - r.costWei;
    current.observed = { quoted: quoted.toString(), bound: bound.toString(), oracleAgeSeconds: age, oraclePrice: Number(answer) / 1e8, qieSpentOnSwap: spent.toString(), paid: (o1 - o0).toString(), ok: r.ok };
    if (age > 12 * 3600 || quoted > bound) {
      verdict(!r.ok, `the oracle rule refused the swap (age ${age}s, quote above bound: ${quoted > bound}). This is the designed refusal, not a failure.`);
    } else {
      verdict(r.ok && o1 - o0 === LINE && spent === quoted, `swapped ${fmtQie(spent)} for ${fmtUsdc(LINE)} (bound ${fmtQie(bound)}) and paid ${NAME.B}`);
    }
  }

  // ---- S12
  scenario("S12", "Standing run triggered by the keeper", "paid by the same rules, recorded", "n/a");
  {
    const id = "0x" + Buffer.from(`muster-${Date.now()}`).toString("hex").padEnd(64, "0");
    const head = await pub.getBlock();
    const first = BigInt(Number(head.timestamp) + (isFork ? 30 : 120));
    capCheck(LINE);
    r = await m(W.P, "setStanding", [id, [NAME.B], [LINE], first, BigInt(DEMO_COOLING), 2]); record("setStanding (demo interval 10 min, 2 runs)", r);
    if (isFork) await mine(40);
    else { console.log("   waiting for the first slot"); await new Promise((res) => setTimeout(res, 135_000)); }
    const b0s = await bal(ADDR.B);
    r = await m(W.K, "runStanding", [id]); record("runStanding by the keeper wallet", r);
    const b1s = await bal(ADDR.B);
    const evs = events(r.receipt).map((e) => e.eventName);
    current.observed = { standingId: id, events: evs, paid: (b1s - b0s).toString(), triggeredBy: ADDR.K };
    note("this run is triggered by the keeper key by script. The unattended run (GitHub Actions cron) is recorded separately in Phase 8.");
    verdict(b1s - b0s === LINE && evs.includes("StandingRun"), `keeper triggered the run; ${NAME.B} received ${fmtUsdc(b1s - b0s)}`);
    record("stopStanding", await m(W.P, "stopStanding", [id]));
  }

  // ---- S7 (fork only)
  if (isFork) {
    scenario("S7", "Name moves to another owner (modelled on the fork: QIE ID has no transfer)", "held, OWNER_CHANGED", "paid");
    const [, , st0] = await view("previewName", [NAME.B]);
    const node = (await pub.readContract({ address: QIE.REG_FREE, abi: regAbi, functionName: "resolver", args: [NAME.B] }))[0];
    await pub.request({ method: "anvil_setCode", params: [QIE.REG_FREE, (await deployedCode("Mocks.sol", "MockRegistry"))] });
    const mockAbi = [
      { type: "function", name: "setOwner", stateMutability: "nonpayable", inputs: [{ type: "string" }, { type: "address" }], outputs: [] },
      { type: "function", name: "setNode", stateMutability: "nonpayable", inputs: [{ type: "string" }, { type: "bytes32" }], outputs: [] },
    ];
    const anyone = await impersonate(ADDR.K);
    await write(anyone, { address: QIE.REG_FREE, abi: mockAbi, functionName: "setOwner", args: [NAME.B, ADDR.K] });
    await write(anyone, { address: QIE.REG_FREE, abi: mockAbi, functionName: "setNode", args: [NAME.B, node] });
    const s7m = await runMuster(W.P, [NAME.B], [LINE], "muster run", "0x" + Buffer.from("S7").toString("hex").padEnd(64, "0"));
    const s7n = await runNaive(W.P, [NAME.B], [LINE], "naive run", "0x" + Buffer.from("S7").toString("hex").padEnd(64, "0"));
    current.observed = { muster: { held: s7m.held }, naive: { paidTo: s7n.paid[0]?.to }, note: "owner change modelled by replacing the registry code on the fork" };
    verdict(s7m.held.length === 1 && s7m.held[0].reason === "OWNER_CHANGED" && s7n.paid.length === 1, `Muster held (${s7m.held[0].reason}); naive paid ${s7n.paid[0].to}`);
  } else {
    scenario("S7", "Name moves to another owner", "held, OWNER_CHANGED", "paid");
    note("not run on mainnet: QIE ID names are not transferable and burn is closed to users. Proven on the fork and in unit tests, labelled as such.");
    current.pass = null;
    current.observed.summary = "fork only";
  }

  out.finishedAt = new Date().toISOString();
  out.totalMovedUnits = moved.toString();
  out.balancesAtEnd = Object.fromEntries(Object.entries(await balances()).map(([k, v]) => [k, v.toString()]));
  out.gas = out.scenarios.flatMap((s) => s.txs).reduce((a, t) => ({ txs: a.txs + 1, gas: a.gas + BigInt(t.gasUsed), qie: a.qie + parseEther(t.costQie) }), { txs: 0, gas: 0n, qie: 0n });
  out.gas = { txs: out.gas.txs, gas: out.gas.gas.toString(), qie: formatEther(out.gas.qie) };
  fs.writeFileSync(outFile, JSON.stringify(out, null, 1));
  console.log(`\nall scenarios matched. wrote ${outFile}`);
  console.log(`moved ${fmtUsdc(moved)} in total, ${out.gas.txs} txs, ${out.gas.qie} QIE of gas`);
}

async function deployedCode(file, name) {
  const p = `${ROOT}/contracts/out/${file}/${name}.json`;
  return JSON.parse(fs.readFileSync(p, "utf8")).deployedBytecode.object;
}

main().catch((e) => { console.error("\nSTOPPED:", e.shortMessage || e.message); fs.writeFileSync(outFile, JSON.stringify(out, null, 1)); process.exit(1); });
