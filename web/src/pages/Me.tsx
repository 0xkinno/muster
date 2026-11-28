import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Page, Addr } from "../components/ui";
import { Card } from "../components/Card";
import { useWallet } from "../hooks/useWallet";
import { useTx } from "../hooks/useTx";
import { musterAbi } from "../abi/muster";
import { MUSTER, loadHolds, loadPaid, type HoldRow, type PaidRow } from "../lib/reads";
import { fmtUnits } from "../lib/name";
import { REASONS } from "../lib/errors";
import { payslipPdf, download } from "../lib/files";
import { txUrl } from "../lib/chain";

export default function Me() {
  const w = useWallet(); const tx = useTx();
  const [paid, setPaid] = useState<PaidRow[]>([]); const [holds, setHolds] = useState<HoldRow[]>([]); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (!w.account) return; setBusy(true);
    try { setPaid(await loadPaid({ to: w.account })); setHolds((await loadHolds({ sealedPayTo: w.account })).filter((h) => h.status === 0)); } finally { setBusy(false); }
  }, [w.account]);
  useEffect(() => { load(); const t = setInterval(load, 20_000); return () => clearInterval(t); }, [load]);

  async function move(h: HoldRow) {
    await tx.run("Move my pay to my new wallet", [{ label: `Countersign from this wallet to release ${fmtUnits(h.amount, 2)} QUSDC`, address: MUSTER, abi: musterAbi, functionName: "countersign", args: [BigInt(h.id), h.name] }], () => "Released to the address your name shows now. Your signature is the proof it is you.");
    load();
  }
  function slip(p: PaidRow) { download(`${p.name}-payslip.pdf`, payslipPdf({ name: p.name, to: p.to, amount: p.amount, payer: p.payer, date: "", runRef: p.runRef, tx: p.tx }), "application/pdf"); }

  return (
    <Page title="For payees" kicker="Your pay, by name">
      {!w.account ? (<Card><h2 className="text-2xl">Connect the wallet your name used</h2><p className="text-slate mt-2">You will see pay sent to you and any pay waiting for you. To move pay to a new wallet, connect the old one.</p></Card>) : (
        <div className="grid gap-6">
          <Card>
            <h2 className="text-2xl">Pay waiting for you</h2>
            {holds.length === 0 ? <p className="text-slate mt-2">Nothing is waiting. {busy && "Reading the chain."}</p> : (
              <ul className="mt-3 grid gap-3">{holds.map((h) => (<li key={h.id} className="p-4 rounded-xl bg-white/70 border border-seal/30"><div className="flex justify-between gap-2"><span className="mono">{h.name}</span><span className="num">{fmtUnits(h.amount, 2)} QUSDC</span></div><p className="text-sm mt-1">{REASONS[h.reason]?.sentence}</p><p className="text-sm text-slate mt-1">The name now points to <Addr a={h.observedPayTo} />. If you moved it yourself, countersign from this wallet to release the pay there.</p><button className="btn btn-primary mt-3" onClick={() => move(h)}>Move my pay to my new wallet</button></li>))}</ul>
            )}
          </Card>
          <Card>
            <h2 className="text-2xl">Incoming pay</h2>
            {paid.length === 0 ? <p className="text-slate mt-2">No pay to this address yet.</p> : (
              <div className="overflow-x-auto mt-3"><table className="t"><thead><tr><th>Name</th><th>Amount</th><th>Receipt</th></tr></thead><tbody>{paid.map((p) => (<tr key={p.tx + p.name + p.amount}><td className="mono"><Link className="underline" to={`/p/${p.name}`}>{p.name}</Link></td><td className="num">{fmtUnits(p.amount, 2)}</td><td className="whitespace-nowrap"><a className="underline text-iris mr-3" href={txUrl(p.tx)} target="_blank" rel="noreferrer">tx</a><button className="underline text-iris" onClick={() => slip(p)}>payslip</button></td></tr>))}</tbody></table></div>
            )}
          </Card>
          <Card><h2 className="text-2xl">How to change wallets safely</h2><ol className="list-decimal pl-6 mt-2 grid gap-1 text-slate"><li>In QIE Wallet, link your new address to your .qie name.</li><li>The next pay to your name is held. Nothing reaches the new address on its own.</li><li>Connect your old wallet here and tap <strong>Move my pay to my new wallet</strong>.</li></ol></Card>
        </div>
      )}
    </Page>
  );
}
