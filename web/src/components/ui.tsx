import { animate, motion, useInView, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { addrUrl } from "../lib/chain";
import { DEPLOYMENT } from "../config/deployments";

export function Reveal({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div className={className} initial={reduce ? false : { opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.5, delay, ease: "easeOut" }}>
      {children}
    </motion.div>
  );
}

/** Counts up when it scrolls into view. Integers only. */
export function CountUp({ to, className = "" }: { to: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const [v, setV] = useState(reduce ? to : 0);
  useEffect(() => {
    if (!inView || reduce) { setV(to); return; }
    const c = animate(0, to, { duration: 1.1, ease: "easeOut", onUpdate: (x) => setV(Math.round(x)) });
    return () => c.stop();
  }, [inView, to, reduce]);
  return <span ref={ref} className={`num ${className}`}>{v.toLocaleString("en-US")}</span>;
}

export function Page({ title, kicker, children, wide = false }: { title: string; kicker?: string; children: ReactNode; wide?: boolean }) {
  return (
    <main id="main" className={`mx-auto px-4 pt-10 pb-24 ${wide ? "max-w-6xl" : "max-w-4xl"}`}>
      {kicker && <p className="caps">{kicker}</p>}
      <h1 className="text-[34px] md:text-[44px] leading-tight mt-1">{title}</h1>
      <div className="hair mt-5 mb-8" />
      {children}
    </main>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-brass/40 mt-10 bg-paper-deep/60">
      <div className="mx-auto max-w-5xl px-4 py-10 grid gap-8 md:grid-cols-3 text-sm">
        <div>
          <p className="caps">Contracts, QIE Mainnet</p>
          <p className="mt-2 break-all mono text-[12px]"><a className="underline" href={addrUrl(DEPLOYMENT.muster)} target="_blank" rel="noreferrer">MusterPayroll {DEPLOYMENT.muster}</a></p>
          <p className="mt-1 break-all mono text-[12px]"><a className="underline" href={addrUrl(DEPLOYMENT.naive)} target="_blank" rel="noreferrer">NaivePayroll (counterfactual) {DEPLOYMENT.naive}</a></p>
        </div>
        <div>
          <p className="caps">Read</p>
          <ul className="mt-2 grid gap-1"><li><Link className="underline" to="/judge">For judges</Link></li><li><Link className="underline" to="/proof">Proof on mainnet</Link></li><li><Link className="underline" to="/findings">Findings for the QIE team</Link></li><li><a className="underline" href="https://github.com/0xkinno/muster" target="_blank" rel="noreferrer">Source on GitHub</a></li></ul>
        </div>
        <div>
          <p className="caps">Disclosures</p>
          <p className="mt-2 text-slate">QUSDC's issuer can burn tokens from any address, including Muster's escrow. QIE's admin key can rewrite any name record. Muster catches the second and discloses the first. Built with AI assistance. The owner reviewed the code and can explain it.</p>
        </div>
      </div>
    </footer>
  );
}

export function Addr({ a, full = false }: { a: string; full?: boolean }) {
  if (full) return <span className="mono text-[13px] break-all">{a}</span>;
  return <a className="mono text-[13px] underline decoration-lilac-300" href={addrUrl(a)} target="_blank" rel="noreferrer" title={a}>{a.slice(0, 6)}…{a.slice(-4)}</a>;
}

/** An address with the first 6 and last 6 characters marked, for sealed against observed. */
export function AddrDiff({ a, tone }: { a: string; tone: "seal" | "ok" }) {
  const body = a.slice(2);
  return (
    <button className="mono text-[13px] text-left break-all" title="Tap to see the full address">
      0x<span className={tone === "seal" ? "hl" : "bg-verdigris/15 rounded px-0.5"}>{body.slice(0, 6)}</span>{body.slice(6, -6)}<span className={tone === "seal" ? "hl" : "bg-verdigris/15 rounded px-0.5"}>{body.slice(-6)}</span>
    </button>
  );
}
