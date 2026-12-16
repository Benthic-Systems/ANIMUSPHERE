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

Phase 0 contracts freeze (plan v7, five external audit rounds): schema, rulesets, engine,
cost solvers, URL codec, continuity resolver, theme tokens, CI — all in place with tests.
The full calculator UI lands in Phase 1. See `docs/ANIMUSPHERE-plan-v7.md` (§13 is the
Phase 0 exit checklist) and `docs/contracts.md`.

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

1. Push `main`. The `Pages` workflow runs tests/checks, builds, and deploys.
2. In the repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**
   (one-time step; the workflow itself is committed).

## File map

- `src/lib/` — pure core: `types`, `rulesets`, `validate`, `engine`, `solvers`,
  `codec`, `resolver`, `seedValidation`. No framework/DOM imports.
- `src/pages/index.astro` — static shell (skeleton + `<noscript>` outside the island).
- `src/components/Calculator.svelte` — Svelte island, self-initializes from the URL.
- `src/styles/global.css` — theme tokens (contrast-tested).
- `docs/contracts.md`, `docs/competitors.md`, `docs/adr/` — contracts and evidence.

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
data it may process for its services generally, but its Pages documentation does not
specify every field retained in Pages request logs. The maintainer does not operate
GitHub’s hosting infrastructure or receive its logs.
