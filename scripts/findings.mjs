// Real-data scan of public QIE ID names, answering the questions pre-registered in docs/FINDINGS.md.
// Reads mainnet only. Writes docs/runs/findings-<date>.json.   node scripts/findings.mjs
import fs from "node:fs";
import path from "node:path";
import { createPublicClient, http, fallback, parseAbi, keccak256, toBytes } from "viem";
import { ROOT, QIE } from "./lib/chain.mjs";

const client = createPublicClient({ transport: fallback([1, 2, 3, 4].map((i) => http(`https://rpc${i}mainnet.qie.digital/`, { timeout: 30000 })), { rank: false }) });
const abi = parseAbi(["function resolveMetadata(string,string) view returns (string)", "function resolveCurrency(string,string) view returns (address)", "function resolve(address) view returns (string)"]);
const raw = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/runs/names-raw.json"), "utf8"));
const names = [...raw.A.map((x) => ({ ...x, reg: "paid" })), ...raw.B.slice(0, 1200).map((x) => ({ ...x, reg: "free" }))];
const Z = "0x0000000000000000000000000000000000000000";
const isAddr = (x) => typeof x === "string" && /^0x[0-9a-fA-F]{40}$/.test(x) && x.toLowerCase() !== Z;
const safe = async (p) => { try { return await p; } catch { return null; } };

const rows = [];
for (let i = 0; i < names.length; i += 40) {
  const batch = names.slice(i, i + 40);
  const out = await Promise.all(batch.map(async (n) => {
    const store = n.reg === "paid" ? QIE.STORE_PAID : QIE.STORE_FREE;
    const [evm, qieMeta, cur, rev] = await Promise.all([
      safe(client.readContract({ address: store, abi, functionName: "resolveMetadata", args: [n.name, "evm"] })),
      safe(client.readContract({ address: store, abi, functionName: "resolveMetadata", args: [n.name, "qie"] })),
      safe(client.readContract({ address: store, abi, functionName: "resolveCurrency", args: [n.name, "qie"] })),
      safe(client.readContract({ address: QIE.REVERSE, abi, functionName: "resolve", args: [n.owner] })),
    ]);
    return { name: n.name, reg: n.reg, owner: n.owner, evm, qieMeta, cur, rev };
  }));
  rows.push(...out);
  if (i % 400 === 0) console.log("scanned", rows.length, "of", names.length);
}

const sum = (f) => rows.filter(f).length;
const hasEvm = (r) => isAddr(r.evm);
const answered = (r) => r.evm !== null || r.cur !== null; // the store answered (an expired or foreign name reverts)
const res = {
  generatedAt: new Date().toISOString(),
  scanned: rows.length, scannedPaid: sum((r) => r.reg === "paid"), scannedFree: sum((r) => r.reg === "free"),
  note: "paid names: all minted names found in the registry logs. free names: the first 1,200 of the registry's mint log (a sample, not the whole set).",
  q1: { withEvmRecord: sum(hasEvm), onlyCurrencyRecord: sum((r) => !hasEvm(r) && !isAddr(r.qieMeta) && isAddr(r.cur)), noRecordAtAll: sum((r) => !hasEvm(r) && !isAddr(r.qieMeta) && !isAddr(r.cur)), storeDidNotAnswer: sum((r) => !answered(r)) },
  q2: { payoutDiffersFromOwner: sum((r) => (hasEvm(r) && r.evm.toLowerCase() !== r.owner.toLowerCase()) || (!hasEvm(r) && isAddr(r.cur) && r.cur.toLowerCase() !== r.owner.toLowerCase())), payoutEqualsOwner: sum((r) => (hasEvm(r) && r.evm.toLowerCase() === r.owner.toLowerCase()) || (!hasEvm(r) && isAddr(r.cur) && r.cur.toLowerCase() === r.owner.toLowerCase())) },
  q3: { ownersWithReverseName: sum((r) => !!r.rev), reverseNameDoesNotMatchThisName: sum((r) => !!r.rev && r.rev !== r.name), reverseMatchesThisName: sum((r) => !!r.rev && r.rev === r.name) },
};

// q4: record change events in the paid store. The domain is an indexed string, so match keccak256(name).
const hashToName = new Map(names.filter((n) => n.reg === "paid").map((n) => [keccak256(toBytes(n.name)), n.name]));
const topic = keccak256(toBytes("MetadataAdded(string,string[],string[])"));
const events = []; let params = "";
for (let p = 0; p < 200; p++) {
  const r = await fetch(`https://mainnet.qie.digital/api/v2/addresses/${QIE.STORE_PAID}/logs${params}`); if (!r.ok) break;
  const j = await r.json();
  for (const it of j.items) if (it.topics?.[0] === topic) events.push({ hash: it.topics[1], block: it.block_number, value: (it.decoded?.parameters?.find((x) => x.name === "value")?.value ?? [])[0] });
  if (!j.next_page_params) break; params = "?" + new URLSearchParams(j.next_page_params).toString();
}
const byName = new Map(); for (const e of events) byName.set(e.hash, [...(byName.get(e.hash) || []), e]);
const changed = [...byName.entries()].filter(([, l]) => new Set(l.map((x) => String(x.value).toLowerCase())).size > 1);
const gaps = []; for (const [, l] of changed) { const s = [...l].sort((a, b) => a.block - b.block); for (let i = 1; i < s.length; i++) gaps.push((s[i].block - s[i - 1].block) * 3.6 / 86400); }
gaps.sort((a, b) => a - b);
res.q4 = { recordEventsSeen: events.length, namesWithAnEvent: byName.size, namesMatchedToAKnownName: [...byName.keys()].filter((h) => hashToName.has(h)).length, namesWhosePayoutRecordChangedAtLeastOnce: changed.length, medianDaysBetweenChanges: gaps.length ? Number(gaps[Math.floor(gaps.length / 2)].toFixed(2)) : null, freeNamesNote: "the free store emits no record events, so free-name history cannot be recovered from the chain" };
fs.writeFileSync(path.join(ROOT, `docs/runs/findings-${new Date().toISOString().slice(0, 10)}.json`), JSON.stringify(res, null, 1));
console.log(JSON.stringify(res, null, 1));
