import { json, previewName } from "../_lib.js";
import { normalizeName } from "../../src/lib/name.js";

/** Seal preview for any name. Also used by the MCP door. */
export default async function handler(req: any, res: any) {
  const raw = String(req.query?.n ?? "");
  const n = normalizeName(raw.includes(".") ? raw : `${raw}.qie`);
  if (!n) return json(res, 400, { error: "not a valid .qie name" });
  try { json(res, 200, await previewName(n), "s-maxage=15, stale-while-revalidate=60"); } catch { json(res, 502, { error: "QIE RPC did not answer" }); }
}
