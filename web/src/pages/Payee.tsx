import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { keccak256, toBytes } from "viem";
import { Page } from "../components/ui";
import { Card } from "../components/Card";
import { loadPaid } from "../lib/reads";
import { publicClient, txUrl } from "../lib/chain";
import { normalizeName, fmtUnits } from "../lib/name";

/** /p/<name>.qie : a payee's public pay history, from events. Amounts and dates only. */
export default function Payee() {
  const { name = "" } = useParams(); const n = normalizeName(name);
  const [rows, setRows] = useState<{ amount: bigint; date: string; tx: string }[] | null>(null);
  useEffect(() => {
    if (!n) return;
    (async () => {
      const paid = await loadPaid({ nameKey: keccak256(toBytes(n)) });
      const out = [];
      for (const p of paid) { const b = await publicClient.getBlock({ blockNumber: p.block }); out.push({ amount: p.amount, date: new Date(Number(b.timestamp) * 1000).toISOString().slice(0, 10), tx: p.tx }); }
      setRows(out);
    })().catch(() => setRows([]));
  }, [n]);
  if (!n) return <Page title="Not a name"><p>That is not a valid .qie name.</p></Page>;
  return (
    <Page title={n} kicker="Public pay history">
      <p className="text-slate mb-5">Amounts and dates of pay sent to this name through Muster. Nothing else is shown.</p>
      {rows === null ? <p>Reading the chain.</p> : rows.length === 0 ? <Card><p>No pay to this name yet.</p></Card> : (
        <Card><table className="t"><thead><tr><th>Date</th><th>Amount</th><th>Transaction</th></tr></thead><tbody>{rows.map((r) => (<tr key={r.tx + r.amount}><td className="num">{r.date}</td><td className="num">{fmtUnits(r.amount, 2)} QUSDC</td><td><a className="underline text-iris" href={txUrl(r.tx)} target="_blank" rel="noreferrer">view</a></td></tr>))}</tbody></table></Card>
      )}
    </Page>
  );
}
