// Deploys JudgePayday (the capped demo float) and records it in contracts/deployments/<chainId>.json.
//   MUSTER_CHAIN=mainnet node scripts/deploy-payday.mjs --yes-mainnet
import fs from "node:fs";
import { encodeDeployData } from "viem";
import { pub, wallet, artifact, chain, isFork, QIE, deploymentsFile, fmtQie, txUrl, setBalance, parseEther } from "./lib/chain.mjs";
if (!isFork && !process.argv.includes("--yes-mainnet")) { console.error("needs --yes-mainnet"); process.exit(1); }
const P = wallet("PAYER");
if (isFork) await setBalance(P.account.address, parseEther("1000"));
const art = artifact("JudgePayday.sol");
const args = [QIE.QUSDC, QIE.REG_PAID, QIE.REG_FREE, QIE.STORE_PAID, QIE.STORE_FREE, P.account.address];
const data = encodeDeployData({ abi: art.abi, bytecode: art.bytecode, args });
const gas = BigInt(await pub.request({ method: "eth_estimateGas", params: [{ from: P.account.address, data }] }));
const hash = await P.deployContract({ abi: art.abi, bytecode: art.bytecode, args, gas: (gas * 130n) / 100n });
const r = await pub.waitForTransactionReceipt({ hash });
if (r.status !== "success") throw new Error("deploy failed");
console.log("JudgePayday", r.contractAddress, "gas", r.gasUsed, fmtQie(r.gasUsed * r.effectiveGasPrice), isFork ? "" : txUrl(hash));
const f = deploymentsFile(); const d = JSON.parse(fs.readFileSync(f, "utf8"));
d.payday = { address: r.contractAddress, deployBlock: Number(r.blockNumber), deployTx: hash, owner: P.account.address, amountUnits: 10000, maxClaims: 25 };
fs.writeFileSync(f, JSON.stringify(d, null, 2));
