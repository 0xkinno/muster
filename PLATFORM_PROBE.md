# PLATFORM_PROBE

Date: 2026-11-27. Network: QIE Mainnet (chain 1990). Reads only, no keys, no spend.
Raw output: `docs/runs/probe-2026-11-27.json` (script: `scripts/probe.mjs`). Verified ABIs and sources: `docs/runs/abis/`.
Name sample: `docs/runs/names-raw.json` (851 names from registry A, 2,000 from registry B, read from explorer logs).

## Summary

| Question | Answer |
|---|---|
| Are free `.qie` names readable on-chain? | Yes. Free names live in registry B and the wallet metadata store. Muster can enforce on them. |
| Which names must the owner get? | Two free names, one per payee wallet. Free names cost nothing and are minted by QIE's backend. |
| Lens path | Registry decides the store. Payout record priority: metadata `evm`, metadata `qie`, currency `qie`. |
| Oracle gap | Median 33 minutes, p90 10.9 hours, p99 55 hours, max 117 hours over the last 500 rounds. Staleness limit is set to 12 hours. |
| Block time | 3.6 seconds. Gas price about 1.1 gwei. |

## The seven questions from Section 4.3

### 1. Which metadata contract holds free names and which holds premium names?

Each registry points to its own store through `metadataAddress()`:

| Registry | Address | Store it points to | Names |
|---|---|---|---|
| A | `0x26cCB3fABd6db18834987134d715Ba2346CE7223` | Hovr store `0xCFBcBCA93c607590b211c81C7DBcdbd7eD6CC6ED` | paid (Basic, Premium, Trending). 922 transactions at probe time. |
| B | `0x1D69d75AD7b77b91C3760F84faC52E651710f62e` | wallet store `0x8777d01d509D0eA71FB38F88F79867da558d5018` | free. 12,981 transactions at probe time. |

Both sources in the planning notes were half right. The wallet store holds free names, as one source said. Free names are on-chain, which the other source denied.
QIE's own MCP labels the two as `registry: "wallet"` (free) and `registry: "paid"`, which matches.
In a sample of 87 names (plus one unknown name), none was in both registries (`inBoth: 0`).

### 2. Is a free name readable on-chain at all?

Yes. Example `yvsfi03592.qie`: registry B `resolver` returns owner `0x36c7C5cce2428832dDf38924551eEf23D3e5FeC0`, wallet store `resolveMetadata(name, "evm")` returns the same address as a lower case string, `resolveCurrency(name, "qie")` returns it as an address.
In the sample, 39 of 40 free names had a record. Muster can enforce on both kinds.

How names are made: every mint, free or paid, is sent by one QIE backend minter (`0xdD4B6dc6100FdBf2AFd76b25e22e2456a3691E2F`, selector `0xbc96db3f`) to the registry. A user does not call the registry to mint. Paid names are bought on id.qie.digital (email account, then payment to `0xF078BD40FE5c224aB518B22994C6929aBc3fdeBd` in QIE or USDT), free names through QIE Wallet.
Prices on id.qie.digital today: Free, Basic $6 ($4.20 in QIE, random name), Premium $18 ($12.60 in QIE, chosen name), Trending $120.

### 3. `resolveMetadata(name,"evm")` versus `resolveCurrency(name,"qie")`

Both exist on both stores. Where both are set they agree: 59 of 59 names. They are different records:

- `resolveCurrency(name, "qie")` is written by `setDefault` when the registry mints, so it is the owner address at mint time. 23 of 47 sampled paid names have only this record.
- `resolveMetadata(name, "evm")` is written by `addMetadata`, by the name owner or by QIE's admin key. id.qie.digital writes metadata keys `qie` and `evm` when a user maps a wallet. It does not touch the currency record.

QIE's own readers use different records. The MetaMask Snap reads metadata `evm` then `qie` on both stores. The Wallet MCP `qie_resolve_name` returned `record: "qie"` for every name tested, including names that have no `evm` metadata (`toyoutr.qie`).
So after an owner maps a new wallet in id.qie.digital, the Snap and the MCP can return different addresses for the same name. Logged in `docs/FINDINGS.md`.

Lens decision: payout record priority is metadata `evm`, metadata `qie`, currency `qie`, read from the store that belongs to the registry that holds the name. The seal pins the answer, and the check page also shows the currency record so a split is visible.

### 4. Which registry owns which name, and what does `resolver(name)` do for unknown names?

`resolver(string) returns (bytes32 node, address owner)` on a registry returns `(0x0, 0x0)` for a name it does not hold. It does not revert. The owner of a name is the address that received it at mint (mint owner equalled registry owner for all 87 sampled names).
The default (reverse) resolver `0x76ec8ed377cC0d36D1B48027ac7892Ec6799171E` also exposes `resolver(string)`, `addRegistry`, `removeRegistry`. Muster reads the two registries directly because their addresses are fixed at deploy, while the default resolver's list is changed by an admin.

The paid store (Hovr) reverts with `Metadata:domain expired` for any name it does not hold. The wallet store returns an empty string. Muster treats both as "not found here".

### 5. Do QIE ID contracts emit events on record changes or transfers?

