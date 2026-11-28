// G5 platform probe. Reads QIE Mainnet only. No keys, no spend.
// Usage: node scripts/probe.mjs [names-file]   writes docs/runs/probe-<date>.json
import fs from "node:fs";
import { createPublicClient, http, parseAbi, getAddress, keccak256, toHex, zeroAddress, encodeFunctionData } from "viem";

const RPCS = [1, 2, 3, 4].map((i) => `https://rpc${i}mainnet.qie.digital/`);
const client = createPublicClient({ transport: http(RPCS[0], { timeout: 20000, retryCount: 3 }) });

const ADDR = {
  QUSDC: "0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5",
  WQIE: "0x0087904D95BEe9E5F24dc8852804b547981A9139",
  ROUTER: "0x08cd2e72e156D8563B4351eb4065C262A9f553Ef",
  ORACLE_QIE_USD: "0x3Bc617cF3A4Bb77003e4c556B87b13D556903D17",
  REG_A: "0x26cCB3fABd6db18834987134d715Ba2346CE7223",
  REG_B: "0x1D69d75AD7b77b91C3760F84faC52E651710f62e",
  META_WALLET: "0x8777d01d509D0eA71FB38F88F79867da558d5018",
  META_HOVR: "0xCFBcBCA93c607590b211c81C7DBcdbd7eD6CC6ED",
  REVERSE: "0x76ec8ed377cC0d36D1B48027ac7892Ec6799171E",
};

const abi = parseAbi([
  "function resolver(string) view returns (bytes32, address)",
  "function domainExist(string) view returns (bool)",
  "function metadataAddress() view returns (address)",
  "function resolveMetadata(string,string) view returns (string)",
  "function resolveCurrency(string,string) view returns (address)",
  "function resolve(address) view returns (string)",
  "function addMetadata(string,string[],string[])",
  "function validity() view returns (uint256)",
  "function decimals() view returns (uint8)",
  "function latestRoundData() view returns (uint80,int256,uint256,uint256,uint80)",
  "function getRoundData(uint80) view returns (uint80,int256,uint256,uint256,uint80)",
  "function getAmountsIn(uint256,address[]) view returns (uint256[])",
  "function getAmountsOut(uint256,address[]) view returns (uint256[])",
  "function factory() view returns (address)",
  "function getPair(address,address) view returns (address)",
  "function getReserves() view returns (uint112,uint112,uint32)",
  "function token0() view returns (address)",
]);

const out = { generatedAt: new Date().toISOString(), rpcs: [], addresses: ADDR };

async function safe(fn) {
  try { return { ok: true, v: await fn() }; } catch (e) {
    const m = (e.shortMessage || e.message || String(e)).split("\n")[0];
    return { ok: false, err: m };
  }
}
const call = (address, fn, args = []) => client.readContract({ address, abi, functionName: fn, args });

// 1. RPC health and block time
for (const url of RPCS) {
  const c = createPublicClient({ transport: http(url, { timeout: 15000 }) });
  const t0 = Date.now();
  const r = await safe(async () => ({ chainId: await c.getChainId(), block: Number(await c.getBlockNumber()) }));
  out.rpcs.push({ url, ms: Date.now() - t0, ...r });
}
const head = await client.getBlock();
const back = await client.getBlock({ blockNumber: head.number - 200n });
out.chain = { head: Number(head.number), blockTimeSeconds: Number(head.timestamp - back.timestamp) / 200, gasLimit: head.gasLimit.toString(), baseFee: head.baseFeePerGas?.toString() };
out.gasPrice = (await client.getGasPrice()).toString();

// 2. QUSDC, QIEDEX, oracle
out.qusdc = { decimals: await call(ADDR.QUSDC, "decimals") };
const factory = await call(ADDR.ROUTER, "factory");
const pair = await call(factory, "getPair", [ADDR.WQIE, ADDR.QUSDC]);
const reserves = await call(pair, "getReserves");
const token0 = await call(pair, "token0");
const qieRes = token0.toLowerCase() === ADDR.WQIE.toLowerCase() ? reserves[0] : reserves[1];
const usdRes = token0.toLowerCase() === ADDR.WQIE.toLowerCase() ? reserves[1] : reserves[0];
const in10 = await call(ADDR.ROUTER, "getAmountsIn", [10_000_000n, [ADDR.WQIE, ADDR.QUSDC]]);
const in1 = await call(ADDR.ROUTER, "getAmountsIn", [1_000_000n, [ADDR.WQIE, ADDR.QUSDC]]);
out.dex = {
  factory, pair,
  reserveWqie: qieRes.toString(), reserveQusdc: usdRes.toString(),
  qieNeededFor10Qusdc: in10[0].toString(), qieNeededFor1Qusdc: in1[0].toString(),
  impliedQiePriceUsd: Number(usdRes) / 1e6 / (Number(qieRes) / 1e18),
};

