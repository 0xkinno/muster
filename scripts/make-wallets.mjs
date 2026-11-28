// Generates the four campaign wallets once and writes keys to .env.local (gitignored).
// Refuses to overwrite an existing .env.local so keys are never lost.
import fs from "node:fs";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const target = new URL("../.env.local", import.meta.url);
if (fs.existsSync(target)) {
  console.error(".env.local already exists, not overwriting.");
  process.exit(1);
}
const roles = ["PAYER", "PAYEE_A", "PAYEE_B", "KEEPER"];
let env = "# Muster campaign wallets. Test keys, disposed after the hackathon. Never commit.\n";
const pub = {};
for (const r of roles) {
  const pk = generatePrivateKey();
  const a = privateKeyToAccount(pk);
  env += `${r}_KEY=${pk}\n${r}_ADDRESS=${a.address}\n`;
  pub[r] = a.address;
}
env += "QIE_RPC=https://rpc1mainnet.qie.digital/\n";
fs.writeFileSync(target, env, { mode: 0o600 });
console.log(JSON.stringify(pub, null, 2));
