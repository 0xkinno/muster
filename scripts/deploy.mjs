// Deploys MusterPayroll and the NaivePayroll counterfactual fixture, then writes contracts/deployments/<chainId>.json.
// Fork:    node scripts/deploy.mjs
// Mainnet: MUSTER_CHAIN=mainnet node scripts/deploy.mjs --yes-mainnet     (spends real QIE, needs the owner's approval)
import fs from "node:fs";
import { decodeEventLog } from "viem";
import { pub, wallet, account, artifact, chain, isFork, QIE, deploymentsFile, setBalance, setQusdc, fmtQie, parseEther, txUrl } from "./lib/chain.mjs";

if (!isFork && !process.argv.includes("--yes-mainnet")) {
  console.error("Refusing to deploy to mainnet without --yes-mainnet.");
  process.exit(1);
}
const payer = wallet("PAYER");
if (isFork) {
  for (const r of ["PAYER", "PAYEE_A", "PAYEE_B", "KEEPER"]) await setBalance(account(r).address, parseEther("1000"));
  await setQusdc(account("PAYER").address, 1_000n * 1_000_000n);
}
const bal = await pub.getBalance({ address: payer.account.address });
console.log(`chain ${chain.id}, deployer ${payer.account.address}, balance ${fmtQie(bal)}`);

const deps = {
  qusdc: QIE.QUSDC, regPaid: QIE.REG_PAID, regFree: QIE.REG_FREE, storePaid: QIE.STORE_PAID, storeFree: QIE.STORE_FREE,
  reverseResolver: QIE.REVERSE, router: QIE.ROUTER, wqie: QIE.WQIE, oracle: QIE.ORACLE,
  maxOracleAge: 12 * 3600, oracleSlackBps: 300,
};

async function deploy(label, art, args) {
  const data = { abi: art.abi, bytecode: art.bytecode, args };
  const gas = await pub.estimateGas({ account: payer.account, data: await encode(art, args) });
  const hash = await payer.deployContract({ ...data, gas: (gas * 125n) / 100n });
  const receipt = await pub.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error(`${label} deploy failed ${hash}`);
  const cost = receipt.gasUsed * receipt.effectiveGasPrice;
  console.log(`${label}: ${receipt.contractAddress}  gas ${receipt.gasUsed}  cost ${fmtQie(cost)}  ${isFork ? "" : txUrl(hash)}`);
  return { address: receipt.contractAddress, hash, block: Number(receipt.blockNumber), gasUsed: receipt.gasUsed.toString(), costWei: cost.toString() };
}
import { encodeDeployData } from "viem";
async function encode(art, args) { return encodeDeployData({ abi: art.abi, bytecode: art.bytecode, args }); }

const m = await deploy("MusterPayroll", artifact("MusterPayroll.sol"), [deps, payer.account.address]);
const n = await deploy("NaivePayroll ", artifact("NaivePayroll.sol"), [QIE.QUSDC, QIE.REG_PAID, QIE.REG_FREE, QIE.STORE_PAID, QIE.STORE_FREE, QIE.REVERSE]);

const out = {
  chainId: chain.id, network: isFork ? "QIE Mainnet fork (local)" : "QIE Mainnet",
  muster: m.address, naive: n.address, owner: payer.account.address,
  deployBlock: m.block, deployTx: m.hash, naiveTx: n.hash,
  deployGas: { muster: m.gasUsed, naive: n.gasUsed }, deployCostWei: { muster: m.costWei, naive: n.costWei },
  qie: QIE, params: { maxOracleAgeSeconds: deps.maxOracleAge, oracleSlackBps: deps.oracleSlackBps, maxLines: 50 },
};
fs.mkdirSync(new URL("../contracts/deployments/", import.meta.url), { recursive: true });
fs.writeFileSync(deploymentsFile(), JSON.stringify(out, null, 2));
console.log("wrote", deploymentsFile());
