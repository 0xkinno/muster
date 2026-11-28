# EVIDENCE

Claim by claim, with where to check it. Numbers come from `docs/FACTS.json`.

| Claim | Evidence |
|---|---|
| The contract is deployed and verified on QIE Mainnet | [MusterPayroll](https://mainnet.qie.digital/address/{{MUSTER}}), [deploy transaction]({{DEPLOY_TX}}) |
| A changed name is never paid | {{CHANGED_HOLDS}} holds for a changed record on mainnet, {{PAID_TO_CHANGED}} paid to the changed address. [PROOF.md](PROOF.md) |
| A naive pay-to-name contract does pay the changed address | scenarios S2 and S4 in [PROOF.md](PROOF.md), same names, same wallets |
| Every payout line is decided by a live QIE ID read inside the transaction | `QieIdLens.read` is called from the pay loop, [MusterPayroll.sol](contracts/src/MusterPayroll.sol) and [QieIdLens.sol](contracts/src/lib/QieIdLens.sol). Fork tests read the real QIE ID contracts |
| The payee can release a held pay in one transaction | scenario S3: {{RELEASE_S}} seconds from hold to release |
| The payer can refuse and be refunded exactly | scenario S5, and {{REFUNDED}} refunds on chain |
| Refusals are decoded and visible on the explorer | {{REFUSALS}} refused transactions, each decoded, in [PROOF.md](PROOF.md) |
| A QIE-funded run works inside the oracle bound | scenario S11: swapped {{S11_QIE}} QIE, oracle age {{ORACLE_AGE_H}} hours at the time |
| Paying a line costs a fraction of a cent | {{PAID_LINE_USD}} per paid line, measured. [PROOF.md](PROOF.md) |
| The contract has no Cancun opcodes | `scripts/check-opcodes.mjs`, run in CI and against the deployed bytecode |
| The contract is tested | {{T_CONTRACT}} tests, {{COV_L}}% line and {{COV_B}}% branch coverage on `MusterPayroll.sol` |
| The UI works end to end with a wallet | {{T_E2E}} Playwright checks, `scripts/e2e.mjs` |
| The UI is accessible and responsive | {{T_GATES}} gate checks, {{AXE}} axe violations, `scripts/gates.mjs` |
| Every contract function is reachable from the UI | [WIRING.md](WIRING.md) |
| No server holds funds or decides anything | the web app reads the chain and prepares transactions. No server holds a key that can move funds. The keeper key holds gas only and no QUSDC |

## Owner checklist still to record

| Item | Status |
|---|---|
| Real QIE Wallet extension pass on mainnet: connect, add network, seal, run, hold, countersign, reconfirm, cancel | pending, hashes to be added here |
| Unattended standing run from the GitHub Actions keeper | pending the `KEEPER_KEY` repository secret |
| Real payees paid once each (traction) | pending |
