# WIRING

Every deployed contract function and event, the screen that calls or shows it, the code, and the test that proves it. The ABI in `web/src/abi/muster.ts` is generated from the build and checked in CI.

All writes go through one hook, `web/src/hooks/useTx.tsx`: simulate with the real sender, estimate with our own client using the raw `eth_estimateGas`, send with explicit gas, wait for the receipt, decode errors into one sentence.

## Functions

| Function | Screen and control | Code | Test |
|---|---|---|---|
| `approve` (QUSDC) | Run payroll, first step of the signing sheet | `pages/App.tsx` `run()` | e2e: run 1 pays after an approval |
| `seal` | Payees, "Confirm new address" on a changed line | `pages/App.tsx` `reseal()` | e2e: confirm new address |
| `sealBatch` | Payees, "Seal N payees in one transaction" | `pages/App.tsx` `seal()` | e2e: three names sealed with one transaction |
| `preview` | status chips on every payee line, and `check_payee` in the MCP door | `lib/reads.ts` `previewRun`, `api/mcp.ts` | e2e: sample payees read as not sealed, a repointed name reads as changed |
| `previewName` | Check a name, the seal card | `components/SealCard.tsx`, `/api/name/:n` | e2e: check page works with no wallet |
| `pay` | New run, funded in QUSDC | `pages/App.tsx` `run()` | e2e: run 1 paid every payee on chain |
| `payWithQie` | New run, funded from QIE through QIEDEX | `pages/App.tsx` `run()` | e2e: QIE funded run paid all three; mainnet S11 |
| `countersign` | For payees, "Move my pay to my new wallet" | `pages/Me.tsx` `move()` | e2e: countersign released the pay; mainnet S3 |
| `reconfirm` | Holds, "Reconfirm" after typing the last 4 characters | `pages/App.tsx` `reconfirm()` | e2e: reconfirm locked in cooling, then paid; mainnet S6 |
| `cancel` | Holds, "Cancel and refund" | `pages/App.tsx` `cancel()` | e2e: cancel refunded exactly; mainnet S5 |
| `setCooling` | Cooling period selector | `pages/App.tsx` `setCooling()` | e2e: cooling set from the UI is stored on chain |
| `setStanding` | Standing payroll, "Schedule the payees above" (approval and schedule in one sheet) | `pages/App.tsx` `Standing` | e2e: standing payroll is scheduled |
| `runStanding` | Standing payroll, "Run due slot now", and the keeper | `pages/App.tsx`, `scripts/keeper.mjs` | e2e: a due standing run paid; mainnet S12 |
| `stopStanding` | Standing payroll, "Stop" | `pages/App.tsx` | e2e: standing payroll stops |
| `holdOf`, `sealOf`, `standingOf`, `cooling`, `reverseClaim` | Holds, seal card, Standing, Cooling, MCP | `lib/reads.ts`, `api/mcp.ts` | e2e and MCP calls on mainnet |
| `JudgePayday.claim` | Check a name, "Pay 0.01 QUSDC to this name", through the `/api/claim` relay | `components/SealCard.tsx`, `api/claim.ts` | claimed live on mainnet, 10 contract tests |
| `pause`, `unpause`, `setFee`, `withdrawFees` | none by design: admin functions are not in the product UI | contract tests | 10 admin tests |

## Events

| Event | Where it is read |
|---|---|
| `Sealed` | seal history in `lib/reads.ts`, shown in the seal card after sealing |
| `Paid` | For payees "Incoming pay", the public page `/p/<name>`, the live strip, `/api/stats` |
| `Held` | Holds card, run receipt, MCP `list_holds` |
| `Countersigned`, `Reconfirmed`, `Cancelled` | live strip and proof counts through `lib/stats.ts` |
| `RunExecuted` | live strip runs count |
| `StandingSet`, `StandingRun`, `StandingSkipped`, `StandingStopped` | Standing payroll list, keeper |

Reads use `getLogs` from the deploy block in chunks of at most 5,000 blocks, with RPC rotation on network errors only, and `cacheTime: 0` on the block number so a block just mined is never hidden.
