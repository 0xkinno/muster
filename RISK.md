# RISK

What can go wrong, what Muster does about it, and what it does not.

| Topic | Rule |
|---|---|
| Loss from a name change | Zero by construction for sealed names. A changed name receives no pay without a countersign from the sealed wallet or a reconfirm by the payer. Measured: 3 mainnet runs with a changed name, 0 paid to the changed address. |
| Residual risk | If an attacker holds the payee's sealed wallet key, they can countersign. If the payer reconfirms without calling the payee, the payer chose to pay the new address. Muster stops silent diversion. It does not stop a payer who overrides it, or a stolen key. |
| Names that are not on chain | A name that only exists in an off-chain service cannot be enforced on chain. The app says so and asks for an on-chain name. |
| Name expiry | Free names expire five years after they are minted; paid names do not. An expired name reads as unresolved and its pay is held, never paid to a guess. |
| QIE's contract owner key | It can rewrite any name record. A sealed payer is protected against that rewrite, because the change is held. |
| QUSDC issuer powers | The issuer role can mint and burn any address's balance, including Muster's escrow. This is disclosed on the run screen and the README. Muster cannot defend against it. |
| Oracle | Used only to bound a QIE-funded swap. It refuses and never grants. A payout, hold, release or refund never reads it. The staleness limit is 12 hours, chosen from the measured gap between updates (median 33 minutes, 90th percentile 10.9 hours, maximum 117 hours). |
| Rounding | QUSDC base units only. Totals are summed on chain. No floats anywhere in the contract or the UI. |
| Fee | Zero by default, capped at 0.5% in code, never applied to holds, releases or refunds. |
| Admin | The owner can pause new runs, set the fee within its cap and set the treasury. The owner can never move held funds or change a seal. |
| Keeper key | It can only start a run inside the due window of a schedule the payer signed. It holds a little QIE for gas and no QUSDC. |
| Stray QUSDC | QUSDC sent to the contract by mistake is not recoverable. There is deliberately no sweep function that could also reach held funds. |
| Upgradeability | None. The contract cannot be changed after deployment. |
| Demo float | `JudgePayday` is a separate, capped contract: 0.01 QUSDC per claim, 25 claims in total, one per name, so at most 0.25 QUSDC can ever leave. It pays the address QIE ID shows for the name, so the owner of the name receives it. A claim for someone else's name only pays that person. The relayer that submits claims holds gas and no QUSDC. It is a labelled demo and is not part of payroll. |
| Wallet gas estimate | The real extension has been reported to drop the sender when it estimates gas, and the public RPC and viem both under-estimate contract calls.  Every write carries explicit gas from the app's own estimate. |

## Testing against these risks

- The invariant test keeps its own model of who may be paid and fails if a wallet ever holds QUSDC the rule did not give it, or if the contract balance differs from open holds plus fees.
- Fuzz tests throw random bytes at the QIE ID reader and random strings at the address parser.
- Fork tests run against the real QIE ID, QUSDC, QIEDEX and oracle contracts, including a five-year time jump for expiry.
- Slither was run on `MusterPayroll.sol` and all 15 results were read: none is exploitable. The one rated high is a balance read around the QIEDEX swap, behind a reentrancy guard on an immutable router, and it fails closed. See [docs/ASSURANCE.md](docs/ASSURANCE.md).
- Mutation testing found nine behaviours the first suite did not pin down, such as the numeric reason codes the web app decodes. Ten tests now cover them. This is not an independent audit, and Muster has not had one.
