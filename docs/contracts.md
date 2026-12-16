# Contracts (frozen in Phase 0)

The authoritative design record is `docs/ANIMUSPHERE-plan-v7.md` (adopted 2026-12-15,
after five external audit rounds). This file is the short map from that plan to code.
If they disagree, the plan wins and this file gets fixed in the same change.

## Pure core (`src/lib/`, no framework/DOM imports)

| Module | Contract |
|---|---|
| `types.ts` | Scenario + Ruleset schema v1. `additionalCopies` is derived, never stored. |
| `rulesets.ts` | Versioned ruleset data only. Literal pinned `sourceUrls`. `continuityExceptions: []` in every v1 ruleset (Option B). |
| `validate.ts` | `validateScenario(input, ruleset)` — one pure function gating UI entry and URL import. Input never mutated; canonicalisations always carry a notice. Unknown exception (v1) ⇒ asserted-import path, never "verified". |
| `engine.ts` | DP kernel + structural certainty. Certainty is derived from mode/ruleset state, never float-CDF equality. `quantile(1)` returns `certainAt` or `null`. Oversize work trips `WorkBudgetError`. |
| `solvers.ts` | Shared `counted(t,e,d)`; forward (max counted) and inverse (min SQ ≥ R) with frozen tie-breaks. No clock/`Date` anywhere. |
| `codec.ts` | URL grammar v1: query params, indexed scenarios (`?v=1&n=…&0.…`). Unknown future `v` ⇒ safe defaults + notice. Old parsers kept forever with golden links once shipped. |
| `resolver.ts` | `resolveCarriedException(prev, next, {prevCampaignId, nextCampaignId}, exceptionId, getRuleset)` — UI-action only. Campaign is an explicit typed input, never persisted in `Scenario`. Imported prev (no picker selection) ⇒ reject. |
| `seedValidation.ts` | Exact-key-whitelist + value-invariant seed tests; shipped v1 seeds assert empty exception registry. |
| `result.ts` | `buildResult()` assembles `{scenario, ruleset, structural, quantiles, breakdowns, assumptionsApplied[]}`: qualifiers are generated here, never in UI. |
| Page title policy | Plain `ANIMUSPHERE` in `<title>`/header/exports line 1. The unofficial-fan-tool qualifier appears once: the site footer (and the closing line of share text). No em dashes in user-visible copy (grep-tested). |
| `copy.ts` | Pure frozen copy builders (11-pull caveat, custom-mode warning, scoped conversion sentence, validity chip, ticket-evidence sentence) interpolating ruleset values. |

## UI shell (`src/pages`, `src/components`, `src/styles`)

- Astro static output, `site` + `base` set for the GitHub Pages project site.
- Svelte 5 island via `client:only="svelte"`. The island self-initializes from the URL
  codec on mount (read-only hydrate in Phase 1; write-back is Phase 2). There is no
  separate store module yet: UI state lives in `Calculator.svelte`, and all calculation,
  validation, copy, and result assembly is delegated to pure `lib/` builders
  (`buildResult`, copy builders) — components must not hand-compute results. No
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
object; result assembly itself lives in `lib/result.ts` + `lib/copy.ts`.

## Validator precedence note

In `validateScenario`, the carried-exception canonicality check reads `pityDone`
**before** the `none`-mode canonicalisation to 0, so toggling guarantee mode cannot
rescue a non-preserved carried counter. `guaranteeUsed` applicability
canonicalisation (before it) follows plan §5 ordering.

## Deferred gates (named, not silently assumed)

These plan §13/§7 items are explicitly deferred behind named phases; Phase 0 does not
claim them:

- **Phase 1 (core launch UI landed):** hero percentile table, all wallet/pity/rate inputs,
  forward strip + wallet readout, assumptions layering, copy-as-text sharing with the
  travelling title line — implemented in `Calculator.svelte` over `buildResult()`/copy
  builders. Self-hosted fonts done (`docs/fonts.md`). 320px layout manually verified
  against the real table on 2026-12-16 at commit `17c4547` (evidence retained:
  `evidence/ui/phase1-desktop-fullpage.jpg` SHA-256 `CA98E2C7…DF9CA`,
  `evidence/ui/phase1-320-squeezed.jpg` SHA-256 `1CD518DE…EBF42` — the 320px shot forced
  body width to 320px in the preview tab, table labels wrap with no horizontal overflow);
  an *automated* visual-regression harness (Playwright) remains a Phase 1 follow-up gate
  before it can be called CI evidence. Component tests (URL hydrate, clipboard, debounce)
  are likewise pending as a named gate. Sticky headline bar and 200%-zoom/landscape
  testing remain deferred enhancers (plan §6).
- **Phase 2:** share-link write-back UI, chart rendering, hostile-label SVG fixture in
  the chart builder.
- **Phase 3:** comparison UI and its Playwright smoke test.
- A seeded Monte-Carlo cross-check **is** in the suite from Phase 0 (`mc.test.ts`,
  deterministic PRNG, CDF tolerance max(0.5pp, 4·SE)).

## Compatibility policy

- Codec `v=1` froze at the Phase 1 release commit (`17c4547`). Field additions after
  this point require a migration fixture (and a codec version bump if the wire format
  changes incompatibly). Read-side hydration of v1 links shipped in Phase 1; write-back
  (`replaceState`) is Phase 2.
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
