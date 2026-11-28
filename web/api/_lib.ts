import { createPublicClient, fallback, http, parseEventLogs, defineChain } from "viem";
import { musterAbi } from "../src/abi/muster.js";
import { deployment } from "../src/generated/deployment.js";

export const qie = defineChain({
  id: 1990, name: "QIE Mainnet", nativeCurrency: { name: "QIE", symbol: "QIE", decimals: 18 },
  rpcUrls: { default: { http: [1, 2, 3, 4].map((i) => `https://rpc${i}mainnet.qie.digital/`) } },
});
const rpcs = (process.env.QIE_RPC ? [process.env.QIE_RPC] : []).concat(qie.rpcUrls.default.http);
export const client = createPublicClient({ chain: qie, transport: fallback(rpcs.map((u) => http(u, { timeout: 15_000, retryCount: 1 })), { rank: false }) });
export const MUSTER = (process.env.VITE_MUSTER_ADDRESS || deployment.muster) as `0x${string}`;
export const DEPLOY_BLOCK = BigInt(process.env.VITE_DEPLOY_BLOCK || deployment.deployBlock);
export const TEAM = (process.env.TEAM_WALLETS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
export { musterAbi, deployment };

export async function allEvents() {
  const head = await client.getBlockNumber();
  const out: any[] = [];
  for (let from = DEPLOY_BLOCK; from <= head; from += 5000n) {
    const to = from + 4999n > head ? head : from + 4999n;
    const raw = await client.getLogs({ address: MUSTER, fromBlock: from, toBlock: to });
    out.push(...parseEventLogs({ abi: musterAbi, logs: raw, strict: false }));
  }
  return out;
}

export async function previewName(name: string) {
  const r = (await client.readContract({ address: MUSTER, abi: musterAbi, functionName: "previewName", args: [name] })) as readonly [boolean, string, any, string, boolean, string];
  const s = r[2];
  return { valid: r[0], name: r[1], found: s.found, registry: ["none", "paid", "free"][s.registry] ?? "none", owner: s.owner, payTo: s.payTo, malformed: s.malformed, recordKind: ["none", "evm", "qie metadata", "qie currency"][s.source & 15] ?? "none", currencyQie: r[3], split: r[4], sealable: s.found && s.payTo !== "0x0000000000000000000000000000000000000000" };
}

export const json = (res: any, code: number, body: unknown, cache = "no-store") => { res.setHeader("content-type", "application/json"); res.setHeader("cache-control", cache); res.setHeader("access-control-allow-origin", "*"); res.status(code).send(JSON.stringify(body, (_k, v) => (typeof v === "bigint" ? v.toString() : v))); };
