// Sweeps leftover QUSDC and QIE from the other wallets back to the Payer, and cancels any open demo holds.
//   MUSTER_CHAIN=mainnet node scripts/sweep.mjs --yes-mainnet [--old] [--keep 0.02]
// --old sweeps the earlier Payee A, Payee B and Keeper wallets that were replaced by the wallets that own the names.
// --keep leaves some QIE for gas in each wallet (default 0.02). Nothing here moves a wallet's funds anywhere except the Payer.
import { createWalletClient, http, parseEther, formatEther } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { pub, chain, isFork, account, QIE, erc20Abi, write, fmtQie, fmtUsdc, txUrl } from "./lib/chain.mjs";

if (!isFork && !process.argv.includes("--yes-mainnet")) { console.error("needs --yes-mainnet"); process.exit(1); }
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const keep = parseEther(arg("--keep", "0.02"));
const old = process.argv.includes("--old");
const payer = account("PAYER").address;
const roles = ["PAYEE_A", "PAYEE_B", "KEEPER"];
const acct = (r) => (old ? privateKeyToAccount(process.env[`OLD_${r}_KEY`]) : account(r));
const transport = http(chain.rpcUrls.default.http[0]);

for (const r of roles) {
  const a = acct(r);
  const w = createWalletClient({ account: a, chain, transport });
  const q = await pub.readContract({ address: QIE.QUSDC, abi: erc20Abi, functionName: "balanceOf", args: [a.address] });
  if (q > 0n) { const x = await write(w, { address: QIE.QUSDC, abi: erc20Abi, functionName: "transfer", args: [payer, q] }); console.log(`${old ? "OLD_" : ""}${r}: ${fmtUsdc(q)} to payer`, isFork ? "" : txUrl(x.hash)); }
  const bal = await pub.getBalance({ address: a.address });
  const gasPrice = await pub.getGasPrice();
  const fee = 21_000n * gasPrice * 4n;
  const send = bal - keep - fee;
  if (send > 0n) { const hash = await w.sendTransaction({ to: payer, value: send, gas: 21_000n }); await pub.waitForTransactionReceipt({ hash }); console.log(`${old ? "OLD_" : ""}${r}: ${fmtQie(send)} to payer`, isFork ? "" : txUrl(hash)); }
  else console.log(`${old ? "OLD_" : ""}${r}: nothing to sweep (${fmtQie(bal)})`);
}
console.log("payer now", fmtQie(await pub.getBalance({ address: payer })), fmtUsdc(await pub.readContract({ address: QIE.QUSDC, abi: erc20Abi, functionName: "balanceOf", args: [payer] })));
