// The keeper: triggers due standing runs. It can only call runStanding(id) on a schedule the payer already signed.
// It holds a little QIE for gas and no QUSDC. Runs in GitHub Actions on a cron (see .github/workflows/keeper.yml).
//   KEEPER_KEY=0x... QIE_RPC=https://rpc1mainnet.qie.digital/ node scripts/keeper.mjs
// Skips quietly when KEEPER_KEY is missing. Writes nothing to the repo.
import { createPublicClient, createWalletClient, http, fallback, parseEventLogs, encodeFunctionData, toHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import fs from "node:fs";

const key = process.env.KEEPER_KEY;
if (!key) { console.log("KEEPER_KEY not set, skipping."); process.exit(0); }
const dep = JSON.parse(fs.readFileSync(new URL("../contracts/deployments/1990.json", import.meta.url), "utf8"));
const abi = JSON.parse(fs.readFileSync(new URL("../contracts/deployments/MusterPayroll.abi.json", import.meta.url), "utf8"));
const rpcs = [process.env.QIE_RPC, ...[1, 2, 3, 4].map((i) => `https://rpc${i}mainnet.qie.digital/`)].filter(Boolean);
const transport = fallback(rpcs.map((u) => http(u, { timeout: 30000 })), { rank: false });
const chain = { id: 1990, name: "QIE Mainnet", nativeCurrency: { name: "QIE", symbol: "QIE", decimals: 18 }, rpcUrls: { default: { http: rpcs } } };
const pub = createPublicClient({ chain, transport });
const account = privateKeyToAccount(key);
const wallet = createWalletClient({ account, chain, transport });

const head = await pub.getBlockNumber();
const sets = [];
for (let s = BigInt(dep.deployBlock); s <= head; s += 5000n) {
  const e = s + 4999n > head ? head : s + 4999n;
  sets.push(...parseEventLogs({ abi, logs: await pub.getLogs({ address: dep.muster, fromBlock: s, toBlock: e }), strict: false }).filter((l) => l.eventName === "StandingSet"));
}
const now = Number((await pub.getBlock()).timestamp);
let ran = 0;
for (const l of sets) {
  const id = l.args.id;
  const [payer, nextAt, every, runsLeft, , active] = await pub.readContract({ address: dep.muster, abi, functionName: "standingOf", args: [id] });
  if (!active || runsLeft === 0 || Number(nextAt) > now) continue;
  try {
    await pub.simulateContract({ account, address: dep.muster, abi, functionName: "runStanding", args: [id] });
    // raw estimate with the real sender, then explicit gas (viem's own estimate under-reports on QIE)
    const data = encodeFunctionData({ abi, functionName: "runStanding", args: [id] });
    const est = BigInt(await pub.request({ method: "eth_estimateGas", params: [{ from: account.address, to: dep.muster, data }] }));
    const hash = await wallet.writeContract({ address: dep.muster, abi, functionName: "runStanding", args: [id], gas: (est * 130n) / 100n });
    const r = await pub.waitForTransactionReceipt({ hash });
    console.log(`ran ${id} for ${payer}: ${r.status} https://mainnet.qie.digital/tx/${hash}`);
    ran++;
  } catch (e) { console.log(`not run ${id}: ${(e.shortMessage || e.message).split("\n")[0]}`); }
}
console.log(`keeper done, ${sets.length} schedules seen, ${ran} run`);
