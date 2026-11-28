// Sends gas QIE from the Payer to listed addresses. MUSTER_CHAIN=mainnet node scripts/topup.mjs --yes-mainnet 0xaddr...
import { parseEther } from "viem";
import { pub, wallet, isFork, fmtQie, txUrl } from "./lib/chain.mjs";
if (!isFork && !process.argv.includes("--yes-mainnet")) process.exit(1);
const P = wallet("PAYER");
const target = parseEther("0.2");
for (const to of process.argv.slice(2).filter((a) => a.startsWith("0x"))) {
  const have = await pub.getBalance({ address: to });
  if (have >= target) { console.log(to, "has", fmtQie(have)); continue; }
  const hash = await P.sendTransaction({ to, value: target - have, gas: 21000n });
  await pub.waitForTransactionReceipt({ hash });
  console.log(to, "topped up to", fmtQie(target), txUrl(hash));
}
