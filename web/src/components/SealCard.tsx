import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Card } from "./Card";
import { Addr } from "./ui";
import { previewName, MUSTER, type NameView } from "../lib/reads";
import { normalizeName } from "../lib/name";
import { publicClient } from "../lib/chain";
import { musterAbi } from "../abi/muster";

const REGISTRY = ["", "Paid names (registry A)", "Free names (registry B)"];
const RECORD = ["", "metadata key evm", "metadata key qie", "currency record qie"];

interface Result { v: NameView; reverse: string; reverseMatches: boolean }

/** Live from mainnet: what QIE ID says about a name, and what Muster would seal. */
export function NameChecker({ initial = "" }: { initial?: string }) {
  const [q, setQ] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<Result | null>(null);

  async function go(e?: FormEvent) {
    e?.preventDefault();
    setErr(null); setRes(null);
    const n = normalizeName(q.includes(".") ? q : `${q}.qie`);
    if (!n) { setErr("That is not a valid name. Use letters, digits and hyphens, ending in .qie."); return; }
    setBusy(true);
    try {
      const v = await previewName(n);
      let reverse = ""; let match = false;
      if (v.found) {
        reverse = (await publicClient.readContract({ address: MUSTER, abi: musterAbi, functionName: "reverseClaim", args: [v.owner as `0x${string}`] })) as string;
        match = reverse === n;
      }
      setRes({ v, reverse, reverseMatches: match });
    } catch {
      setErr("QIE Mainnet did not answer. Muster tried all four public RPCs. Try again in a moment.");
    } finally { setBusy(false); }
  }

  return (
    <div>
      <form onSubmit={go} className="flex flex-col sm:flex-row gap-3" role="search">
        <label className="sr-only" htmlFor="nm">A .qie name</label>
        <input id="nm" className="field mono" placeholder="yourname.qie" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} />
        <button className="btn btn-primary shrink-0" disabled={busy || !q.trim()}>{busy ? "Reading QIE ID" : "Check this name"}</button>
      </form>
      {err && <p role="alert" className="text-seal mt-3 text-sm">{err}</p>}
      {res && <SealCard r={res} />}
    </div>
  );
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (<div className="grid sm:grid-cols-[190px_1fr] gap-1 sm:gap-4 py-3 border-b border-ink/10 last:border-0"><dt className="caps">{k}</dt><dd className="min-w-0">{children}</dd></div>);
}

interface Compare { musterPayTo: string; qieMcpAddress: string | null; qieMcpRecord: string | null; agree: boolean | null }
/** Asks QIE's own Wallet MCP, through our server, and compares. Hidden when the API is not reachable (local dev). */
function McpRow({ name }: { name: string }) {
  const [c, setC] = useState<Compare | null>(null);
  useEffect(() => { let live = true; setC(null); fetch(`/api/compare?name=${encodeURIComponent(name)}`).then((r) => (r.ok ? r.json() : null)).then((j) => { if (live) setC(j); }).catch(() => {}); return () => { live = false; }; }, [name]);
  if (!c || !c.qieMcpAddress) return null;
  return (
    <Row k="QIE Wallet MCP">
      <Addr a={c.qieMcpAddress} /> <span className="text-slate text-sm">asked live, record {c.qieMcpRecord}</span>
      {c.agree === true && <span className="chip chip-ok ml-2">agrees with Muster</span>}
      {c.agree === false && <p className="text-sm text-seal mt-1">QIE's own Wallet MCP and Muster resolve this name to different addresses. A payer who sealed one of them is protected from the other: the seal pins the answer.</p>}
    </Row>
  );
}

/** The capped demo float: pays 0.01 QUSDC to the address this name shows. Hidden when the API is not reachable. */
function PaydayRow({ name }: { name: string }) {
  const [left, setLeft] = useState<number | null>(null);
  const [state, setState] = useState<{ busy: boolean; msg?: string; ok?: boolean; tx?: string }>({ busy: false });
  useEffect(() => { fetch("/api/claim").then((r) => (r.ok ? r.json() : null)).then((j) => j && setLeft(j.claimsLeft)).catch(() => {}); }, []);
  if (left === null) return null;
  async function go() {
    setState({ busy: true });
    try {
      const r = await fetch("/api/claim", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) });
      const j = await r.json();
      if (r.ok) { setLeft(j.claimsLeft); setState({ busy: false, ok: true, tx: j.explorer, msg: "Paid. 0.01 QUSDC went to the address this name shows." }); }
      else setState({ busy: false, ok: false, msg: j.error ?? "That did not work." });
    } catch { setState({ busy: false, ok: false, msg: "The demo float could not be reached." }); }
  }
  return (
    <Row k="Demo payday">
      <p className="text-sm text-slate">A capped demo float pays 0.01 QUSDC, once per name, to the address this name shows. {left} of 25 left.</p>
      <button className="btn btn-secondary mt-2" disabled={state.busy || left === 0 || state.ok === true} onClick={go}>{state.busy ? "Sending" : "Pay 0.01 QUSDC to this name"}</button>
      {state.msg && <p role="status" className={`text-sm mt-2 ${state.ok ? "text-verdigris" : "text-seal"}`}>{state.msg} {state.tx && <a className="underline text-iris" href={state.tx} target="_blank" rel="noreferrer">View the transaction</a>}</p>}
    </Row>
  );
}

export function SealCard({ r }: { r: Result }) {
  const v = r.v;
  const sealable = v.found && v.payTo !== "0x0000000000000000000000000000000000000000";
  return (
    <Card className="mt-6" aria-live="polite">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h3 className="text-2xl mono !font-medium">{v.normalized}</h3>
        {sealable ? <span className="chip chip-ok">Muster can seal this</span> : <span className="chip chip-held">Muster cannot seal this</span>}
      </div>
      {!v.found && <p className="mt-3">No QIE ID registry holds this name on QIE Mainnet. It may not be registered. Ask the payee for an on-chain name.</p>}
      {v.found && !sealable && <p className="mt-3">{v.malformed ? "The record exists but is not a well formed address, so it is never paid." : "The name exists but QIE ID gives no payout address for it right now. It may be empty or expired."} A pay to it would be held.</p>}
      <dl className="mt-3">
        {v.found && <Row k="Registry">{REGISTRY[v.registry]}</Row>}
        {v.found && <Row k="Owner"><Addr a={v.owner} /></Row>}
        {sealable && <Row k="Payout address"><Addr a={v.payTo} /> <span className="text-slate text-sm">from the {RECORD[v.source & 0x0f]}</span></Row>}
        {v.found && <Row k="Currency record">{v.currencyQie !== "0x0000000000000000000000000000000000000000" ? <Addr a={v.currencyQie} /> : <span className="text-slate">empty</span>}{v.split && <p className="text-sm text-seal mt-1">QIE's own tools disagree on this name: the Snap would pay one address and the Wallet MCP another. Muster pins the first.</p>}</Row>}
        {v.found && <Row k="Reverse name">{r.reverse ? <>{r.reverse} {r.reverseMatches ? <span className="chip chip-ok">matches</span> : <span className="chip chip-info">a claim, not proof</span>}</> : <span className="text-slate">none set</span>}</Row>}
        {sealable && <McpRow name={v.normalized} />}
        {sealable && <PaydayRow name={v.normalized} />}
        {sealable && <Row k="What Muster would seal">The owner, the payout address and the source record above. On every payday the contract reads them again and compares.</Row>}
      </dl>
      {sealable && <div className="mt-4"><Link to="/app" className="btn btn-secondary">Add to a payroll</Link></div>}
    </Card>
  );
}
