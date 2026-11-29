# SUBMISSION_QIE

The QIE Hackathon 3.0 submission, field by field. The form is behind an email one-time-code sign-in at https://hackathon.qie.digital/login?redirect=%2Fsubmit, so the exact live fields are confirmed in the browser with the owner present. The fields below come from the site's quickstart and FAQ.

Deadline: 23:59 CET, 30 November 2026. Submit at least two hours early. The commit is tagged `submission-qie3` and the deployment is frozen after submitting.

## Required by the FAQ

| Requirement (verbatim) | Muster |
|---|---|
| mainnet deployment | MusterPayroll on QIE Mainnet, verified: `0xb59f49ed22d04336ed512f4225667a77d06813b6` |
| open-source smart contracts | `contracts/` in the public repository, MIT licence |
| live public app | https://muster-kinnoskis-projects.vercel.app |
| public repository | https://github.com/0xkinno/muster |
| demo video | 2:50, https://youtu.be/0FJ25VEJo_A, linked from the README |
| documentation | README, docs/, JUDGE, WALKTHROUGH, WIRING, RISK, PROOF, EVIDENCE |
| team presentation | PITCH.md, with a recorded fallback |

## Form fields

| Field | Value |
|---|---|
| GitHub repository | https://github.com/0xkinno/muster |
| Live demo URL | https://muster-kinnoskis-projects.vercel.app |
| Deployed contract address | `0xb59f49ed22d04336ed512f4225667a77d06813b6` (MusterPayroll). Also deployed and verified: JudgePayday, the capped demo float |
| Track | 01 DeFi & Financial Infrastructure |
| Project name | Muster |
| One line | Stablecoin payroll paid to QIE ID names, held the moment a name changes hands. |

## Short description (40 words)

Muster pays freelancers in QUSDC by their .qie names. At payout the contract reads QIE ID itself; any name whose address or owner changed since the payer confirmed it is held until the payee countersigns or the payer reconfirms.

## Pre-submit checks

- [ ] Real QIE Wallet pass recorded in EVIDENCE
- [x] Video uploaded (https://youtu.be/0FJ25VEJo_A) and linked in `docs/links.json`, README regenerated
- [ ] `node scripts/facts.mjs && node scripts/readme.mjs --check`
- [ ] CI green on the tagged commit
- [ ] Live site and `/api/stats` answer
- [ ] No secret in the repository (`git log -p | grep -i key`)
- [ ] Tag `submission-qie3`
