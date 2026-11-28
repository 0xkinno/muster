import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { HeroArt } from "../components/HeroArt";
import { Card } from "../components/Card";
import { NameChecker } from "../components/SealCard";
import { CountUp, Reveal } from "../components/ui";
import { useStats } from "../lib/useStats";
import { FACTS } from "../lib/facts";
import surface from "../config/surface.json";
import { txUrl } from "../lib/chain";

const GH = "https://github.com/0xkinno/muster/blob/main/";

const SOURCES = [
  { t: "FBI IC3 2024 report: business email compromise, $2.77 billion reported US losses", u: "https://www.ic3.gov/AnnualReport/Reports/2024_IC3Report.pdf" },
  { t: "FBI payroll diversion alert I-091818-PSA: scrutinise changed direct deposit details", u: "https://www.ic3.gov/PSA/2018/PSA180918" },
  { t: "ECB: Verification of Payee mandatory in the euro area from 9 October 2025", u: "https://www.ecb.europa.eu/paym/retail/instant_payments/html/instant_payments_regulation.en.html" },
  { t: "USENIX Security 2025: 270 million address poisoning attempts, $83.8 million lost", u: "https://www.usenix.org/conference/usenixsecurity25/presentation/tsuchiya" },
];

function LiveStrip() {
  const { stats, error } = useStats();
  const item = (label: string, v: number | undefined) => (
    <div className="min-w-[110px]"><div className="display text-3xl">{v === undefined ? <span className="text-slate/40">...</span> : <CountUp to={v} />}</div><div className="caps mt-1">{label}</div></div>
  );
  return (
    <div className="mt-8 flex flex-wrap gap-x-10 gap-y-4 border-t border-brass/40 pt-5" aria-label="Live from mainnet">
      {item("runs", stats?.runs)}{item("people paid", stats?.peoplePaid)}{item("holds", stats?.holds)}
      <div className="min-w-[110px]"><div className="display text-3xl text-verdigris">{stats ? <><CountUp to={stats.paidToChangedName} /></> : <span className="text-slate/40">...</span>}</div><div className="caps mt-1">paid to a changed name</div></div>
      {error && <p className="text-sm text-slate self-end">Live numbers are unavailable right now. QIE RPC did not answer.</p>}
    </div>
  );
}

