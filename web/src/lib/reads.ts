import { parseEventLogs, getAddress } from "viem";
import { publicClient } from "./chain";
import { DEPLOYMENT } from "../config/deployments";
import { musterAbi } from "../abi/muster";
import { erc20Abi } from "./erc20";

export const MUSTER = DEPLOYMENT.muster;
const ZERO = "0x0000000000000000000000000000000000000000";

export interface NameView {
  valid: boolean; normalized: string; found: boolean; registry: number; source: number;
  owner: string; payTo: string; malformed: boolean; currencyQie: string; split: boolean; recordsHash: string;
}

export async function previewName(name: string): Promise<NameView> {
  const r = (await publicClient.readContract({ address: MUSTER, abi: musterAbi, functionName: "previewName", args: [name] })) as readonly [boolean, string, any, string, boolean, string];
  const s = r[2];
  return { valid: r[0], normalized: r[1], found: s.found, registry: s.registry, source: s.source, owner: s.owner, payTo: s.payTo, malformed: s.malformed, currencyQie: r[3], split: r[4], recordsHash: r[5] };
}

export async function sealOf(payer: `0x${string}`, name: string) {
  return (await publicClient.readContract({ address: MUSTER, abi: musterAbi, functionName: "sealOf", args: [payer, name] })) as { owner: string; source: number; sealedAt: bigint; payTo: string; recordsHash: string };
}

export async function previewRun(payer: `0x${string}`, names: string[]) {
  const [verdicts, payTo] = (await publicClient.readContract({ address: MUSTER, abi: musterAbi, functionName: "preview", args: [payer, names] })) as readonly [readonly number[], readonly string[]];
  return names.map((n, i) => ({ name: n, verdict: verdicts[i], payTo: payTo[i] }));
}

export async function qusdcBalance(a: `0x${string}`) {
  return (await publicClient.readContract({ address: DEPLOYMENT.qie.QUSDC, abi: erc20Abi, functionName: "balanceOf", args: [a] })) as bigint;
}
export async function qusdcAllowance(owner: `0x${string}`) {
  return (await publicClient.readContract({ address: DEPLOYMENT.qie.QUSDC, abi: erc20Abi, functionName: "allowance", args: [owner, MUSTER] })) as bigint;
}

// ------------------------------------------------------------------ events

const CHUNK = 5_000n;
type Parsed = ReturnType<typeof parseEventLogs<typeof musterAbi, false>>;
let cache: { to: bigint; logs: Parsed } | null = null;

/** Reads every Muster event from the deploy block, in chunks of at most 5,000 blocks. The chain is the database. */
export async function loadEvents(): Promise<Parsed> {
  // cacheTime 0: viem otherwise reuses the block number for about 4 seconds, which hides the block of a transaction just sent
  const head = await publicClient.getBlockNumber({ cacheTime: 0 });
  const from = cache ? cache.to + 1n : DEPLOYMENT.deployBlock;
  const out: Parsed = cache ? [...cache.logs] : ([] as unknown as Parsed);
  for (let start = from; start <= head; start += CHUNK) {
    const end = start + CHUNK - 1n > head ? head : start + CHUNK - 1n;
    const raw = await publicClient.getLogs({ address: MUSTER, fromBlock: start, toBlock: end });
    out.push(...parseEventLogs({ abi: musterAbi, logs: raw, strict: false }));
  }
  cache = { to: head, logs: out };
  return out;
}

export interface HoldRow { id: number; payer: string; name: string; reason: number; sealedPayTo: string; observedPayTo: string; observedOwner: string; amount: bigint; runRef: string; block: bigint; tx: string; status: number; readyAt: number }

export async function loadHolds(filter?: { payer?: string; sealedPayTo?: string }): Promise<HoldRow[]> {
  const logs = await loadEvents();
  const held = logs.filter((l) => l.eventName === "Held") as any[];
  const rows: HoldRow[] = [];
  for (const l of held) {
    const a = l.args;
    if (filter?.payer && a.payer.toLowerCase() !== filter.payer.toLowerCase()) continue;
    if (filter?.sealedPayTo && a.sealedPayTo.toLowerCase() !== filter.sealedPayTo.toLowerCase()) continue;
    const h = (await publicClient.readContract({ address: MUSTER, abi: musterAbi, functionName: "holdOf", args: [a.holdId] })) as any;
    rows.push({ id: Number(a.holdId), payer: a.payer, name: a.name, reason: a.reason, sealedPayTo: a.sealedPayTo, observedPayTo: a.observedPayTo, observedOwner: a.observedOwner, amount: a.amount, runRef: a.runRef, block: l.blockNumber, tx: l.transactionHash, status: h.status, readyAt: Number(h.readyAt) });
  }
  return rows.sort((x, y) => y.id - x.id);
}

export interface PaidRow { payer: string; name: string; to: string; amount: bigint; fee: bigint; runRef: string; block: bigint; tx: string }
export async function loadPaid(filter?: { payer?: string; to?: string; nameKey?: string }): Promise<PaidRow[]> {
  const logs = await loadEvents();
  return (logs.filter((l) => l.eventName === "Paid") as any[])
    .filter((l) => (!filter?.payer || l.args.payer.toLowerCase() === filter.payer.toLowerCase()) && (!filter?.to || l.args.to.toLowerCase() === filter.to.toLowerCase()) && (!filter?.nameKey || l.args.nameKey === filter.nameKey))
    .map((l) => ({ payer: l.args.payer, name: l.args.name, to: l.args.to, amount: l.args.amount, fee: l.args.fee, runRef: l.args.runRef, block: l.blockNumber, tx: l.transactionHash }))
    .sort((a, b) => Number(b.block - a.block));
}

export interface RunRow { payer: string; runRef: string; paidCount: number; heldCount: number; paidTotal: bigint; heldTotal: bigint; block: bigint; tx: string }
export async function loadRuns(): Promise<RunRow[]> {
  const logs = await loadEvents();
  return (logs.filter((l) => l.eventName === "RunExecuted") as any[]).map((l) => ({ payer: l.args.payer, runRef: l.args.runRef, paidCount: l.args.paidCount, heldCount: l.args.heldCount, paidTotal: l.args.paidTotal, heldTotal: l.args.heldTotal, block: l.blockNumber, tx: l.transactionHash })).sort((a, b) => Number(b.block - a.block));
}

export { ZERO, getAddress };
