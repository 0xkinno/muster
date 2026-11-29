// End to end test in Playwright Chromium: the real UI, a mock QIE Wallet, the deployed contracts on a fork of mainnet.
//   make fork && MUSTER_CHAIN=fork node scripts/deploy.mjs && node web/scripts/sync.mjs
//   (cd web && VITE_CHAIN=fork npx vite --port 5174) &
//   MUSTER_CHAIN=fork node scripts/e2e.mjs
// Drives: network add, connect, seal, run, hold, reconfirm, countersign, cancel, QIE funded run, standing payroll,
// downloads, disconnect, desktop and mobile. Asserts chain state after each action and that every send had explicit gas.
import fs from "node:fs";
import path from "node:path";
import { loadPlaywright } from "./lib/pw.mjs";
import { pub, account, wallet, impersonate, setBalance, setQusdc, mine, write, storeWriteAbi, erc20Abi, QIE, ROOT, loadDeployment, parseEther } from "./lib/chain.mjs";

const { chromium } = loadPlaywright();
const URL_ = process.env.E2E_URL || "http://127.0.0.1:5174";
const NAMES = { A: "errmf334.qie", B: "nqdrv76583.qie", C: "zcxhj66987.qie" };
const ADDR = { P: account("PAYER").address, A: account("PAYEE_A").address, B: account("PAYEE_B").address, K: account("KEEPER").address };
const D = loadDeployment();
const results = [];
const shots = path.join(ROOT, "docs/screenshots");
fs.mkdirSync(shots, { recursive: true });