const latest = await call(ADDR.ORACLE_QIE_USD, "latestRoundData");
const latestId = latest[0];
const N = 500;
const rounds = [];
const ids = Array.from({ length: N }, (_, i) => latestId - BigInt(i));
for (let i = 0; i < ids.length; i += 25) {
  const batch = ids.slice(i, i + 25);
  const res = await Promise.all(batch.map((id) => safe(() => call(ADDR.ORACLE_QIE_USD, "getRoundData", [id]))));
  res.forEach((r, k) => { if (r.ok) rounds.push({ id: Number(batch[k]), price: Number(r.v[1]) / 1e8, updatedAt: Number(r.v[3]) }); });
}
rounds.sort((a, b) => a.updatedAt - b.updatedAt);
const gaps = rounds.slice(1).map((r, i) => r.updatedAt - rounds[i].updatedAt);
const sorted = [...gaps].sort((a, b) => a - b);
const nowTs = Number(head.timestamp);
out.oracle = {
  decimals: await call(ADDR.ORACLE_QIE_USD, "decimals"),
  latestRound: Number(latestId), latestPrice: Number(latest[1]) / 1e8, latestUpdatedAt: Number(latest[3]),
  latestAgeSeconds: nowTs - Number(latest[3]),
  roundsRead: rounds.length,
  gapSeconds: { min: sorted[0], median: sorted[Math.floor(sorted.length / 2)], p90: sorted[Math.floor(sorted.length * 0.9)], p99: sorted[Math.floor(sorted.length * 0.99)], max: sorted[sorted.length - 1] },
  priceRange: { min: Math.min(...rounds.map((r) => r.price)), max: Math.max(...rounds.map((r) => r.price)) },
  spanHours: (rounds[rounds.length - 1].updatedAt - rounds[0].updatedAt) / 3600,
  deviationFromDexPct: ((Number(latest[1]) / 1e8 - out.dex.impliedQiePriceUsd) / out.dex.impliedQiePriceUsd) * 100,
};

// 3. QIE ID
const namesFile = process.argv[2] || new URL("../docs/runs/names-raw.json", import.meta.url).pathname;
const raw = JSON.parse(fs.readFileSync(namesFile, "utf8"));
const pick = (arr, n) => { const step = Math.max(1, Math.floor(arr.length / n)); return arr.filter((_, i) => i % step === 0).slice(0, n); };
const sample = [
  ...pick(raw.A, 40).map((x) => ({ ...x, minted: "A" })),
  ...pick(raw.B, 40).map((x) => ({ ...x, minted: "B" })),
  ...raw.A.slice(-5).map((x) => ({ ...x, minted: "A" })),
  ...raw.A.slice(0, 3).map((x) => ({ ...x, minted: "A" })),
  { name: "no-such-name-xyz123.qie", owner: zeroAddress, minted: "none" },
];
const NODUP = new Map(sample.map((s) => [s.name, s]));
const rows = [];
for (const s of NODUP.values()) {
  const n = s.name;
  const r = { name: n, mintedIn: s.minted, mintOwner: s.owner };
  const [ra, rb] = await Promise.all([safe(() => call(ADDR.REG_A, "resolver", [n])), safe(() => call(ADDR.REG_B, "resolver", [n]))]);
  r.regA = ra.ok ? ra.v[1] : "ERR " + ra.err;
  r.regB = rb.ok ? rb.v[1] : "ERR " + rb.err;
  for (const [label, addr] of [["wallet", ADDR.META_WALLET], ["hovr", ADDR.META_HOVR]]) {
    const evm = await safe(() => call(addr, "resolveMetadata", [n, "evm"]));
    const qie = await safe(() => call(addr, "resolveMetadata", [n, "qie"]));
    const cur = await safe(() => call(addr, "resolveCurrency", [n, "qie"]));
    r[label] = { evm: evm.ok ? evm.v : "REVERT " + evm.err, qie: qie.ok ? qie.v : "REVERT " + qie.err, currency: cur.ok ? cur.v : "REVERT " + cur.err };
  }
  const owner = [r.regA, r.regB].find((x) => x && !x.startsWith("ERR") && x !== zeroAddress);
  r.owner = owner || null;
  if (owner) {
    const rev = await safe(() => call(ADDR.REVERSE, "resolve", [owner]));
    r.reverse = rev.ok ? rev.v : "ERR " + rev.err;
    r.reverseMatchesName = rev.ok ? rev.v === n : false;
  }
  rows.push(r);
}
out.names = rows;

