# PROGRESS

## Done
- Phase 0: repo, authorship guardrails (author and committer 0xkinno only), gitignored reference clones (14), rules extract with live FAQ and judging weights.
- Phase 1: platform probe against mainnet, PLATFORM_PROBE.md answers all seven questions, SPONSOR_INTEL.md.
- Phase 2: contracts (QieIdLens, AddrParse, QieName, MusterPayroll, NaivePayroll fixture), 176 tests (162 unit, fuzz, invariant; 14 fork), coverage 99.2% lines and 98.1% branches on MusterPayroll, no Cancun opcodes, runtime size 19.5 KB.
- Phase 3: `make fork`, `make deploy-local`, `make proof-local`. S1 to S15 reproduce on the fork (33 transactions, 0.27 QUSDC moved). The seeding of names lives in the preflight of `scripts/proof.mjs`.

## Measured (fork, real QIE ID contracts)
- Deploy: MusterPayroll 4.36M gas, NaivePayroll 1.20M gas. At 1.1 gwei that is about 0.006 QIE for both.
- Seal 158K gas per name in a batch of 50. Paid line 90K gas. Held line 238K gas. Countersign 244K. Cancel 55K.
- A 50 line run: 4.5M gas when all pay, 11.9M when all are held. Block gas limit is 4.29 billion, so the 50 line cap is a product choice, not a limit.

## Decisions
- Cooling bounds are 5 minutes to 7 days (default 24 hours), because the plan asks for both a 1 hour floor and a 10 minute demo cooling.
- `reconfirm` takes the address the payer saw, and `countersign` and `reconfirm` take the name, so the contract never stores name strings.
- Free names: one per wallet (`Registry:User domain minted`), so the campaign needs three names for three wallets (Payee A, Payee B, Keeper).
- Oracle staleness limit 12 hours from the measured p90 of 10.9 hours.

## Mainnet (QIE chain 1990)
- MusterPayroll 0xb59f49ed22d04336ed512f4225667a77d06813b6, verified on Blockscout. Deploy gas 4.36M, 0.0049 QIE.
- NaivePayroll fixture 0xd5e392614d1bfc08e7f0f44e2ae117332dcc3b01, verified. 0.0014 QIE.
- Deployed bytecode has no Cancun opcodes. Single mainnet deploy, no reason to redeploy.
- Free names verified on-chain: errmf334.qie (owner 0xffdf...446F), nqdrv76583.qie (0x30bE...9FA8), zcxhj66987.qie (0x7832...034d).

## Web (live)
- Site: https://muster-kinnoskis-projects.vercel.app (Vercel project `muster`, linked to 0xkinno/muster, root `web/`, deployment protection off so judges can open it).
- Env vars set on Vercel: VITE_CHAIN, VITE_MUSTER_ADDRESS, VITE_DEPLOY_BLOCK, QIE_RPC, TEAM_WALLETS, VITE_TEAM_WALLETS. No keys on Vercel.
- API live and checked against mainnet: /api/stats, /api/name/:n, /api/mcp (check_payee, explain_hold, list_holds, prepare_run).
- Built, not yet driven in a browser with a wallet: /app, /me, /p/:name. Playwright e2e is Phase 10.

## In progress
- Waiting on the owner: the private keys of the three name-owning wallets, so the campaign can sign repoints and countersigns.

## Next
- Phase 4 mainnet deploy and campaign once funded. Phase 5 web app in parallel.
