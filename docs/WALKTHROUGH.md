# WALKTHROUGH

A function-by-function tour of `MusterPayroll.sol` for the owner, so every part can be explained live in demo week. Read it next to the code.

## The one idea

Payroll should not pay whoever controls a name today. It should pay the person the payer confirmed. So Muster stores what the payer confirmed (a **seal**), and on payday it reads the name again and compares.

## Reading QIE ID: `QieIdLens`

`read(name)` asks the two QIE ID registries who owns a name (paid names in registry A, free names in registry B). The registry that holds the name decides which record store is read. The payout address is the first of three records that is set: the metadata key `evm`, the metadata key `qie`, then the currency record `qie`. A record that is empty or the zero address is skipped. A record that is set but is not a well formed address is "malformed" and is never paid.
Every call is a `staticcall` that cannot revert the run. If QIE ID fails, expires a name or returns garbage, the result is "no record", which becomes a hold.

## Sealing

- `seal(name)` normalises the name, reads QIE ID live, and stores owner, payout address, which record answered, the time, and a hash of the name's other-chain records. The caller cannot supply any of these, so no page can lie about them.
- `sealBatch(names)` does that for up to 50 names in one transaction.

## Paying

- `pay(names, amounts, runRef)` pulls the total once, then for each line reads the name and applies one rule in `_reason`: not sealed gives `NOT_SEALED`; no usable address gives `UNRESOLVED`; a different owner gives `OWNER_CHANGED`; a different payout address gives `RECORD_CHANGED`; otherwise it pays the sealed address. Anything else becomes a hold.
- `payWithQie(...)` first buys exactly the QUSDC needed on QIEDEX with the caller's QIE. It refuses a price feed that is not positive, one older than 12 hours, and any quote more than 3% above the oracle's value. Then it runs the same loop. The oracle is read nowhere else.

## Holds

A hold stores the payer, the amount, what was sealed, what was observed, the reason, and when the payer may reconfirm (fixed at hold time, so shortening the cooling later does not help).

- `countersign(holdId, name)`: only the wallet that was sealed can call it. The name must still show exactly what was observed when the pay was held. It pays that address and moves the seal. This is the payee's own act.
- `reconfirm(holdId, name, expectedPayTo)`: only the payer, only after the cooling period, and only if the name still points at the address the payer read in the app. It pays the live address and moves the seal.
- `cancel(holdId)`: only the payer, any time, refunds exactly.

All three work while the contract is paused.

## Standing runs

`setStanding` stores names and amounts the payer signs once. `runStanding(id)` can be called by anyone inside the due window (the earlier of the interval and six hours). It advances the schedule first, so a slot cannot run twice, skips a missed slot instead of paying late, pulls by allowance from the payer, then runs the same loop. The keeper can do nothing else.

## Admin, and its limits

The owner can pause new runs, seals and schedules, set a fee up to 0.5% (default zero, taken only on paid lines), and set a treasury. Ownership is two-step. The owner cannot move held funds or change a seal. There is no function that could.

## Why not store names?

Holds store a hash of the name. `countersign` and `reconfirm` take the name as an argument and check it against the hash, which keeps storage small and costs nothing in trust.
