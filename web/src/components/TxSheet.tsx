import { AnimatePresence, motion } from "framer-motion";
import { useTx } from "../hooks/useTx";
import { txUrl } from "../lib/chain";

const LABEL = { waiting: "Waiting", wallet: "Confirm in your wallet", pending: "Confirming on chain", done: "Done", failed: "Refused" } as const;

/** One sheet for every write: a row per wallet confirmation, the explorer link the moment a hash exists, a plain result line. */
export function TxSheet() {
  const { sheet, close } = useTx();
  return (
    <AnimatePresence>
      {sheet.open && (
        <>
          <motion.div className="fixed inset-0 z-50 bg-ink/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={sheet.summary || sheet.error ? close : undefined} />
          <motion.div role="dialog" aria-live="polite" aria-label={sheet.title} className="fixed z-50 bottom-0 inset-x-0 md:inset-auto md:left-1/2 md:top-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-[460px] rounded-t-2xl md:rounded-2xl bg-paper border border-lilac-300 shadow-card p-6" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}>
            <p className="caps">Signing</p>
            <h2 className="text-2xl mt-1">{sheet.title}</h2>
            <ol className="mt-4 grid gap-2">
              {sheet.rows.map((r, i) => (
                <li key={i} className="flex items-start gap-3 p-3 rounded-xl bg-white/70 border border-lilac-200">
                  <span className={`mt-1 w-2.5 h-2.5 rounded-full ${r.state === "done" ? "bg-verdigris" : r.state === "failed" ? "bg-seal" : r.state === "waiting" ? "bg-slate/30" : "bg-iris animate-pulse"}`} />
                  <div className="min-w-0">
                    <p className="font-medium text-[15px]">{r.label}</p>
                    <p className="text-sm text-slate">{LABEL[r.state]}{r.hash && <> · <a className="text-iris underline" target="_blank" rel="noreferrer" href={txUrl(r.hash)}>view on explorer</a></>}</p>
                    {r.error && <p className="text-sm text-seal mt-1">{r.error}</p>}
                  </div>
                </li>
              ))}
            </ol>
            {sheet.error && !sheet.rows.length && <p className="text-seal mt-3">{sheet.error}</p>}
            {sheet.summary && <p className="mt-4 font-medium text-verdigris">{sheet.summary}</p>}
            {(sheet.summary || sheet.error) && <button className="btn btn-primary mt-5 w-full" onClick={close}>Close</button>}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
