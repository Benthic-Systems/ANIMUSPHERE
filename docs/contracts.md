# Contracts (frozen in Phase 0)

The authoritative design record is `docs/ANIMUSPHERE-plan-v7.md` (adopted 2026-12-15,
after five external audit rounds). This file is the short map from that plan to code.
If they disagree, the plan wins and this file gets fixed in the same change.

## Pure core (`src/lib/`, no framework/DOM imports)

| Module | Contract |
|---|---|
| `types.ts` | Scenario + Ruleset schema v1. `additionalCopies` is derived, never stored. |
| `rulesets.ts` | Versioned ruleset data only. Literal pinned `sourceUrls`. `continuityExceptions: []` in every v1 ruleset (Option B). |
| `validate.ts` | `validateScenario(input, ruleset)`. One pure function checks UI entry and URL import. Input never mutated; canonicalisations always carry a notice. Unknown exception (v1) ⇒ asserted-import path, never "verified". |
| `engine.ts` | DP kernel + structural certainty. Certainty is derived from mode/ruleset state, never float-CDF equality. `quantile(1)` returns `certainAt` or `null`. Oversize work trips `WorkBudgetError`. |
| `solvers.ts` | Shared `counted(t,e,d)`; forward (max counted) and inverse (min SQ ≥ R) with frozen tie-breaks. No clock/`Date` anywhere. |
| `codec.ts` | URL grammar v1: query params, indexed scenarios (`?v=1&n=…&0.…`). Unknown future `v` ⇒ safe defaults + notice. Old parsers kept forever with golden links once shipped. |
| `resolver.ts` | `resolveCarriedException(prev, next, {prevCampaignId, nextCampaignId}, exceptionId, getRuleset)`. Use only for UI actions. Campaign is an explicit typed input, never persisted in `Scenario`. Imported prev (no picker selection) ⇒ reject. |
| `seedValidation.ts` | Exact-key-whitelist + value-invariant seed tests; shipped v1 seeds assert empty exception registry. |
| `result.ts` | `buildResult()` assembles `{scenario, ruleset, structural, quantiles, cdfSeries, breakdowns, assumptionsApplied[]}` (one `evaluate()` run feeds table and chart alike): qualifiers are generated here, never in UI. |
| Page title policy | Plain `ANIMUSPHERE` in `<title>`/header/exports line 1. The unofficial-fan-tool qualifier appears once: the site footer (and the closing line of share text). No em dashes in user-visible copy (grep-tested). |
| `copy.ts` | Pure copy builders (11-pull caveat, custom-mode warning, scoped conversion sentence, validity chip, ticket-evidence sentence, shared `QUANTILE_LABELS`) interpolating ruleset values; share-text wording was revised in the Phase 3 audit pass (no internal ruleset ids), number formats pinned by tests. |
| `chart.ts` | Pure CDF chart model + SVG builder over the result `cdfSeries`. Multi-series shape from the start; context-correct XML escaping (scenario labels are hostile input); structural tails (snap to 1 only at/past `certainAt`, plot-clamp with open endpoint otherwise); finite/clamped numbers only. |
| `compare.ts` | Pure Phase 3 comparison model: B-minus-A quantile/expected/guarantee deltas with like-with-like guarantee scopes (cross-category never deltas), chance-at-budget and SQ-to-90% lines via `formatPercent`, plain `deltaText`, and `summarizeDifferences` for the editor's diff chips. Plans are mutually exclusive alternatives; counters never carry between plans in v1. |
| `urlSync.ts` | Pure write-back decisions: canonical encoding via the codec, order-insensitive equality short-circuit, protected-import guard, scenario-cap guard. All DOM/`replaceState` stays in the island. |

## UI shell (`src/pages`, `src/components`, `src/styles`)

- Astro static output, `site` + `base` set for the GitHub Pages project site.
- Svelte 5 island via `client:only="svelte"`. The island self-initializes from the URL
  codec on mount and owns every `replaceState` write (Phase 2): its debounced writer effect
  encodes only validated scenarios (Plan A, Plan B when comparing, plus any
  further validated plans preserved (re-encoded canonical form) beyond the two
  shown, so links are never truncated or index-shifted on load),
  equality-short-circuits via `urlSync`, preserves the fragment, leaves unhydratable
  or unshowable-extra links untouched until the first genuine edit, and re-hydrates
  on `popstate` only when the search differs from the last seen/written value. There
  is no separate store module: the writer effect in `Calculator.svelte` is the
  single sync owner (the only other write is the Start-fresh clear), UI state
  otherwise lives there, and all calculation,
  validation, copy, and result assembly is delegated to pure `lib/` builders
  (`buildResult`, copy builders). Components must not calculate results themselves. No
  Astro-passed props, no duplicated static calculator markup.
- Fallback skeleton + `<noscript>` are static Astro-shell markup **outside** the island,
  removed on mount. A never-mounted client-only component cannot render its own fallback.
- Theme tokens in `src/styles/global.css`; tests assert ≥7:1 contrast for rendered pairs
  and grep-ban literal `330`/`900` in page markup (values come from ruleset data).

## Svelte idiom subset

Components are thin views over pure `lib/` builders. No logic in components,
no Svelte stores imported by `lib/`, no framework imports in `lib/`. Document additions
here before using a new Svelte feature. Current idiom subset: runes (`$state`, `$derived`,
`$effect`, `$props`), snippet children (`Field`/`Panel`/`Disclosure`), callback props.
Deviation record: `Calculator.svelte` holds UI/input state and derives the scenario
object; result assembly itself lives in `lib/result.ts` + `lib/copy.ts`. Phase 3 Plan B
mirrors Plan A's scalar state per plan (own ruleset, identity snapshot, and guarantee
override) instead of sparse shared-base overrides; shared-base behavior is approximated
by initializing Plan B as a copy of Plan A plus the pure diff-chip summary, so untouched
Plan B round-trips exactly and no Plan A global is ever shared into Plan B's encoding.
`{@html}` is
used once, for the chart SVG string built by pure `lib/chart.ts` (context-correct
escaping lives there; the component interpolates no markup of its own).

