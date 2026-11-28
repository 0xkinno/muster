import { Link } from "react-router-dom";
import { Page } from "../components/ui";
import { Card } from "../components/Card";
import { FACTS } from "../lib/facts";
import { useStats } from "../lib/useStats";
import { DEPLOYMENT } from "../config/deployments";
import { addrUrl, txUrl } from "../lib/chain";

const REFUSALS = ["S8", "S13", "S14", "S15"];

export default function Proof() {
  const { stats } = useStats();
  const m = FACTS.mainnet;
  return (
    <Page title="Proof on mainnet" kicker="Every payout, decided by a live QIE ID read" wide>
      <p className="text-slate max-w-3xl">Each scenario below was run twice on QIE Mainnet with the owner's own wallets: once through Muster and once through a deliberately naive contract that pays whatever a name points to now. Every row links to the transactions. The naive contract is deployed and verified at <a className="underline text-iris mono text-[13px]" href={addrUrl(DEPLOYMENT.naive)} target="_blank" rel="noreferrer">{DEPLOYMENT.naive}</a>.</p>
      <div className="grid sm:grid-cols-4 gap-4 mt-6">
        {[["runs", stats?.runs], ["holds", stats?.holds], ["released or refunded", stats ? stats.releases + stats.refunds : undefined], ["paid to a changed name", stats?.paidToChangedName]].map(([l, v]) => (<Card key={String(l)} className="!p-4"><div className="display text-3xl num">{v === undefined ? "..." : String(v)}</div><div className="caps mt-1">{String(l)}</div></Card>))}
      </div>
      {!m ? (
        <Card className="mt-8"><p>The scenario table is generated from recorded transactions by <span className="mono">scripts/facts.mjs</span>. It appears here once the mainnet campaign has run. The same scenarios already pass on a fork: <span className="mono">make proof-local</span>.</p></Card>
      ) : (
        <>
          <h2 className="text-3xl mt-10">Scenarios</h2>
          <div className="overflow-x-auto mt-4"><table className="t"><thead><tr><th>Scenario</th><th>Muster</th><th>Naive contract</th><th>Result</th><th>Transactions</th></tr></thead><tbody>
            {m.scenarios.filter((s) => /^S\d+/.test(s.id)).map((s) => (<tr key={s.id}><td><span className="mono text-xs text-slate">{s.id}</span><br />{s.title}</td><td>{s.expectMuster}</td><td>{s.expectNaive}</td><td className="max-w-[320px]">{s.pass === null ? <span className="chip chip-info">fork only</span> : <span className={`chip ${s.pass ? "chip-ok" : "chip-held"}`}>{s.pass ? "matched" : "did not match"}</span>}<p className="text-sm mt-1">{s.observed?.summary}</p></td><td className="whitespace-nowrap">{s.txs.map((t, i) => (<a key={t.hash} className="txl underline text-iris block" href={t.url ?? txUrl(t.hash)} target="_blank" rel="noreferrer">{t.label}{t.status === "failed" ? " (refused)" : ""}</a>))}</td></tr>))}
          </tbody></table></div>
          <h2 className="text-3xl mt-10">Refusals on the explorer</h2>
          <p className="text-slate mt-1">Each of these transactions was sent on purpose and refused by the contract. Open one and read the revert reason.</p>
          <ul className="mt-3 grid sm:grid-cols-2 gap-3">{m.scenarios.filter((s) => REFUSALS.includes(s.id)).flatMap((s) => s.txs.filter((t) => t.status === "failed").map((t) => (<li key={t.hash}><Card className="!p-4"><span className="chip chip-held">refused</span><p className="mt-2 font-medium">{s.title}</p><a className="txl underline text-iris text-sm" href={t.url ?? txUrl(t.hash)} target="_blank" rel="noreferrer">{t.label}</a></Card></li>)))}</ul>
        </>
      )}
      <p className="mt-8 text-sm text-slate">Both error directions are reported: wrong pays prevented, and legitimate changes delayed. See <Link className="underline" to="/findings">the findings</Link> and the README for the cost of a false hold.</p>
    </Page>
  );
}
