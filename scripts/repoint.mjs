// Repoints a campaign name's evm record on the real chain, signing as the name's owner wallet. Used during the
// real-wallet pass at the moment the human says "repoint", so the held pay can be staged live.
//   MUSTER_CHAIN=mainnet node scripts/repoint.mjs --yes-mainnet <A|B|C> <A|B|K|P|0xaddress>
//   A, B, C are the three names (NAME_A, NAME_B, NAME_C). The target is a campaign wallet role or an address.
import { getAddress } from "viem";
import { pub, wallet, account, write, QIE, storeWriteAbi, isFork, txUrl } from "./lib/chain.mjs";
if (!isFork && !process.argv.includes("--yes-mainnet")) process.exit(1);
const [, , ...rest] = process.argv; const args = rest.filter((a) => !a.startsWith("--"));
const which = args[0]; const target = args[1];
const owners = { A: "PAYEE_A", B: "PAYEE_B", C: "KEEPER" }; const names = { A: process.env.NAME_A, B: process.env.NAME_B, C: process.env.NAME_C };
const roles = { A: "PAYEE_A", B: "PAYEE_B", K: "KEEPER", P: "PAYER" };
if (!owners[which] || !target) { console.error("usage: repoint.mjs --yes-mainnet <A|B|C> <A|B|K|P|0xaddress>"); process.exit(1); }
const to = target.startsWith("0x") ? getAddress(target) : account(roles[target]).address;
const w = wallet(owners[which]);
const r = await write(w, { address: QIE.STORE_FREE, abi: storeWriteAbi, functionName: "addMetadata", args: [names[which], ["evm"], [to]] });
console.log(`${names[which]} now points to ${to}`, r.ok ? "ok" : "FAILED", txUrl(r.hash));
