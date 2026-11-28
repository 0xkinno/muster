// Shared helpers for the fork and mainnet scripts. One switch: MUSTER_CHAIN = fork | mainnet (default fork).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import {
  createPublicClient, createWalletClient, http, fallback, defineChain, getAddress, encodeAbiParameters,
  parseAbiParameters, keccak256, toHex, formatEther, parseEther, encodeFunctionData,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
dotenv.config({ path: path.join(ROOT, ".env.local"), quiet: true });

export const MODE = process.env.MUSTER_CHAIN || "fork";

export const qieMainnet = defineChain({
  id: 1990, name: "QIE Mainnet",
  nativeCurrency: { name: "QIE", symbol: "QIE", decimals: 18 },
  rpcUrls: { default: { http: [1, 2, 3, 4].map((i) => `https://rpc${i}mainnet.qie.digital/`) } },
  blockExplorers: { default: { name: "QIE Explorer", url: "https://mainnet.qie.digital" } },
});
export const qieFork = defineChain({
  id: 31990, name: "QIE Mainnet fork",
  nativeCurrency: { name: "QIE", symbol: "QIE", decimals: 18 },
  rpcUrls: { default: { http: [process.env.FORK_RPC || "http://127.0.0.1:8545"] } },
});
export const chain = MODE === "mainnet" ? qieMainnet : qieFork;
export const isFork = MODE !== "mainnet";
export const EXPLORER = "https://mainnet.qie.digital";

// network errors rotate to the next RPC, reverts never do
const transport = fallback(chain.rpcUrls.default.http.map((u) => http(u, { timeout: 30000, retryCount: 2 })), { rank: false });
export const pub = createPublicClient({ chain, transport });

export const QIE = {
  QUSDC: "0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5",
  WQIE: "0x0087904D95BEe9E5F24dc8852804b547981A9139",
  ROUTER: "0x08cd2e72e156D8563B4351eb4065C262A9f553Ef",
  ORACLE: "0x3Bc617cF3A4Bb77003e4c556B87b13D556903D17",
  REG_PAID: "0x26cCB3fABd6db18834987134d715Ba2346CE7223",
  REG_FREE: "0x1D69d75AD7b77b91C3760F84faC52E651710f62e",
  STORE_PAID: "0xCFBcBCA93c607590b211c81C7DBcdbd7eD6CC6ED",
  STORE_FREE: "0x8777d01d509D0eA71FB38F88F79867da558d5018",
  REVERSE: "0x76ec8ed377cC0d36D1B48027ac7892Ec6799171E",
  ADMIN: "0x9a689036A798cF1a96e65c1911cE7B444C4e06a4",
  MINTER: "0xdD4B6dc6100FdBf2AFd76b25e22e2456a3691E2F",
};

export function account(role) {
  const k = process.env[`${role}_KEY`];
  if (!k) throw new Error(`${role}_KEY missing from .env.local`);
  return privateKeyToAccount(k);
}
export function wallet(role) {
  return createWalletClient({ account: account(role), chain, transport });
}

export function artifact(file, name = file.replace(/\.sol$/, "")) {
  const p = path.join(ROOT, "contracts/out", file, `${name}.json`);
  const j = JSON.parse(fs.readFileSync(p, "utf8"));
  return { abi: j.abi, bytecode: j.bytecode.object };
}

export function deploymentsFile() {
  return path.join(ROOT, "contracts/deployments", `${chain.id}.json`);
}
export function loadDeployment() {
  const f = deploymentsFile();
  if (!fs.existsSync(f)) throw new Error(`no deployment at ${f}. Run the deploy script first.`);
  return JSON.parse(fs.readFileSync(f, "utf8"));
}

export const txUrl = (h) => `${EXPLORER}/tx/${h}`;

/**
 * Send a contract write the way the app does: simulate with the real sender, estimate with our own client,
 * send with explicit gas (estimate x 1.25). Returns { hash, receipt, gasUsed, costWei }.
 * With `allowRevert`, a reverting call is still sent with a fixed gas limit so it is mined and visible as a failed tx.
 */
