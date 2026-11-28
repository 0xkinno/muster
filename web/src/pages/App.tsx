import { useCallback, useEffect, useMemo, useState } from "react";
import { stringToHex, formatEther } from "viem";
import { Page, Addr, AddrDiff } from "../components/ui";
import { Card } from "../components/Card";
import { useWallet } from "../hooks/useWallet";
import { useTx, musterEvents } from "../hooks/useTx";
import { musterAbi } from "../abi/muster";
import { erc20Abi } from "../lib/erc20";
import { DEPLOYMENT } from "../config/deployments";
import { publicClient, txUrl } from "../lib/chain";
import { MUSTER, previewRun, previewName, qusdcAllowance, qusdcBalance, loadHolds, loadEvents, type HoldRow } from "../lib/reads";
import { fmtUnits } from "../lib/name";
import { REASONS } from "../lib/errors";
import { parseCsv, receiptCsv, pain001, payslipPdf, zip, download, type Line, type ReceiptLine } from "../lib/files";

const STORE = "muster.lines.v1";
const SAMPLE = "name,amount,currency,note\nerrmf334.qie,0.01,USD,demo\nnqdrv76583.qie,0.01,USD,demo\nzcxhj66987.qie,0.01,USD,demo\n";
const routerAbi = [{ type: "function", name: "getAmountsIn", stateMutability: "view", inputs: [{ type: "uint256" }, { type: "address[]" }], outputs: [{ type: "uint256[]" }] }] as const;
const oracleAbi = [{ type: "function", name: "latestRoundData", stateMutability: "view", inputs: [], outputs: [{ type: "uint80" }, { type: "int256" }, { type: "uint256" }, { type: "uint256" }, { type: "uint80" }] }] as const;

type Chip = { text: string; cls: string };
const chipFor = (verdict: number, found: boolean): Chip => {
  if (!found) return { text: "Not on-chain", cls: "chip-info" };
  if (verdict === 0) return { text: "Sealed", cls: "chip-ok" };
  if (verdict === 1 || verdict === 2) return { text: "Changed since seal", cls: "chip-held" };
  if (verdict === 3) return { text: "Unresolved", cls: "chip-held" };
  return { text: "Not sealed yet", cls: "chip-info" };
};

