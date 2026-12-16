# ANIMUSPHERE

ANIMUSPHERE is an unofficial, non-commercial fan project, not affiliated with or endorsed
by TYPE-MOON, Aniplex, Lasengle, or the FGO Project. “Fate/Grand Order” and related names
belong to their respective owners and are used only to describe the subject of this
calculator. No game images, logos, music, or scenario text are used here; all design and
code are original. Rates and guarantee rules are paraphrased summaries. Verify them in
your in-game Summon Details, which differ by server, banner, and date.

A static website that estimates pulls and Saint Quartz needed for additional copies of a
featured SSR Servant, including the 330-summons Guaranteed Summon (pity) starting from your
current banner counter. ANIMUSPHERE takes its name from Fate/Grand Order's Animusphere
family: Marisbury Animusphere, the story's main antagonist, and his daughter Olga
Marie, its main heroine.

## Status

Phase 3 (plan v7 §9): the calculator UI is live in the Svelte island with all inputs
combined into one "Your plan" window (server/rate, target copies, pity counter +
bonus, wallet/manual-pulls), the hero percentile table, forward strip, assumptions
layering, copy-as-text and Copy-link sharing with share links that write back to the
address bar as you type, the odds chart under the table, and two-plan comparison
(Plan B editor in the same window, stacked-delta table, two-series chart), all on the
Phase 0 frozen contracts (schema, rulesets, engine, solvers, codec, resolver) with tests.
Remaining follow-ups: an automated 320px visual-regression harness (manual 320px
verification done, evidence in `evidence/ui/`; see `docs/contracts.md` deferred gates)
and automated component/Playwright tests (URL sync/clipboard/debounce, compare smoke).
SR targets are verification-gated (Phase 4).
Licensed under the MIT License (see `LICENSE`). That covers this project's original
code, copy, and design only; it grants no rights in Fate/Grand Order or related marks,
which belong to their owners. See `docs/ANIMUSPHERE-plan-v7.md` and `docs/contracts.md`.

## Local development

```sh
npm ci
npm run dev      # astro dev
npm test         # vitest
npm run check    # astro check + svelte-check + tsc --noEmit
npm run build    # astro build → dist/ (never edit dist/ by hand)
```

Node version: see `.nvmrc` (LTS major, mirrored in CI).

## Deploy (GitHub Pages, one-time)

1. In the repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**
   (one-time step, already completed for this repo via the Pages API on 2026-12-15;
   keep this step for fresh forks). The workflow itself is committed.
2. Push `main`. The `Pages` workflow runs tests/checks, builds, and deploys.

## Recovery playbook (neglect-resume)

The deployed static site keeps serving even if the project sits idle. Only rebuilding
can break it. To resume: check out the latest tagged commit (or `main`), use the Node
major in `.nvmrc`, `npm ci`, then `npm test && npm run check && npm run build`. Recovery
points are tagged commits + the committed lockfile; never patch minified `dist/` output.
Quarterly: scan `docs/competitors.md` recheck-by dates and the official-notice triggers
in plan §10 (EN/JP anniversary pages, FAQ #44/#46/#48 and #1457 changes) before changing
any ruleset data.

## File map

- `src/lib/`: pure core (`types`, `rulesets`, `validate`, `engine`, `solvers`,
  `codec`, `resolver`, `seedValidation`, `result`, `copy`, `chart`, `urlSync`, `compare`). No framework/DOM imports.
- `src/pages/index.astro`: static shell (skeleton + `<noscript>` outside the island).
- `src/components/`: Svelte island (`Calculator.svelte` + registry components:
  Panel, Field, Stepper, RadioCard, SegmentedControl, DataTable, HeadlineStrip,
  Disclosure, AssumptionList, Badge, FooterNote, HelpTip); self-initializes from the URL.
- `src/styles/global.css`: theme tokens + component styles (contrast-tested).
- `docs/contracts.md`, `docs/competitors.md`, `docs/fonts.md`, `docs/adr/`: contracts,
  evidence, font licences, and decision records.

## Extension checklists

Add an engine: registry entry → codec fields → panel fields → tests → migration fixture.
Add a scenario field: schema → validator → codec → panel → tests → migration fixture.
Add a continuity exception (post-v1): enumerate `lineupIds` + count-asserted seed tests →
ruleset data only; resolver already handles it (see ADR 0002).

## Privacy

This site has no accounts, analytics, ads, or tracking, and loads no third-party fonts
or scripts. It is hosted on GitHub Pages, which logs IP addresses for security. Your
browser sends the full URL, including scenario settings, to GitHub. Anyone with a shared
link can see those settings, and links stay in browser history, so keep private details
out of labels. GitHub may process other technical data and cookies. See GitHub’s privacy
statement for details. I do not receive GitHub’s host logs. (Short form of the footer
text in `src/pages/index.astro`.)