export async function write(w, { address, abi, functionName, args = [], value, allowRevert = false, gasFloor }) {
  const account = w.account;
  const data = encodeFunctionData({ abi, functionName, args });
  let gas;
  try {
    await pub.simulateContract({ account, address, abi, functionName, args, value });
    // The raw eth_estimateGas answer is the reliable one on QIE. viem's own estimate came back about half of the real
    // need for contract calls on mainnet (21,596 for an ERC-20 approve that needs 46,961), so the call ran out of gas.
    const hex = await pub.request({ method: "eth_estimateGas", params: [{ from: account.address, to: address, data, ...(value ? { value: toHex(value) } : {}) }] });
    gas = (BigInt(hex) * 130n) / 100n;
  } catch (e) {
    if (!allowRevert) throw e;
    gas = 400_000n;
  }
  if (gasFloor && gas < gasFloor) gas = gasFloor;
  const hash = await w.writeContract({ address, abi, functionName, args, value, gas });
  const receipt = await pub.waitForTransactionReceipt({ hash, timeout: 120_000 });
  return { hash, receipt, gasUsed: receipt.gasUsed, costWei: receipt.gasUsed * receipt.effectiveGasPrice, ok: receipt.status === "success" };
}

// ------------------------------------------------------------------ fork helpers
async function rpc(method, params) {
  return pub.request({ method, params });
}
export async function setBalance(addr, wei) {
  await rpc("anvil_setBalance", [addr, toHex(wei)]);
}
export async function impersonate(addr) {
  await rpc("anvil_impersonateAccount", [addr]);
  await setBalance(addr, parseEther("1000"));
  return createWalletClient({ account: addr, chain, transport });
}
export async function mine(seconds) {
  await rpc("evm_increaseTime", [seconds]);
  await rpc("evm_mine", []);
}
/** Credit QUSDC on the fork by writing the balance slot (QUSDC keeps balances in mapping slot 0). */
export async function setQusdc(addr, units) {
  const slot = keccak256(encodeAbiParameters(parseAbiParameters("address, uint256"), [addr, 0n]));
  await rpc("anvil_setStorageAt", [QIE.QUSDC, slot, toHex(units, { size: 32 })]);
}

const mintAbi = [{ type: "function", name: "mint", stateMutability: "nonpayable", inputs: [
  { name: "order", type: "tuple", components: [{ name: "owner", type: "address" }, { name: "parent", type: "string" }, { name: "label", type: "string" }, { name: "zone", type: "string" }] },
  { name: "flag", type: "uint256" }] , outputs: [] }];
// the real registry call is selector 0xbc96db3f; viem derives a different selector from this ABI, so encode by hand
export async function forkMintFreeName(label, owner) {
  const args = encodeAbiParameters(
    [{ type: "tuple", components: [{ type: "address" }, { type: "string" }, { type: "string" }, { type: "string" }] }, { type: "uint256" }],
    [[owner, "qie", label, "qie"], 1n],
  );
  const minter = await impersonate(QIE.MINTER);
  const hash = await minter.sendTransaction({ to: QIE.REG_FREE, data: `0xbc96db3f${args.slice(2)}`, gas: 3_000_000n });
  await pub.waitForTransactionReceipt({ hash });
  // QIE's backend also writes the evm record after minting
  const admin = await impersonate(QIE.ADMIN);
  const h2 = await admin.writeContract({ address: QIE.STORE_FREE, abi: storeWriteAbi, functionName: "addMetadata", args: [`${label}.qie`, ["evm"], [owner.toLowerCase()]], gas: 400_000n });
  await pub.waitForTransactionReceipt({ hash: h2 });
}

export const storeWriteAbi = [
  { type: "function", name: "addMetadata", stateMutability: "nonpayable", inputs: [{ type: "string" }, { type: "string[]" }, { type: "string[]" }], outputs: [] },
  { type: "function", name: "resolveMetadata", stateMutability: "view", inputs: [{ type: "string" }, { type: "string" }], outputs: [{ type: "string" }] },
  { type: "function", name: "resolveCurrency", stateMutability: "view", inputs: [{ type: "string" }, { type: "string" }], outputs: [{ type: "address" }] },
];
export const erc20Abi = [
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "approve", stateMutability: "nonpayable", inputs: [{ type: "address" }, { type: "uint256" }], outputs: [{ type: "bool" }] },
  { type: "function", name: "allowance", stateMutability: "view", inputs: [{ type: "address" }, { type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "transfer", stateMutability: "nonpayable", inputs: [{ type: "address" }, { type: "uint256" }], outputs: [{ type: "bool" }] },
];

export const fmtQie = (wei) => `${Number(formatEther(wei)).toFixed(6)} QIE`;
export const fmtUsdc = (u) => `${(Number(u) / 1e6).toFixed(6)} QUSDC`;
export { getAddress, parseEther, formatEther };
