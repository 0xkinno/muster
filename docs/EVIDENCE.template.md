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
| Real QIE Wallet extension pass on mainnet: connect, add network, seal, run, hold, countersign, reconfirm, cancel | done on 29 Nov 2026 in the real QIE Wallet extension, all 7 transactions succeeded: [pay](https://mainnet.qie.digital/tx/0x35b2acc31cec92311621fd0256a160e5cd6d1a2ff3ce415d775dce8a95cd6b59), [pay](https://mainnet.qie.digital/tx/0x066b823bdc848b78851487c5831f9235157ab3adc04ea696aebe1dc9404884a8), [countersign](https://mainnet.qie.digital/tx/0x394a4d0c8cd267aaf1c33941ae54eed7edac6375455a4f2531f4ebc2bb09497e), [pay](https://mainnet.qie.digital/tx/0x4e691e163bd61053e09184ecaa5a08839b2034b410bc79933d8ac1ea0ff22363), [cancel](https://mainnet.qie.digital/tx/0xe2845094d31baf7d3b5ab3a9328cd5e8a9e80886c8ccc5c4b6dc45da5e9787da), [pay](https://mainnet.qie.digital/tx/0xbfce12ea6eed00e6699e9117c417268c93c6dde3e7cce581c2738f6185818331), [reconfirm](https://mainnet.qie.digital/tx/0xc7dcb7e44fe410da285309adecdeb3b30fc904bfc2f9cd9188407f3e6687abdd). Screenshots and the machine record: `docs/media/wallet-pass/`, `docs/runs/wallet-pass-2026-11-29.json` |
| Unattended standing run from the GitHub Actions keeper | pending the `KEEPER_KEY` repository secret |
| Real payees paid once each (traction) | pending |
