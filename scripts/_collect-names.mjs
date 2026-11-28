// Collect every name minted in the two QIE ID registries from the explorer's log API.
import fs from "node:fs";
const BASE = "https://mainnet.qie.digital/api/v2";
const REG = {
  A: "0x26cCB3fABd6db18834987134d715Ba2346CE7223",
  B: "0x1D69d75AD7b77b91C3760F84faC52E651710f62e",
};
function decode(data) {
  // data = [offset(0x40), owner, strlen, strbytes]
  const h = data.slice(2);
  const owner = "0x" + h.slice(64 + 24, 128);
  const len = parseInt(h.slice(128, 192), 16);
  const name = Buffer.from(h.slice(192, 192 + len * 2), "hex").toString("utf8");
  return { name, owner };
}
const out = { A: [], B: [] };
for (const [k, addr] of Object.entries(REG)) {
  let params = "";
  for (let page = 0; page < Number(process.env.MAX_PAGES || 40); page++) {
    const r = await fetch(`${BASE}/addresses/${addr}/logs${params}`);
    if (!r.ok) { console.error(k, "http", r.status); break; }
    const j = await r.json();
    for (const it of j.items) {
      if (!it.data || it.data.length < 200) continue;
      try { const d = decode(it.data); out[k].push({ ...d, topic0: it.topics[0], block: it.block_number, tx: it.transaction_hash }); } catch {}
    }
    if (page % 5 === 0) console.error(k, "page", page, out[k].length);
    if (!j.next_page_params) break;
    params = "?" + new URLSearchParams(j.next_page_params).toString();
  }
  console.error(k, out[k].length);
}
fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
