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
| `seedValidation.ts` | Exact-key-whitelist seed tests; shipped v1 seeds assert empty exception registry. |

## UI shell (`src/pages`, `src/components`, `src/styles`)

- Astro static output, `site` + `base` set for the GitHub Pages project site.
- Svelte 5 island via `client:only="svelte"`. The island self-initializes its store
  from the URL codec; no Astro-passed props, no duplicated static calculator markup.
- Fallback skeleton + `<noscript>` are static Astro-shell markup **outside** the island,
  removed on mount. A never-mounted client-only component cannot render its own fallback.
- Theme tokens in `src/styles/global.css`; tests assert ≥7:1 contrast for rendered pairs
  and grep-ban literal `330`/`900` in page markup (values come from ruleset data).

## Svelte idiom subset

Components are thin views over pure store transitions in `lib/`. No logic in components,
no Svelte stores imported by `lib/`, no framework imports in `lib/`. Document additions
here before using a new Svelte feature.

## Compatibility policy

- Codec `v=1` is frozen at first ship. Nothing has shipped yet, so Phase 0 may still
  add fields with tests (as `lineupId` was added pre-freeze in plan v6).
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
