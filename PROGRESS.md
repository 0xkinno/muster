# PROGRESS

Updated 2026-11-28. Deadline 23:59 CET on 30 November 2026.

## Done and verified

| Phase | What | Evidence |
|---|---|---|
| 0 | Repo, authorship guardrails (author and committer 0xkinno only), rules extract with the live FAQ and judging weights | `RULES_EXTRACT.md`, commit history |
| 1 | Platform probe on mainnet, seven open questions answered | `PLATFORM_PROBE.md`, `docs/runs/probe-*.json` |
| 2 | Contracts: `MusterPayroll`, `QieIdLens`, `AddrParse`, `QieName`, naive fixture. 176 tests, 99.2% line and 98.1% branch coverage on the main contract, no Cancun opcodes, 19.1 KB | `docs/runs/coverage-*.txt`, `docs/FACTS.json` |
| 3 | Local fork flow, `make proof-local` reproduces S1 to S15 | `scripts/proof.mjs` |
| 4 | Mainnet deploy, both contracts verified. 15 scenarios: 14 run on mainnet and matched, S7 modelled on a fork. 30 transactions, 4 decoded refusals | `docs/FACTS.json`, `docs/PROOF.md` |
| 4B | ABI export and CI drift check, deployments config, wiring table, one write hook, chunked log reads | `docs/WIRING.md` |
| 5 to 7 | Web app: landing, check, payer app, payee view, public pay page, proof, judge, findings, guided tour, API, MCP door | live site |
| 6, 7 | Design system, two logged design passes, layout and accessibility gates | `DESIGN.md`, `docs/design-changes-*.md` |
| 9 | Real-data findings run and written up | `docs/FINDINGS.md`, `docs/runs/findings-*.json` |
| 10 | 44 browser checks on a fork with a mock QIE Wallet | `scripts/e2e.mjs` |
| 12 | README, PROOF and EVIDENCE generated from FACTS; WALKTHROUGH, RISK, JUDGE, MILESTONES, PITCH, DESIGN, MCP, SUBMISSION drafted | CI checks the generated files |

## Live

- Site: https://muster-kinnoskis-projects.vercel.app (gates against the live URL: 202 checks, 0 failures, 0 axe violations, largest paint 912 ms)
- MusterPayroll `0xb59f49ed22d04336ed512f4225667a77d06813b6`, NaivePayroll `0xd5e392614d1bfc08e7f0f44e2ae117332dcc3b01`, both verified
- Keeper demo schedule signed on mainnet: 0.01 QUSDC to nqdrv76583.qie, hourly, three runs, first window opens 2026-11-28 18:22 UTC

## Waiting on the owner

1. Done: the GitHub Actions secret `KEEPER_KEY` is set and the hourly workflow runs. An unattended on-chain standing run has not been observed yet, so it stays under "built and tested, not observed" in the README. Also done: `DEMO_RELAY_KEY` is set on Vercel (Sensitive, Production) and the site redeployed, so the payday button on the Check page can relay.
2. Done: the real QIE Wallet extension pass on mainnet, 7 transactions, recorded in `docs/EVIDENCE.md`.
3. Real payees for traction: five to ten people with a `.qie` name, 0.01 to 0.05 QUSDC each.
4. Done: demo video published at https://youtu.be/0FJ25VEJo_A, and the submission was made by the owner. Remaining: demo week.

## Assurance, 29 Nov 2026

Slither: 15 results, all triaged, none exploitable, contract unchanged. Mutation testing: 140 of 249 mutants, first pass 84.3%, nine gaps found, ten tests added, final 99.3% with one equivalent survivor. Contract tests now 196 (182 offline, 14 fork). Details in `docs/ASSURANCE.md`.

## Measured

- Deploy gas: 4.36M for `MusterPayroll`, 1.2M for the naive fixture, about 0.0066 QIE together.
- A paid line costs 89,883 gas, under two thousandths of a cent. A held line 238,225. A seal 157,634.
- Campaign: 30 transactions, 0.25 QUSDC moved, 0.0069 QIE of gas.

## Decisions on record

- Cooling bounds are 5 minutes to 7 days, default 24 hours, because the plan asked for both a 1 hour floor and a 10 minute demo cooling.
- `reconfirm` takes the address the payer saw. `countersign` and `reconfirm` take the name, so the contract stores no name strings.
- Free names are one per wallet, so the campaign used three wallets, each owning one name.
- The raw `eth_estimateGas` answer is used with a 30% margin, because viem's estimate under-reported on QIE Mainnet and four early transactions ran out of gas.
- The oracle staleness limit is 12 hours, from the measured gap between updates.
- Multicall3 is not deployed on QIE Mainnet, so reads use direct calls and chunked `getLogs`.
