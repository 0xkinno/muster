# PITCH

For demo week. Total live time under five minutes.

## The 20-second hook

"It is the 25th, 4:40 in the afternoon in Cape Town. Thandi has nine freelancers to pay. A message comes in: new wallet, pay me here. Payment providers in the euro area now must check a payee before money moves. Crypto payroll has nothing. Muster pays people by their QIE ID, and before any pay leaves, the contract asks the name: are you still who Thandi confirmed?"

## The 60-second live run

1. On the payer page, load the sample payees and show the chips: three names, all Sealed.
2. In QIE Wallet, repoint one name to a different address.
3. Run payroll. Two lines pay. One is held, with one sentence: the payout address changed after you confirmed it. Point at the two addresses side by side.
4. Switch to the old wallet on For payees. Tap Move my pay to my new wallet. It releases in one transaction.

## 30 seconds of proof

Open Proof. "Fifteen scenarios on mainnet, each run twice, once through Muster and once through a naive contract. The naive contract paid the changed address every time. Muster paid it zero times." Open one refused transaction on the explorer and read the decoded reason.

## One line on what is next

"Payroll repeats monthly, so recurring users and monthly usage come built in. Next: real teams on a standing monthly run, and an invoice import."

## Questions, and short answers

| Question | Answer |
|---|---|
| Why not just show the name next to the address? | A name is a live record its owner can repoint at any time. Showing it does not stop a payment to the new address. Muster compares it with what the payer confirmed. |
| What if the payee really changed wallets? | They countersign from the old wallet, one transaction, 22 seconds in the recorded run. Or the payer reconfirms after the cooling period. |
| What if the payee lost the old wallet? | The payer reconfirms after cooling, having confirmed the new address with the person. |
| Who can take the money? | Nobody but the sealed address, a countersigned address, or the payer by reconfirm or cancel. The contract owner has no function that moves funds. |
| Does it use AI? | No. There is no model in the product. The build was AI assisted and the owner can explain every function. |
| Does it trust the reverse name? | No. A reverse name is only a claim and nothing decides a payout from it. |
| Why QIE ID? | It is the identity layer of the chain. Muster makes it the thing that decides where money goes. |
| What does it cost? | A paid line costs under two thousandths of a cent in gas. |
| What is the QUSDC risk? | The issuer can burn any balance, including escrow. It is disclosed, not hidden. |

## Fallback

A recorded run of the same four steps, captured from the live site, kept as `docs/screenshots` and the demo video at https://youtu.be/0FJ25VEJo_A. If the wallet or the RPC fails live, play the recording and open the explorer transactions from Proof.