export default function App() {
  const w = useWallet(); const tx = useTx();
  const [csv, setCsv] = useState(() => { try { return localStorage.getItem(STORE) ?? ""; } catch { return ""; } });
  const [status, setStatus] = useState<Record<string, { verdict: number; payTo: string; found: boolean }>>({});
  const [funding, setFunding] = useState<"qusdc" | "qie">("qusdc");
  const [quote, setQuote] = useState<{ qieIn: bigint; bound: bigint; ageH: number; ok: boolean; why: string } | null>(null);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [holds, setHolds] = useState<HoldRow[]>([]);
  const [receipt, setReceipt] = useState<{ ref: string; date: string; tx: string; lines: ReceiptLine[] } | null>(null);
  const [typed, setTyped] = useState<Record<number, string>>({});
  const [now, setNow] = useState(Math.floor(Date.now() / 1000));
  const [cooling, setCoolingS] = useState<number | null>(null);

  const parsed = useMemo(() => parseCsv(csv), [csv]);
  const lines = parsed.lines;
  const total = lines.reduce((a, l) => a + l.amount, 0n);
  useEffect(() => { try { localStorage.setItem(STORE, csv); } catch {} }, [csv]);
  useEffect(() => { const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000); return () => clearInterval(t); }, []);

  const refresh = useCallback(async () => {
    if (!w.account) return;
    try {
      setBalance(await qusdcBalance(w.account));
      setCoolingS(Number(await publicClient.readContract({ address: MUSTER, abi: musterAbi, functionName: "cooling", args: [w.account] })));
      const names = lines.map((l) => l.name);
      if (names.length) {
        const pr = await previewRun(w.account, names.slice(0, 50));
        const out: typeof status = {};
        for (const p of pr) {
          let found = p.verdict !== 255;
          if (p.verdict === 3 || p.verdict === 4) found = (await previewName(p.name)).found;
          out[p.name] = { verdict: p.verdict, payTo: p.payTo, found };
        }
        setStatus(out);
      }
      setHolds(await loadHolds({ payer: w.account }));
    } catch (e) { console.error("refresh failed", e); }
  }, [w.account, csv]);
  useEffect(() => { refresh(); const t = setInterval(refresh, 20_000); return () => clearInterval(t); }, [refresh]);

  // oracle bound for a QIE funded run, shown before signing
  useEffect(() => {
    if (funding !== "qie" || total === 0n) { setQuote(null); return; }
    (async () => {
      try {
        const path = [DEPLOYMENT.qie.WQIE, DEPLOYMENT.qie.QUSDC] as const;
        const qieIn = ((await publicClient.readContract({ address: DEPLOYMENT.qie.ROUTER, abi: routerAbi, functionName: "getAmountsIn", args: [total, path as any] })) as bigint[])[0];
        const [, answer, , updatedAt] = (await publicClient.readContract({ address: DEPLOYMENT.qie.ORACLE, abi: oracleAbi, functionName: "latestRoundData" })) as any;
        const head = await publicClient.getBlock();
        const age = Number(head.timestamp) - Number(updatedAt);
        const fair = (total * 10n ** 20n + answer - 1n) / answer;
        const bound = (fair * 10_300n + 9_999n) / 10_000n;
        const ok = answer > 0n && age <= 12 * 3600 && qieIn <= bound;
        setQuote({ qieIn, bound, ageH: age / 3600, ok, why: answer <= 0n ? "The price feed has no usable price." : age > 12 * 3600 ? `The price feed is ${(age / 3600).toFixed(1)} hours old.` : qieIn > bound ? "The swap costs more than the oracle allows." : "" });
      } catch { setQuote(null); }
    })();
  }, [funding, total]);

  const unsealed = lines.filter((l) => { const s = status[l.name]; return s && s.verdict === 4 && s.found; });
  const refusing = lines.some((l) => !status[l.name]);

  async function seal() {
    await tx.run("Seal payees", [{ label: `Seal ${unsealed.length} name${unsealed.length === 1 ? "" : "s"}`, address: MUSTER, abi: musterAbi, functionName: "sealBatch", args: [unsealed.map((l) => l.name)] }], () => "Sealed. Muster read each name from QIE ID and stored what it found.");
    refresh();
  }

  async function setCooling(secs: number) {
    await tx.run("Set the cooling period", [{ label: `Hold changed pay for ${secs >= 86400 ? secs / 86400 + " day" + (secs > 86400 ? "s" : "") : secs / 60 + " minutes"} before you can reconfirm`, address: MUSTER, abi: musterAbi, functionName: "setCooling", args: [BigInt(secs)] }], () => "Saved. It applies to holds opened from now on.");
    refresh();
  }

  async function reseal(name: string) {
    await tx.run("Confirm a new address", [{ label: `Confirm ${name} as it is now`, address: MUSTER, abi: musterAbi, functionName: "seal", args: [name] }], () => "Confirmed. Muster read the name from QIE ID again and stored what it found.");
    refresh();
  }

  async function run() {
    if (!w.account) return;
    const names = lines.map((l) => l.name); const amounts = lines.map((l) => l.amount);
    const date = new Date().toISOString().slice(0, 10);
    const ref = stringToHex(`run-${date}`, { size: 32 });
    const steps: any[] = [];
    if (funding === "qusdc") {
      if ((await qusdcAllowance(w.account)) < total) steps.push({ label: `Approve ${fmtUnits(total, 2)} QUSDC for Muster`, address: DEPLOYMENT.qie.QUSDC, abi: erc20Abi, functionName: "approve", args: [MUSTER, total] });
      steps.push({ label: `Pay ${lines.length} line${lines.length === 1 ? "" : "s"}`, address: MUSTER, abi: musterAbi, functionName: "pay", args: [names, amounts, ref] });
    } else if (quote) {
      const dl = BigInt(Math.floor(Date.now() / 1000) + 1800);
      steps.push({ label: `Fund ${fmtUnits(total, 2)} QUSDC from QIE and pay ${lines.length} line${lines.length === 1 ? "" : "s"}`, address: MUSTER, abi: musterAbi, functionName: "payWithQie", args: [names, amounts, ref, (quote.qieIn * 102n) / 100n, dl], value: (quote.qieIn * 102n) / 100n });
    }
    const r = await tx.run("Run payroll", steps, (rs) => {
      const ev = musterEvents(rs); const paid = ev.filter((e) => e.eventName === "Paid").length; const held = ev.filter((e) => e.eventName === "Held").length;
      return `${paid} paid, ${held} held, 0 sent to a changed name.`;
    });
    if (r) {
      const last = r[r.length - 1]; const ev = musterEvents([last]);
      const rl: ReceiptLine[] = [];
      for (const e of ev as any[]) {
        if (e.eventName === "Paid") rl.push({ name: e.args.name, to: e.args.to, amount: e.args.amount, status: "paid", tx: last.transactionHash });
        if (e.eventName === "Held") rl.push({ name: e.args.name, to: e.args.observedPayTo || e.args.sealedPayTo, amount: e.args.amount, status: "held", reason: REASONS[e.args.reason]?.sentence, tx: last.transactionHash });
      }
      setReceipt({ ref: `run-${date}`, date, tx: last.transactionHash, lines: rl });
      refresh();
    }
  }

  function dl(kind: "csv" | "xml" | "zip") {
    if (!receipt || !w.account) return;
    if (kind === "csv") download(`${receipt.ref}.csv`, receiptCsv(receipt.ref, receipt.date, receipt.lines), "text/csv");
    if (kind === "xml") download(`${receipt.ref}.pain.001.xml`, pain001({ msgId: receipt.ref, createdAt: new Date().toISOString().slice(0, 19), payerName: "Muster payer", payerAddress: w.account, executionDate: receipt.date, lines: receipt.lines }), "application/xml");
    if (kind === "zip") download(`${receipt.ref}-payslips.zip`, zip(receipt.lines.filter((l) => l.status === "paid").map((l) => ({ name: `${l.name}.pdf`, data: payslipPdf({ name: l.name, to: l.to, amount: l.amount, payer: w.account!, date: receipt.date, runRef: receipt.ref, tx: receipt.tx }) }))), "application/zip");
  }

  async function reconfirm(h: HoldRow) {
    const live = await previewName(h.name);
    await tx.run("Reconfirm a held pay", [{ label: `Pay ${fmtUnits(h.amount, 2)} QUSDC to ${live.payTo.slice(0, 8)}…`, address: MUSTER, abi: musterAbi, functionName: "reconfirm", args: [BigInt(h.id), h.name, live.payTo] }], () => "Paid to the address you confirmed, and the seal now follows it.");
    refresh();
  }
  async function cancel(h: HoldRow) {
    await tx.run("Cancel a held pay", [{ label: `Refund ${fmtUnits(h.amount, 2)} QUSDC to your wallet`, address: MUSTER, abi: musterAbi, functionName: "cancel", args: [BigInt(h.id)] }], () => "Refunded in full.");
    refresh();
  }

  if (!w.account) return (
    <Page title="Run payroll" kicker="Payer">
      <Card><h2 className="text-2xl">Connect a wallet to start</h2><p className="text-slate mt-2">Your wallet signs everything. Muster holds no keys and no server decides anything. You can still <a className="underline" href="/check">check any name</a> without a wallet.</p></Card>
    </Page>
  );

  const open = holds.filter((h) => h.status === 0);
  return (
    <Page title="Run payroll" kicker="Payer" wide>
      <div className="grid lg:grid-cols-[1.3fr_1fr] gap-6">
        <div className="grid gap-6">
          <Card>
            <h2 className="text-2xl">Payees</h2>
            <p className="text-slate text-sm mt-1">One line per person: <span className="mono">name,amount,currency,note</span>. Amounts in USD, paid in QUSDC.</p>
            <textarea className="field mono mt-3 text-[13px]" aria-label="Payees as CSV" value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={SAMPLE} />
            <div className="flex flex-wrap gap-2 mt-3">
              <button className="btn btn-secondary" onClick={() => setCsv(SAMPLE)}>Load sample payees</button>
              <label className="btn btn-secondary cursor-pointer">Import a CSV file<input className="sr-only" type="file" accept=".csv,text/csv" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCsv(await f.text()); }} /></label>
            </div>
            {parsed.errors.map((er) => <p key={er} role="alert" className="text-seal text-sm mt-2">{er}</p>)}
            {lines.length === 0 && <p className="text-slate mt-4">The payee book is empty. Load the sample payees to see how a run reads.</p>}
            {lines.length > 0 && (
              <div className="mt-4 overflow-x-auto"><table className="t"><thead><tr><th>Name</th><th>Amount</th><th>Status</th><th>Pays to</th></tr></thead><tbody>
                {lines.map((l: Line) => { const s = status[l.name]; const c = s ? chipFor(s.verdict, s.found) : { text: "Reading", cls: "chip-info" }; return (
                  <tr key={l.name + l.amount}><td className="mono">{l.name}</td><td className="num">{fmtUnits(l.amount, 2)}</td><td><span className={`chip ${c.cls}`}>{c.text}</span>{s && (s.verdict === 1 || s.verdict === 2) && <button className="underline text-iris text-sm block mt-1" onClick={() => reseal(l.name)}>Confirm new address</button>}</td><td>{s?.payTo && s.payTo !== "0x0000000000000000000000000000000000000000" ? <Addr a={s.payTo} /> : <span className="text-slate">none</span>}</td></tr>); })}
              </tbody></table></div>
            )}
            {unsealed.length > 0 && <button className="btn btn-primary mt-4" onClick={seal}>Seal {unsealed.length} payee{unsealed.length === 1 ? "" : "s"} in one transaction</button>}
          </Card>

          <Card>
            <h2 className="text-2xl">New run</h2>
            <fieldset className="mt-3"><legend className="caps">Fund the run from</legend>
              <div className="flex gap-3 mt-2 flex-wrap">
                {(["qusdc", "qie"] as const).map((f) => (<label key={f} className={`btn ${funding === f ? "btn-primary" : "btn-secondary"} cursor-pointer`}><input type="radio" className="sr-only" name="funding" checked={funding === f} onChange={() => setFunding(f)} />{f === "qusdc" ? "QUSDC in your wallet" : "QIE through QIEDEX"}</label>))}
              </div>
            </fieldset>
            {funding === "qie" && quote && (
              <div className="mt-3 text-sm p-3 rounded-xl bg-lilac-100 border border-lilac-200">
                <p>Swap quote <span className="num">{Number(formatEther(quote.qieIn)).toFixed(4)} QIE</span>. Oracle bound <span className="num">{Number(formatEther(quote.bound)).toFixed(4)} QIE</span>. Price age {quote.ageH.toFixed(1)} hours.</p>
                {!quote.ok && <p className="text-seal mt-1">The oracle rule would refuse this swap. {quote.why} Fund the run in QUSDC instead.</p>}
              </div>
            )}
            <dl className="mt-4 grid grid-cols-2 gap-y-2 text-sm"><dt className="text-slate">Lines</dt><dd className="num text-right">{lines.length}</dd><dt className="text-slate">Fee</dt><dd className="num text-right">0.00</dd><dt className="font-semibold">Total</dt><dd className="num text-right font-semibold">{fmtUnits(total, 2)} QUSDC</dd>{balance !== null && <><dt className="text-slate">Your QUSDC</dt><dd className="num text-right">{fmtUnits(balance, 2)}</dd></>}</dl>
            <p className="text-xs text-slate mt-3">QUSDC's issuer can burn tokens from any address, including Muster's escrow. That power is disclosed, not hidden.</p>
            <button className="btn btn-primary mt-4 w-full" disabled={lines.length === 0 || refusing || (funding === "qie" && !quote?.ok) || (funding === "qusdc" && balance !== null && balance < total)} onClick={run}>Sign and run payroll</button>
            {funding === "qusdc" && balance !== null && balance < total && <p className="text-seal text-sm mt-2">Your wallet holds less QUSDC than this run needs. Swap some QIE for QUSDC, or fund the run from QIE.</p>}
          </Card>

          {receipt && (
            <Card>
              <h2 className="text-2xl">Run receipt</h2>
              <p className="text-sm text-slate mt-1"><a className="underline" href={txUrl(receipt.tx)} target="_blank" rel="noreferrer">View the transaction</a></p>
              <ul className="mt-3 grid gap-2">{receipt.lines.map((l, i) => (<li key={i} className="p-3 rounded-xl bg-white/70 border border-lilac-200"><div className="flex justify-between gap-2"><span className="mono">{l.name}</span><span className={`chip ${l.status === "paid" ? "chip-ok" : "chip-held"}`}>{l.status}</span></div><p className="text-sm text-slate mt-1">{fmtUnits(l.amount, 2)} QUSDC {l.status === "paid" ? <>to <Addr a={l.to} /></> : <>. {l.reason}</>}</p></li>))}</ul>
              <div className="flex flex-wrap gap-2 mt-4"><button className="btn btn-secondary" onClick={() => dl("zip")}>Payslips (zip of PDFs)</button><button className="btn btn-secondary" onClick={() => dl("csv")}>CSV</button><button className="btn btn-secondary" onClick={() => dl("xml")}>pain.001 for your accountant's import</button></div>
            </Card>
          )}
        </div>

        <div className="grid gap-6 content-start">
          <Card>
            <h2 className="text-2xl">Holds</h2>
            {open.length === 0 ? <p className="text-slate mt-2">Nothing is held. Every confirmed name still points where it did.</p> : (
              <ul className="mt-3 grid gap-3">{open.map((h) => { const left = h.readyAt - now; const ready = left <= 0; return (
                <li key={h.id} className="p-4 rounded-xl bg-white/70 border border-seal/30 shake">
                  <div className="flex justify-between gap-2"><span className="mono">{h.name}</span><span className="num">{fmtUnits(h.amount, 2)} QUSDC</span></div>
                  <p className="text-sm mt-1">{REASONS[h.reason]?.sentence}</p>
                  <div className="grid gap-2 mt-3 text-sm"><div><span className="caps">You confirmed</span><br />{h.sealedPayTo !== "0x0000000000000000000000000000000000000000" ? <AddrDiff a={h.sealedPayTo} tone="ok" /> : <span className="text-slate">nothing</span>}</div><div><span className="caps">The name now shows</span><br />{h.observedPayTo !== "0x0000000000000000000000000000000000000000" ? <AddrDiff a={h.observedPayTo} tone="seal" /> : <span className="text-slate">no address</span>}</div></div>
                  <p className="text-sm text-slate mt-3">{ready ? "Cooling is over. You can reconfirm." : `Cooling: ${Math.floor(left / 3600)}h ${Math.floor((left % 3600) / 60)}m ${left % 60}s left before you can reconfirm.`}</p>
                  <div className="mt-2"><label className="text-sm" htmlFor={`t${h.id}`}>To reconfirm, type the last 4 characters of the new address</label><input id={`t${h.id}`} className="field mono mt-1" value={typed[h.id] ?? ""} onChange={(e) => setTyped({ ...typed, [h.id]: e.target.value })} maxLength={4} /></div>
                  <div className="flex gap-2 mt-3 flex-wrap"><button className="btn btn-primary" disabled={!ready || (typed[h.id] ?? "").toLowerCase() !== h.observedPayTo.slice(-4).toLowerCase()} onClick={() => reconfirm(h)}>Reconfirm</button><button className="btn btn-danger" onClick={() => cancel(h)}>Cancel and refund</button></div>
                </li>); })}</ul>
            )}
          </Card>
          <Card>
            <h2 className="text-2xl">Cooling period</h2>
            <p className="text-slate text-sm mt-1">How long a held pay waits before you may reconfirm it yourself. The payee can release it at any time from their old wallet.</p>
            <label className="text-sm block mt-3" htmlFor="cool">Reconfirm allowed after</label>
            <select id="cool" className="field mt-1" value={cooling ?? 86400} onChange={(e) => setCooling(Number(e.target.value))}>
              <option value={600}>10 minutes (demo cooling)</option><option value={3600}>1 hour</option><option value={86400}>24 hours (default)</option><option value={604800}>7 days</option>
            </select>
            {cooling === 600 && <p className="text-xs text-slate mt-2">A 10 minute cooling is a labelled demo setting.</p>}
          </Card>
          <Standing csvText={csv} />
        </div>
      </div>
    </Page>
  );
}

