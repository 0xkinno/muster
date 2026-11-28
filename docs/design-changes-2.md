# Design pass 2

Driven by the Playwright end to end test driving the real UI with a mock QIE Wallet.

| Found | Change |
|---|---|
| After a transaction the Holds card said "Nothing is held" because the block number was cached for four seconds | The block number is read fresh, and holds refresh every 20 seconds |
| A wallet on the wrong chain produced a raw library message when signing | The message is now one sentence: switch to QIE Mainnet |
| A payer could not deliberately confirm a changed name before the next run | A "Confirm new address" action on changed lines |
| Cooling could not be chosen in the app, and a due standing run could not be started from it | A cooling selector, and a "Run due slot now" button on due schedules |
| Scheduling a standing payroll needed a separate approval or the first run would fail | One sheet now does the approval for all runs and the schedule |
| The standing payroll form used the payee book from when the page loaded | It reads the current payee book |
| The add-network request always described mainnet, even on a fork | It describes the chain the app is running on |
