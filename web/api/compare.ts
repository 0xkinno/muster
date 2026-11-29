import { json, previewName } from "./_lib.js";
import { normalizeName } from "../src/lib/name.js";

const MCP = "https://mcp.qie.digital/mcp";
const H = { "content-type": "application/json", accept: "application/json, text/event-stream" };

/** Asks QIE's own Wallet MCP where a name points, from the server (the MCP does not allow browser calls). */
async function askQieMcp(name: string) {
  const post = (body: unknown, sid?: string | null) => fetch(MCP, { method: "POST", headers: sid ? { ...H, "mcp-session-id": sid } : H, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const init = await post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "muster", version: "0.1.0" } } });
  const sid = init.headers.get("mcp-session-id");
  await init.text();
  if (sid) await post({ jsonrpc: "2.0", method: "notifications/initialized" }, sid).then((r) => r.text());
  const r = await post({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "qie_resolve_name", arguments: { name } } }, sid);
  const text = await r.text();
  const line = text.split("\n").find((l) => l.startsWith("data:")) ?? text;
  const parsed = JSON.parse(line.replace(/^data:\s*/, ""));
  return parsed?.result?.structuredContent ?? null;
}

/** For a name: what QIE's Wallet MCP says, what Muster would seal, and whether they agree. */
export default async function handler(req: any, res: any) {
  const raw = String(req.query?.name ?? "");
  const n = normalizeName(raw.includes(".") ? raw : `${raw}.qie`);
  if (!n) return json(res, 400, { error: "not a valid .qie name" });
  try {
    const [mine, theirs] = await Promise.all([previewName(n), askQieMcp(n).catch(() => null)]);
    const mcpAddress: string | null = theirs?.address ?? null;
    const agree = mcpAddress && mine.payTo !== "0x0000000000000000000000000000000000000000" ? mcpAddress.toLowerCase() === mine.payTo.toLowerCase() : null;
    json(res, 200, {
      name: n,
      musterPayTo: mine.payTo, musterRecord: mine.recordKind,
      qieMcpAddress: mcpAddress, qieMcpRecord: theirs?.record ?? null, qieMcpRegistry: theirs?.registry ?? null, qieMcpReason: theirs?.reason ?? null,
      agree,
    }, "s-maxage=15, stale-while-revalidate=60");
  } catch { json(res, 502, { error: "QIE did not answer" }); }
}
