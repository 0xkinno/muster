import { encodeFunctionData, stringToHex } from "viem";
import { allEvents, client, MUSTER, musterAbi, previewName, deployment } from "./_lib.js";
import { REASONS } from "../src/lib/errors.js";
import { normalizeName } from "../src/lib/name.js";

/**
 * Muster's read-only MCP door (Streamable HTTP, JSON responses, no keys).
 * An agent can resolve a name through QIE's Wallet MCP, then ask this door whether a payer's confirmed
 * state still holds, before a human signs. It never signs and never sends: prepare_run returns calldata only.
 */
const TOOLS = [
  { name: "check_payee", description: "What QIE ID says about a .qie name right now, and, with a payer address, whether a run would pay or hold it.", inputSchema: { type: "object", properties: { name: { type: "string" }, payer: { type: "string", description: "optional 0x address of the payer" } }, required: ["name"] } },
  { name: "explain_hold", description: "Explain a held pay in one sentence: reason, sealed address against observed address, cooling.", inputSchema: { type: "object", properties: { holdId: { type: "number" } }, required: ["holdId"] } },
  { name: "list_holds", description: "List the holds opened by a payer, with status.", inputSchema: { type: "object", properties: { payer: { type: "string" } }, required: ["payer"] } },
  { name: "prepare_run", description: "Preview a run for a payer and return unsigned calldata for the QUSDC approval and the pay call. A human must sign.", inputSchema: { type: "object", properties: { payer: { type: "string" }, lines: { type: "array", items: { type: "object", properties: { name: { type: "string" }, amountQusdc: { type: "string", description: "decimal, up to 6 places" } }, required: ["name", "amountQusdc"] } } }, required: ["payer", "lines"] } },
] as const;

const ZERO = "0x0000000000000000000000000000000000000000";
const VERDICT = ["would pay", "held: RECORD_CHANGED", "held: OWNER_CHANGED", "held: UNRESOLVED", "held: NOT_SEALED"];
const isAddr = (a: unknown): a is `0x${string}` => typeof a === "string" && /^0x[0-9a-fA-F]{40}$/.test(a);
const units = (s: string) => { const m = s.match(/^(\d+)(?:\.(\d{1,6}))?$/); return m ? BigInt(m[1]) * 1_000_000n + BigInt((m[2] ?? "").padEnd(6, "0") || "0") : null; };

