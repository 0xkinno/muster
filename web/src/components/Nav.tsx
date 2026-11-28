import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Wordmark } from "./Mark";
import { useWallet, type Announced } from "../hooks/useWallet";
import { shortAddr } from "../lib/name";
import { publicClient } from "../lib/chain";
import { musterAbi } from "../abi/muster";
import { MUSTER } from "../lib/reads";
import { previewName } from "../lib/reads";

const links = [
  { to: "/app", label: "Run payroll" },
  { to: "/check", label: "Check a name" },
  { to: "/proof", label: "Proof" },
  { to: "/me", label: "For payees" },
];

function Power() {
  return (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 3v8" /><path d="M6.3 6.8a8 8 0 1 0 11.4 0" /></svg>);
}

/** The connected account's .qie name, shown only when the forward lookup returns the same address. */
function useAccountName(addr: string | null) {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    setName(null);
    if (!addr) return;
    let live = true;
    (async () => {
      try {
        const claim = (await publicClient.readContract({ address: MUSTER, abi: musterAbi, functionName: "reverseClaim", args: [addr as `0x${string}`] })) as string;
        if (!claim) return;
        const v = await previewName(claim);
        if (live && v.found && v.payTo.toLowerCase() === addr.toLowerCase()) setName(v.normalized);
      } catch {}
    })();
    return () => { live = false; };
  }, [addr]);
  return name;
}

export function WalletTab({ onDone }: { onDone?: () => void }) {
  const w = useWallet();
  const [open, setOpen] = useState(false);
  const name = useAccountName(w.account);
  if (w.account) {
    return (
      <div className="flex items-center gap-1">
        <span className="mono text-[13px] px-3 py-2 rounded-lg bg-lilac-100 border border-lilac-300" title={w.account}>{name ?? shortAddr(w.account)}</span>
        <button aria-label="Disconnect wallet" title="Disconnect" onClick={() => { w.disconnect(); onDone?.(); }} className="w-10 h-10 grid place-items-center rounded-lg border border-lilac-300 bg-white/70 hover:shadow-glow"><Power /></button>
      </div>
    );
  }
  return (
    <div className="relative">
      <button className="btn btn-primary !min-h-[40px] !px-4 !rounded-lg" onClick={() => setOpen((o) => !o)} aria-expanded={open}>Connect wallet</button>
      {open && (
        <div role="dialog" aria-label="Choose a wallet" className="absolute right-0 mt-2 w-72 card !p-3 z-50 shadow-card">
          {w.wallets.length === 0 ? (
            <div className="p-2 text-sm">
              <p className="font-semibold">QIE Wallet not found</p>
              <p className="text-slate mt-1">Install the QIE Wallet extension, then reload this page.</p>
              <a className="btn btn-secondary mt-3 w-full" href="https://www.qiewallet.me" target="_blank" rel="noreferrer">Get QIE Wallet</a>
            </div>
          ) : (
            w.wallets.map((x: Announced) => (
              <button key={x.info.uuid} className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-lilac-100 text-left" onClick={async () => { await w.connect(x); setOpen(false); onDone?.(); }}>
                <img src={x.info.icon} alt="" width={28} height={28} />
                <span className="font-medium">{x.info.name}</span>
                {x.info.rdns === "me.qiewallet" && <span className="chip chip-ok ml-auto">first choice</span>}
              </button>
            ))
          )}
          {w.error && <p className="text-seal text-sm p-2">{w.error}</p>}
        </div>
      )}
    </div>
  );
}

export function Nav() {
  const [menu, setMenu] = useState(false);
  const loc = useLocation();
  useEffect(() => setMenu(false), [loc.pathname]);
  return (
    <header className="sticky top-3 z-40 px-3">
      <nav aria-label="Main" className="mx-auto max-w-5xl flex items-center justify-between gap-2 rounded-xl border border-lilac-300 bg-paper/75 backdrop-blur-md px-3 py-2 shadow-card">
        <Link to="/" aria-label="Muster home" className="shrink-0"><Wordmark /></Link>
        <ul className="hidden md:flex items-center gap-1 relative">
          {links.map((l) => (
            <li key={l.to} className="relative">
              <NavLink to={l.to} className={({ isActive }) => `relative block px-3 py-2 rounded-lg text-[14px] font-medium ${isActive ? "text-iris" : "text-slate hover:text-ink"}`}>
                {({ isActive }) => (<>{isActive && <motion.span layoutId="navglide" className="absolute inset-0 rounded-lg bg-lilac-100 border border-lilac-300" style={{ zIndex: -1 }} transition={{ type: "spring", stiffness: 420, damping: 34 }} />}{l.label}</>)}
              </NavLink>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2">
          <span className="hidden lg:inline-flex"><Link to="/?tour=1" className="btn btn-secondary !min-h-[40px] !px-3 !rounded-lg text-[14px]">Guided tour</Link></span>
          <WalletTab />
          <button className="md:hidden w-10 h-10 grid place-items-center rounded-lg border border-lilac-300 bg-white/70" aria-label="Open menu" aria-expanded={menu} onClick={() => setMenu(true)}>
            <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          </button>
        </div>
      </nav>
      <AnimatePresence>
        {menu && (
          <>
            <motion.div className="fixed inset-0 bg-ink/30 md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMenu(false)} />
            <motion.div role="dialog" aria-label="Menu" className="fixed bottom-0 inset-x-0 md:hidden rounded-t-2xl bg-paper border-t border-lilac-300 p-5 pb-8" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 380, damping: 36 }}>
              <div className="w-10 h-1 rounded bg-lilac-300 mx-auto mb-4" />
              <ul className="grid gap-1">{links.map((l) => (<li key={l.to}><Link className="block px-3 py-3 rounded-lg font-medium hover:bg-lilac-100" to={l.to}>{l.label}</Link></li>))}
                <li><Link className="block px-3 py-3 rounded-lg font-medium hover:bg-lilac-100" to="/judge">For judges</Link></li><li><Link className="block px-3 py-3 rounded-lg font-medium hover:bg-lilac-100" to="/?tour=1">Guided tour</Link></li></ul>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </header>
  );
}

export function NetworkBanner() {
  const w = useWallet();
  if (!w.account || !w.wrongNetwork) return null;
  return (
    <div role="alert" className="mx-auto max-w-5xl mt-3 px-3">
      <div className="card !p-3 flex items-center justify-between gap-3 border-seal/40">
        <p className="text-sm">Your wallet is on the wrong network. Muster runs on QIE Mainnet.</p>
        <button className="btn btn-primary !min-h-[36px]" onClick={() => w.switchToQie()}>Switch to QIE Mainnet</button>
      </div>
    </div>
  );
}
