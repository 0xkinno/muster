/** Name normalisation, identical to the contract's QieName.normalize: lower case, a-z0-9- label, .qie suffix. */
export function normalizeName(input: string): string | null {
  const s = input.trim();
  if (s.length < 5 || s.length > 67) return null;
  const lower = s.toLowerCase();
  if (!lower.endsWith(".qie")) return null;
  const label = lower.slice(0, -4);
  if (label.length < 1 || label.length > 63) return null;
  if (!/^[a-z0-9-]+$/.test(label)) return null;
  return lower;
}

export function shortAddr(a: string, head = 6, tail = 4): string {
  return a.length > head + tail + 2 ? `${a.slice(0, head)}…${a.slice(-tail)}` : a;
}

/** USDC with 6 decimals, with bigint only. */
export function fmtUnits(u: bigint, dp = 2): string {
  const neg = u < 0n;
  const x = neg ? -u : u;
  const whole = x / 1_000_000n;
  let frac = (x % 1_000_000n).toString().padStart(6, "0").slice(0, dp);
  return `${neg ? "-" : ""}${whole.toLocaleString("en-US")}${dp > 0 ? "." + frac : ""}`;
}

/** Parses "12.34" into base units without floats. Returns null on bad input. */
export function parseUnits6(s: string): bigint | null {
  const m = s.trim().match(/^(\d+)(?:\.(\d{1,6}))?$/);
  if (!m) return null;
  return BigInt(m[1]) * 1_000_000n + BigInt((m[2] ?? "").padEnd(6, "0") || "0");
}