const isAddr = (x) => typeof x === "string" && /^0x[0-9a-fA-F]{40}$/.test(x);
const rec = (r) => (isAddr(r.wallet?.evm) ? { store: "wallet", addr: r.wallet.evm } : isAddr(r.hovr?.evm) ? { store: "hovr", addr: r.hovr.evm } : null);
const summary = { sampled: rows.length, inRegA: 0, inRegB: 0, inBoth: 0, withEvmRecord: 0, evmInWallet: 0, evmInHovr: 0, evmEqualsOwner: 0, evmDiffersFromOwner: 0, noRecord: 0, hovrReverts: 0, reverseMatches: 0, reverseChecked: 0 };
for (const r of rows) {
  const a = r.regA && !r.regA.startsWith("ERR") && r.regA !== zeroAddress;
  const b = r.regB && !r.regB.startsWith("ERR") && r.regB !== zeroAddress;
  if (a) summary.inRegA++; if (b) summary.inRegB++; if (a && b) summary.inBoth++;
  if (String(r.hovr?.evm).startsWith("REVERT")) summary.hovrReverts++;
  const x = rec(r);
  if (x) {
    summary.withEvmRecord++; summary[x.store === "wallet" ? "evmInWallet" : "evmInHovr"]++;
    if (r.owner && x.addr.toLowerCase() === r.owner.toLowerCase()) summary.evmEqualsOwner++; else if (r.owner) summary.evmDiffersFromOwner++;
  } else if (r.owner) summary.noRecord++;
  if (r.reverse !== undefined) { summary.reverseChecked++; if (r.reverseMatchesName) summary.reverseMatches++; }
}
out.nameSummary = summary;

// 4. Access control on addMetadata (eth_call, nothing is sent)
const freeSample = rows.find((r) => r.mintedIn === "B" && r.regB === getAddress(r.mintOwner) && isAddr(r.wallet?.evm));
const hovrSample = rows.find((r) => r.mintedIn === "A" && isAddr(r.hovr?.evm));
out.access = {};
for (const [label, addr, s] of [["wallet", ADDR.META_WALLET, freeSample], ["hovr", ADDR.META_HOVR, hovrSample]]) {
  if (!s) continue;
  const args = [s.name, ["evm"], ["0x000000000000000000000000000000000000dEaD"]];
  const data = encodeFunctionData({ abi, functionName: "addMetadata", args });
  const sim = (account) => safe(async () => { await client.call({ account, to: addr, data }); return "ok"; });
  const gas = await safe(() => client.estimateGas({ account: s.owner, to: addr, data }));
  out.access[label] = { name: s.name, byOwner: await sim(s.owner), byRandom: await sim("0x00000000000000000000000000000000000012ab"), gasByOwner: gas.ok ? gas.v.toString() : gas.err };
}

// 5. Event topics
out.eventTopics = {
  regA_DomainMinted: keccak256(toHex("DomainMinted(uint256,string,address)")),
  hovr_MetadataAdded: keccak256(toHex("MetadataAdded(string,string[],string[])")),
  hovr_CurrencyAdded: keccak256(toHex("CurrencyAdded(string,string[],address[])")),
  regBTopicSeenInLogs: raw.B[0]?.topic0,
  note: "Wallet store (free names) emits no record events. Hovr store indexes the domain string, so topics hold keccak(name), not the name.",
};
out.validity = { wallet: (await call(ADDR.META_WALLET, "validity")).toString(), hovr: (await call(ADDR.META_HOVR, "validity")).toString(), meaningSeconds: "5 years" };

const day = new Date().toISOString().slice(0, 10);
const file = new URL(`../docs/runs/probe-${day}.json`, import.meta.url);
fs.writeFileSync(file, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ chain: out.chain, dex: out.dex, oracle: out.oracle, nameSummary: out.nameSummary, access: out.access }, null, 1));
console.log("wrote", file.pathname);
