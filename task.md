# task.md

Phases from MUSTER_BUILD_INSTRUCTION Section 14. A box is ticked only when the work is done and verified.


## Phase 0. Repo, identity, guardrails
- [ ] Create repo `0xkinno/muster` (public). `git config user.name "0xkinno"` and `user.email "<owner's GitHub noreply email>"`.
- [x] Add `.gitignore` (node_modules, out, cache, broadcast secrets, `.env*`, `reference/`).
- [x] Add `.claude/settings.json` with empty attribution, `.githooks/commit-msg`, and `.github/workflows/no-claude-attribution.yml` (Section 16). `git config core.hooksPath .githooks`.
- [x] Clone reference repos (Section 13) into `reference/`.
- [x] Write `RULES_EXTRACT.md` (Section 1 plus live FAQ answers via Playwright) and `reference/LANE_MAP.md` (re-run the GitHub search).

## Phase 1. Sponsor intel and platform probe (G1, G5)
- [x] `SPONSOR_INTEL.md` from Section 4 with links.
- [x] `scripts/probe.mjs`: chain id, block time, RPC 1 to 4 health, QUSDC decimals, QIEDEX `getAmountsIn` for 10 QUSDC, oracle `latestRoundData` and the max gap over the last 500 rounds, every QIE ID call in Section 4.3 against at least 5 known names (owner's names plus public ones found via the explorer), Blockscout ABI fetch for each QIE ID contract, event topics on QIE ID contracts.
- [x] `PLATFORM_PROBE.md` answering every question in 4.3 with the raw output file path. Decide the lens path (resolveMetadata vs resolveCurrency) from it.
- [ ] Tell the owner which `.qie` name type is on-chain (this drives Section 18 item 4).

## Phase 2. Contracts
- [x] Foundry project (`solc 0.8.24`, `evm_version = "shanghai"`, `via_ir = true`, fuzz 512).
- [x] `AddrParse`, `QieIdLens`, interfaces, `MusterPayroll` (Section 5.5), `NaivePayroll` fixture.
- [x] Unit, fuzz, invariant, fork tests (Section 5.6). `forge test` green, coverage report saved.
- [x] Opcode check script; gas per line measured; run size cap set from it.

## Phase 3. Local fork end to end
- [x] `make fork` (anvil fork, chain 31990), `make deploy-local`, `scripts/seed-local.mjs` that seals names, runs payroll, changes a record on the fork (impersonate the name owner with `anvil_impersonateAccount` and call the metadata setter found in G5), and produces holds.
- [x] `make proof-local` reproduces S1 to S15 on the fork with no keys and no money (the 10-minute judge path).

## Phase 4. Mainnet (ask the owner first; micro-spend rules in 17A)
- [x] Dry-run the exact deploy and the full campaign on the fork; print the measured gas and the QIE cost of every step and the total, and send it to the owner with the funding request.
- [x] Deploy `MusterPayroll` and the `NaivePayroll` fixture to mainnet with the Payer key; verify both on Blockscout; record addresses and deploy block in `contracts/deployments/1990.json`.
- [x] Run `scripts/proof.mjs` on mainnet (Section 9.1) with its hard caps on; write `docs/runs/proof-<date>.json`.
- [x] `scripts/facts.mjs` writes `docs/FACTS.json`; `PROOF.md` and `EVIDENCE.md` written from it.

## Phase 4B. Wire the deployed contract into the app (every function, end to end)
- [x] `scripts/export-abi.mjs` copies the compiled ABI from `contracts/out/` into `web/src/abi/muster.ts` (typed `as const`); CI fails if it drifts from the build.
- [x] `web/src/config/deployments.ts` reads `contracts/deployments/<chainId>.json` at build time (address, deploy block, QIE addresses); env vars only override. One switch `VITE_CHAIN` picks fork or mainnet.
- [x] A wiring table in `docs/WIRING.md`: every contract function and event, the screen and button that calls or shows it, the hook file, and the test that proves it. Rows: `seal`, `sealBatch`, `preview`, `pay`, `payWithQie`, `countersign`, `reconfirm`, `cancel`, `setStanding`, `runStanding`, `stopStanding`, `setCooling`, `approve` (QUSDC), and events `Sealed`, `Paid`, `Held`, `Countersigned`, `Reconfirmed`, `Cancelled`, `RunExecuted`, `StandingRun`. No row may be empty.
- [x] Each write goes through one `useMusterWrite` hook: simulate with the real sender, estimate with our own client, send with explicit gas (QIE Wallet workaround), wait for the receipt, decode events into UI state, decode errors into one sentence.
- [x] Each read uses `getLogs` (multicall is not possible: Multicall3 is not deployed on QIE Mainnet) and `getLogs` from the deploy block in chunks of at most 5,000 blocks with RPC rotation.
- [x] Playwright on the fork clicks every row of `WIRING.md` and asserts the chain state changed as expected (balance, hold status, seal). Then a read-only Playwright pass against mainnet checks every page loads real data from the deployed address with zero console errors.

## Phase 5. Web app core
- [x] Vite + React + TS + Tailwind + Framer Motion + viem scaffold; chain config; wallet (Section 7) with gas workaround; tx progress sheet; error decoder.
- [ ] `/check` (seal card for any name, live), `/app` payees, new run with preview, run receipt, holds, standing payroll; `/me` payee view; `/p/:name`.
- [x] Payslip PDF, CSV and pain.001 builders with tests.

## Phase 6. Design system and landing (Section 10)
- [x] `DESIGN.md`, fonts self-hosted, tokens, mark, wordmark, favicon, OG image.
- [x] Hero SVG and landing sections (8.1), capsule nav with wallet and power icon, hover glow cards, motion.
- [x] `gates.mjs` green on all viewports; screenshots saved; design pass 1 logged.

## Phase 7. Proof surfaces and judge door
- [x] `/proof` from FACTS, `/judge` walk, `/findings`, `/api/stats` live recompute, `/api/name/:n`.
- [x] Guided tour with render mode.
- [x] Design pass 2 logged.

## Phase 8. Unattended run
- [ ] `setStanding` used by the owner's payer wallet for a tiny monthly-style schedule (demo interval allowed, labelled); keeper workflow live; one run nobody started recorded with tx link.

## Phase 9. Findings and real data
- [x] `docs/FINDINGS.md` with pre-registered questions (commit hash), `scripts/findings.mjs` run, results dated, friction items (gas estimate, reverse name, free-vs-paid storage, oracle cadence) written as notes for the QIE team.

## Phase 10. Playwright end to end
- [x] Mock QIE Wallet provider (7.5) e2e on the fork: connect, add network, seal, run, hold, countersign, reconfirm, cancel, disconnect; mobile and desktop.
- [ ] Owner's real QIE Wallet checklist on mainnet (Section 18) recorded with tx links.

## Phase 11. MCP door and optional judge payday
- [x] `/api/mcp` read-only tools; documented with a Claude Code / Cursor config snippet.
- [ ] (Optional, owner approval) demo float and `/api/demo-pay` with caps.

## Phase 12. README and docs
- [x] README per Section 11; house-style check passes; numbers from FACTS only.
- [x] `WALKTHROUGH.md`, `RISK.md`, `JUDGE.md`, `MILESTONES.md`, `QIE_SURFACE.md`, `PITCH.md`.

## Phase 13. Real users and traction
- [ ] Owner onboards real payees (Section 18 item 10): each has a `.qie` name, is sealed, and is paid once (0.01 to 0.05 QUSDC). Count organic separately from `TEAM_WALLETS`.
- [ ] Publish the launch thread on X and a post in QIE's Telegram (owner approves text) for Community Choice.

## Phase 14. Red team (G9) and self-judge
- [ ] Five fresh judge agents (rubric, ten-minute, QIE maintainer, verifier, skeptic) on the deployed URL only (V5 Appendix B); `REDTEAM_LOG.md`; fix and repeat until a clean round.
- [ ] Self-judge table in `PROGRESS.md` on the five criteria vs the three strongest samples (names only in `reference/`).

## Phase 15. Video and submission
- [ ] Video under 4 minutes from the tour render plus live explorer shots (use the owner's `hackathon-demo-video` / `hackathon-film-pipeline` skills if present). Hook first, the hold on screen, the explorer on screen, synthetic voice labelled.
- [ ] `SUBMISSION_QIE.md` filled; owner submits at least 2 hours before 23:59 CET Nov 30; tag the commit `submission-qie3`; freeze the deployment.
- [ ] After submission, `scripts/sweep.mjs` (owner runs it) cancels any open demo holds and moves leftover QUSDC and QIE from Payee and Keeper wallets back to the Payer wallet. Keep a little in place if judges will try live flows during demo week.
