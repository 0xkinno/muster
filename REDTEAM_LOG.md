# REDTEAM_LOG

Adversarial review of the deployed build, from the deployed URL only. Each round records what was tried, what was found and what was fixed.

## Round 0: builder's self-review (done)

| Attack tried | Result | Fix |
|---|---|---|
| Pay a changed name without a countersign or reconfirm | Never possible in the invariant test or the mainnet campaign | none needed |
| Countersign from the new address | Reverts `NotSealedAddress`, on chain | none needed |
| Move the name again between hold and countersign | Reverts `NameMovedAgain`, on chain | none needed |
| Shorten the cooling after a hold is opened | Cooling is fixed per hold at creation | none needed |
| Reconfirm to an address the payer did not look at | `reconfirm` takes the expected address and reverts if the name moved | added during design |
| Feed the QIE ID reader garbage, oversized strings, bad offsets, reverting stores | Never reverts, reads as no record | fuzz test added |
| An unwritten hold id treated as open | Cancel, reconfirm and countersign all reverted by accident, not on purpose | explicit existence check added |
| A page that reads a stale block after a transaction | Holds card showed "nothing held" for up to four seconds of cache | block number read with `cacheTime: 0`, periodic refresh added |
| Contract calls with a too-low gas estimate | Four transactions ran out of gas on mainnet | raw `eth_estimateGas` with a 30% margin |
| QIE-funded run with a stale oracle | Locked in the UI with a sentence and reverts on chain | none needed |

## Mutation round, 29 Nov 2026

Ran `scripts/mutation.mjs` against `MusterPayroll.sol`. 22 of 140 mutants survived the first pass. Each exposed a gap in the tests (numeric reason codes, constructor address checks, an exact QIE-in limit, the swap path, a swap with escrow held, two events, a window boundary, a preview hash). Ten tests were added in `MusterRegression.t.sol` and 21 of the 22 died. The last is an equivalent mutant. The contract itself was not changed. Results: `docs/runs/mutation.json`.

## Rounds 1 to 5: five fresh reviewers on the deployed URL

Rubric, ten-minute, QIE maintainer, verifier and skeptic personas, run on the live site only. Not yet run. Results will be recorded here, fixed, and repeated until a round finds nothing.
