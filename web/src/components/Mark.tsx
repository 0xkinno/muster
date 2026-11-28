/** The mark: a rolled sheet seen end on, with an ink stamp ring cut into it. One SVG, two weights. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <g fill="none" strokeLinecap="round">
        <path d="M18 22c0-4 3-7 7-7h22v28c0 4-3 7-7 7H25c-4 0-7-3-7-7z" stroke="#5B3FD6" strokeWidth="4" />
        <circle cx="41" cy="27" r="6" stroke="#B8382A" strokeWidth="3" />
      </g>
    </svg>
  );
}
export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2">
      <Mark />
      <span className="display text-[22px] leading-none tracking-tight">Muster</span>
    </span>
  );
}