| Contract | Event | Useful for history? |
|---|---|---|
| Registry A | `DomainMinted(uint256 indexed, string name, address owner)` | Names and mint owners are readable. |
| Registry B | topic `0xc0d18eeb43fdbf69b89f3372a74539b100eceef0e5abb9bc81b071c53802a005`, same data layout `(string name, address owner)` | Names and mint owners are readable. |
| Hovr store | `MetadataAdded(string indexed domain, string[], string[])`, `CurrencyAdded(...)` | Record changes are logged. The domain is an indexed string, so the topic holds `keccak256(name)`. History can be matched for names we already know. |
| Wallet store | none | No. Free-name record changes leave no event. |

Neither registry has `ownerOf`, `transferFrom` or `approve`. Names are not transferable ERC-721 tokens. Ownership changes only if QIE burns and re-mints. So scenario S7 (transfer) cannot be run by a user on mainnet and is proven on the fork by impersonating the registry owner.
History for free names is not recoverable from chain, which is itself the reason a payer needs a seal.

### 6. Can a wallet set a reverse default name it does not own?

No. Tested by simulated call on a fork of mainnet (nothing sent): `setDefault(uint256,address,bool)` on the registry reverts for an outsider and also for the name's own owner, so a wallet cannot set a default name. The default resolver's `resolve(address)` returned `testtest99.qie` for an owner of several names, which looks like the first name that address holds. Free names (registry B) have no reverse record at all: `resolve` returned an empty string for free-name owners. Of 87 sampled owners, 20 had a reverse name, and none of those equalled the name being checked.

Two consequences. First, QIE's Snap design note says anyone can set a default name. On mainnet today that is not true, so the spoof that note warns about cannot be reproduced. Second, Muster does not depend on it: a reverse name is never used to decide a payout. S9 is run as a view-only check showing that an attacker wallet has no reverse name for the payee's name.

### 7. How does an expired name behave?

From the verified store source: a name that is not marked paid expires when `block.timestamp >= free[tokenId] + validity`, and `validity` is 157,680,000 seconds (5 years) on both stores. After that, `resolveMetadata` and `resolveCurrency` revert with `Metadata:domain expired`, while the registry still returns the owner. Muster reads that as owner present, no record, so the pay is held as UNRESOLVED.
No sampled name is expired yet (the system launched in 2026). The behaviour is proven on the fork by moving time forward.

## Access control (simulated with eth_call, nothing sent)

| Store | Name | Owner calls `addMetadata` | Random address calls it | Gas |
|---|---|---|---|---|
| wallet | `yvsfi03592.qie` | ok | `Metadata:Access denied` | 65,344 |
| Hovr | `zwllk0896.qie` | ok | `Metadata:Access denied` | 69,329 |

A name owner can repoint their own record in one cheap transaction, so S2 and S4 can be run by the owner wallets. QIE's contract owner key can also rewrite any record. Disclosed in `RISK.md`.

## Contract facts from verified source

- Stores are UUPS proxies. `clearMetadata(tokenId)` deletes `addressDetails` twice and never deletes `metadata`, so an `evm` record may survive a burn and re-mint of the same name. To be tested on the fork before it is written up in `docs/FINDINGS.md`.
- QUSDC (`0x3F43...5DA5`): 6 decimals, supply 8,891 QUSDC, OpenZeppelin ERC20 with roles. `VAULT_ROLE` can `mint` and `burn(address from, amount)` for any address. No pause, no blacklist. Disclosed.

## Oracle and DEX

| Measure | Value |
|---|---|
| Feed | QIE / USDT, 8 decimals, `0x3Bc617cF3A4Bb77003e4c556B87b13D556903D17` |
| Latest | round 20370, $0.16023, age 2.2 hours at probe time |
| Gap between updates, 500 rounds (87 days) | min 58 s, median 1,980 s, p90 39,417 s, p99 198,118 s, max 423,002 s |
| Price range over the window | $0.1189 to $0.2745 |
| DEX implied price | $0.15838, so the oracle is 1.17% above the DEX |
| Pool | 28,742 WQIE against 4,552 QUSDC |
| QIE needed for 10 QUSDC | 63.47 QIE (6.33 QIE per QUSDC) |

Staleness limit: 12 hours, set from the measured p90 (10.9 hours). The feed updates on movement or heartbeat, so a quiet day is normal. The 3% bound against the DEX quote is what protects the swap, and the age check only refuses a price that is older than the feed has been in 90% of its gaps.

## RPC and chain

All four public RPCs answered with chain id 1990 and block numbers within 1 of each other. Block time 3.6 seconds over 200 blocks. Block gas limit 4,294,967,295. Gas price about 1.1 gwei, base fee 1 gwei.

## What this changes in the plan

1. Free names are on-chain, so no paid name is needed. Cost of names: zero. The owner claims two free names, one for Payee A and one for Payee B.
2. The lens reads the store that belongs to the registry, with the three-record priority above.
3. S7 runs on the fork only. S9 and S13 to S15 run on mainnet.
4. A real friction finding exists (Snap versus MCP records, `clearMetadata`). It goes to `docs/FINDINGS.md`, not to a headline.