function Standing({ csvText }: { csvText: string }) {
  const w = useWallet(); const tx = useTx();
  const [rows, setRows] = useState<{ id: string; every: number; left: number; nextAt: number; active: boolean; lines: number }[]>([]);
  const [chainNow, setChainNow] = useState(Math.floor(Date.now() / 1000));
  const [every, setEvery] = useState(600); const [runs, setRuns] = useState(2);
  const load = useCallback(async () => {
    if (!w.account) return;
    const logs = (await loadEvents()) as any[];
    const mine = logs.filter((l) => l.eventName === "StandingSet" && l.args.payer.toLowerCase() === w.account!.toLowerCase());
    const out = [];
    for (const l of mine) {
      const s = (await publicClient.readContract({ address: MUSTER, abi: musterAbi, functionName: "standingOf", args: [l.args.id] })) as any;
      out.push({ id: l.args.id as string, every: Number(s[2]), left: Number(s[3]), nextAt: Number(s[1]), active: s[5] as boolean, lines: s[6].length });
    }
    setRows(out.reverse());
    setChainNow(Number((await publicClient.getBlock({ blockTag: "latest" })).timestamp));
  }, [w.account]);
  useEffect(() => { load(); }, [load]);
  async function create() {
    const { lines } = parseCsv(csvText); if (!lines.length) return;
    const id = stringToHex(`s-${Date.now()}`, { size: 32 });
    const need = lines.reduce((a, l) => a + l.amount, 0n) * BigInt(runs);
    const steps: any[] = [];
    if (w.account && (await qusdcAllowance(w.account)) < need) steps.push({ label: `Approve ${fmtUnits(need, 2)} QUSDC for ${runs} run${runs === 1 ? "" : "s"}`, address: DEPLOYMENT.qie.QUSDC, abi: erc20Abi, functionName: "approve", args: [MUSTER, need] });
    await tx.run("Schedule a standing payroll", [...steps, { label: `Sign a schedule of ${lines.length} line${lines.length === 1 ? "" : "s"}, ${runs} run${runs === 1 ? "" : "s"}`, address: MUSTER, abi: musterAbi, functionName: "setStanding", args: [id, lines.map((l) => l.name), lines.map((l) => l.amount), BigInt(Math.floor(Date.now() / 1000) + 300), BigInt(every), runs] }], () => "Scheduled. Anyone can trigger a run when it is due, and nobody can change who is paid.");
    load();
  }
  return (
    <Card>
      <h2 className="text-2xl">Standing payroll</h2>
      <p className="text-slate text-sm mt-1">Sign once. On schedule, a keeper triggers the run and the contract musters each name and pays or holds on its own. Keep your QUSDC approval in place.</p>
      <div className="grid grid-cols-2 gap-3 mt-3">
        <label className="text-sm">Repeat<select className="field mt-1" value={every} onChange={(e) => setEvery(Number(e.target.value))}><option value={600}>Every 10 minutes (demo)</option><option value={86400}>Daily</option><option value={2592000}>Every 30 days</option></select></label>
        <label className="text-sm">Runs<input className="field mt-1 num" type="number" min={1} max={24} value={runs} onChange={(e) => setRuns(Math.max(1, Math.min(24, Number(e.target.value) || 1)))} /></label>
      </div>
      <button className="btn btn-secondary mt-3" onClick={create} disabled={!w.account}>Schedule the payees above</button>
      {every === 600 && <p className="text-xs text-slate mt-2">A 10 minute interval is a labelled demo interval.</p>}
      <ul className="mt-4 grid gap-2">{rows.map((r) => (<li key={r.id} className="p-3 rounded-xl bg-white/70 border border-lilac-200 text-sm"><div className="flex justify-between"><span>{r.lines} line{r.lines === 1 ? "" : "s"}, every {r.every >= 86400 ? `${r.every / 86400} d` : `${r.every / 60} min`}</span><span className={`chip ${r.active ? "chip-ok" : "chip-info"}`}>{r.active ? "active" : "ended"}</span></div>{r.active && <p className="text-slate mt-1">Next run {new Date(r.nextAt * 1000).toLocaleString()}, {r.left} left.</p>}{r.active && r.nextAt <= chainNow && <button className="btn btn-primary !min-h-[36px] mt-2 mr-2" onClick={async () => { await tx.run("Trigger a due run", [{ label: "Run this schedule now. Anyone can trigger a due run; nobody can change who is paid.", address: MUSTER, abi: musterAbi, functionName: "runStanding", args: [r.id] }], (rs) => { const ev = musterEvents(rs); return `${ev.filter((e) => e.eventName === "Paid").length} paid, ${ev.filter((e) => e.eventName === "Held").length} held.`; }); load(); }}>Run due slot now</button>}{r.active && <button className="btn btn-danger !min-h-[36px] mt-2" onClick={async () => { await tx.run("Stop a schedule", [{ label: "Stop this schedule", address: MUSTER, abi: musterAbi, functionName: "stopStanding", args: [r.id] }], () => "Stopped."); load(); }}>Stop</button>}</li>))}</ul>
    </Card>
  );
}
