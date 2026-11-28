# DESIGN

## Direction

An editorial payroll magazine printed on ash paper, lit with a soft lilac glow. A premium annual report crossed with an old regimental muster roll: hairlines, numerals, tracked small caps, ink stamps. Light theme first. Calm, precise, expensive.

The idea behind the look: payroll is a ritual of confirmation. The name "Muster" comes from the roll call an army paymaster held before paying anyone. The paper, the stamp and the brass hairline all say "this was checked".

## Colour (Muster's own)

| Token | Hex | Role |
|---|---|---|
| Paper | `#F6F4EF` | page background, with a 2% grain |
| Paper deep | `#ECE8E0` | alternate sections |
| Lilac 100, 200, 300 | `#F1ECFC`, `#E2D8F8`, `#C9B8F2` | glow fields, cards, aurora |
| Iris | `#5B3FD6` | the single accent per view: primary buttons, active nav, focus ring |
| Ink | `#17141F` | text |
| Slate | `#4C475C` | secondary text |
| Verdigris | `#1E7564` | paid, released |
| Seal | `#B8382A` | held, stamps |
| Brass | `#A9802F` | hairlines, numerals, ornaments |

All text pairs pass WCAG 2.2 AA. Axe runs at seven viewports in `scripts/gates.mjs` and reports zero violations.

## Type

Display: Fraunces Variable. Interface: Geist Variable. Mono: JetBrains Mono for addresses, hashes and amounts, with tabular numerals for money. All three are self-hosted through Fontsource under the SIL Open Font Licence. The plan named Zodiak and Switzer from Fontshare; those downloads were not reachable from the build host, so the named fallbacks are used.

## Shapes and motion

- Navigation: a square capsule (12 px radius, not a pill), frosted paper glass, a one-pixel lilac edge, a gliding active indicator, and a power icon beside the connected wallet. On mobile it collapses to mark, wallet and menu, with a bottom sheet for links.
- Cards: paper glass with an Iris edge glow that follows the pointer, a 2 px lift on hover.
- Motion explains change and nothing else: staggered reveals, count-up numerals, one stamp landing in the hero, a row shake when a hold appears. Everything respects `prefers-reduced-motion`.
- The hero is hand-drawn SVG: a payroll sheet in three-quarter perspective, six lines stamped ANSWERED, one crossed by a red seal reading HELD, RECORD CHANGED. It sits beside the copy and a gate checks it never overlaps the text.

## Screens designed with the same care as success

A held pay, the cooling countdown, a refusal in one sentence, a wallet on the wrong network, QIE Wallet missing, a name that is not on chain, an empty payee book with a sample button, an RPC that is down, and the payee's move-my-pay flow.
