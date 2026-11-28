import { normalizeName, fmtUnits, parseUnits6 } from "./name";

export interface Line { name: string; amount: bigint; currency: string; note: string }

/** CSV in: `name,amount,currency=USD,note`. A header row is optional. Quoted fields are supported. */
export function parseCsv(text: string): { lines: Line[]; errors: string[] } {
  const lines: Line[] = []; const errors: string[] = [];
  const rows = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  rows.forEach((row, i) => {
    const cells = splitCsv(row);
    if (i === 0 && /^name$/i.test(cells[0] ?? "")) return;
    const name = normalizeName(cells[0] ?? "");
    const amount = parseUnits6(cells[1] ?? "");
    if (!name) { errors.push(`Row ${i + 1}: "${cells[0] ?? ""}" is not a valid .qie name.`); return; }
    if (amount === null || amount <= 0n) { errors.push(`Row ${i + 1}: "${cells[1] ?? ""}" is not a valid amount.`); return; }
    lines.push({ name, amount, currency: (cells[2] || "USD").toUpperCase(), note: cells[3] ?? "" });
  });
  return { lines, errors };
}

function splitCsv(row: string): string[] {
  const out: string[] = []; let cur = ""; let q = false;
  for (let i = 0; i < row.length; i++) {
    const c = row[i];
    if (q) { if (c === '"' && row[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === ",") { out.push(cur.trim()); cur = ""; } else cur += c;
  }
  out.push(cur.trim());
  return out;
}

const csvCell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export interface ReceiptLine { name: string; to: string; amount: bigint; status: "paid" | "held"; reason?: string; tx?: string }

/** CSV out, for the payer's accountant. */
export function receiptCsv(runRef: string, date: string, lines: ReceiptLine[]): string {
  const head = "run,date,name,pay_to,amount_qusdc,status,reason,tx";
  const rows = lines.map((l) => [runRef, date, l.name, l.to, fmtUnits(l.amount, 6), l.status, l.reason ?? "", l.tx ?? ""].map(csvCell).join(","));
  return [head, ...rows].join("\n") + "\n";
}

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** ISO 20022 pain.001.001.09 credit transfer initiation. Only paid lines. Amounts are exact decimals from bigint. */
export function pain001(o: { msgId: string; createdAt: string; payerName: string; payerAddress: string; executionDate: string; lines: ReceiptLine[] }): string {
  const paid = o.lines.filter((l) => l.status === "paid");
  const total = paid.reduce((a, l) => a + l.amount, 0n);
  const tx = paid.map((l, i) => `      <CdtTrfTxInf>
        <PmtId><EndToEndId>${xml(`${o.msgId}-${i + 1}`)}</EndToEndId></PmtId>
        <Amt><InstdAmt Ccy="USD">${fmtUnits(l.amount, 6)}</InstdAmt></Amt>
        <CdtrAgt><FinInstnId><Othr><Id>NOTPROVIDED</Id></Othr></FinInstnId></CdtrAgt>
        <Cdtr><Nm>${xml(l.name)}</Nm></Cdtr>
        <CdtrAcct><Id><Othr><Id>${xml(l.to)}</Id><SchmeNm><Prtry>QIE-EVM</Prtry></SchmeNm></Othr></Id></CdtrAcct>
        <RmtInf><Ustrd>${xml(l.tx ? `QUSDC ${l.tx}` : "QUSDC payroll")}</Ustrd></RmtInf>
      </CdtTrfTxInf>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.001.001.09">
  <CstmrCdtTrfInitn>
    <GrpHdr>
      <MsgId>${xml(o.msgId)}</MsgId>
      <CreDtTm>${xml(o.createdAt)}</CreDtTm>
      <NbOfTxs>${paid.length}</NbOfTxs>
      <CtrlSum>${fmtUnits(total, 6)}</CtrlSum>
      <InitgPty><Nm>${xml(o.payerName)}</Nm></InitgPty>
    </GrpHdr>
    <PmtInf>
      <PmtInfId>${xml(o.msgId)}-1</PmtInfId>
      <PmtMtd>TRF</PmtMtd>
      <NbOfTxs>${paid.length}</NbOfTxs>
      <CtrlSum>${fmtUnits(total, 6)}</CtrlSum>
      <ReqdExctnDt><Dt>${xml(o.executionDate)}</Dt></ReqdExctnDt>
      <Dbtr><Nm>${xml(o.payerName)}</Nm></Dbtr>
      <DbtrAcct><Id><Othr><Id>${xml(o.payerAddress)}</Id><SchmeNm><Prtry>QIE-EVM</Prtry></SchmeNm></Othr></Id></DbtrAcct>
      <DbtrAgt><FinInstnId><Othr><Id>NOTPROVIDED</Id></Othr></FinInstnId></DbtrAgt>
${tx}
    </PmtInf>
  </CstmrCdtTrfInitn>
</Document>
`;
}

// ------------------------------------------------------------------ payslip PDF

export interface Payslip { name: string; to: string; amount: bigint; payer: string; date: string; runRef: string; tx: string }
const ascii = (s: string) => s.replace(/[^\x20-\x7e]/g, "?").replace(/([\\()])/g, "\\$1");

/** A one page payslip as a small hand-written PDF (Helvetica, no dependencies). */
export function payslipPdf(p: Payslip): Uint8Array {
  const rows: [number, number, string, string][] = [
    [48, 760, "F2 22", "Muster payslip"],
    [48, 736, "F1 10", "Every payday, a roll call."],
    [48, 690, "F1 10", "PAID TO"], [48, 672, "F2 16", p.name],
    [48, 650, "F1 9", p.to],
    [48, 610, "F1 10", "AMOUNT"], [48, 588, "F2 26", `${fmtUnits(p.amount, 2)} QUSDC`],
    [48, 540, "F1 10", "DATE"], [48, 524, "F1 12", p.date],
    [48, 490, "F1 10", "PAID BY"], [48, 474, "F1 9", p.payer],
    [48, 440, "F1 10", "RUN"], [48, 424, "F1 9", p.runRef],
    [48, 390, "F1 10", "TRANSACTION"], [48, 374, "F1 8", p.tx],
    [48, 80, "F1 8", "Paid on QIE Mainnet in QUSDC. The name was checked against QIE ID inside the payment."],
  ];
  const content = rows.map(([x, y, f, t]) => `BT /${f.split(" ")[0]} ${f.split(" ")[1]} Tf ${x} ${y} Td (${ascii(t)}) Tj ET`).join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 595] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let out = "%PDF-1.4\n"; const offs: number[] = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

// ------------------------------------------------------------------ store-only ZIP

let table: number[] | null = null;
function crc32(b: Uint8Array): number {
  if (!table) { table = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table.push(c >>> 0); } }
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = table[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Builds a ZIP with stored (uncompressed) entries. Enough for a bundle of PDFs. */
export function zip(files: { name: string; data: Uint8Array }[]): Uint8Array {
  const enc = new TextEncoder(); const parts: Uint8Array[] = []; const central: Uint8Array[] = []; let offset = 0;
  const u16 = (n: number) => [n & 255, (n >> 8) & 255]; const u32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
  for (const f of files) {
    const nm = enc.encode(f.name); const crc = crc32(f.data);
    const local = new Uint8Array([0x50, 0x4b, 3, 4, ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(f.data.length), ...u32(f.data.length), ...u16(nm.length), ...u16(0), ...nm]);
    parts.push(local, f.data);
    central.push(new Uint8Array([0x50, 0x4b, 1, 2, ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(f.data.length), ...u32(f.data.length), ...u16(nm.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...nm]));
    offset += local.length + f.data.length;
  }
  const cdSize = central.reduce((a, c) => a + c.length, 0);
  const end = new Uint8Array([0x50, 0x4b, 5, 6, ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cdSize), ...u32(offset), ...u16(0)]);
  const all = [...parts, ...central, end]; const out = new Uint8Array(all.reduce((a, p) => a + p.length, 0)); let o = 0;
  for (const p of all) { out.set(p, o); o += p.length; }
  return out;
}

export function download(name: string, data: string | Uint8Array, type: string) {
  const blob = new Blob([data as BlobPart], { type });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
