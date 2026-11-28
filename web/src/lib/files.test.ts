import { describe, expect, it } from "vitest";
import { parseCsv, pain001, payslipPdf, receiptCsv, zip } from "./files";

describe("csv in", () => {
  it("reads rows, skips a header, normalises names", () => {
    const r = parseCsv("name,amount,currency,note\nTunde.qie,12.5,usd,May\npriya.qie,0.01\n");
    expect(r.errors).toEqual([]);
    expect(r.lines).toHaveLength(2);
    expect(r.lines[0]).toMatchObject({ name: "tunde.qie", amount: 12_500_000n, currency: "USD", note: "May" });
    expect(r.lines[1].amount).toBe(10_000n);
  });
  it("reports bad rows without dropping good ones", () => {
    const r = parseCsv("bad name.qie,1\nok.qie,abc\nfine.qie,2");
    expect(r.lines).toHaveLength(1);
    expect(r.errors).toHaveLength(2);
  });
  it("handles quoted commas", () => expect(parseCsv('a.qie,1,USD,"May, June"').lines[0].note).toBe("May, June"));
});

const lines = [
  { name: "tunde.qie", to: "0xabc", amount: 10_000n, status: "paid" as const, tx: "0x1" },
  { name: "priya.qie", to: "0xdef", amount: 20_000n, status: "held" as const, reason: "RECORD_CHANGED" },
];

describe("receipt csv", () => {
  it("has a header and one row per line", () => {
    const c = receiptCsv("run1", "2026-11-25", lines).trim().split("\n");
    expect(c).toHaveLength(3);
    expect(c[1]).toContain("0.010000");
  });
});

describe("pain.001.001.09", () => {
  const x = pain001({ msgId: "M1", createdAt: "2026-11-25T16:40:00", payerName: "Studio & Co", payerAddress: "0xpayer", executionDate: "2026-11-25", lines });
  it("counts only paid lines and sums exactly", () => {
    expect(x).toContain("<NbOfTxs>1</NbOfTxs>");
    expect(x).toContain("<CtrlSum>0.010000</CtrlSum>");
  });
  it("escapes text", () => expect(x).toContain("Studio &amp; Co"));
  it("uses the pain.001.001.09 namespace", () => expect(x).toContain("urn:iso:std:iso:20022:tech:xsd:pain.001.001.09"));
  it("leaves held lines out", () => expect(x).not.toContain("priya.qie"));
});

describe("payslip pdf and zip", () => {
  const pdf = payslipPdf({ name: "tunde.qie", to: "0xabc", amount: 10_000n, payer: "0xp", date: "2026-11-25", runRef: "r", tx: "0x1" });
  const text = new TextDecoder().decode(pdf);
  it("is a well formed pdf", () => { expect(text.startsWith("%PDF-1.4")).toBe(true); expect(text.trimEnd().endsWith("%%EOF")).toBe(true); expect(text).toContain("0.01 QUSDC"); });
  it("xref offsets point at objects", () => {
    const m = text.match(/startxref\n(\d+)/)!; expect(text.slice(Number(m[1]), Number(m[1]) + 4)).toBe("xref");
  });
  it("zip has local headers and an end record", () => {
    const z = zip([{ name: "a.pdf", data: pdf }, { name: "b.pdf", data: pdf }]);
    expect([z[0], z[1]]).toEqual([0x50, 0x4b]);
    expect(Array.from(z.slice(-22, -18))).toEqual([0x50, 0x4b, 5, 6]);
    expect(z[z.length - 22 + 10]).toBe(2);
  });
});
