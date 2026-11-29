# Assurance

What was run against `MusterPayroll.sol` besides its unit, fuzz, invariant and fork tests, what it found, and what it does not prove. Raw results are in `docs/runs/`.

| Check | Result | Record |
|---|---|---|
| Static analysis, Slither 0.11.6, 102 detectors | 15 results (1 high, 8 medium, 4 low, 2 informational). All 15 read and triaged. None exploitable. Contract unchanged. | [slither.json](runs/slither.json), [slither.txt](runs/slither.txt) |
| Mutation testing, 140 of 249 generated mutants | First pass killed 118 (84.3%). The 22 survivors showed 9 gaps, closed with 10 new tests. Final: 139 killed, 1 survivor that is an equivalent mutant. | [mutation.json](runs/mutation.json) |
| Coverage of `MusterPayroll.sol` | 99.23% of lines, 98.08% of branches, unchanged by the new tests | [coverage-2026-11-29.txt](runs/coverage-2026-11-29.txt) |

## Static analysis

Run from `contracts/` with the project's own compiler:

```bash
pip install slither-analyzer
slither src/MusterPayroll.sol --filter-paths "node_modules|lib|test"
```

Slither reports by detector. The 15 results fall into 8 kinds, and each one was read against the code.

| Detector | Impact | Verdict | Why |
|---|---|---|---|
| reentrancy-balance, in `payWithQie` | High | not exploitable | The function is `nonReentrant`, as is every function that moves funds: `pay`, `countersign`, `reconfirm`, `cancel`, `runStanding`, `withdrawFees`. The router is an immutable set at deployment. The balance check compares the QUSDC received with the exact run total and reverts with `TransferShort` otherwise, so it fails closed. `test_qieRunWorksWhileEscrowIsHeld` runs the swap while escrow is held. |
| divide-before-multiply, in `_qieBound` | Medium | by design | The bound rounds up in both steps, so it is never tighter than the oracle says. The cost is at most one wei of QIE. |
| uninitialized-local, 5 variables | Medium | false positive | Counters start at zero on purpose, which is the Solidity default. |
| unused-return, 2 calls | Medium | by design | Only the price and update time are used from the oracle round. The router return is ignored because the contract measures what it actually received. |
| reentrancy-benign, in `payWithQie` | Low | not exploitable | Same function, same guard, same immutable router. |
| timestamp, 3 functions | Low | by design | Time is the point: the oracle staleness limit (12 hours), the cooling period (5 minutes to 7 days) and the standing window (up to 6 hours). Seconds of validator drift change none of them. |
| naming-convention, `WETH()` | Informational | informational | The interface mirrors the router ABI, so the name has to stay. |
| unindexed-event-address, `FeeSet` | Informational | informational | Changing it would change the deployed, verified bytecode. |

The contract was not changed. It is deployed and verified on the explorer, and the source must keep matching it.

## Mutation testing

A mutation is one small edit to the contract: a flipped comparison, a swapped operator, a negated guard, a deleted statement, a changed constant. A good test suite fails on every such edit. A mutant that still passes shows behaviour the tests do not pin down.

`scripts/mutation.mjs` generated 249 mutants of `MusterPayroll.sol`:

| Kind | Generated | Tested |
|---|---|---|
| comparison swap (`>` to `>=`, `==` to `!=`, and so on) | 69 | 29 |
| statement deleted (assignments, events, transfers, calls) | 80 | 29 |
| guard negated (`if (...) revert`) | 47 | 29 |
| arithmetic swap | 20 | 20 |
| logic swap (`&&` and `||`) | 19 | 19 |
| constant changed | 11 | 11 |
| boolean flipped | 3 | 3 |

The tested set is a seeded sample of 140 that keeps the kinds balanced, so it is the same 140 on every run. Each mutant was compiled and tested alone in an isolated copy of `contracts/`, with the optimizer off for speed, fuzz runs at 64 and invariant runs at 16. All 140 compiled. Fork tests, which need the network, were left out.

**First pass: 118 of 140 killed, 22 survived (84.3%).** The survivors were not noise. They were real gaps:

| Gap found | Mutants | Closed by |
|---|---|---|
| The numeric reason and status codes (`RECORD_CHANGED`, `OPEN`, `RELEASED` and the rest) were never pinned. The web app decodes these numbers. | 7 | `test_reasonAndStatusCodesAreAPublicContract` |
| Each of the nine constructor address checks was only tested as a group | 7 | `test_constructorRejectsEachZeroAddress` |
| A QIE-in limit exactly equal to the quote was never tried | 1 | `test_qieInLimitEqualToTheQuoteIsAllowed` |
| The swap path (`wqie` then QUSDC) was never asserted | 1 | `test_swapPathIsWqieThenQusdc` |
| The swap's balance check was only tested from an empty contract | 1 | `test_qieRunWorksWhileEscrowIsHeld` |
| The `Held` event was never checked | 1 | `test_heldEventIsEmittedWithPayerAndHoldId` |
| The `FeeSet` event was never checked | 1 | `test_feeSetEventIsEmitted` |
| A standing slot at the exact end of its window was never tried | 1 | `test_standingSlotIsSkippedExactlyAtTheEndOfItsWindow` and its one-second-earlier twin |
| The records hash from a preview was never compared with a seal | 1 | `test_previewReturnsTheRecordsHashASealWouldStore` |
| `if (fee > 0) feesAccrued += fee` changed to `fee >= 0` | 1 | not a gap, see below |

The 10 tests are in `contracts/test/MusterRegression.t.sol`. The test mock router now records the swap path so it can be asserted.

**After the new tests: 139 of 140 killed (99.3%).** The one survivor is an equivalent mutant. Changing `fee > 0` to `fee >= 0` only adds zero to `feesAccrued` when the fee is zero, so no test can tell the two apart. Counting only mutants a test could tell apart, 139 of 139 were killed.

**What this does not show.**

- 140 of 249 mutants were tested, not all of them. Reading the sample as the whole would overstate it.
- The runs used lighter fuzz settings. A mutant killed at those settings is killed at the full ones, but a survivor could in principle die at the full ones. The survivors were re-run against the full suite of new tests, not at 512 fuzz runs.
- Only `MusterPayroll.sol` was mutated. The libraries were not.
- This is not an independent audit. Muster has not had one.

## Reproduce

```bash
node scripts/mutation.mjs --list                 # the 140 mutants, no run
node scripts/mutation.mjs --max 140 --workers 4  # about 30 minutes on 4 cores
node scripts/mutation.mjs --only 41,43 --out /tmp/m.json   # re-run chosen mutants
cd contracts && forge test                        # 182 offline tests, plus 14 fork tests with QIE_FORK=1
```
