// Distributes gas QIE from the Payer to the other campaign wallets and swaps QIE for QUSDC on QIEDEX.
//   MUSTER_CHAIN=mainnet node scripts/fund.mjs --yes-mainnet [--qusdc 0.5] [--gas 0.2]
// Caps: gas at most 0.5 QIE per wallet, swap at most 1 QUSDC and at most 8 QIE per QUSDC.
import { parseEther, formatEther } from "viem";
import { pub, wallet, account, isFork, QIE, write, erc20Abi, fmtQie, fmtUsdc, txUrl } from "./lib/chain.mjs";

if (!isFork && !process.argv.includes("--yes-mainnet")) { console.error("needs --yes-mainnet"); process.exit(1); }
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const gasQie = parseEther(arg("--gas", "0.2"));
const qusdc = BigInt(Math.round(Number(arg("--qusdc", "0.5")) * 1e6));
if (gasQie > parseEther("0.5") || qusdc > 1_000_000n) throw new Error("above caps");

const P = wallet("PAYER");
console.log("payer", P.account.address, fmtQie(await pub.getBalance({ address: P.account.address })));
for (const r of ["PAYEE_A", "PAYEE_B", "KEEPER"]) {
  const to = account(r).address;
  const have = await pub.getBalance({ address: to });
  if (have >= gasQie) { console.log(r, "already has", fmtQie(have)); continue; }
  const hash = await P.sendTransaction({ to, value: gasQie - have, gas: 21000n });
  await pub.waitForTransactionReceipt({ hash });
  console.log(r, "funded", fmtQie(gasQie), isFork ? "" : txUrl(hash));
}

const routerAbi = [
  { type: "function", name: "getAmountsIn", stateMutability: "view", inputs: [{ type: "uint256" }, { type: "address[]" }], outputs: [{ type: "uint256[]" }] },
  { type: "function", name: "swapETHForExactTokens", stateMutability: "payable", inputs: [{ type: "uint256" }, { type: "address[]" }, { type: "address" }, { type: "uint256" }], outputs: [{ type: "uint256[]" }] },
];
const have = await pub.readContract({ address: QIE.QUSDC, abi: erc20Abi, functionName: "balanceOf", args: [P.account.address] });
if (have >= qusdc) { console.log("payer already has", fmtUsdc(have)); process.exit(0); }
const want = qusdc - have;
const path = [QIE.WQIE, QIE.QUSDC];
const quote = (await pub.readContract({ address: QIE.ROUTER, abi: routerAbi, functionName: "getAmountsIn", args: [want, path] }))[0];
const perUsdc = Number(formatEther(quote)) / (Number(want) / 1e6);
console.log(`quote ${fmtQie(quote)} for ${fmtUsdc(want)} (${perUsdc.toFixed(3)} QIE per QUSDC)`);
if (perUsdc > 8) throw new Error("price above the 8 QIE per QUSDC cap, stopping");
const head = await pub.getBlock();
const r = await write(P, { address: QIE.ROUTER, abi: routerAbi, functionName: "swapETHForExactTokens", args: [want, path, P.account.address, head.timestamp + 600n], value: (quote * 102n) / 100n });
console.log("swap", r.ok ? "ok" : "FAILED", isFork ? "" : txUrl(r.hash));
console.log("payer now", fmtQie(await pub.getBalance({ address: P.account.address })), fmtUsdc(await pub.readContract({ address: QIE.QUSDC, abi: erc20Abi, functionName: "balanceOf", args: [P.account.address] })));
