# Muster

[![Live app](https://img.shields.io/badge/live%20app-muster-5B3FD6)](https://muster-kinnoskis-projects.vercel.app) [![CI](https://github.com/0xkinno/muster/actions/workflows/ci.yml/badge.svg)](https://github.com/0xkinno/muster/actions/workflows/ci.yml) [![Licence: MIT](https://img.shields.io/badge/licence-MIT-1E7564)](LICENSE)

**Every payday, a roll call. Stablecoin payroll paid to QIE ID names, held the moment a name changes hands.**

![Muster landing page](docs/screenshots/landing-1440.png)

Muster pays freelancers in QUSDC by their `.qie` names. Before any pay leaves, the contract reads QIE ID itself and compares each name with what the payer confirmed. A name whose owner or payout address has changed is held, and released only when the payee countersigns from their old wallet or the payer reconfirms after a cooling period.

| | |
|---|---|
| **Live app** | [https://muster-kinnoskis-projects.vercel.app](https://muster-kinnoskis-projects.vercel.app) |
| **For judges, 60 seconds, no wallet** | [https://muster-kinnoskis-projects.vercel.app/judge](https://muster-kinnoskis-projects.vercel.app/judge) |
| **Demo video** | [Watch the 2 minute 50 second demo on YouTube](https://youtu.be/0FJ25VEJo_A) |
| **Contract, verified on the explorer** | [MusterPayroll `0xb59f...13b6`](https://mainnet.qie.digital/address/0xb59f49ed22d04336ed512f4225667a77d06813b6) on QIE Mainnet |
| **Track** | 01 DeFi & Financial Infrastructure, stablecoin payroll |
| **Measured on mainnet** | 11 runs, 20 lines paid, 7 held, **0 paid to a changed name** |

## See it

<table>
  <tr>
    <td width="50%"><b>The payer runs payroll</b><br><img src="docs/screenshots/readme-run.png" alt="The run receipt after a payroll run" width="100%"></td>
    <td width="50%"><b>A changed name is held</b><br><img src="docs/screenshots/readme-held.png" alt="A held pay with the sealed and observed addresses side by side" width="100%"></td>
  </tr>
  <tr>
    <td width="50%"><b>The payee moves their pay in one tap</b><br><img src="docs/screenshots/readme-payee.png" alt="The payee view with pay waiting to be moved" width="100%"></td>
    <td width="50%"><b>Check any name, no wallet</b><br><img src="docs/screenshots/readme-seal.png" alt="The seal card for a .qie name, read live from QIE Mainnet" width="100%"></td>
  </tr>
</table>

The first three screens were captured on a local fork of QIE Mainnet running the same contracts. The fourth is live from mainnet.

## The 25th, 16:40

Thandi runs finance at a twelve person design studio in Cape Town. On the 25th she pays nine freelancers in five countries. At 16:40 a message arrives: *new wallet, pay me here.* Nothing about it looks wrong, and she wants the books closed before she leaves. The risk she faces is documented below.

Today a person copies an address from a spreadsheet and hopes. In banking the fix already exists: payment providers in the euro area must now check a payee's name before money moves. Crypto payroll has nothing like it. Muster pays people by their QIE ID, and before any pay leaves, the contract asks the name: are you still who Thandi confirmed?

| What is true | Source |
|---|---|
| Business email compromise cost $2.77 billion in reported US losses in 2024 | [FBI IC3 2024 Internet Crime Report](https://www.ic3.gov/AnnualReport/Reports/2024_IC3Report.pdf) |
| "Payroll diversion" is a named FBI scheme, and the FBI's advice is to apply heightened scrutiny to changed direct deposit details | [FBI alert I-091818-PSA](https://www.ic3.gov/PSA/2018/PSA180918) |
| Verification of Payee is mandatory for euro area banks from 9 October 2025 | [ECB, Instant Payments Regulation](https://www.ecb.europa.eu/paym/retail/instant_payments/html/instant_payments_regulation.en.html) |
| 270 million address poisoning attempts were measured across two years, with at least $83.8 million lost | [USENIX Security 2025](https://www.usenix.org/conference/usenixsecurity25/presentation/tsuchiya) |

## What Muster does

1. **Seal once.** The payer confirms each payee. The contract reads the owner and the payout address from QIE ID and stores them. The values are read on chain, never typed in, so no page can fake them.
2. **Pay by name.** One signed run pays every line. Inside the same transaction the contract reads each name again and compares it with the seal.
3. **Hold if changed.** A name that moved is not paid. The money waits in escrow with a plain reason: the record changed, the owner changed, the name no longer resolves, or it was never sealed.
4. **Release, or refuse.** The real payee countersigns from the wallet that was confirmed, which is their own legal act. Or the payer reconfirms after a cooling period, having called them. Or the payer cancels and is refunded exactly.

A payroll run also produces what an accountant already uses: a payslip PDF for each payee, a CSV, and an ISO 20022 `pain.001.001.09` payment file.

### What it will not do

| Muster will not | How it is enforced |
|---|---|
| Pay a name whose owner or payout address differs from what the payer confirmed | the decision in [MusterPayroll.sol:382](https://github.com/0xkinno/muster/blob/main/contracts/src/MusterPayroll.sol#L382) |
| Let anyone, the owner included, move held funds | the only exits are [MusterPayroll.sol:423](https://github.com/0xkinno/muster/blob/main/contracts/src/MusterPayroll.sol#L423), [MusterPayroll.sol:441](https://github.com/0xkinno/muster/blob/main/contracts/src/MusterPayroll.sol#L441) and [MusterPayroll.sol:457](https://github.com/0xkinno/muster/blob/main/contracts/src/MusterPayroll.sol#L457) |
| Pay a fee on holds, releases or refunds, or charge more than 0.5% | [MusterPayroll.sol:679](https://github.com/0xkinno/muster/blob/main/contracts/src/MusterPayroll.sol#L679) and fee taken only on paid lines |
| Use the oracle to decide a payout | the oracle is read only in [MusterPayroll.sol:293](https://github.com/0xkinno/muster/blob/main/contracts/src/MusterPayroll.sol#L293) |
| Trust a reverse name | [MusterPayroll.sol:662](https://github.com/0xkinno/muster/blob/main/contracts/src/MusterPayroll.sol#L662) is a view and nothing calls it to decide |
| Accept a token that keeps part of a transfer | [MusterPayroll.sol:343](https://github.com/0xkinno/muster/blob/main/contracts/src/MusterPayroll.sol#L343) checks the balance change |
| Revert because QIE ID misbehaves | [QieIdLens.sol:150](https://github.com/0xkinno/muster/blob/main/contracts/src/lib/QieIdLens.sol#L150) reads every record without reverting |
| Let a keeper do anything but start a run you signed | [MusterPayroll.sol:544](https://github.com/0xkinno/muster/blob/main/contracts/src/MusterPayroll.sol#L544) takes only an id |

## Explore in two minutes

| Step | Where |
|---|---|
| Type your own `.qie` name and see exactly what Muster would seal | [/check](https://muster-kinnoskis-projects.vercel.app/check) |
| Open the recorded runs and every transaction | [/proof](https://muster-kinnoskis-projects.vercel.app/proof) |
| Open a refused transaction on the explorer and read the revert | [Refusals](#refusals-on-the-explorer) |
| Read the verified contract | [Explorer](https://mainnet.qie.digital/address/0xb59f49ed22d04336ed512f4225667a77d06813b6) |
| Get a real 0.01 QUSDC to your own name from the capped demo float | [/check](https://muster-kinnoskis-projects.vercel.app/check), then "Pay 0.01 QUSDC to this name" ([Payday for judges](#payday-for-judges)) |
| Reproduce every scenario on a local fork, no keys, no money | `make proof-local` ([Run it](#run-it)) |
| Ask the read-only MCP door whether a payee still checks out | [`/api/mcp`](https://muster-kinnoskis-projects.vercel.app/api/mcp) |

## Payday for judges

A small demo float lets anyone feel the product with their own name. On the check page, tap **Pay 0.01 QUSDC to this name**. [`JudgePayday`](https://mainnet.qie.digital/address/0x7ada24294b55e5d15137a95680382d9ac7b0f7dc) reads your name on QIE ID and pays whatever address it shows right now, so the person who owns the name is the one who receives it. It is permissionless, one claim per name, 25 claims in total, 0.01 QUSDC each: at most 0.25 QUSDC can ever leave. A relayer that holds only gas submits the call, so no server holds funds. It is a labelled demo, not part of payroll.

## How it works

```mermaid
flowchart LR
  subgraph People
    T["Thandi, payer<br/>QIE Wallet"]
    U["Tunde, payee<br/>tunde.qie"]
    J["Judge<br/>no wallet needed"]
  end
  subgraph QIE["QIE Mainnet, chain 1990"]
    M["MusterPayroll"]
    R["QIE ID registries<br/>owner of a name"]
    D["QIE ID record stores<br/>payout address"]
    Q["QUSDC"]
    X["QIEDEX router"]
    O["QIE Oracle QIE/USDT"]
  end
  W["Muster web app<br/>reads the chain, prepares transactions"]
  K["Keeper, GitHub Actions<br/>starts signed schedules only"]
  T -- "seal names, sign runs, reconfirm or cancel" --> M
  U -- "countersign a new wallet" --> M
  M -- "read owner" --> R
  M -- "read payout address" --> D
  M -- "pay or escrow" --> Q
  M -- "fund from QIE" --> X
  M -- "bound the swap" --> O
  K -- "runStanding(id)" --> M
  J --> W
  T --> W
  U --> W
  W -- "eth_call, getLogs" --> M
```

```mermaid
sequenceDiagram
  autonumber
  participant T as Thandi (payer wallet)
  participant M as MusterPayroll
  participant ID as QIE ID (registry and record store)
  participant Q as QUSDC
  participant U as Tunde (payee)
  T->>M: pay(names, amounts, ref)
  M->>Q: transferFrom(Thandi, Muster, total)
  loop each line
    M->>ID: owner(name), payout address(name)
    alt matches Thandi's seal
      M->>Q: transfer(sealed address, amount)
    else changed, expired, unresolved or unsealed
      M->>M: open a hold with a reason
    end
  end
  alt Tunde really changed wallets
    U->>M: countersign(holdId) from his sealed wallet
    M->>Q: transfer(new address, amount), reseal
  else Thandi called Tunde and is sure
    T->>M: reconfirm(holdId) after the cooling period
  else it was a diversion attempt
    T->>M: cancel(holdId), refund to Thandi
  end
```

The whole idea in one picture: the contract compares two reads of the same name. The values are illustrative.

```
   at seal time                       on payday, inside the pay transaction
   ------------                       --------------------------------------
   tunde.qie                          tunde.qie
     owner   0x7a3c...91                owner   0x7a3c...91      same
     pays to 0x7a3c...91                pays to 0xB4d0...f2      CHANGED
        |                                  |
        +----------- compare ------------->+
                                           |
                    owner and address both equal  ->  pay the sealed address
                    anything else                 ->  hold, with the reason
```

## QIE, specifically

| Component | Job | Where | Status |
|---|---|---|---|
| QIE ID | Decides every payout. Registries give the owner, record stores the payout address, read inside the paying transaction. The reverse resolver is read only as a claim. | [QieIdLens.sol:52](https://github.com/0xkinno/muster/blob/main/contracts/src/lib/QieIdLens.sol#L52) | live |
| QUSDC | The unit of pay. Exact 6 decimal accounting, fee-on-transfer refused, escrow for holds. | [MusterPayroll.sol:343](https://github.com/0xkinno/muster/blob/main/contracts/src/MusterPayroll.sol#L343) | live |
| QIEDEX | Funds a run from QIE in the same transaction with an exact-output swap. | [MusterPayroll.sol:317](https://github.com/0xkinno/muster/blob/main/contracts/src/MusterPayroll.sol#L317) | live |
| QIE Oracle | Bounds the swap and refuses a stale price. Payouts never read it. | [MusterPayroll.sol:302](https://github.com/0xkinno/muster/blob/main/contracts/src/MusterPayroll.sol#L302) | live |
| QIE Wallet | First wallet in the app: EIP-6963 discovery by rdns, add-network payload, gas estimate workaround. | [useWallet.tsx:10](https://github.com/0xkinno/muster/blob/main/web/src/hooks/useWallet.tsx#L10) | live |
| QIE Wallet MCP | The check page asks QIE's own Wallet MCP where a name points and compares it with Muster's answer, live. Muster also runs its own read-only MCP door for agents. | [compare.ts:14](https://github.com/0xkinno/muster/blob/main/web/api/compare.ts#L14) | live |
| QIE Explorer | Source verified on Blockscout so judges can read it. Every transaction in the app links to it. | [chain.ts:28](https://github.com/0xkinno/muster/blob/main/web/src/lib/chain.ts#L28) | live |

**Not used, so not claimed:** QIE Pass. It has no public contract or API that a third party can read.

One design choice comes straight from QIE's own Snap notes: no cache, because a stale address can send funds to the wrong place. Muster reads QIE ID inside the paying transaction, every time. It also found that QIE's own readers can disagree about a name (see [Notes for the QIE team](#notes-for-the-qie-team)), so the seal pins the answer.

## Proof on mainnet

Fifteen scenarios were written down with their expected results before any ran, then executed on QIE Mainnet with the owner's own wallets. Where a scenario moves money it was run through Muster and through a deliberately naive contract that pays whatever a name points to now ([`0xd5e392614d1bfc08e7f0f44e2ae117332dcc3b01`](https://mainnet.qie.digital/address/0xd5e392614d1bfc08e7f0f44e2ae117332dcc3b01)). 14 of 14 runnable scenarios matched the prediction; the fifteenth, a name changing owner, cannot be staged on mainnet and is modelled on a fork. 30 transactions, 0.25 QUSDC moved, 0.0069 QIE of gas. Every transaction was re-read from the chain when this file was built.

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

### Refusals on the explorer

4 transactions were sent on purpose and refused by the contract. Each reason below was decoded by replaying the transaction as a call at the block before it.

| Reason (decoded) | What was tried | Transaction |
|---|---|---|
| `NotSealedAddress` | Countersign attempted by a wallet that is not the sealed address | [open on the explorer](https://mainnet.qie.digital/tx/0x56d883b3334fe2d58033976863029d5f4de04c9e6efedd039fb7f540969af7e2) |
| `NameMovedAgain` | The name moves again between hold and countersign | [open on the explorer](https://mainnet.qie.digital/tx/0x7055d179992399fa57ae3550be4ec2d745bd6ae30f068c0fa6e535742527685a) |
| `CoolingNotOver` | Reconfirm before cooling ends | [open on the explorer](https://mainnet.qie.digital/tx/0xe6d862032436f009eba5778dc7a3ad1148466d454d63130ded2cbe710b127530) |
| `NameNotResolvable` | A name that does not resolve is refused at seal | [open on the explorer](https://mainnet.qie.digital/tx/0x219f6cb5a970f197f037c661c8199e7095537f779bf5a406d52a2bba9750f921) |

### Both error directions

A payroll check can fail two ways: it can let a wrong pay through, or it can delay a right one. Both are measured.

| Direction | Muster | Naive pay-to-name contract |
|---|---|---|
| Wrong pays prevented: runs with a changed name | 3 runs, **0 paid to the changed address** | 2 runs, **2 paid to the changed address** |
| Legitimate changes delayed: payee really moved wallets, released by countersign | 22 seconds from hold to release | not applicable |
| Legitimate changes delayed: released by the payer after the cooling period | 630 seconds (the demo cooling is 10 minutes, the default is 24 hours) | not applicable |

### Cost per unit

Gas measured on a fork running the live QIE ID contracts, converted at the mainnet gas price and the oracle's QIE price at run time. Paying a line costs $0.000017.

| Action | Gas | QIE | USD |
|---|---|---|---|
| Seal one name (batch of 50) | 157,634 | 0.000177 | $0.000030 |
| Pay one line | 89,883 | 0.000101 | $0.000017 |
| Hold one line | 238,225 | 0.000268 | $0.000045 |
| Release a hold (countersign) | 243,759 | 0.000274 | $0.000047 |
| Refund a hold (cancel) | 55,290 | 0.000062 | $0.000011 |

### Public QIE ID data

Of 2,051 public QIE ID names read on mainnet (851 paid, 1,200 free), 520 (25.4%) have only the mint-time currency record, so QIE's Snap and QIE's Wallet MCP can return different addresses for them. 59 of the 378 paid names with a record event had their payout record changed at least once. Free-name records leave no event at all, so for them no history can be recovered from the chain. Method and results: [docs/FINDINGS.md](docs/FINDINGS.md).

## How this maps to the judging criteria

The hackathon publishes its weights. Where to look for each:

| Criterion | Weight | Where to look |
|---|---|---|
| Innovation | 30% | QIE ID is the decision point of a payment, not a label shown next to an address. The payer's confirmation (the seal), a hold when a name moves, and the payee's own countersign form a closed human loop, the on-chain counterpart of the Verification of Payee check banks now run. See [How it works](#how-it-works) and the [proof against a naive contract](#proof-on-mainnet). |
| Technical quality | 25% | 196 contract tests (unit, fuzz, invariant, and 14 against live QIE contracts), 99.23% line and 98.08% branch coverage on the main contract, Slither run with every result triaged, mutation testing at 99.3%, no Cancun opcodes, 19.1 KB. [Engineering you can check](#engineering-you-can-check). |
| User experience | 15% | One screen to run payroll, one tap for a payee to move pay, a held pay explained in one sentence, payslips and an accountant's file as outputs. 44 browser checks drive the real UI. 202 layout checks, 0 accessibility violations, largest paint 912 ms. |
| Mainnet integration | 15% | Deployed and verified on QIE Mainnet. Seven QIE components, each doing a job, each with a file and line. Fork tests run against the live QIE ID, QUSDC, QIEDEX and oracle contracts. |
| Business potential | 15% | Payroll repeats monthly by nature, so recurring users and monthly usage, two of QIE's own milestone types, are built in. Every payee needs a `.qie` name, so each run pulls people into QIE ID, QIE Wallet and QUSDC. [MILESTONES.md](MILESTONES.md). |

The site's own five criteria are covered in [JUDGE.md](JUDGE.md).

## Engineering you can check

| Check | Result |
|---|---|
| Contract tests | 196 pass: 182 unit, fuzz and invariant, 14 fork |
| Invariant | the contract's QUSDC balance equals the open holds plus accrued fees, over 512 runs of 128 random actions |
| Coverage, `MusterPayroll.sol` | 99.23% of lines, 98.08% of branches |
| Static analysis, Slither | 15 results (1 high, 8 medium, 4 low, 2 informational), each read and triaged, none exploitable: [docs/ASSURANCE.md](docs/ASSURANCE.md) |
| Mutation testing | 140 of 249 mutants of the main contract. The first pass killed 118 (84.3%), showed 9 gaps in the tests, and 10 new tests brought it to 139 killed (99.3%). The 1 survivor is an equivalent mutant. |
| Web unit tests | 23 pass |
| Browser end to end, Playwright Chromium | 44 checks: add network, connect, seal, run, hold, reconfirm, countersign, cancel, QIE-funded run, standing payroll, downloads, disconnect, mobile |
| Layout and accessibility gates | 202 checks across 7 viewports and 7 pages, 0 axe WCAG 2.2 AA violations |
| Wallet gas workaround | every transaction the mock QIE Wallet received carried explicit gas |

The browser test uses a mock QIE Wallet announced over EIP-6963 that reproduces the real extension's habit of dropping the sender when it estimates gas. A real-extension pass on mainnet is on the [owner's checklist](docs/EVIDENCE.md).

## What is live, built, and deliberately absent

| Tier | What |
|---|---|
| **Observed on QIE Mainnet** | Seal, pay by name, hold on a changed record, countersign, reconfirm after cooling, cancel with exact refund, refusal of a non-sealed countersign, a moved name and an early reconfirm, an unresolvable name at seal, an unsealed payer, a QIE-funded run through QIEDEX inside the oracle bound, a standing run triggered by a keeper wallet |
| **Built and tested, not observed on mainnet** | A name changing owner (QIE ID has no transfer, so it is modelled on a fork and in unit tests), an expired free name, a malformed record, a stale oracle refusal, an unattended keeper run from GitHub Actions |
| **Deliberately absent** | QIE Pass, any server that holds funds or decides anything, upgradeable contracts, a fee (set to zero, capped at 0.5%), AI in the product, a payout gated by a price feed, name transfer |

## Recovery

| What goes wrong | What happens |
|---|---|
| Payer wallet is lost | Open holds cannot be cancelled by anyone else. Seals stay but only that wallet can pay. Holds are small by design and the payee can still countersign to release pay. |
| Payee wallet is lost | The payee cannot countersign. The payer reconfirms after the cooling period, having confirmed the new address with the person. |
| An RPC is down | The app rotates through four public QIE RPCs on network errors only, and says so. A revert is never retried elsewhere. |
| The oracle is stale | A QIE-funded run is refused with a sentence. Payroll in QUSDC, holds, releases and refunds never read the oracle. |
| The keeper is down | A standing run in its window can be started by anyone. A missed slot is skipped, never paid late and never paid twice. |
| QIE ID's record store reverts or expires a name | The name reads as unresolved and the pay is held. It is never paid to a guess. |

## Traction and the next 90 days

QIE pays half of each prize against three traction milestones in 90 days. Payroll is monthly by nature, so the milestones that matter most are built in: recurring payers, payees holding a `.qie` name, and monthly runs. The plan, mapped to QIE's own milestone types, is in [MILESTONES.md](MILESTONES.md). On-chain today: 3 distinct addresses paid, 0 of them outside the team wallets. Traction counts exclude the team wallets and show them separately.

## Notes for the QIE team

Written as help, from a build on QIE ID. Full report: [docs/FINDINGS.md](docs/FINDINGS.md).

- QIE's Snap reads the metadata keys `evm` then `qie`. The Wallet MCP reads the `qie` currency record. After an owner maps a new wallet they can return different addresses for one name.
- Free-name record changes emit no event, so their history cannot be recovered.
- The registries expose no transfer and no user-callable burn, so a payee who loses a wallet cannot move a name.
- viem's gas estimate for contract calls came back at about half of what the call needed on QIE Mainnet (21,596 against 46,961 for an ERC-20 approve), which made transactions run out of gas until the raw `eth_estimateGas` answer was used.

## Run it

```bash
git clone https://github.com/0xkinno/muster && cd muster
make install
make test           # contract tests
make proof-local    # S1 to S15 on a fresh fork of QIE Mainnet, no keys, no money
```

```bash
./scripts/e2e.sh                       # the browser test, on a fork
node scripts/gates.mjs                 # layout and accessibility gates
node scripts/facts.mjs                 # rebuild docs/FACTS.json from the chain
node scripts/readme.mjs                # rebuild this README from FACTS
```

Web app: `cd web && npm run dev`. Environment variables for deployment: `VITE_CHAIN`, `VITE_MUSTER_ADDRESS`, `VITE_DEPLOY_BLOCK`, `QIE_RPC`, `TEAM_WALLETS`. No server holds a key.

## Repository map

```
contracts/   Foundry project: MusterPayroll, JudgePayday, QieIdLens, tests, fork tests, deploy script
web/         Vite, React, TypeScript, Tailwind, viem; api/ holds the serverless functions and the MCP door
scripts/     probe, proof, facts, readme, gates, e2e, keeper, sweep, fork tooling
docs/        EVIDENCE, PROOF, ASSURANCE, FINDINGS, WALKTHROUGH, WIRING, FACTS.json, recorded runs, screenshots
```

## Docs

[EVIDENCE](docs/EVIDENCE.md), [PROOF](docs/PROOF.md), [FINDINGS](docs/FINDINGS.md), [WALKTHROUGH](docs/WALKTHROUGH.md), [WIRING](docs/WIRING.md), [RISK](RISK.md), [JUDGE](JUDGE.md), [MILESTONES](MILESTONES.md), [PITCH](PITCH.md), [DESIGN](DESIGN.md), [QIE_SURFACE](QIE_SURFACE.md), [PLATFORM_PROBE](PLATFORM_PROBE.md).

## Disclosures

- Built with AI assistance. The owner reviewed the code and can explain every function; see [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md). No model runs inside the product.
- No prior Muster code existed. Libraries used: OpenZeppelin Contracts 5.1, forge-std, viem, React, Tailwind, Framer Motion.
- QUSDC's issuer can burn tokens from any address, including Muster's escrow. QIE's admin key can rewrite any name record. Muster catches the second and discloses the first.

## Licence

MIT. See [LICENSE](LICENSE).
