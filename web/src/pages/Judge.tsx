import { Link } from "react-router-dom";
import { Page } from "../components/ui";
import { Card } from "../components/Card";
import { DEPLOYMENT } from "../config/deployments";
import { addrUrl } from "../lib/chain";

export default function Judge() {
  const steps: [string, React.ReactNode][] = [
    ["Check your own name", <>Open <Link className="underline text-iris" to="/check">Check a name</Link>, type your own .qie name and read its seal card, live from mainnet.</>],
    ["Open the recorded run", <>On <Link className="underline text-iris" to="/proof">Proof</Link>, find the run where some lines were paid and some were held.</>],
    ["Open the held line", <>Open the held line's transaction on the explorer, then the countersign that released it.</>],
    ["See the naive contract", <>On the same page, read what a naive pay-to-name contract did on the same scenarios.</>],
    ["Read the source", <>Open the <a className="underline text-iris" href={addrUrl(DEPLOYMENT.muster)} target="_blank" rel="noreferrer">verified contract</a> on the explorer.</>],
  ];
  return (
    <Page title="For judges" kicker="Sixty seconds, no wallet">
      <ol className="grid gap-3">{steps.map(([t, b], i) => (<li key={i}><Card className="!p-5 flex gap-4"><span className="display text-3xl text-lilac-300">{i + 1}</span><div><h2 className="text-lg display">{t}</h2><p className="text-slate">{b}</p></div></Card></li>))}</ol>
      <h2 className="text-3xl mt-10">Three minutes, with a wallet</h2>
      <p className="text-slate mt-2 max-w-2xl">Connect QIE Wallet on the <Link className="underline text-iris" to="/app">payer page</Link>, load the sample payees, seal them, run a payroll, then repoint one name in QIE Wallet and run again. The changed line is held. Open <Link className="underline text-iris" to="/me">For payees</Link> with the old wallet and tap Move my pay.</p>
      <h2 className="text-3xl mt-10">Ten minutes, clean clone</h2>
      <pre tabIndex={0} className="mono text-[13px] bg-white/70 border border-lilac-200 rounded-xl p-4 mt-3 overflow-x-auto">{`git clone https://github.com/0xkinno/muster && cd muster
make install
make proof-local`}</pre>
      <p className="text-slate mt-2">That reproduces scenarios S1 to S15 on a local fork of QIE Mainnet with no keys and no money.</p>
    </Page>
  );
}
