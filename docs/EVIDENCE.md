# EVIDENCE

Claim by claim, with where to check it. Numbers come from `docs/FACTS.json`.

| Claim | Evidence |
|---|---|
| The contract is deployed and verified on QIE Mainnet | [MusterPayroll](https://mainnet.qie.digital/address/0xb59f49ed22d04336ed512f4225667a77d06813b6), [deploy transaction](https://mainnet.qie.digital/tx/0x4a471b91699ae7db254c91922bf1b52e50bc1e2a73b29bfb63c40d68c7ebfbf2) |
| A changed name is never paid | 3 holds for a changed record on mainnet, 0 paid to the changed address. [PROOF.md](PROOF.md) |
| A naive pay-to-name contract does pay the changed address | scenarios S2 and S4 in [PROOF.md](PROOF.md), same names, same wallets |
| Every payout line is decided by a live QIE ID read inside the transaction | `QieIdLens.read` is called from the pay loop, [MusterPayroll.sol](contracts/src/MusterPayroll.sol) and [QieIdLens.sol](contracts/src/lib/QieIdLens.sol). Fork tests read the real QIE ID contracts |
| The payee can release a held pay in one transaction | scenario S3: 22 seconds from hold to release |
| The payer can refuse and be refunded exactly | scenario S5, and 2 refunds on chain |
| Refusals are decoded and visible on the explorer | 4 refused transactions, each decoded, in [PROOF.md](PROOF.md) |
| A QIE-funded run works inside the oracle bound | scenario S11: swapped 0.0595 QIE, oracle age 3.5 hours at the time |
| Paying a line costs a fraction of a cent | $0.000017 per paid line, measured. [PROOF.md](PROOF.md) |
| The contract has no Cancun opcodes | `scripts/check-opcodes.mjs`, run in CI and against the deployed bytecode |
| The contract is tested | 186 tests, 99.23% line and 98.08% branch coverage on `MusterPayroll.sol` |
| The UI works end to end with a wallet | 44 Playwright checks, `scripts/e2e.mjs` |
| The UI is accessible and responsive | 202 gate checks, 0 axe violations, `scripts/gates.mjs` |
| Every contract function is reachable from the UI | [WIRING.md](WIRING.md) |
| No server holds funds or decides anything | the web app reads the chain and prepares transactions. No server holds a key that can move funds. The keeper key holds gas only and no QUSDC |

## Owner checklist still to record

| Item | Status |
|---|---|
| Real QIE Wallet extension pass on mainnet: connect, add network, seal, run, hold, countersign, reconfirm, cancel | pending, hashes to be added here |
| Unattended standing run from the GitHub Actions keeper | pending the `KEEPER_KEY` repository secret |
| Real payees paid once each (traction) | pending |
