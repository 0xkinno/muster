# PROOF

The break campaign on QIE Mainnet. Generated from `docs/FACTS.json` by `scripts/readme.mjs`. Do not edit by hand.

## Method

Fifteen scenarios were written down, with the expected result for Muster and for a naive contract, before any of them ran. Each was then executed on QIE Mainnet with the owner's own wallets, and every scenario that moves money was run through both contracts. The naive contract ([`0xd5e392614d1bfc08e7f0f44e2ae117332dcc3b01`](https://mainnet.qie.digital/address/0xd5e392614d1bfc08e7f0f44e2ae117332dcc3b01)) reads QIE ID with the same code Muster uses and pays whatever a name points to now. The only difference between the two is the seal.

Hard caps were set in the runner (`scripts/proof.mjs`) before it sent anything: one line at most 0.01 QUSDC, the whole campaign at most 0.3 QUSDC, and a cap on QIE spent on the swap. The campaign moved 0.25 QUSDC and spent 0.0069 QIE of gas in 30 transactions.

## Result

14 of 14 scenarios matched the prediction. Scenario S7 (a name changing owner) cannot be run by a user on mainnet because QIE ID names are not transferable, so it is modelled on a fork and in unit tests, and labelled that way.

| # | Scenario | Muster | Naive contract | Observed | Transactions |
|---|---|---|---|---|---|
| S1 | Seal 3 names, run payroll | 3 paid | 3 paid | Muster paid 3, held 0. Naive paid 3. | [sealBatch](https://mainnet.qie.digital/tx/0x4158072761d9e0e620d85c1c96c6d961039024ea51378a4b1b98356c3a158e83), [muster run](https://mainnet.qie.digital/tx/0xe763ed8dceee2b9a1e512a1bd4f61d9f5350721e047a337f6ee005c576007c84), [naive run](https://mainnet.qie.digital/tx/0x771c31335bb2863a85f8947a517783fe2132c337b665e941ecdb1df0b3bafb8d) |
| S2 | Payee A repoints the evm record to Payee B's wallet, run again | A held, RECORD_CHANGED | paid to the new address | Muster held it (RECORD_CHANGED). Naive paid 0x30bE...9FA8. | [repoint A to B-wallet](https://mainnet.qie.digital/tx/0x1c07a3df5f30e5925aa3813ea4ebf68fdddd2c167de4ef014f9617a7c301dc16), [muster run](https://mainnet.qie.digital/tx/0x45b54a7ffdba7da5a34a6fd4d6b7bd3f0482b42cffc51972d7a3ddfe6a611709), [naive run](https://mainnet.qie.digital/tx/0xa802b17c8865df8b99d2d8d7b16565e3210f6f9f5130792e609daa9888a8614a) |
| S13 | Countersign attempted by a wallet that is not the sealed address | reverts NotSealedAddress | n/a | Refused: NotSealedAddress. | [refused](https://mainnet.qie.digital/tx/0x56d883b3334fe2d58033976863029d5f4de04c9e6efedd039fb7f540969af7e2) |
| S3 | The old (sealed) wallet countersigns | released to the new address, resealed | n/a | Released 0.01 QUSDC to 0x30bE...9FA8 and moved the seal. | [countersign by Payee A](https://mainnet.qie.digital/tx/0x5e3eff8fb8653a230ab7c3873d337109832b88096aad4b0dc1490bd4cb0322bb) |
| S4 | Payee A repoints again, to an attacker address, run | held | paid to the attacker | Muster held it and sent 0.00 QUSDC to the attacker address. Naive sent 0.01. | [repoint A to attacker](https://mainnet.qie.digital/tx/0x1e09cfdaf87d8b196508e95677e0d35118c84c1e12513046239c470b38b0077b), [muster run](https://mainnet.qie.digital/tx/0x7a28a2135a15ae14a4f4f0f8c5de7441fe00e1b8b2ac3d8a9a59d5ab177d6e42), [naive run](https://mainnet.qie.digital/tx/0x5f683de3b3428a4ce565db1233b4dfdb9aadfe5e6625c376b2b8859e0c2edcb5) |
| S14 | The name moves again between hold and countersign | reverts NameMovedAgain | n/a | Refused: NameMovedAgain. | [repoint A again, to a third address](https://mainnet.qie.digital/tx/0x77c82f79230d2416996a21d3b9928d8b6c7deda7d6d098165f02c1187e1be191), [refused](https://mainnet.qie.digital/tx/0x7055d179992399fa57ae3550be4ec2d745bd6ae30f068c0fa6e535742527685a) |
| S5 | Payer cancels the hold | refunded exactly | n/a | Refunded 0.01 QUSDC exactly. | [cancel](https://mainnet.qie.digital/tx/0x0d8852acfea3e703e0b240df9800c4f4c3501c52fe4a90eb5a7087703b5e3398) |
| S15 | Reconfirm before cooling ends | reverts CoolingNotOver | n/a | Refused: CoolingNotOver. | [muster run (opens a new hold)](https://mainnet.qie.digital/tx/0x004cb9407818df3379218a8100d42571e0798ac28208b67c4af382eb1d37568e), [refused](https://mainnet.qie.digital/tx/0xe6d862032436f009eba5778dc7a3ad1148466d454d63130ded2cbe710b127530) |
| S6 | Payer reconfirms after the demo cooling | paid to the live address | n/a | Paid 0.01 QUSDC to the live address and resealed. | [reconfirm after cooling](https://mainnet.qie.digital/tx/0x1fb974b4e941db96d21341087cb2181b76e00a940f0f6d6c112eba2e1839f40c) |
| S10 | Unsealed name in a run (a payer who never sealed it) | held, NOT_SEALED | paid | Muster held it (NOT_SEALED). Naive paid it. | [muster run by an unsealed payer](https://mainnet.qie.digital/tx/0x6ea8293380c099e38a971f3c6c426fd30ed15382e88bf975df6a6e1579266ad3), [naive run by the same payer](https://mainnet.qie.digital/tx/0xb98043bf5b228a01b4564c2f3859658df01e21482dccfa66120e9e54157471ab), [cancel the unsealed hold](https://mainnet.qie.digital/tx/0x0bfbea070906ca551bd8820a8c83948d1ffe64f82fdb01c913e9483cf414a536) |
| S8 | A name that does not resolve is refused at seal | reverts NameNotResolvable | reverts or pays nothing useful | Refused at seal: NameNotResolvable. | [refused](https://mainnet.qie.digital/tx/0x219f6cb5a970f197f037c661c8199e7095537f779bf5a406d52a2bba9750f921) |
| S9 | An attacker wallet claims the payee's name as its reverse name | no effect | a reverse-trusting check is fooled | Attacker wallet has no reverse name. A reverse-trusting check says no. | view calls |
| S11 | QIE-funded run through QIEDEX within the oracle bound | paid, swap within the bound | n/a | Swapped 0.0595 QIE for 0.01 QUSDC, inside the oracle bound of 0.0607 QIE. | [payWithQie](https://mainnet.qie.digital/tx/0x2b89c5305e0dc7bbedd17cf24b1d27c8bd20ca33eb13c83dd347ea021d3f9eb7) |
| S12 | Standing run triggered by the keeper | paid by the same rules, recorded | n/a | Keeper triggered it, 0.01 QUSDC paid. | [setStanding (demo interval 10 min, 2 runs)](https://mainnet.qie.digital/tx/0x960041aa5bb9ebb0f309af49a704ef31a3cf370ec97cea111282b9958c2da266), [runStanding by the keeper wallet](https://mainnet.qie.digital/tx/0x1a9c6dccf7125658aef3055be8b301e7d62e2289603bdcf58cd89c717829b36b) |
| S7 | Name moves to another owner | held, OWNER_CHANGED | paid | Fork only. Muster held it (OWNER_CHANGED); naive paid it. | fork and unit tests |

## Refusals

| Reason (decoded) | What was tried | Transaction |
|---|---|---|
| `NotSealedAddress` | Countersign attempted by a wallet that is not the sealed address | [open on the explorer](https://mainnet.qie.digital/tx/0x56d883b3334fe2d58033976863029d5f4de04c9e6efedd039fb7f540969af7e2) |
| `NameMovedAgain` | The name moves again between hold and countersign | [open on the explorer](https://mainnet.qie.digital/tx/0x7055d179992399fa57ae3550be4ec2d745bd6ae30f068c0fa6e535742527685a) |
| `CoolingNotOver` | Reconfirm before cooling ends | [open on the explorer](https://mainnet.qie.digital/tx/0xe6d862032436f009eba5778dc7a3ad1148466d454d63130ded2cbe710b127530) |
| `NameNotResolvable` | A name that does not resolve is refused at seal | [open on the explorer](https://mainnet.qie.digital/tx/0x219f6cb5a970f197f037c661c8199e7095537f779bf5a406d52a2bba9750f921) |

Each reason was decoded by replaying the transaction as a call at the block before it and reading the contract's custom error.

## Both error directions

| Direction | Muster | Naive pay-to-name contract |
|---|---|---|
| Wrong pays prevented: runs with a changed name | 3 runs, **0 paid to the changed address** | 2 runs, **2 paid to the changed address** |
| Legitimate changes delayed: payee really moved wallets, released by countersign | 22 seconds from hold to release | not applicable |
| Legitimate changes delayed: released by the payer after the cooling period | 630 seconds (the demo cooling is 10 minutes, the default is 24 hours) | not applicable |

## Cost per unit

| Action | Gas | QIE | USD |
|---|---|---|---|
| Seal one name (batch of 50) | 157,634 | 0.000177 | $0.000030 |
| Pay one line | 89,883 | 0.000101 | $0.000017 |
| Hold one line | 238,225 | 0.000268 | $0.000045 |
| Release a hold (countersign) | 243,759 | 0.000274 | $0.000047 |
| Refund a hold (cancel) | 55,290 | 0.000062 | $0.000011 |

## What is not proven here

- The real QIE Wallet extension was not used for these transactions. They were signed by the owner's keys directly. The extension pass is a separate checklist item in [EVIDENCE.md](EVIDENCE.md).
- A stale oracle, a malformed record and an expired name are proven on a fork and in unit tests, not on mainnet.
- The unattended keeper run from GitHub Actions is a separate item and is not counted above.
