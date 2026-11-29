# Muster

[![Live app](https://img.shields.io/badge/live%20app-muster-5B3FD6)]({{LIVE}}) [![CI](https://github.com/0xkinno/muster/actions/workflows/ci.yml/badge.svg)](https://github.com/0xkinno/muster/actions/workflows/ci.yml) [![Licence: MIT](https://img.shields.io/badge/licence-MIT-1E7564)](LICENSE)

**Every payday, a roll call. Stablecoin payroll paid to QIE ID names, held the moment a name changes hands.**

![Muster landing page](docs/screenshots/landing-1440.png)

Muster pays freelancers in QUSDC by their `.qie` names. Before any pay leaves, the contract reads QIE ID itself and compares each name with what the payer confirmed. A name whose owner or payout address has changed is held, and released only when the payee countersigns from their old wallet or the payer reconfirms after a cooling period.

| | |
|---|---|
| **Live app** | [{{LIVE}}]({{LIVE}}) |
| **For judges, 60 seconds, no wallet** | [{{LIVE}}/judge]({{LIVE}}/judge) |
| **Demo video** | {{VIDEO}} |
| **Contract, verified on the explorer** | [MusterPayroll `{{MUSTER_SHORT}}`](https://mainnet.qie.digital/address/{{MUSTER}}) on QIE Mainnet |
| **Track** | 01 DeFi & Financial Infrastructure, stablecoin payroll |
| **Measured on mainnet** | {{RUNS}} runs, {{PAID_LINES}} lines paid, {{HOLDS}} held, **{{PAID_TO_CHANGED}} paid to a changed name** |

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

{{TABLE_WONTDO}}

## Explore in two minutes

| Step | Where |
|---|---|
| Type your own `.qie` name and see exactly what Muster would seal | [/check]({{LIVE}}/check) |
| Open the recorded runs and every transaction | [/proof]({{LIVE}}/proof) |
| Open a refused transaction on the explorer and read the revert | [Refusals](#refusals-on-the-explorer) |
| Read the verified contract | [Explorer](https://mainnet.qie.digital/address/{{MUSTER}}) |
| Get a real 0.01 QUSDC to your own name from the capped demo float | [/check]({{LIVE}}/check), then "Pay 0.01 QUSDC to this name" ([Payday for judges](#payday-for-judges)) |
| Reproduce every scenario on a local fork, no keys, no money | `make proof-local` ([Run it](#run-it)) |
| Ask the read-only MCP door whether a payee still checks out | [`/api/mcp`]({{LIVE}}/api/mcp) |

## Payday for judges

A small demo float lets anyone feel the product with their own name. On the check page, tap **Pay 0.01 QUSDC to this name**. [`JudgePayday`](https://mainnet.qie.digital/address/{{PAYDAY}}) reads your name on QIE ID and pays whatever address it shows right now, so the person who owns the name is the one who receives it. It is permissionless, one claim per name, 25 claims in total, 0.01 QUSDC each: at most 0.25 QUSDC can ever leave. A relayer that holds only gas submits the call, so no server holds funds. It is a labelled demo, not part of payroll.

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

{{TABLE_SURFACE}}

**Not used, so not claimed:** QIE Pass. It has no public contract or API that a third party can read.

One design choice comes straight from QIE's own Snap notes: no cache, because a stale address can send funds to the wrong place. Muster reads QIE ID inside the paying transaction, every time. It also found that QIE's own readers can disagree about a name (see [Notes for the QIE team](#notes-for-the-qie-team)), so the seal pins the answer.

## Proof on mainnet

Fifteen scenarios were written down with their expected results before any ran, then executed on QIE Mainnet with the owner's own wallets. Where a scenario moves money it was run through Muster and through a deliberately naive contract that pays whatever a name points to now ([`{{NAIVE}}`](https://mainnet.qie.digital/address/{{NAIVE}})). {{SCEN_MATCHED}} of {{SCEN_RUN}} runnable scenarios matched the prediction; the fifteenth, a name changing owner, cannot be staged on mainnet and is modelled on a fork. {{TXS}} transactions, {{MOVED}} QUSDC moved, {{GAS_QIE}} QIE of gas. Every transaction was re-read from the chain when this file was built.

{{TABLE_SCENARIOS}}

### Refusals on the explorer

{{REFUSALS}} transactions were sent on purpose and refused by the contract. Each reason below was decoded by replaying the transaction as a call at the block before it.

{{TABLE_REFUSALS}}

### Both error directions

A payroll check can fail two ways: it can let a wrong pay through, or it can delay a right one. Both are measured.

{{TABLE_ERRORS}}

### Cost per unit

Gas measured on a fork running the live QIE ID contracts, converted at the mainnet gas price and the oracle's QIE price at run time. Paying a line costs {{PAID_LINE_USD}}.

{{TABLE_COST}}

### Public QIE ID data

{{FINDINGS_HEADLINE}} Method and results: [docs/FINDINGS.md](docs/FINDINGS.md).

## How this maps to the judging criteria

The hackathon publishes its weights. Where to look for each:

| Criterion | Weight | Where to look |
|---|---|---|
| Innovation | 30% | QIE ID is the decision point of a payment, not a label shown next to an address. The payer's confirmation (the seal), a hold when a name moves, and the payee's own countersign form a closed human loop, the on-chain counterpart of the Verification of Payee check banks now run. See [How it works](#how-it-works) and the [proof against a naive contract](#proof-on-mainnet). |
| Technical quality | 25% | {{T_CONTRACT}} contract tests (unit, fuzz, invariant, and {{T_FORK}} against live QIE contracts), {{COV_L}}% line and {{COV_B}}% branch coverage on the main contract, Slither run with every result triaged, mutation testing at {{MUT_PCT}}%, no Cancun opcodes, {{SIZE_KB}} KB. [Engineering you can check](#engineering-you-can-check). |
| User experience | 15% | One screen to run payroll, one tap for a payee to move pay, a held pay explained in one sentence, payslips and an accountant's file as outputs. {{T_E2E}} browser checks drive the real UI. {{T_GATES}} layout checks, {{AXE}} accessibility violations, largest paint {{LCP}} ms. |
| Mainnet integration | 15% | Deployed and verified on QIE Mainnet. Seven QIE components, each doing a job, each with a file and line. Fork tests run against the live QIE ID, QUSDC, QIEDEX and oracle contracts. |
| Business potential | 15% | Payroll repeats monthly by nature, so recurring users and monthly usage, two of QIE's own milestone types, are built in. Every payee needs a `.qie` name, so each run pulls people into QIE ID, QIE Wallet and QUSDC. [MILESTONES.md](MILESTONES.md). |

The site's own five criteria are covered in [JUDGE.md](JUDGE.md).

## Engineering you can check

| Check | Result |
|---|---|
| Contract tests | {{T_CONTRACT}} pass: {{T_OFFLINE}} unit, fuzz and invariant, {{T_FORK}} fork |
| Invariant | the contract's QUSDC balance equals the open holds plus accrued fees, over 512 runs of 128 random actions |
| Coverage, `MusterPayroll.sol` | {{COV_L}}% of lines, {{COV_B}}% of branches |
| Static analysis, Slither | {{SL_N}} results ({{SL_H}} high, {{SL_M}} medium, {{SL_L}} low, {{SL_I}} informational), each read and triaged, none exploitable: [docs/ASSURANCE.md](docs/ASSURANCE.md) |
| Mutation testing | {{MUT_TESTED}} of {{MUT_GEN}} mutants of the main contract. The first pass killed {{MUT_FIRST}} ({{MUT_FIRST_PCT}}%), showed {{MUT_GAPS}} gaps in the tests, and {{MUT_TESTS_ADDED}} new tests brought it to {{MUT_KILLED}} killed ({{MUT_PCT}}%). The {{MUT_SURV}} survivor is an equivalent mutant. |
| Web unit tests | {{T_WEB}} pass |
| Browser end to end, Playwright Chromium | {{T_E2E}} checks: add network, connect, seal, run, hold, reconfirm, countersign, cancel, QIE-funded run, standing payroll, downloads, disconnect, mobile |
| Layout and accessibility gates | {{T_GATES}} checks across 7 viewports and 7 pages, {{AXE}} axe WCAG 2.2 AA violations |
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

QIE pays half of each prize against three traction milestones in 90 days. Payroll is monthly by nature, so the milestones that matter most are built in: recurring payers, payees holding a `.qie` name, and monthly runs. The plan, mapped to QIE's own milestone types, is in [MILESTONES.md](MILESTONES.md). On-chain today: {{PEOPLE}} distinct addresses paid, {{ORGANIC}} of them outside the team wallets. Traction counts exclude the team wallets and show them separately.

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
