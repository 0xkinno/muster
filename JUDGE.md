# JUDGE

How to evaluate Muster in sixty seconds, three minutes or ten, mapped to the published criteria.

## Sixty seconds, no wallet

1. Open [/check](https://muster-kinnoskis-projects.vercel.app/check). Type your own `.qie` name. You see its owner, its payout address, which record answered, and what Muster would seal, live from QIE Mainnet.
1b. Tap **Pay 0.01 QUSDC to this name** on the card. A capped demo float pays the address your name shows, and you can open the transaction.
2. Open [/proof](https://muster-kinnoskis-projects.vercel.app/proof). Find a run where some lines were paid and one was held.
3. Open the held line's transaction on the explorer, then the countersign that released it.
4. Read what the naive contract did on the same scenarios.
5. Open the verified contract source on the explorer.

## Three minutes, with QIE Wallet

Connect on the payer page, load the sample payees, seal them in one transaction, run a payroll, repoint one name in QIE Wallet, and run again. The changed line is held, in one sentence. Open For payees with the old wallet and tap Move my pay.

## Ten minutes, clean clone

```bash
git clone https://github.com/0xkinno/muster && cd muster
make install
make proof-local
```

That reproduces scenarios S1 to S15 on a local fork of QIE Mainnet with no keys and no money.

## Published weights and where to look

| Criterion | Weight | Evidence |
|---|---|---|
| Innovation | 30% | QIE ID decides every payout inside the transaction; the seal, the hold and the payee's countersign. README "How it works", PROOF. |
| Technical quality | 25% | 196 contract tests with fuzz, invariant and fork tests, 99% coverage of the main contract, Slither with every result triaged, mutation testing at 99.3% (ASSURANCE), no Cancun opcodes, WIRING, WALKTHROUGH. |
| User experience | 15% | The payer app, the payee view, held-pay screens, accessibility and layout gates, the guided tour. |
| Mainnet integration | 15% | Deployed and verified, seven QIE components with file and line, fork tests against live QIE contracts. |
| Business potential | 15% | Payroll repeats monthly; MILESTONES maps to QIE's traction types. |

## The site's own five criteria

| Criterion | Where |
|---|---|
| Originality and innovation | README "How it works"; FINDINGS real-data results |
| Real-world usefulness | README "The 25th, 16:40" with sources; payslip, CSV and pain.001 outputs |
| Product quality and UX | `/app`, `/me`, held-pay screens, gates report |
| QIE ecosystem integration | README "QIE, specifically"; QIE_SURFACE; fork tests |
| User adoption potential | MILESTONES; the MCP door; standing payroll |
