import { allEvents, json, TEAM } from "./_lib.js";
import { computeStats } from "../src/lib/stats.js";

/** Recomputes the headline numbers from chain logs on request. Durable by nature: totals since the deploy block. */
export default async function handler(_req: any, res: any) {
  try {
    const logs = await allEvents();
    json(res, 200, computeStats(logs, TEAM), "s-maxage=60, stale-while-revalidate=300");
  } catch (e) {
    json(res, 502, { error: "QIE RPC did not answer" });
  }
}
