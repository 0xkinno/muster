# PROOF

The break campaign on QIE Mainnet. Generated from `docs/FACTS.json` by `scripts/readme.mjs`. Do not edit by hand.

## Method

Fifteen scenarios were written down, with the expected result for Muster and for a naive contract, before any of them ran. Each was then executed on QIE Mainnet with the owner's own wallets, and every scenario that moves money was run through both contracts. The naive contract ([`{{NAIVE}}`](https://mainnet.qie.digital/address/{{NAIVE}})) reads QIE ID with the same code Muster uses and pays whatever a name points to now. The only difference between the two is the seal.

Hard caps were set in the runner (`scripts/proof.mjs`) before it sent anything: one line at most 0.01 QUSDC, the whole campaign at most 0.3 QUSDC, and a cap on QIE spent on the swap. The campaign moved {{MOVED}} QUSDC and spent {{GAS_QIE}} QIE of gas in {{TXS}} transactions.

## Result

{{SCEN_MATCHED}} of {{SCEN_RUN}} scenarios matched the prediction. Scenario S7 (a name changing owner) cannot be run by a user on mainnet because QIE ID names are not transferable, so it is modelled on a fork and in unit tests, and labelled that way.

{{TABLE_SCENARIOS}}

## Refusals

{{TABLE_REFUSALS}}

Each reason was decoded by replaying the transaction as a call at the block before it and reading the contract's custom error.

## Both error directions

{{TABLE_ERRORS}}

## Cost per unit

{{TABLE_COST}}

## What is not proven here

- The real QIE Wallet extension was not used for these transactions. They were signed by the owner's keys directly. The extension pass is a separate checklist item in [EVIDENCE.md](EVIDENCE.md).
- A stale oracle, a malformed record and an expired name are proven on a fork and in unit tests, not on mainnet.
- The unattended keeper run from GitHub Actions is a separate item and is not counted above.
