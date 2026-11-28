import { Suspense, lazy } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Nav, NetworkBanner } from "./components/Nav";
import { Footer } from "./components/ui";
import { TxSheet } from "./components/TxSheet";
import { Tour } from "./components/Tour";
import Landing from "./pages/Landing";
import Check from "./pages/Check";

const AppPage = lazy(() => import("./pages/App"));
const Me = lazy(() => import("./pages/Me"));
const Proof = lazy(() => import("./pages/Proof"));
const Judge = lazy(() => import("./pages/Judge"));
const Findings = lazy(() => import("./pages/Findings"));
const Payee = lazy(() => import("./pages/Payee"));

export default function Root() {
  const loc = useLocation();
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <Nav />
      <NetworkBanner />
      <AnimatePresence mode="wait">
        <motion.div key={loc.pathname} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
          <Suspense fallback={<main id="main" className="mx-auto max-w-4xl px-4 py-20"><p className="text-slate">Loading.</p></main>}>
            <Routes location={loc}>
              <Route path="/" element={<Landing />} />
              <Route path="/check" element={<Check />} />
              <Route path="/check/:name" element={<Check />} />
              <Route path="/app" element={<AppPage />} />
              <Route path="/me" element={<Me />} />
              <Route path="/p/:name" element={<Payee />} />
              <Route path="/proof" element={<Proof />} />
              <Route path="/judge" element={<Judge />} />
              <Route path="/findings" element={<Findings />} />
              <Route path="*" element={<main id="main" className="mx-auto max-w-4xl px-4 py-20"><h1 className="text-4xl">Not found</h1></main>} />
            </Routes>
          </Suspense>
        </motion.div>
      </AnimatePresence>
      <Footer />
      <TxSheet />
      <Tour />
    </>
  );
}
