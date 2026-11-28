# Findings for the QIE team

Notes from building on QIE ID, written as help. Each item says how it was observed. Nothing here is a claim about intent.
Dated 2026-11-28. Reads are from QIE Mainnet; "fork" means a local fork of mainnet.

## Friction report

### 1. Two QIE readers can return different addresses for one name

The MetaMask Snap reads the metadata keys `evm` then `qie`. The Wallet MCP (`qie_resolve_name`) returned `record: "qie"` for every name tested, which is the `qie` currency record written at mint. id.qie.digital writes the metadata keys `qie` and `evm` when a user maps a wallet and does not touch the currency record. After a user maps a new wallet, the two readers can disagree.
Observed: 23 of 47 sampled paid names have only the currency record, so the Snap cannot resolve them while the MCP can (`toyoutr.qie`).
Muster pins the answer by priority (metadata `evm`, metadata `qie`, currency `qie`) and shows a split on the check page.

### 2. Free-name record changes leave no event

The wallet record store (free names) has no `MetadataAdded` event. The paid store (Hovr) has one, but the domain is an indexed string, so a log shows only `keccak256(name)`. History of record changes for free names cannot be recovered from the chain.

### 3. A free ID is minted for a wallet that was created in QIE Wallet, and only one per address

Eight sampled free-name owners were brand-new wallets (nonce 0, zero balance). A second free mint to the same address reverts with `Registry:User domain minted`. An imported wallet shows "My QIE IDs 0" and offers only paid IDs. This is not obvious from the wallet screen.

### 4. The Snap design note says anyone can set a default name; mainnet says otherwise

`setDefault(uint256,address,bool)` on the registry reverts for an outsider and for the name's owner (tested by simulated call on a fork). Reverse names appear to come from the first name an address holds. So the reverse spoof the note warns about could not be reproduced. A reverse result is still not proof of ownership, and Muster does not use it to decide a payout.

### 5. Names are not transferable and burn is closed to users

Neither registry has `ownerOf` or `transferFrom`. `domainBurn` reverts with `Registry:Access Denied` for the name owner, the minter and the contract owner. A payee who loses a wallet has no way to move a name. Muster's hold-and-countersign flow covers a record change, not a lost wallet.

### 6. `clearMetadata` deletes `addressDetails` twice and never deletes `metadata`

In the verified source of the Hovr store, `clearMetadata(tokenId)` loops over `supportedCurrency` and then over `supportedMetadata`, but both loops delete from `addressDetails`. The `metadata` mapping is never cleared. If a name is burned and minted again to a new owner, an old `evm` record may survive and point at the previous owner.
Status: observed in source only. Burn is closed to us, so it was not reproduced on chain. The fork test `test_fork_ownerChangeModelledByEtchedRegistry` models the consequence (a new owner under the old record) and shows Muster holds the pay.

### 7. QIE's contract owner key can rewrite any record

`addMetadata` allows `msg.sender == owner() || msg.sender == domainOwner`. Free-name records are written by one admin address. This is a trust fact, not a bug. A payer who seals a name is protected against a rewrite by anyone, including that key.

### 8. Oracle cadence

QIE/USDT feed, 500 rounds over 87 days: gap between updates min 58 s, median 33 minutes, p90 10.9 hours, p99 55 hours, max 117 hours. A fixed staleness limit of an hour would refuse most days. Muster uses 12 hours and checks the swap against the DEX quote with a 3% bound.

### 9. QIE Wallet gas estimate drops the sender (reported by other builders)

Several QIE hackathon repositories report that the wallet's `eth_estimateGas` loses the `from` field, so sender-dependent calls such as an ERC-20 `approve` estimate as if address zero sent them. Muster avoids the wallet's estimate entirely: it simulates with the real sender, estimates with its own client and sends with explicit gas. Status: reproduction with the real extension is on the owner's checklist and will be dated here.

## Real data from public QIE ID history

Pre-registered in commit 04539ad, before the scan ran.

Questions:
1. What share of names have an `evm` record, and how many only have the mint-time currency record?
2. What share have a payout address that differs from the owner?
3. How many reverse-name claims fail to resolve forward to the same address?
4. How many names have had a record change event (paid store only)?

## Results

Run by `scripts/findings.mjs` on 2026-11-28. Raw output: `docs/runs/findings-2026-11-28.json`. Scanned 2,051 names read from the registries' mint logs: all 851 paid names and the first 1,200 free names (a sample of the free set, not all of it).

| Question | Answer |
|---|---|
| 1. Names with an `evm` record | 1,521 of 2,051 (74.2%) |
| 1. Names with only the mint-time currency record | 520 (25.4%). QIE's Snap cannot resolve these; QIE's Wallet MCP can. |
| 1. Names with no record at all | 10 |
| 2. Payout address differs from the owner | 9 of 2,051 (0.4%). Today almost every name pays its owner, so a changed record is rare and is exactly the case worth catching. |
| 3. Owners with a reverse name | 347. Of those, 339 have a reverse name that is not the name being checked. A reverse name is a claim, not proof. |
| 4. Paid names with a record change event | 378 names have at least one event; 59 (15.6%) had their payout record changed to a different address at least once. |
| 4. Median time between changes | 0.01 days, about a quarter of an hour. Most changes are owners setting a wallet right after minting, not later rotation. |

Reading these honestly: the system is young (launched in 2026), so long-run rotation cannot be measured yet. The finding that holds is structural: a saved address for a `.qie` name can be wrong because the record is live and mutable, and for free names no history exists to check it against. That is the case for a seal.