export default function Landing() {
  const held = FACTS.mainnet?.scenarios.find((s) => s.id === "S2");
  const released = FACTS.mainnet?.scenarios.find((s) => s.id === "S3");
  return (
    <main id="main">
      {/* 1. hero */}
      <section id="hero" className="relative mx-auto max-w-6xl px-4 pt-14 pb-16 grid md:grid-cols-2 gap-10 items-center">
        <div>
          <p className="caps text-brass">THE PAY ROLL <span className="mx-2 text-brass/60">/</span> No. 25</p>
          <h1 className="text-[44px] sm:text-[56px] md:text-[64px] leading-[1.02] mt-3">Every payday, a roll call.</h1>
          <p className="mt-5 text-lg text-slate max-w-xl">Muster pays your people in QUSDC by their QIE ID. Before any pay leaves, the contract reads each name on QIE. If a name no longer points where it did when you confirmed it, that pay waits for the person, not the stranger.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link to="/app" className="btn btn-primary">Run payroll</Link>
            <Link to="/check" className="btn btn-secondary">Check a name</Link>
          </div>
          <LiveStrip />
        </div>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8 }} className="order-last md:order-none"><HeroArt /></motion.div>
      </section>

      {/* 2. the story */}
      <section id="story" className="bg-paper-deep/60 border-y border-brass/30">
        <div className="mx-auto max-w-5xl px-4 py-16">
          <Reveal><p className="caps">16:40 on the 25th</p><h2 className="text-4xl mt-2 max-w-2xl">Nine people to pay. One message that does not look wrong.</h2></Reveal>
          <div className="grid md:grid-cols-3 gap-5 mt-8">
            {[
              ["The message", "Thandi runs finance at a twelve person design studio in Cape Town. She pays nine freelancers in five countries on the 25th. At 16:40 a message arrives: new wallet, pay me here."],
              ["Today's habit", "She copies an address from a spreadsheet and hopes. A tired person under time pressure is the only check between a changed detail and the money."],
              ["With Muster", "She pays by name. The contract reads the name on QIE ID and compares it with what she confirmed. A changed name is held. The real Tunde can release it with one tap from his old wallet."],
            ].map(([t, b], i) => (<Reveal key={t} delay={i * 0.08}><Card className="h-full"><h3 className="text-xl">{t}</h3><p className="mt-2 text-slate">{b}</p></Card></Reveal>))}
          </div>
          <p className="text-sm text-slate mt-4">Thandi and Tunde are fictional. The facts behind them are not:</p>
          <ul className="mt-2 flex flex-wrap gap-2">{SOURCES.map((s) => (<li key={s.u}><a className="chip chip-info hover:shadow-glow" href={s.u} target="_blank" rel="noreferrer">{s.t}</a></li>))}</ul>
        </div>
      </section>

      {/* 3. how a run musters */}
      <section id="how" className="mx-auto max-w-5xl px-4 py-16">
        <Reveal><p className="caps">How a run musters</p><h2 className="text-4xl mt-2">Seal once. Pay by name. Held if changed.</h2></Reveal>
        <ol className="grid md:grid-cols-3 gap-5 mt-8">
          {[
            ["1", "Seal once", "Confirm each payee. The contract reads QIE ID itself and stores the owner and payout address. No page can fake it."],
            ["2", "Pay by name", "One signed run pays every line. Inside the transaction the contract reads each name again and compares."],
            ["3", "Held if changed", "A name that moved is held with a plain reason. The payee countersigns, or you reconfirm after a cooling period, or you cancel and get a refund."],
          ].map(([n, t, b], i) => (<li key={n}><Reveal delay={i * 0.1} className="h-full"><Card className="h-full"><span className="display text-5xl text-lilac-300">{n}</span><h3 className="text-xl mt-2">{t}</h3><p className="mt-2 text-slate">{b}</p></Card></Reveal></li>))}
        </ol>
      </section>

      {/* 4. the hold, for real */}
      <section id="hold" className="bg-paper-deep/60 border-y border-brass/30">
        <div className="mx-auto max-w-5xl px-4 py-16">
          <Reveal><p className="caps">The hold, for real</p><h2 className="text-4xl mt-2">A held line on QIE Mainnet, and the tap that released it.</h2></Reveal>
          {held && released ? (
            <div className="grid md:grid-cols-2 gap-5 mt-8">
              <Card><span className="chip chip-held">held</span><p className="mt-3">{held.observed.summary}</p>{held.txs.map((t) => (<p key={t.hash} className="text-sm mt-2"><a className="txl underline text-iris" href={t.url ?? txUrl(t.hash)} target="_blank" rel="noreferrer">{t.label}</a></p>))}<p className="caps mt-3">recorded live run</p></Card>
              <Card><span className="chip chip-ok">released</span><p className="mt-3">{released.observed.summary}</p>{released.txs.map((t) => (<p key={t.hash} className="text-sm mt-2"><a className="txl underline text-iris" href={t.url ?? txUrl(t.hash)} target="_blank" rel="noreferrer">{t.label}</a></p>))}<p className="caps mt-3">recorded live run</p></Card>
            </div>
          ) : (<Card className="mt-8"><p className="text-slate">The recorded mainnet run appears here once the campaign has been executed. Until then, see <Link className="underline" to="/proof">the proof page</Link>.</p></Card>)}
        </div>
      </section>

      {/* 5. check any name */}
      <section id="check" className="mx-auto max-w-4xl px-4 py-16">
        <Reveal><p className="caps">Check any name</p><h2 className="text-4xl mt-2">Type yours. See what Muster would seal.</h2><p className="text-slate mt-2">Live from QIE Mainnet. No wallet needed.</p></Reveal>
        <div className="mt-6"><NameChecker /></div>
      </section>

      {/* 6. proof */}
      <section id="proof" className="bg-paper-deep/60 border-y border-brass/30">
        <div className="mx-auto max-w-5xl px-4 py-16">
          <Reveal><p className="caps">Proof on mainnet</p><h2 className="text-4xl mt-2">Every scenario, against a naive contract.</h2></Reveal>
          {FACTS.mainnet ? (
            <div className="mt-6 overflow-x-auto"><table className="t"><thead><tr><th>Scenario</th><th>Muster</th><th>Naive contract</th><th>Txs</th></tr></thead><tbody>
              {FACTS.mainnet.scenarios.filter((s) => s.id.startsWith("S")).map((s) => (<tr key={s.id}><td><span className="mono text-xs text-slate">{s.id}</span><br />{s.title}</td><td>{s.expectMuster}</td><td>{s.expectNaive}</td><td className="whitespace-nowrap">{s.txs.slice(0, 3).map((t, i) => (<a key={t.hash} className="txl underline text-iris" href={t.url ?? txUrl(t.hash)} target="_blank" rel="noreferrer">tx {i + 1}</a>))}</td></tr>))}
            </tbody></table></div>
          ) : (<Card className="mt-6"><p className="text-slate">The scenario table is generated from recorded mainnet transactions. It appears here after the campaign. See <Link className="underline" to="/proof">/proof</Link>.</p></Card>)}
          <Link to="/proof" className="btn btn-secondary mt-6">Open the proof page</Link>
        </div>
      </section>

      {/* 7. payees */}
      <section id="payees" className="mx-auto max-w-4xl px-4 py-16">
        <Reveal><p className="caps">For payees</p><h2 className="text-4xl mt-2">Changed wallets? Move your pay in one tap from your old one.</h2><p className="text-slate mt-3 max-w-2xl">Repoint your name in QIE Wallet. The next pay to it is held, and you countersign from the wallet you used before. Your signature is the proof that it is really you.</p><Link to="/me" className="btn btn-primary mt-5">Open the payee view</Link></Reveal>
      </section>

      {/* 8. built on QIE */}
      <section id="qie" className="bg-paper-deep/60 border-t border-brass/30">
        <div className="mx-auto max-w-5xl px-4 py-16">
          <Reveal><p className="caps">Built on QIE</p><h2 className="text-4xl mt-2">Seven QIE components, each doing a job.</h2></Reveal>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-8">
            {surface.map((s) => (<Reveal key={s.id}><Card className="h-full !p-5"><h3 className="text-lg">{s.title}</h3><p className="text-sm text-slate mt-2">{s.job}</p><a className="mono text-[12px] underline text-iris mt-3 inline-block break-all" href={`${GH}${s.file}#L${s.line}`} target="_blank" rel="noreferrer">{s.file.split("/").pop()}:{s.line}</a></Card></Reveal>))}
          </div>
          <p className="text-sm text-slate mt-5">Not used, so not claimed: QIE Pass. It has no public contract a third party can read.</p>
        </div>
      </section>
    </main>
  );
}
