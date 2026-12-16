# Competitor evidence index

Evidence policy: plan §8. Every claim needs a record here (tool, URLs, fetch date,
verbatim snippet, claims supported, `status`, `method`, snapshot or explicit
`snapshot: none-source-only`, recheck-by). Records are never edited in place or
deleted — mark them `superseded`. Full-page snapshots live local-only under
gitignored `evidence/competitors/`; only short verbatim snippets are committed.
Publication gate: any competitor-naming or absence claim in launch/README copy must
be rechecked in a real browser ≤14 days before publication. Absence claims are
always provisional wording.

Initial records from the 2026-12-15 verification sweeps (plan v7 §8/§12).
Recheck-by: +90 days for present-tense/absence claims (2027-03-15),
+180 days for dated historical quotes.

## Pocket Dev Tools — https://dev-tool.dev/en/tools/fate-grand-order-summon-probability/

- `status: supported` (copies 1–20, no SQ conversion) / `partial` (absence claims provisional)
- `method: rendered-text-fetch + page-source-html`
- `snapshot: none-source-only` (public wording: internal-only until a ≤14-day browser recheck, per the publication gate)
- `fetched: 2026-12-15` · `recheck-by: 2027-03-15` (+90d present-tense/absence claims)
- Snippets: “1–20 additional copies”; FAQ: “The calculation does not convert this to the
  number of Saint Quartz or the purchase cost.”
- Claims: NA solo repeatable 330 from 2026-07-04; current counter + custom rate + planned
  pulls (incl. bonuses); single advanced target % (default 90%); no SQ conversion.
  Absence claims (no tickets/bonus-progress input, no two-scenario comparison, no saved
  scenarios) stay provisional phrasing until a browser snapshot exists.

## GachaData — https://gacha-data.com/fate-grand-order/pull_planner/ (+ `gachacalc.js?v=b256a749`)

- `status: supported` (numeric/structural, JS-source) / `unverified-detail` (visual rendering)
- `method: page-source-html + page-source-js + rendered-text-fetch (changelog/static table)`
- `snapshot: none-source-only` (public wording: internal-only until a ≤14-day browser recheck, per the publication gate)
- `fetched: 2026-12-15` · `recheck-by: 2027-03-15` (+90d present-tense/absence claims)
- Snippets: changelog 2026-08-24 “Every pull planner can now price more than one copy of
  the same unit”; JS `COPIES_MAX = 7`, pity max = hardPity−1 (329), clean-slate ceilings
  from 0 for later copies, 900 SQ spark.
- Claims: multi-copy since 2026-08-24; cap 7; SQ-priced; share links. Visual slider /
  share-button appearance is snapshot-gated for public copy. Never call it NP1-only.

## FGOTier — https://fgotier.com/summon-calculator

- `status: supported` (source values) / `unverified-detail` (opened-dropdown visual)
- `method: page-source-html`
- `snapshot: none-source-only` (public wording: internal-only until a ≤14-day browser recheck, per the publication gate)
- `fetched: 2026-12-15` · `recheck-by: 2027-03-15` (+90d present-tense/absence claims)
- Snippets: static `<option>`s “Featured 4★, alone on its banner (2.1%)”, “one of two
  (1.4%)”, “one of three (0.8%)”; no-JS fallback table with separate 4★ columns.
- Claims: SQ/tickets-in, at-least-one-copy table, 330 = 900 SQ.

## Shipfu — https://shipfu.moe/fgo/droprate

- `status: supported` (inline-JS constants) / `unverified-detail` (rendered selector)
- `method: page-source-js (inline update_math)`
- `snapshot: none-source-only` (public wording: internal-only until a ≤14-day browser recheck, per the publication gate)
- `fetched: 2026-12-15` · `recheck-by: 2027-03-15` (+90d present-tense/absence claims)
- Snippets (inline JS, rarity-4 branch, verbatim operators): `case 1: chance = 1.5;` ·
  `case 2: chance = 1.2;` · `case 3: chance = 0.7;` · `case 4: chance = 0.7;` ·
  `case 5: chance = 0.5;` (servant rarity 4, by rate-up quantity).
- Claims: main calc at-least-one-copy with 900 SQ pity note. Cite encoded values as a
  dated snapshot; “stale” only vs §9-gate-verified per-server rates.

## fgosavings — https://www.fgosavings.com/probability

- `status: supported`
- `method: rendered-text-fetch`
- `snapshot: none-source-only` (public wording: internal-only until a ≤14-day browser recheck, per the publication gate)
- `fetched: 2026-12-15` · `recheck-by: 2027-03-15` (+90d present-tense/absence claims)
- Snippets: “Assumes a 0.8% SSR rate and 1.5% SR rate for a single rate up. These
  calculations DO NOT incorporate ten pull guaranteed 4*. Pity is not included in the
  NP2+ calculations.” NP1 geometric, NP2+ cumulative binomial.
- Claims: verbatim pity exclusion for NP2+ calculations.

## West Games — https://west-games.com/fgo-pity-calculator/

- `status: supported`
- `method: rendered-text-fetch`
- `snapshot: none-source-only` (public wording: internal-only until a ≤14-day browser recheck, per the publication gate)
- `fetched: 2026-12-15` · `recheck-by: 2027-03-15` (+90d present-tense/absence claims)
- Snippet (page dated July 6, 2026): “If the rate-up SSR already appeared, the 330
  guarantee is considered spent for this banner.”
- Claims: pity modelled as spent after first rate-up copy (pre-repeatability rules,
  outdated for EN after 2026-07-04). Highest-risk row — recheck first at the gate.
