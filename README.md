# ANIMUSPHERE — unofficial FGO summon odds calculator (fan tool)

ANIMUSPHERE is an unofficial, non-commercial fan project, not affiliated with or endorsed
by TYPE-MOON, Aniplex, Lasengle, or the FGO Project. “Fate/Grand Order” and related names
belong to their respective owners and are used only to describe the subject of this
calculator. No game images, logos, music, or scenario text are used here; all design and
code are original. Rates and guarantee rules are paraphrased summaries — verify them in
your in-game Summon Details, which differ by server, banner, and date.

A static website that estimates pulls and Saint Quartz needed for additional copies of a
featured SSR Servant, including the 330-summons Guaranteed Summon (pity) starting from your
current banner counter. ANIMUSPHERE takes its name from a fictional magus family in
Fate/Grand Order.

## Status

Phase 1 core launch (plan v7 §9): the calculator UI is live in the Svelte island — hero
percentile table, server/rate, target copies, pity counter + bonus, wallet/manual-pulls
inputs, forward strip, assumptions layering, and copy-as-text sharing — all on the Phase 0
frozen contracts (schema, rulesets, engine, solvers, codec, resolver) with tests.
Remaining Phase 1 follow-ups: an automated 320px visual-regression harness (manual 320px
verification done, evidence in `evidence/ui/`; see `docs/contracts.md` deferred gates) and
component tests (URL hydrate/clipboard/debounce). Opening a share link already loads it
(read-only); writing share URLs back to the address bar is Phase 2, comparison Phase 3,
and SR targets are verification-gated (Phase 4).
No license has been chosen yet (`package.json` is `UNLICENSED` + private) — maintainer
decision pending. See `docs/ANIMUSPHERE-plan-v7.md` and `docs/contracts.md`.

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
   (one-time step — already completed for this repo via the Pages API on 2026-12-15;
   keep this step for fresh forks). The workflow itself is committed.
2. Push `main`. The `Pages` workflow runs tests/checks, builds, and deploys.

## Recovery playbook (neglect-resume)

The deployed static site keeps serving even if the project sits idle — only rebuilding
can break it. To resume: check out the latest tagged commit (or `main`), use the Node
major in `.nvmrc`, `npm ci`, then `npm test && npm run check && npm run build`. Recovery
points are tagged commits + the committed lockfile; never patch minified `dist/` output.
Quarterly: scan `docs/competitors.md` recheck-by dates and the official-notice triggers
in plan §10 (EN/JP anniversary pages, FAQ #44/#46/#48 and #1457 changes) before changing
any ruleset data.

## File map

- `src/lib/` — pure core: `types`, `rulesets`, `validate`, `engine`, `solvers`,
  `codec`, `resolver`, `seedValidation`, `result`, `copy`. No framework/DOM imports.
- `src/pages/index.astro` — static shell (skeleton + `<noscript>` outside the island).
- `src/components/` — Svelte island (`Calculator.svelte` + registry components:
  Panel, Field, Stepper, RadioCard, SegmentedControl, DataTable, HeadlineStrip,
  Disclosure, AssumptionList, Badge, FooterNote); self-initializes from the URL.
- `src/styles/global.css` — theme tokens + component styles (contrast-tested).
- `docs/contracts.md`, `docs/competitors.md`, `docs/fonts.md`, `docs/adr/` — contracts,
  evidence, font licences, and decision records.

## Extension checklists

Add an engine: registry entry → codec fields → panel fields → tests → migration fixture.
Add a scenario field: schema → validator → codec → panel → tests → migration fixture.
Add a continuity exception (post-v1): enumerate `lineupIds` + count-asserted seed tests →
ruleset data only; resolver already handles it (see ADR 0002).

## Privacy

This site itself uses no accounts, analytics, advertising, or tracking scripts, and loads
no third-party fonts or scripts. It is hosted on GitHub Pages. GitHub states that a
visitor’s IP address is logged and stored for security purposes, whether or not you are
signed in to GitHub. Your browser also sends the requested URL — including any scenario
parameters — to GitHub to load the page, so do not put private information in a label:
anyone with a shared link can see those parameters, and the URL may remain in your browser
history. GitHub’s general privacy statement describes additional technical/website-usage
data it may process for its services generally (such as request dates/times, pages viewed,
and device information) and cookies, but its Pages documentation does not specify every
field retained in Pages request logs. I do not operate GitHub’s hosting infrastructure or
receive its logs. (Short form of the canonical footer text in `src/pages/index.astro`.)
