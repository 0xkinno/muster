# MILESTONES

QIE pays half of each prize after three traction milestones within 90 days. QIE names six types: wallet growth, transaction volume, recurring users, merchants, active monthly usage and revenue. Muster's plan, mapped to them. Traction counts exclude the team wallets and show them separately.

| QIE milestone type | Muster measure | Target by day 90 | How it is counted |
|---|---|---|---|
| Recurring users | payers who ran payroll in two different months | 5 | `RunExecuted` events grouped by payer and month, from `/api/stats` |
| Active monthly usage | payees paid in a given month | 40 | distinct `Paid.to` addresses outside the team wallets |
| Wallet growth | new wallets that hold a `.qie` name and were paid once | 40 | distinct payee addresses, first appearance |
| Transaction volume | QUSDC paid through runs | 5,000 QUSDC | sum of `Paid.amount` |
| Merchants | studios and small teams using standing payroll | 3 | `StandingSet` events by distinct payer |
| Revenue | fee on paid lines, once switched on | 0.1% on paid lines | `feesAccrued`, capped at 0.5% in code |

## Why payroll fits the milestones

Payroll repeats. A studio that pays nine people monthly produces recurring users, monthly active payees and volume without anyone having to remember to come back. Every payee needs a `.qie` name, so each run draws people into QIE ID, QIE Wallet and QUSDC.

## The first 90 days

1. **Days 1 to 14.** Pay real people once each. Ask five to ten people who hold a `.qie` name to take a 0.01 to 0.05 QUSDC payment. The point is people and runs, not amounts.
2. **Days 15 to 45.** Onboard two small teams to a monthly standing run with the keeper.
3. **Days 46 to 90.** Publish the payee page `/p/<name>` as a portable pay history, add an invoice-to-run import, and switch the fee on at 0.1% once there are repeat payers.

## Current numbers

Read live from the chain by [`/api/stats`](https://muster-kinnoskis-projects.vercel.app/api/stats) and recorded in `docs/FACTS.json`. Today they are campaign numbers only: they come from the owner's own wallets and are not traction.
