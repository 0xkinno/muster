import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";

interface Step { id: string; chapter: string; title: string; body: string }
const STEPS: Step[] = [
  { id: "hero", chapter: "The promise", title: "Every payday, a roll call.", body: "Muster pays people in QUSDC by their QIE ID. Before any pay leaves, the contract reads each name on QIE and asks one question: are you still who the payer confirmed?" },
  { id: "story", chapter: "The moment", title: "16:40 on the 25th.", body: "Thandi has nine freelancers to pay. A message arrives: new wallet, pay me here. Today a tired person is the only check between a changed detail and the money." },
  { id: "how", chapter: "The loop", title: "Seal once. Pay by name. Held if changed.", body: "The payer confirms each payee once. The contract reads the name itself, so no page can fake it. On payday it reads again and compares." },
  { id: "hold", chapter: "The hold", title: "A held line, on mainnet.", body: "When a name moves, the pay waits in escrow. The real payee releases it from their old wallet in one tap. Nothing reaches the new address on its own." },
  { id: "check", chapter: "Your name", title: "Check any name, live.", body: "Type your own .qie name. This is exactly what Muster would seal: owner, payout address, which record answered. No wallet needed." },
  { id: "proof", chapter: "The proof", title: "Every scenario, against a naive contract.", body: "Each scenario ran through Muster and through a contract that pays whatever a name points to now. Open any transaction on the explorer, refusals included." },
  { id: "payees", chapter: "For payees", title: "Changed wallets? One tap.", body: "Repoint your name, connect the old wallet, tap Move my pay. Your signature from the sealed wallet is the proof it is really you." },
  { id: "qie", chapter: "On QIE", title: "Seven QIE components, each with a job.", body: "QIE ID decides every payout. QUSDC is the unit. QIEDEX funds a run from QIE, bounded by the QIE Oracle. QIE Wallet signs. Each links to its file and line." },
];

/**
 * A guided tour of the real landing page: spotlight, chapter timeline, Space / arrows / Esc, skippable.
 * `?tour=1` starts it. Add `&render=1` and it advances by itself, so Playwright can record it as the demo video.
 */
export function Tour() {
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const on = params.get("tour") === "1";
  const auto = params.get("render") === "1";
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);

  const stop = useCallback(() => { const p = new URLSearchParams(params); p.delete("tour"); p.delete("render"); setParams(p, { replace: true }); setI(0); }, [params, setParams]);
  const go = useCallback((n: number) => setI(Math.max(0, Math.min(STEPS.length - 1, n))), []);

  useEffect(() => { if (on && window.location.pathname !== "/") nav("/?tour=1" + (auto ? "&render=1" : "")); }, [on, auto, nav]);

  useEffect(() => {
    if (!on) return;
    const el = document.getElementById(STEPS[i].id);
    if (!el) { setRect(null); return; }
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    const measure = () => setRect(el.getBoundingClientRect());
    const t = setTimeout(measure, 450);
    window.addEventListener("scroll", measure, { passive: true }); window.addEventListener("resize", measure);
    return () => { clearTimeout(t); window.removeEventListener("scroll", measure); window.removeEventListener("resize", measure); };
  }, [on, i]);

  useEffect(() => {
    if (!on) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") stop();
      else if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); i === STEPS.length - 1 ? stop() : go(i + 1); }
      else if (e.key === "ArrowLeft") go(i - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [on, i, go, stop]);

  useEffect(() => {
    if (!on || !auto) return;
    const t = setTimeout(() => (i === STEPS.length - 1 ? stop() : go(i + 1)), 6500);
    return () => clearTimeout(t);
  }, [on, auto, i, go, stop]);

  if (!on) return null;
  const s = STEPS[i];
  const pad = 14;
  return (
    <div className="fixed inset-0 z-[60] pointer-events-none" role="dialog" aria-label="Guided tour" aria-live="polite">
      {rect && (
        <motion.div className="absolute rounded-2xl" initial={false} animate={{ top: Math.max(8, rect.top - pad), left: Math.max(8, rect.left - pad), width: Math.min(window.innerWidth - 16, rect.width + pad * 2), height: Math.min(window.innerHeight - 16, rect.height + pad * 2) }} transition={{ type: "spring", stiffness: 160, damping: 24 }} style={{ boxShadow: "0 0 0 9999px rgba(23,20,31,.5), 0 0 0 2px #5B3FD6, 0 0 40px rgba(91,63,214,.5)" }} />
      )}
      <AnimatePresence mode="wait">
        <motion.div key={s.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} className="pointer-events-auto absolute bottom-4 inset-x-3 md:left-1/2 md:-translate-x-1/2 md:w-[560px] rounded-2xl bg-paper border border-lilac-300 shadow-card p-5">
          <p className="caps">Chapter {i + 1} of {STEPS.length}, {s.chapter}</p>
          <h2 className="text-2xl mt-1">{s.title}</h2>
          <p className="text-slate mt-2">{s.body}</p>
          <div className="flex gap-1 mt-4" role="tablist" aria-label="Chapters">
            {STEPS.map((c, n) => (<button key={c.id} role="tab" aria-selected={n === i} aria-label={`Chapter ${n + 1}, ${c.chapter}`} onClick={() => go(n)} className={`h-2.5 flex-1 rounded-full ${n <= i ? "bg-iris" : "bg-lilac-200"}`} />))}
          </div>
          <div className="flex items-center justify-between mt-4 gap-2">
            <button className="btn btn-secondary !min-h-[40px]" onClick={() => go(i - 1)} disabled={i === 0}>Back</button>
            <span className="text-xs text-slate hidden sm:inline">Space or arrows to move, Esc to leave</span>
            <div className="flex gap-2">
              <button className="btn btn-secondary !min-h-[40px]" onClick={stop}>Skip</button>
              <button className="btn btn-primary !min-h-[40px]" onClick={() => (i === STEPS.length - 1 ? stop() : go(i + 1))}>{i === STEPS.length - 1 ? "Finish" : "Next"}</button>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
