/** Headline numbers recomputed from chain events. Nothing is typed in. Shared by the page and /api/stats. */
export interface StatsInput { eventName?: string; args?: any; transactionHash?: string }

export interface Stats {
  runs: number; paidLines: number; peoplePaid: number; peoplePaidTeam: number; holds: number; changedHolds: number;
  releases: number; refunds: number; paidToChangedName: number; volumeUnits: string;
}

export function computeStats(logs: StatsInput[], team: string[] = []): Stats {
  const t = new Set(team.map((x) => x.toLowerCase()));
  const people = new Set<string>(); const peopleTeam = new Set<string>();
  let paidLines = 0, holds = 0, changed = 0, releases = 0, refunds = 0, runs = 0; let volume = 0n;
  const paidByTx = new Map<string, any[]>();
  for (const l of logs) {
    if (l.eventName === "RunExecuted") runs++;
    else if (l.eventName === "Paid") {
      paidLines++; volume += l.args.amount;
      const to = String(l.args.to).toLowerCase();
      (t.has(to) ? peopleTeam : people).add(to);
      const k = l.transactionHash!; paidByTx.set(k, [...(paidByTx.get(k) ?? []), l.args]);
    } else if (l.eventName === "Countersigned" || l.eventName === "Reconfirmed") releases++;
    else if (l.eventName === "Cancelled") refunds++;
  }
  // independent check: a hold whose reason is a change must never sit beside a pay of the same name to the observed address
  let paidToChanged = 0;
  for (const l of logs) {
    if (l.eventName !== "Held") continue;
    holds++;
    if (l.args.reason === 1 || l.args.reason === 2) {
      changed++;
      const sameTx = paidByTx.get(l.transactionHash!) ?? [];
      if (sameTx.some((p) => p.nameKey === l.args.nameKey && String(p.to).toLowerCase() === String(l.args.observedPayTo).toLowerCase() && String(l.args.observedPayTo).toLowerCase() !== String(l.args.sealedPayTo).toLowerCase())) paidToChanged++;
    }
  }
  return { runs, paidLines, peoplePaid: people.size, peoplePaidTeam: peopleTeam.size, holds, changedHolds: changed, releases, refunds, paidToChangedName: paidToChanged, volumeUnits: volume.toString() };
}
