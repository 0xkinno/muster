import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";

/**
 * Hand-authored SVG. A long payroll sheet in three-quarter perspective, brass hairlines, seven lines,
 * six stamped ANSWERED, one crossed by a red seal "HELD: RECORD CHANGED". The stamp lands once on load.
 * Sits beside the copy, never under the H1 or the buttons.
 */
const rows: [string, string][] = [
  ["tunde.qie", "1,200.00"], ["priya.qie", "950.00"], ["mateo.qie", "1,100.00"], ["amara.qie", "800.00"],
  ["lena.qie", "1,350.00"], ["kofi.qie", "700.00"], ["noor.qie", "1,000.00"],
];
const HELD = 3;

export function HeroArt() {
  const reduce = useReducedMotion();
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (reduce || !window.matchMedia("(hover: hover)").matches) return;
    const el = ref.current; if (!el) return;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const dx = ((e.clientX - (r.left + r.width / 2)) / r.width) * 8;
      const dy = ((e.clientY - (r.top + r.height / 2)) / r.height) * 8;
      el.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, [reduce]);

  return (
    <svg ref={ref} viewBox="0 0 560 540" role="img" aria-label="A payroll sheet. Six lines are stamped answered. One line is crossed by a red stamp reading held, record changed." className="w-full h-auto select-none" style={{ transition: "transform .2s ease-out" }}>
      <defs>
        <filter id="blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="28" /></filter>
        <filter id="soft"><feGaussianBlur stdDeviation="1.2" /></filter>
        <linearGradient id="paperG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFFFFF" /><stop offset="1" stopColor="#F1ECFC" /></linearGradient>
        <linearGradient id="brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#C9A24B" /><stop offset="1" stopColor="#8A6620" /></linearGradient>
        <radialGradient id="coin" cx=".35" cy=".3"><stop offset="0" stopColor="#E8DDFB" /><stop offset="1" stopColor="#8E78E6" /></radialGradient>
      </defs>
      {/* lilac aurora */}
      <g className="aurora" filter="url(#blur)" opacity=".85">
        <circle cx="400" cy="170" r="140" fill="#C9B8F2" /><circle cx="170" cy="400" r="120" fill="#E2D8F8" /><circle cx="440" cy="420" r="90" fill="#C9B8F2" opacity=".7" />
      </g>
      {/* last month's roll, behind */}
      <g transform="translate(70 40) rotate(-7 200 240)" opacity=".7" filter="url(#soft)">
        <rect width="360" height="430" rx="10" fill="#EDE8F8" stroke="#C9B8F2" />
        {Array.from({ length: 8 }).map((_, i) => <line key={i} x1="24" x2="336" y1={96 + i * 40} y2={96 + i * 40} stroke="#A9802F" strokeOpacity=".3" />)}
      </g>
      {/* main sheet, three-quarter perspective, curling at the lower edge */}
      <g transform="translate(110 30) matrix(1 -0.06 0.05 1 0 0)">
        <path d="M0 8 Q0 0 8 0 H372 Q380 0 380 8 V452 Q300 480 190 468 Q90 458 0 480 Z" fill="url(#paperG)" stroke="#C9B8F2" strokeWidth="1.2" />
        <path d="M0 480 Q90 458 190 468 Q300 480 380 452 V470 Q300 500 190 490 Q90 480 0 500 Z" fill="#E2D8F8" opacity=".6" />
        <text x="24" y="38" className="caps" fontFamily="Geist Variable, sans-serif" fontSize="11" letterSpacing="1.8" fill="#4C475C">THE PAY ROLL</text>
        <text x="300" y="38" fontFamily="JetBrains Mono, monospace" fontSize="11" fill="#A9802F">No. 25</text>
        <line x1="24" x2="356" y1="50" y2="50" stroke="#A9802F" strokeWidth="1.4" /><line x1="24" x2="356" y1="54" y2="54" stroke="#A9802F" strokeOpacity=".5" />
        {rows.map(([n, a], i) => {
          const y = 92 + i * 46;
          return (
            <g key={n}>
              <line x1="24" x2="356" y1={y + 18} y2={y + 18} stroke="#A9802F" strokeOpacity=".35" />
              <text x="28" y={y + 6} fontFamily="JetBrains Mono, monospace" fontSize="14" fill="#17141F">{n}</text>
              <text x="352" y={y + 6} textAnchor="end" fontFamily="JetBrains Mono, monospace" fontSize="14" fill="#17141F">{a}</text>
              {i !== HELD && (
                <g transform={`translate(150 ${y - 12}) rotate(-6)`} opacity=".92">
                  <rect width="74" height="24" rx="5" fill="none" stroke="#1E7564" strokeWidth="1.6" />
                  <path d="M8 12l4 4 7-8" fill="none" stroke="#1E7564" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <text x="24" y="16" fontFamily="Geist Variable, sans-serif" fontWeight="700" fontSize="9" letterSpacing="1" fill="#1E7564">ANSWERED</text>
                </g>
              )}
            </g>
          );
        })}
        {/* the red seal, mid impact, with a faint motion ring */}
        <motion.g
          style={{ transformOrigin: "190px 244px", transformBox: "view-box" }}
          initial={reduce ? false : { scale: 1.9, rotate: -24, opacity: 0 }}
          animate={{ scale: 1, rotate: -9, opacity: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 15, delay: 0.5 }}
        >
          <circle cx="190" cy="244" r="74" fill="none" stroke="#B8382A" strokeOpacity=".16" strokeWidth="2" />
          <rect x="52" y="214" width="276" height="60" rx="10" fill="rgba(255,255,255,.35)" stroke="#B8382A" strokeWidth="3.2" />
          <rect x="58" y="220" width="264" height="48" rx="7" fill="none" stroke="#B8382A" strokeWidth="1" />
          <text x="190" y="239" textAnchor="middle" fontFamily="Geist Variable, sans-serif" fontWeight="800" fontSize="15" letterSpacing="2" fill="#B8382A">HELD</text>
          <text x="190" y="258" textAnchor="middle" fontFamily="Geist Variable, sans-serif" fontWeight="700" fontSize="12" letterSpacing="1.6" fill="#B8382A">RECORD CHANGED</text>
        </motion.g>
      </g>
      {/* a brass roll-call bell, small, in front */}
      <g transform="translate(24 420)">
        <path d="M30 6c-16 0-26 12-26 30v10h52V36C56 18 46 6 30 6z" fill="url(#brass)" stroke="#8A6620" />
        <rect x="0" y="46" width="60" height="9" rx="4.5" fill="#8A6620" /><circle cx="30" cy="62" r="6" fill="#A9802F" /><rect x="27" y="0" width="6" height="8" rx="3" fill="#8A6620" />
      </g>
      {/* a generic coin */}
      <g transform="translate(470 440)">
        <circle cx="34" cy="34" r="32" fill="url(#coin)" stroke="#5B3FD6" strokeOpacity=".5" strokeWidth="2" />
        <circle cx="34" cy="34" r="24" fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth="1.4" />
        <text x="34" y="42" textAnchor="middle" fontFamily="Fraunces Variable, serif" fontWeight="700" fontSize="22" fill="#fff">$</text>
      </g>
    </svg>
  );
}