## Validator precedence note

In `validateScenario`, the carried-exception canonicality check reads `pityDone`
**before** the `none`-mode canonicalisation to 0, so toggling guarantee mode cannot
rescue a non-preserved carried counter. `guaranteeUsed` applicability
canonicalisation (before it) follows plan §5 ordering.

## Deferred gates (named, not silently assumed)

These plan §13/§7 items are explicitly deferred behind named phases (Phase 0 claimed
none of them):

- **Phase 1 (core launch UI landed):** hero percentile table, all wallet/pity/rate inputs,
  forward strip + wallet readout, assumptions layering, copy-as-text sharing with the
  travelling title line. `Calculator.svelte` implements it using `buildResult()`/copy
  builders. Self-hosted fonts done (`docs/fonts.md`). 320px layout manually verified
  against the real table on 2026-12-16 at commit `17c4547` (evidence retained:
  `evidence/ui/phase1-desktop-fullpage.jpg` SHA-256 `CA98E2C7…DF9CA`,
  `evidence/ui/phase1-320-squeezed.jpg` SHA-256 `1CD518DE…EBF42`). The 320px shot forced
  body width to 320px in the preview tab. Table labels wrap with no horizontal overflow.
  An *automated* visual-regression harness (Playwright) remains a Phase 1 follow-up gate
  before it can be called CI evidence. Component tests (URL hydrate, clipboard, debounce)
  are likewise pending as a named gate. Sticky headline bar and 200%-zoom/landscape
  testing remain deferred enhancers (plan §6).
- **Phase 2 (landed):** share-link write-back (single writer effect, Copy link +
  privacy note, shared-plan banner with Keep / Start fresh and carried Keep / Reset)
  and the CDF chart (multi-series-ready model, structural tails, hostile-label
  escaping tests) shipped on the frozen v1 codec, with all inputs combined into one
  "Your plan" window. Verified by unit tests (chart-vs-table 90% agreement; sync
  equality, multi-plan preservation, and the protected-write decision) and manual
  browser checks at desktop and forced-320px widths for the component wiring
  (banner, popstate, clipboard); an automated Playwright harness remains a
  follow-up gate before any of this counts as CI visual/component evidence.
- **Phase 3 (landed):** comparison UI on the same frozen codec (no `v` bump): pure
  `compare.ts` deltas (B minus A, text-labelled, like-with-like guarantee scopes),
  a Plan B editor inside the "Your plan" window (starts as a copy of Plan A; new-banner
  creation goes through `resetToNewScope` and never carries counters), one aligned
  stacked-delta table on mobile and desktop, mutually-exclusive labelling, and the
  two-series chart. A valid second scenario in a shared link promotes to editable
  Plan B. The link keeps plans beyond the two shown. The app drops them only
  when the user stops comparing or when an invalid second plan makes their
  index unrepresentable. In that case, the app explains the issue on load
  and drops them on the first write. Verification includes unit tests
  (compare anchors, manual-mode and guarantee-kind matrix, diff summary) and manual
  browser checks (enable/edit/reload/toggle-off, forced-320px table). The automated
  Playwright smoke (shared-link load -> compare -> chart) remains a named follow-up
  gate, same as the Phase 1/2 harness gates above. Post-audit fixes (Phase 3 swarm
  re-audit + design review): `errorText` map-index bug, index-shift and copy-link
  protection bypass, stale Plan B across popstate, both-carried sequential banner
  reset, compared-model points derived from displayed percents, hypothetical
  guarantee labelling, per-plan accessible names/shortfall/daily flags, k=0 compare
  reachability, chart left-margin clip fix with a "You" wallet marker and labelled
  lone series, and plain-language/copy cleanup. (A sticky headline was tried and
  reverted in the re-audit: the headline section is too short for sticky to travel;
  the sticky-bar/two-column layout remains a named deferred gate, as does the
  automated Playwright/component harness.)
- A seeded Monte-Carlo cross-check **is** in the suite from Phase 0 (`mc.test.ts`,
  deterministic PRNG, CDF tolerance max(0.5pp, 4·SE)).

## Compatibility policy

- Codec `v=1` froze at the Phase 1 release commit (`17c4547`). Field additions after
  this point require a migration fixture (and a codec version bump if the wire format
  changes incompatibly). Read-side hydration of v1 links shipped in Phase 1; write-back
  (`replaceState`) shipped in Phase 2 on the same frozen wire format (no codec change).
  Phase 3 comparison also needs no codec change: indexed scenarios shipped in the v1
  grammar from day one, so golden links are unchanged (no bump, no migration fixture).
- Old-version decoders/migrations are kept permanently once published, with golden-link fixtures.
- Ruleset changes are data changes: config → seeded MC cross-check → golden diff review →
  tests → `verifiedAsOf` stamp → changelog entry (plan §10).

## CI / deploy

- One workflow (`.github/workflows/pages.yml`): `npm test` + `npm run check`
  (`astro check`, `svelte-check`, `tsc --noEmit`) gate build/deploy.
- All Actions `uses:` SHA-pinned with `# vX.Y.Z` comments; Dependabot grouped monthly.
  Review grouped PRs to confirm pins stay SHAs with matching version comments.
- No per-deploy `dist/` release asset: a failed build/deploy leaves the last successful
  Pages deployment serving. Recovery = revert/redeploy from tagged commit + lockfile.
