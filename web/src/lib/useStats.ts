import { useEffect, useState } from "react";
import { loadEvents } from "./reads";
import { computeStats, type Stats } from "./stats";
import { TEAM_WALLETS } from "../config/deployments";

/** Live headline numbers. Asks /api/stats first, falls back to reading the chain from this browser. */
export function useStats() {
  const [s, setS] = useState<Stats | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const r = await fetch("/api/stats");
        if (r.ok) { const j = await r.json(); if (live && typeof j.runs === "number") { setS(j); return; } }
      } catch {}
      try { const logs = await loadEvents(); if (live) setS(computeStats(logs as any, TEAM_WALLETS)); } catch { if (live) setErr(true); }
    })();
    return () => { live = false; };
  }, []);
  return { stats: s, error: err };
}
