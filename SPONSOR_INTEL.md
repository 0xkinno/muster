# SPONSOR_INTEL

Sponsor: QIE Blockchain. Event: QIE Blockchain Hackathon 3.0, Mainnet Edition.

## The founder thesis, in QIE's words

- QIE's GitHub organisation profile: "The identity and trust layer of Web3." QIE ID is names and sign-in.
- QIE describes itself as a global transaction and identity layer that bridges real-world payments and applications with Web3.
- QIE ID and QIE Pass launched in July 2026 to fix three problems: many addresses across chains, repeated KYC, and limited ways to judge whether an unfamiliar wallet can be trusted. A QIE ID is a one-time mint with no renewal. QIE Pass is reusable KYC.
- Newest releases: QIE Wallet MCP at https://mcp.qie.digital/mcp (read-only tools including `qie_resolve_name`, `qie_reverse_lookup`, `qie_get_tx_status`), the QIE ID Snap for MetaMask, QIELend, a QIE Pass upgrade.
- QIE's own Snap design rule: no cache, because a stale address can send funds to the wrong place. That sentence is Muster's founding constraint.

Muster is the payment that this thesis implies: a name you can pay that holds its word.

## What is built by QIE and used by Muster

| Component | Address on chain 1990 | How Muster uses it |
|---|---|---|
| QIE ID registry A (paid names) | `0x26cCB3fABd6db18834987134d715Ba2346CE7223` | Owner of a name, read inside every payout |
| QIE ID registry B (free names) | `0x1D69d75AD7b77b91C3760F84faC52E651710f62e` | Owner of a name, read inside every payout |
| QIE ID store, paid names | `0xCFBcBCA93c607590b211c81C7DBcdbd7eD6CC6ED` | Payout record of a paid name |
| QIE ID store, free names | `0x8777d01d509D0eA71FB38F88F79867da558d5018` | Payout record of a free name |
| QIE ID default resolver | `0x76ec8ed377cC0d36D1B48027ac7892Ec6799171E` | Reverse name, used only as a claim that is forward checked |
| QUSDC | `0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5` | The unit of pay, 6 decimals |
| QIEDEX router | `0x08cd2e72e156D8563B4351eb4065C262A9f553Ef` | Funds a run from QIE |
| QIE Oracle QIE/USDT | `0x3Bc617cF3A4Bb77003e4c556B87b13D556903D17` | Bounds the swap, never gates a payout |
| QIE Wallet | extension, EIP-6963 `me.qiewallet` | First wallet in the app |
| QIE Wallet MCP | https://mcp.qie.digital/mcp | Matched by Muster's own read-only MCP |

Every address above was read on mainnet on 2026-11-27 (see `PLATFORM_PROBE.md`).

## Not used, so not claimed

- QIE Pass. No public contract or API a third party can read, so Muster does not claim it.

## Depth ladder

| Primitive | Shallow | What Muster does |
|---|---|---|
| QIE ID | Show a name next to an address | Reads registries and stores inside the paying transaction and decides pay or hold from them. Forward checks any reverse claim. Pins what the payer confirmed. |
| QUSDC | Accept it | Exact 6 decimal accounting, exact approvals, refuses fee-on-transfer, escrow with an invariant |
| QIEDEX | Link to it | Funds a run from QIE in the same transaction, bounded by the oracle |
| QIE Oracle | Display a price | Refuses a swap above oracle plus 3% or with a price older than 12 hours. Payouts never read the oracle. |
| QIE Wallet | Generic connect | EIP-6963 discovery by `rdns`, add-network payload, gas estimate workaround |
| QIE Wallet MCP | Not used | Muster's own read-only MCP exposes the same seal checks |

## Sources

- https://hackathon.qie.digital
- https://id.qie.digital (pricing, tiers, mint flow)
- https://mainnet.qie.digital/api/v2 (Blockscout, verified sources for the stores)
- https://mcp.qie.digital/mcp (tool `qie_resolve_name`, called live)
- QIE ID Snap source and design notes (QIE's GitHub organisation)