async function callTool(name: string, a: any): Promise<unknown> {
  if (name === "check_payee") {
    const n = normalizeName(String(a.name ?? "")); if (!n) throw new Error("not a valid .qie name");
    const v = await previewName(n);
    let verdict: string | undefined; let payTo: string | undefined;
    if (isAddr(a.payer)) {
      const [vs, to] = (await client.readContract({ address: MUSTER, abi: musterAbi, functionName: "preview", args: [a.payer, [n]] })) as readonly [readonly number[], readonly string[]];
      verdict = VERDICT[vs[0]] ?? "invalid name"; payTo = to[0];
    }
    return { ...v, verdictForPayer: verdict, wouldPayTo: payTo, note: "Resolve the name with QIE Wallet MCP if you like; this answer comes from the same QIE ID contracts, read live, and adds what the payer confirmed." };
  }
  if (name === "explain_hold") {
    const h = (await client.readContract({ address: MUSTER, abi: musterAbi, functionName: "holdOf", args: [BigInt(a.holdId)] })) as any;
    if (h.payer === ZERO) throw new Error("no such hold");
    const status = ["open", "released by the payee", "reconfirmed by the payer", "cancelled and refunded"][h.status];
    return { holdId: Number(a.holdId), status, reason: REASONS[h.reason]?.code, explanation: REASONS[h.reason]?.sentence, sealedPayTo: h.sealedPayTo, observedPayTo: h.observedPayTo, amountQusdc: (Number(h.amount) / 1e6).toFixed(6), reconfirmAllowedFrom: new Date(Number(h.readyAt) * 1000).toISOString(), payer: h.payer };
  }
  if (name === "list_holds") {
    if (!isAddr(a.payer)) throw new Error("payer must be a 0x address");
    const logs = (await allEvents()).filter((l) => l.eventName === "Held" && l.args.payer.toLowerCase() === a.payer.toLowerCase());
    const out = [];
    for (const l of logs) { const h = (await client.readContract({ address: MUSTER, abi: musterAbi, functionName: "holdOf", args: [l.args.holdId] })) as any; out.push({ holdId: Number(l.args.holdId), name: l.args.name, reason: REASONS[l.args.reason]?.code, status: ["open", "released", "reconfirmed", "cancelled"][h.status], amountQusdc: (Number(l.args.amount) / 1e6).toFixed(6), tx: l.transactionHash }); }
    return out;
  }
  if (name === "prepare_run") {
    if (!isAddr(a.payer)) throw new Error("payer must be a 0x address");
    const names: string[] = []; const amounts: bigint[] = [];
    for (const l of a.lines ?? []) { const n = normalizeName(String(l.name)); const u = units(String(l.amountQusdc)); if (!n || u === null || u <= 0n) throw new Error(`bad line: ${JSON.stringify(l)}`); names.push(n); amounts.push(u); }
    if (!names.length || names.length > 50) throw new Error("1 to 50 lines");
    const [vs, to] = (await client.readContract({ address: MUSTER, abi: musterAbi, functionName: "preview", args: [a.payer, names] })) as readonly [readonly number[], readonly string[]];
    const total = amounts.reduce((x, y) => x + y, 0n);
    const ref = stringToHex(`mcp-${Date.now()}`, { size: 32 });
    return {
      preview: names.map((n, i) => ({ name: n, verdict: VERDICT[vs[i]] ?? "invalid", payTo: to[i] })),
      totalQusdc: (Number(total) / 1e6).toFixed(6),
      unsignedTransactions: [
        { step: "approve QUSDC", to: deployment.qie.QUSDC, data: encodeFunctionData({ abi: [{ type: "function", name: "approve", stateMutability: "nonpayable", inputs: [{ type: "address" }, { type: "uint256" }], outputs: [{ type: "bool" }] }], functionName: "approve", args: [MUSTER, total] }), value: "0" },
        { step: "pay", to: MUSTER, data: encodeFunctionData({ abi: musterAbi, functionName: "pay", args: [names, amounts, ref] }), value: "0" },
      ],
      chainId: 1990,
      warning: "Unsigned. A human must review the preview and sign with their own wallet. Set the gas limit explicitly: QIE Wallet drops the sender when it estimates.",
    };
  }
  throw new Error(`unknown tool ${name}`);
}

const reply = (id: unknown, result: unknown) => ({ jsonrpc: "2.0", id, result });
const fail = (id: unknown, code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });

async function handle(m: any) {
  const { id, method, params } = m ?? {};
  if (method === "initialize") return reply(id, { protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "muster", version: "0.1.0" }, instructions: "Read-only. Checks .qie payees against what a payer confirmed. Never signs." });
  if (method === "notifications/initialized" || (typeof method === "string" && method.startsWith("notifications/"))) return null;
  if (method === "ping") return reply(id, {});
  if (method === "tools/list") return reply(id, { tools: TOOLS });
  if (method === "tools/call") {
    try {
      const out = await callTool(params?.name, params?.arguments ?? {});
      return reply(id, { content: [{ type: "text", text: JSON.stringify(out, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2) }], structuredContent: Array.isArray(out) ? { items: out } : out });
    } catch (e) { return reply(id, { isError: true, content: [{ type: "text", text: (e as Error).message }] }); }
  }
  return fail(id, -32601, `method not found: ${method}`);
}

export default async function handler(req: any, res: any) {
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-headers", "content-type, mcp-session-id, accept");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method === "GET") return res.status(405).setHeader("allow", "POST").send("Muster MCP. POST JSON-RPC to this URL (Streamable HTTP).");
  if (req.method !== "POST") return res.status(405).end();
  const body = typeof req.body === "string" ? JSON.parse(req.body || "null") : req.body;
  const out = Array.isArray(body) ? (await Promise.all(body.map(handle))).filter(Boolean) : await handle(body);
  if (out === null || (Array.isArray(out) && out.length === 0)) return res.status(202).end();
  res.setHeader("content-type", "application/json");
  res.status(200).send(JSON.stringify(out));
}
