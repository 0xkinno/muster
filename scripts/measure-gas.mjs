// Measures gas and QIE cost per unit on the fork: seal, paid line, held line, release, refund, with real QIE ID contracts.
// Writes docs/runs/gas-<date>.json. Fork only.
import fs from "node:fs";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { getAddress } from "viem";
import { pub, wallet, artifact, loadDeployment, write, QIE, ROOT, isFork, setBalance, setQusdc, forkMintFreeName, erc20Abi, fmtQie, storeWriteAbi, parseEther } from "./lib/chain.mjs";

if (!isFork) { console.error("fork only"); process.exit(1); }
const D = loadDeployment();
const mus = artifact("MusterPayroll.sol");
const P = wallet("PAYER");
await setBalance(P.account.address, parseEther("1000"));
await setQusdc(P.account.address, 1_000_000_000n);
await write(P, { address: QIE.QUSDC, abi: erc20Abi, functionName: "approve", args: [D.muster, 10n ** 15n] });

const N = 50;
const owners = Array.from({ length: N }, () => privateKeyToAccount(generatePrivateKey()));
const names = owners.map((_, i) => `gas-${Date.now().toString(36)}-${i}.qie`);
for (let i = 0; i < N; i++) await forkMintFreeName(names[i].replace(/\.qie$/, ""), owners[i].address);
const m = (fn, args, o = {}) => write(P, { address: D.muster, abi: mus.abi, functionName: fn, args, ...o });

const gasPrice = (await pub.getGasPrice());
const res = { generatedAt: new Date().toISOString(), forkGasPriceWei: gasPrice.toString(), rows: [] };
async function row(label, n, r, lines) {
  const per = lines ? Number(r.gasUsed) / lines : null;
  res.rows.push({ label, lines: lines ?? null, gasUsed: r.gasUsed.toString(), gasPerLine: per ? Math.round(per) : null, costQieAtForkPrice: Number(r.costWei) / 1e18 });
  console.log(`${label.padEnd(34)} gas ${String(r.gasUsed).padStart(9)}  ${per ? Math.round(per) + "/line" : ""}`);
}
for (const n of [1, 10, 25, 50]) {
  const set = names.slice(0, n);
  let r = await m("sealBatch", [set]);
  await row(`sealBatch ${n}`, n, r, n);
  r = await m("pay", [set, set.map(() => 10_000n), "0x" + "11".repeat(32)]);
  await row(`pay ${n} paid lines`, n, r, n);
}
// held lines: owners repoint, then run 25 and 50
const store = QIE.STORE_FREE;
for (let i = 0; i < N; i++) {
  const w = wallet("PAYER");
  await setBalance(owners[i].address, parseEther("1"));
}
const { createWalletClient, http } = await import("viem");
const { chain } = await import("./lib/chain.mjs");
for (let i = 0; i < N; i++) {
  const wc = createWalletClient({ account: owners[i], chain, transport: http(chain.rpcUrls.default.http[0]) });
  await write(wc, { address: store, abi: storeWriteAbi, functionName: "addMetadata", args: [names[i], ["evm"], [getAddress("0x00000000000000000000000000000000000000ee")]] });
}
let r = await m("pay", [names.slice(0, 50), names.slice(0, 50).map(() => 10_000n), "0x" + "22".repeat(32)]);
await row("pay 50 held lines", 50, r, 50);
const holdsBefore = Number(await pub.readContract({ address: D.muster, abi: mus.abi, functionName: "nextHoldId" }));
r = await m("cancel", [BigInt(holdsBefore - 1)]);
await row("cancel 1 hold", 1, r, 1);
// countersign: owner[0] (sealed wallet) countersigns hold 1 of this batch
const firstHold = holdsBefore - 50;
const wc0 = createWalletClient({ account: owners[0], chain, transport: http(chain.rpcUrls.default.http[0]) });
r = await write(wc0, { address: D.muster, abi: mus.abi, functionName: "countersign", args: [BigInt(firstHold), names[0]] });
await row("countersign 1 hold", 1, r, 1);
fs.writeFileSync(`${ROOT}/docs/runs/gas-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(res, null, 1));
