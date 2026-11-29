import { createWalletClient, encodeFunctionData, fallback, http, keccak256, parseAbi, toBytes } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { client, json, qie } from "./_lib.js";
import { deployment } from "../src/generated/deployment.js";
import { normalizeName } from "../src/lib/name.js";

/**
 * Judge payday: a capped demo float. A judge types their own .qie name and the JudgePayday contract pays 0.01 QUSDC to
 * the address QIE ID shows for it. This route only submits the call. The relayer key holds gas and no QUSDC, and the
 * contract's own caps (0.01 each, 25 in total, one per name) are the real limit. Best effort rate limit per address.
 */
const abi = parseAbi([
  "function claim(string name)",
  "function claimed(bytes32) view returns (bool)",
  "function claimsLeft() view returns (uint256)",
  "event Claimed(bytes32 indexed nameKey, string name, address indexed to, uint256 amount)",
]);
const SENTENCE: Record<string, string> = {
  AlreadyClaimed: "That name has already had its demo payday.",
  NoClaimsLeft: "The demo float is used up. Thank you for trying it.",
  NameNotResolvable: "QIE ID has no payout address for that name right now.",
  BadName: "That is not a valid .qie name.",
};
const hits = new Map<string, number[]>();

export default async function handler(req: any, res: any) {
  const pd = (deployment as any).payday?.address as `0x${string}` | undefined;
  if (!pd) return json(res, 503, { error: "The demo float is not deployed." });
  if (req.method === "GET") {
    const left = (await client.readContract({ address: pd, abi, functionName: "claimsLeft" })) as bigint;
    return json(res, 200, { contract: pd, claimsLeft: Number(left), amountQusdc: "0.01" }, "s-maxage=10");
  }
  if (req.method !== "POST") return json(res, 405, { error: "POST a name" });
  const key = process.env.DEMO_RELAY_KEY;
  if (!key) return json(res, 503, { error: "The relayer is not configured." });
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body ?? {};
  const raw = String(body.name ?? "");
  const name = normalizeName(raw.includes(".") ? raw : `${raw}.qie`);
  if (!name) return json(res, 400, { error: SENTENCE.BadName });
  const ip = String(req.headers["x-forwarded-for"] ?? "").split(",")[0] || "unknown";
  const now = Date.now(); const recent = (hits.get(ip) ?? []).filter((t) => now - t < 3600_000);
  if (recent.length >= 3) return json(res, 429, { error: "Three demo paydays per hour from one place. Try again later." });
  hits.set(ip, [...recent, now]);
  try {
    if ((await client.readContract({ address: pd, abi, functionName: "claimed", args: [keccak256(toBytes(name))] })) as boolean) return json(res, 409, { error: SENTENCE.AlreadyClaimed });
    const account = privateKeyToAccount(key as `0x${string}`);
    const transport = fallback(qie.rpcUrls.default.http.map((u) => http(u, { timeout: 20000 })), { rank: false });
    const wallet = createWalletClient({ account, chain: qie, transport });
    await client.simulateContract({ account, address: pd, abi, functionName: "claim", args: [name] });
    // raw estimate with the real sender, then explicit gas: viem's own estimate under-reports on QIE
    const data = encodeFunctionData({ abi, functionName: "claim", args: [name] });
    const est = BigInt((await client.request({ method: "eth_estimateGas", params: [{ from: account.address, to: pd, data }] })) as string);
    const hash = await wallet.writeContract({ address: pd, abi, functionName: "claim", args: [name], gas: (est * 130n) / 100n });
    const receipt = await client.waitForTransactionReceipt({ hash, timeout: 60_000 });
    if (receipt.status !== "success") return json(res, 502, { error: "The claim did not go through." });
    const left = (await client.readContract({ address: pd, abi, functionName: "claimsLeft" })) as bigint;
    json(res, 200, { name, hash, explorer: `https://mainnet.qie.digital/tx/${hash}`, claimsLeft: Number(left) });
  } catch (e: any) {
    const m = String(e?.shortMessage ?? e?.message ?? "");
    const hit = Object.keys(SENTENCE).find((k) => m.includes(k) || String(e?.walk?.((x: any) => x?.data?.errorName)?.data?.errorName ?? "") === k);
    json(res, hit ? 409 : 502, { error: hit ? SENTENCE[hit] : "QIE did not answer. Try again in a moment." });
  }
}
