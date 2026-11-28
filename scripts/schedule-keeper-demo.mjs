// Signs a small standing schedule on mainnet for the unattended keeper run (Phase 8).
//   MUSTER_CHAIN=mainnet node scripts/schedule-keeper-demo.mjs --yes-mainnet
// One line, 0.01 QUSDC to NAME_B, every hour, three runs, first slot about two hours from now. Labelled as a demo interval.
import { stringToHex } from "viem";
import { pub, wallet, artifact, loadDeployment, write, isFork, txUrl, QIE, erc20Abi } from "./lib/chain.mjs";
if (!isFork && !process.argv.includes("--yes-mainnet")) process.exit(1);
const D = loadDeployment(); const abi = artifact("MusterPayroll.sol").abi; const P = wallet("PAYER");
const name = process.env.NAME_B; if (!name) throw new Error("NAME_B missing");
const allow = await pub.readContract({ address: QIE.QUSDC, abi: erc20Abi, functionName: "allowance", args: [P.account.address, D.muster] });
if (allow < 30_000n) await write(P, { address: QIE.QUSDC, abi: erc20Abi, functionName: "approve", args: [D.muster, 1_000_000n] });
const now = Number((await pub.getBlock()).timestamp);
const first = BigInt(now + 2 * 3600);
const id = stringToHex("keeper-demo-" + now, { size: 32 });
const r = await write(P, { address: D.muster, abi, functionName: "setStanding", args: [id, [name], [10_000n], first, 3600n, 3] });
console.log("scheduled", r.ok ? "ok" : "FAILED", txUrl(r.hash));
console.log(JSON.stringify({ id, firstAt: Number(first), firstAtIso: new Date(Number(first) * 1000).toISOString(), every: 3600, runs: 3, name }));