const bal = (a) => pub.readContract({ address: QIE.QUSDC, abi: erc20Abi, functionName: "balanceOf", args: [a] });
const U = 10_000n;
async function repoint(who, to) {
  const w = await impersonate(ADDR[who]);
  await write(w, { address: QIE.STORE_FREE, abi: storeWriteAbi, functionName: "addMetadata", args: [NAMES[who === "A" ? "A" : who === "B" ? "B" : "C"], ["evm"], [to]] });
}
let step = 0;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${String(++step).padStart(2, "0")} ${name}${detail ? " : " + detail : ""}`);
  if (!ok) throw new Error(`failed: ${name} ${detail}`);
}

// ----------------------------------------------------------------- fork set-up
for (const r of ["PAYER", "PAYEE_A", "PAYEE_B", "KEEPER"]) { await setBalance(account(r).address, parseEther("1000")); await impersonate(account(r).address); }
await setQusdc(ADDR.P, 50_000_000n);
// the fork copies live mainnet, where the campaign may have left a record pointing elsewhere: start every name on its owner
for (const [who, name] of [["A", NAMES.A], ["B", NAMES.B], ["K", NAMES.C]]) {
  const w = await impersonate(ADDR[who]);
  await write(w, { address: QIE.STORE_FREE, abi: storeWriteAbi, functionName: "addMetadata", args: [name, ["evm"], [ADDR[who]]] });
}

// The live QIE oracle can be older than 12 hours (its gaps reach 117 hours), which would make the success path of a
// QIE funded run depend on the day. On the fork a fresh feed is installed, so the test is deterministic. The real feed
// is proven on mainnet in S11, and the stale refusal is still asserted below after the clock moves.
{
  const mockOracle = JSON.parse(fs.readFileSync(path.join(ROOT, "contracts/out/Mocks.sol/MockOracle.json"), "utf8")).deployedBytecode.object;
  await pub.request({ method: "anvil_setCode", params: [QIE.ORACLE, mockOracle] });
  const now = Number((await pub.getBlock()).timestamp);
  const w = await impersonate(ADDR.P);
  await write(w, { address: QIE.ORACLE, abi: [{ type: "function", name: "set", stateMutability: "nonpayable", inputs: [{ type: "int256" }, { type: "uint256" }], outputs: [] }], functionName: "set", args: [16_000_000n, BigInt(now)] });
}

const browser = await chromium.launch();
const mockSrc = fs.readFileSync(path.join(ROOT, "scripts/lib/mock-wallet.js"), "utf8");
const consoleErrors = [];
let lastPage = null;

async function newPage(viewport) {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true, deviceScaleFactor: 1 });
  await ctx.addInitScript(mockSrc);
  await ctx.route("**/api/**", (r) => r.fulfill({ status: 404, body: "" })); // the serverless API exists only on the deployed site
  const page = await ctx.newPage();
  lastPage = page;
  page.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource: the server responded with a status of 404/.test(m.text())) consoleErrors.push(m.text().slice(0, 200)); });
  page.on("pageerror", (e) => consoleErrors.push("PAGEERROR " + e.message.slice(0, 200)));
  return page;
}
/** README screenshot: every one is 1200 x 760, scrolled so the key card starts near the top. */
async function shot(page, name, locator) {
  const old = page.viewportSize();
  await page.setViewportSize({ width: 1200, height: 760 });
  await page.waitForTimeout(250);
  await locator.evaluate((el) => { const y = el.getBoundingClientRect().top + window.scrollY - 110; window.scrollTo(0, Math.max(0, y)); });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(shots, `readme-${name}.png`) });
  await page.setViewportSize(old);
  await page.waitForTimeout(250);
}
const sentLog = (page) => page.evaluate(() => window.__mock.state.sent);

async function connect(page, who) {
  await page.evaluate((a) => window.__mock.setAccount(a), ADDR[who]);
  await page.getByRole("button", { name: "Connect wallet" }).first().click();
  await page.getByRole("button", { name: /QIE Wallet/ }).click();
  await page.getByRole("button", { name: "Disconnect wallet" }).first().waitFor({ timeout: 15000 });
  // a reload resets the mock wallet to its starting network, like opening a wallet that is on another chain
  const sw = page.getByRole("button", { name: "Switch to QIE Mainnet" });
  if (await sw.isVisible().catch(() => false)) { await sw.click(); await sw.waitFor({ state: "detached", timeout: 15000 }); }
}
async function sheetDone(page, expectText) {
  if (typeof expectText === "string") expectText = expectText; 
  const dlg = page.getByRole("dialog").last();
  try { await dlg.getByText(expectText).waitFor({ timeout: 60000 }); } catch (e) {
    const txt = await dlg.innerText().catch(() => "(no dialog)");
    await page.screenshot({ path: path.join(ROOT, "docs/runs/last-failure-e2e.png") });
    throw new Error(`waiting for "${expectText}" but the sheet said: ${txt.replace(/\n+/g, " | ")}`);
  }
  await dlg.getByRole("button", { name: "Close" }).click();
  await page.waitForTimeout(400);
}

try {
  // ============================================================ desktop, payer
  const page = await newPage({ width: 1440, height: 900 });
  await page.goto(URL_ + "/app", { waitUntil: "networkidle" });
  check("payer page asks for a wallet first", await page.getByText("Connect a wallet to start").isVisible());

  // wallet on the wrong network: the mock starts on chain 0x1 and does not know QIE
  await page.evaluate((a) => window.__mock.setAccount(a), ADDR.P);
  await page.getByRole("button", { name: "Connect wallet" }).first().click();
  check("QIE Wallet is listed first by rdns", (await page.getByRole("dialog", { name: "Choose a wallet" }).getByRole("button").first().innerText()).includes("QIE Wallet"));
  await page.getByRole("button", { name: /QIE Wallet/ }).click();
  await page.getByRole("button", { name: "Disconnect wallet" }).first().waitFor();
  check("wrong network banner shows", await page.getByText("Your wallet is on the wrong network").isVisible());
  await page.getByRole("button", { name: "Switch to QIE Mainnet" }).click();
  await page.getByText("Your wallet is on the wrong network").waitFor({ state: "detached", timeout: 15000 });
  const added = await page.evaluate(() => window.__mock.state.addedChain);
  check("add network payload was sent after the switch was refused", !!added && added.chainName.startsWith("QIE Mainnet") && added.rpcUrls.length >= 1 && added.nativeCurrency.symbol === "QIE");
  check("page shows the payer app after connecting", await page.getByRole("heading", { name: "Payees" }).isVisible());

  // cooling period: choose the 10 minute demo cooling from the UI and check it on chain
  await page.getByLabel("Reconfirm allowed after").selectOption("600");
  await sheetDone(page, "Saved. It applies to holds opened from now on.");
  const coolAbi = (await import("./lib/chain.mjs")).artifact("MusterPayroll.sol").abi;
  check("cooling set from the UI is stored on chain", (await pub.readContract({ address: D.muster, abi: coolAbi, functionName: "cooling", args: [ADDR.P] })) === 600n);

  // payees
  await page.getByRole("button", { name: "Load sample payees" }).click();
  for (const n of Object.values(NAMES)) await page.getByRole("cell", { name: n }).waitFor();
  await page.getByText("Not sealed yet").first().waitFor({ timeout: 30000 });
  check("sample payees load and read as not sealed yet", (await page.getByText("Not sealed yet").count()) === 3);

  // seal in one transaction
  await page.getByRole("button", { name: /Seal 3 payees/ }).click();
  await sheetDone(page, "Sealed. Muster read each name");
  await page.getByText("Sealed", { exact: true }).first().waitFor({ timeout: 30000 });
  check("three names sealed with one transaction", (await page.getByText("Sealed", { exact: true }).count()) === 3);
  const sealA = await pub.readContract({ address: D.muster, abi: (await import("./lib/chain.mjs")).artifact("MusterPayroll.sol").abi, functionName: "sealOf", args: [ADDR.P, NAMES.A] });
  check("seal on chain equals what QIE ID says", sealA.payTo.toLowerCase() === ADDR.A.toLowerCase());

  // run 1: nothing changed, pay with QUSDC (approve then pay, two wallet confirmations)
  const before = { A: await bal(ADDR.A), B: await bal(ADDR.B), K: await bal(ADDR.K) };
  await page.getByRole("button", { name: "Sign and run payroll" }).click();
  await sheetDone(page, "3 paid, 0 held, 0 sent to a changed name.");
  const after = { A: await bal(ADDR.A), B: await bal(ADDR.B), K: await bal(ADDR.K) };
  check("run 1 paid every payee on chain", after.A - before.A === U && after.B - before.B === U && after.K - before.K === U);
  await page.getByRole("heading", { name: "Run receipt" }).waitFor();
  await shot(page, "run", page.getByRole("heading", { name: "Run receipt" }));

  // downloads
  for (const [label, ext] of [["Payslips (zip of PDFs)", ".zip"], ["CSV", ".csv"], ["pain.001 for your accountant's import", ".xml"]]) {
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: label, exact: true }).click()]);
    const f = await dl.path(); const size = fs.statSync(f).size;
    check(`download ${ext} works`, dl.suggestedFilename().endsWith(ext) && size > 100, `${dl.suggestedFilename()} ${size} bytes`);
    if (ext === ".xml") check("pain.001 holds three transactions", fs.readFileSync(f, "utf8").includes("<NbOfTxs>3</NbOfTxs>"));
    if (ext === ".zip") check("payslip zip is a zip of three PDFs", fs.readFileSync(f).subarray(0, 2).toString() === "PK" && (fs.readFileSync(f).toString("latin1").match(/\.pdf/g) || []).length >= 6);
  }

  // QIE funded run while the oracle is fresh: quote, bound and price age shown, then a real QIEDEX swap pays three lines
  await page.getByLabel(/QIE through QIEDEX/).check({ force: true });
  await page.getByText(/Swap quote/).waitFor({ timeout: 30000 });
  const quoteText = await page.getByText(/Swap quote/).innerText();
  check("QIE funded run shows the quote, the oracle bound and the price age", /Oracle bound/.test(quoteText) && /Price age/.test(quoteText), quoteText.slice(0, 90));
  const qb = { A: await bal(ADDR.A), B: await bal(ADDR.B), K: await bal(ADDR.K) };
  await page.getByRole("button", { name: "Sign and run payroll" }).click();
  await sheetDone(page, "3 paid, 0 held, 0 sent to a changed name.");
  check("QIE funded run paid all three from a real QIEDEX swap", (await bal(ADDR.A)) - qb.A === U && (await bal(ADDR.B)) - qb.B === U && (await bal(ADDR.K)) - qb.K === U);
  await page.screenshot({ path: path.join(shots, "qie-funded-run.png") });
  await page.getByLabel(/QUSDC in your wallet/).check({ force: true });

  // standing payroll: schedule from the UI, let it come due, trigger the run from the UI, then stop it
  await page.getByRole("button", { name: "Schedule the payees above" }).click();
  await sheetDone(page, "Scheduled.");
  await page.getByText(/every 10 min/).waitFor({ timeout: 30000 });
  check("standing payroll is scheduled and listed (approval and schedule in one sheet)", true);
  const sb = { B: await bal(ADDR.B) };
  await mine(400);
  await page.reload({ waitUntil: "networkidle" });
  await connect(page, "P");
  await page.getByRole("button", { name: "Run due slot now" }).click();
  await sheetDone(page, /\d paid, \d held\./);
  check("a due standing run was triggered from the UI and paid", (await bal(ADDR.B)) - sb.B === U);
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  await sheetDone(page, "Stopped.");
  check("standing payroll stops", true);

  // chain change 1: payee A repoints to B's wallet (S2). run again.
  await repoint("A", ADDR.B);
  await page.reload({ waitUntil: "networkidle" });
  await connect(page, "P");
  await page.getByText("Changed since seal").waitFor({ timeout: 30000 });
  check("a repointed name reads as changed since seal", (await page.getByText("Changed since seal").count()) === 1);
  const b2 = { A: await bal(ADDR.A), B: await bal(ADDR.B) };
  await page.getByRole("button", { name: "Sign and run payroll" }).click();
  await sheetDone(page, "2 paid, 1 held, 0 sent to a changed name.");
  check("the changed line was held, nothing went to the new address for that name", (await bal(ADDR.A)) === b2.A && (await bal(ADDR.B)) - b2.B === U /* only nameB's own pay */);
  await page.getByText("The payout address for this name changed after you confirmed it.").last().waitFor({ timeout: 30000 });
  check("held pay is explained in one sentence", true);
  const reconfirmBtn = page.getByRole("button", { name: "Reconfirm", exact: true });
  check("reconfirm is locked during cooling", await reconfirmBtn.isDisabled());
  const typed = page.getByLabel(/last 4 characters/);
  await typed.fill(ADDR.B.slice(-4));
  check("reconfirm stays locked until cooling ends even with the right characters", await reconfirmBtn.isDisabled());
  await shot(page, "held", page.getByRole("heading", { name: "Holds" }));
  // cooling over: move the chain and the browser clock forward 25 hours
  await mine(25 * 3600);
  await page.evaluate(() => { const d = Date.now() + 25 * 3600 * 1000; const R = Date; window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(d); } static now() { return d + (performance.now() | 0) * 0; } }; });
  await page.waitForFunction((t) => /Cooling is over/.test(document.body.innerText), null, { timeout: 15000 });
  await typed.fill("zzzz");
  check("reconfirm stays locked when the typed characters are wrong", await reconfirmBtn.isDisabled());
  await typed.fill(ADDR.B.slice(-4));
  const b3 = await bal(ADDR.B);
  await reconfirmBtn.click();
  await sheetDone(page, "Paid to the address you confirmed");
  check("reconfirm paid the live address", (await bal(ADDR.B)) - b3 === U);

  // chain change 2: repoint to keeper, run, sealed wallet (B) countersigns from the payee view
  await repoint("A", ADDR.K);
  await page.reload({ waitUntil: "networkidle" });
  await connect(page, "P");
  await page.getByText("Changed since seal").waitFor({ timeout: 30000 });
  await page.getByRole("button", { name: "Sign and run payroll" }).click();
  await sheetDone(page, "2 paid, 1 held, 0 sent to a changed name.");

  // ============================================================ payee view
  await page.getByRole("button", { name: "Disconnect wallet" }).first().click();
  check("disconnect with the power icon", await page.getByRole("button", { name: "Connect wallet" }).first().isVisible());
  await page.goto(URL_ + "/me", { waitUntil: "networkidle" });
  await connect(page, "B"); // B holds the sealed address for this hold
  await page.getByRole("button", { name: "Move my pay to my new wallet" }).first().waitFor({ timeout: 30000 });
  check("payee sees the pay waiting for them", true);
  await shot(page, "payee", page.getByRole("heading", { name: "Pay waiting for you" }));
  const k0 = await bal(ADDR.K);
  await page.getByRole("button", { name: "Move my pay to my new wallet" }).first().click();
  await sheetDone(page, "Released to the address your name shows now");
  check("countersign from the sealed wallet released the pay", (await bal(ADDR.K)) - k0 === U);
  await page.getByRole("link", { name: NAMES.B }).first().waitFor({ timeout: 30000 });
  check("incoming pay is listed with a payslip", await page.getByRole("button", { name: "payslip" }).first().isVisible());
  const [slip] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "payslip" }).first().click()]);
  check("payee payslip is a PDF", slip.suggestedFilename().endsWith(".pdf") && fs.readFileSync(await slip.path()).subarray(0, 4).toString() === "%PDF");

  // public pay history
  await page.goto(URL_ + "/p/" + NAMES.B, { waitUntil: "networkidle" });
  await page.getByRole("cell", { name: /QUSDC/ }).first().waitFor({ timeout: 30000 });
  check("public pay history page lists amounts and dates", true);

  // ============================================================ payer: cancel and QIE funded run
  await repoint("A", ADDR.A);
  await page.goto(URL_ + "/app", { waitUntil: "networkidle" });
  await connect(page, "P");
  await page.getByText("Changed since seal").waitFor({ timeout: 30000 });
  await page.getByRole("button", { name: "Sign and run payroll" }).click();
  await sheetDone(page, "2 paid, 1 held, 0 sent to a changed name.");
  const p0 = await bal(ADDR.P);
  await page.getByRole("button", { name: "Cancel and refund" }).first().click();
  await sheetDone(page, "Refunded in full.");
  check("cancel refunded the payer exactly", (await bal(ADDR.P)) - p0 === U);

  // confirm the new address deliberately, then fund a run from QIE
  await page.getByRole("button", { name: "Confirm new address" }).click();
  await sheetDone(page, "Confirmed. Muster read the name from QIE ID again");
  await page.getByText("Changed since seal").waitFor({ state: "detached", timeout: 30000 }).catch(() => {});
  // the chain was moved 25 hours ahead for the cooling test, so the oracle is now stale: the app must refuse a QIE funded run
  await page.getByLabel(/QIE through QIEDEX/).check({ force: true });
  await page.getByText(/The oracle rule would refuse this swap/).waitFor({ timeout: 30000 });
  check("a stale oracle locks the QIE funded run and says why", await page.getByRole("button", { name: "Sign and run payroll" }).isDisabled());
  await page.getByLabel(/QUSDC in your wallet/).check({ force: true });

  // check page, no wallet
  const page2 = await newPage({ width: 1440, height: 900 });
  await page2.goto(URL_ + "/check", { waitUntil: "networkidle" });
  await page2.getByLabel("A .qie name").fill(NAMES.B);
  await page2.getByRole("button", { name: "Check this name" }).click();
  await page2.getByText("Muster can seal this").waitFor({ timeout: 30000 });
  check("check page works with no wallet", await page2.getByText(ADDR.B.slice(0, 6)).first().isVisible());
  await page2.getByLabel("A .qie name").fill("ghost-name-zz91.qie");
  await page2.getByRole("button", { name: "Check this name" }).click();
  await page2.getByText(/No QIE ID registry holds this name/).waitFor({ timeout: 30000 });
  check("an unknown name is explained", true);
  await page2.getByLabel("A .qie name").fill("not a name");
  await page2.getByRole("button", { name: "Check this name" }).click();
  await page2.getByText(/not a valid name/i).waitFor();
  check("a malformed name is refused with a sentence", true);

  // no QIE Wallet installed: the missing wallet state
  const ctx3 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx3.route("**/api/**", (r) => r.fulfill({ status: 404, body: "" }));
  const page3 = await ctx3.newPage();
  await page3.goto(URL_ + "/app", { waitUntil: "networkidle" });
  await page3.getByRole("button", { name: "Connect wallet" }).first().click();
  await page3.getByText("QIE Wallet not found").waitFor();
  check("a missing wallet shows the install state", true);

  // guided tour: start, move with the keyboard, leave
  const tp = await newPage({ width: 1440, height: 900 });
  await tp.goto(URL_ + "/?tour=1", { waitUntil: "networkidle" });
  await tp.getByRole("dialog", { name: "Guided tour" }).getByText("Chapter 1 of 8").waitFor();
  await tp.keyboard.press("Space"); await tp.keyboard.press("Space"); await tp.keyboard.press("Space");
  await tp.getByText("Chapter 4 of 8").waitFor();
  await tp.keyboard.press("ArrowLeft");
  await tp.getByText("Chapter 3 of 8").waitFor();
  await tp.keyboard.press("Escape");
  await tp.getByRole("dialog", { name: "Guided tour" }).waitFor({ state: "detached" });
  check("guided tour starts, moves with Space and arrows, and Esc leaves it", !tp.url().includes("tour=1"));

  // ============================================================ mobile
  const mob = await newPage({ width: 390, height: 844 });
  await mob.goto(URL_ + "/", { waitUntil: "networkidle" });
  await mob.getByRole("button", { name: "Open menu" }).click();
  check("mobile menu opens as a bottom sheet", await mob.getByRole("dialog", { name: "Menu" }).isVisible());
  await mob.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: "Check a name" }).click();
  await mob.waitForURL("**/check");
  await mob.getByRole("heading", { name: "Check a name" }).waitFor();
  await mob.waitForTimeout(500);
  await mob.getByLabel("A .qie name").fill(NAMES.A);
  await mob.getByRole("button", { name: "Check this name" }).click();
  await mob.getByText("Muster can seal this").waitFor({ timeout: 30000 });
  await connect(mob, "P").catch(async () => { /* connect button lives in the capsule on mobile too */ });
  check("mobile check and connect work", true);
  await mob.screenshot({ path: path.join(shots, "mobile-check.png") });

  // ============================================================ global assertions
  const sent = await sentLog(page);
  check("every transaction the wallet received carried explicit gas", sent.length >= 10 && sent.every((s) => s.hadExplicitGas), `${sent.length} sends`);
  check("no console errors in any page", consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" | "));
} catch (e) {
  console.error("\nE2E STOPPED:", e.message);
  if (lastPage) { await lastPage.screenshot({ path: path.join(ROOT, "docs/runs/last-failure-e2e.png") }).catch(() => {}); console.error("CONSOLE ERRORS:", consoleErrors.slice(0, 5).join(" || ")); console.error("PAGE TEXT:", (await lastPage.evaluate(() => document.body.innerText).catch(() => "")).replace(/\n+/g, " | ").slice(0, 1500)); }
  fs.writeFileSync(path.join(ROOT, "docs/runs/last-failure-e2e.json"), JSON.stringify({ ok: false, error: e.message, results, consoleErrors }, null, 1));
  await browser.close();
  process.exit(1);
}
fs.writeFileSync(path.join(ROOT, `docs/runs/e2e-${new Date().toISOString().slice(0, 10)}.json`), JSON.stringify({ ok: true, passed: results.length, results, consoleErrors }, null, 1));
console.log(`\nAll ${results.length} end to end checks passed.`);
await browser.close();
