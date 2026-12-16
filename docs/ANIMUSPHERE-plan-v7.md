# ANIMUSPHERE — Audited Plan v7

> Status: v7 adopted 2026-12-15. Supersedes v6. Incorporates (a) the original planning swarm, (b) the adversarial audit swarm, (c) external ChatGPT audit round 1 + 5-agent verification, (d) external ChatGPT audit round 2 + 3-agent verification, (e) external ChatGPT audit round 3 + 3-agent verification, (f) external ChatGPT audit round 4 + 3-agent verification, and (g) external ChatGPT audit round 5 + 3-agent verification. Where verifiers disagreed, the resolution is noted inline.
> Companion files on Desktop: `fgo-weekend-project-ideas.md`, `ANIMUSPHERE-plan-v2.md`, `ANIMUSPHERE-plan-v3.md`, `ANIMUSPHERE-plan-v4.md`, `ANIMUSPHERE-plan-v5.md`, `ANIMUSPHERE-plan-v6.md` (audit trail).

---

## 1. Project identity and intent

- **Name:** ANIMUSPHERE — after the Animusphere magus family in Fate/Grand Order (Clock Tower Astromancy: future prediction / observation of the planet; founders/funders of Chaldea). Sibling codenames: ZEROSAIL, MOBILIS. Single-token FGO-lore codenames are the house style.
- **Site title (travels everywhere — header, `<title>`, `og:title`/meta, README, line 1 of exports):** `ANIMUSPHERE — unofficial FGO summon odds calculator (fan tool)`
- **What it is:** a static website calculating FGO summon odds — summons (and Saint Quartz) needed for additional copies of a featured SSR at various confidence levels, modelling the 330-summons Guaranteed Summon (pity), including the player's current counter mid-banner.
- **What it is not:** banner calendar, savings tracker, servant database, pull simulator, multi-target wishlist planner. No maintained external datasets.
- **Maintainer:** solo developer, not a website person, building with AI agents; look/design is the stated top priority; escaping a stressful emulator project, so the work must stay enjoyable. **Expansion over time is explicitly welcome** — governing principle is *expandable without rewrites* via frozen contracts, not minimal surface.
- **Hard constraints:** no backend, no accounts, no database, no analytics/tracking scripts added by the site, no scraped datasets, no game assets (images/logos/music/scenario text). Text rates/facts paraphrased in original words + original code/CSS/SVG. Non-commercial fan tool (§11).

### Name availability (checked 2026-12-15; indicative only, never publish as clearance)

- No FGO fan project using the exact name ANIMUSPHERE was found (negative result, not proof).
- GitHub `@Animusphere` taken (unrelated user, since 2019); org `animu-sphere` displays "Animusphere" (OpenUSD/VFX org). Publish under the maintainer's own account; disambiguate via subtitle/domain.
- `animusphere.dev` / `.gg`: no RDAP registration record found 2026-12-15 (`.gg` RDAP unreliable — confirm at registrar). Grab early: renaming gets expensive once share links circulate.

Rejected-name research (trail): PAPERMOON (two FGO projects own it), TRIHERMES (live lore wiki), CHALDEAS (Chaldea app's own module), SHEBA (quinnjr/fgo-sheba), TRISMEGISTUS (atlasacademy/trismegistus repo + taken username), RAYSHIFT (rayshift.io), LAPLACE/MOONCELL (major FGO projects), KALEIDOSCOPE (trademarked app). Fallbacks if ever needed: SPIRITRON (cleanest checks), ZEROCOMPASS (exact Ordeal Call I subtitle).

---

## 2. Verified game rules

Primary sources: official EN FAQ #44/#46/#48, JP FAQ #1457, official EN 9th Anniversary campaign page, JP 2025-12-10 Part 2 Final Chapter pickup notice, EN LB4/LB5 Clear Support notices (Sep/Oct 2026), official Summon Details templates.

- **Guaranteed Summon:** on an eligible Limited Time Pickup Summon, if the featured Pickup ★5 SSR has not appeared in the first 329 summons, summon #330 is guaranteed to be that Servant. If the trigger lands inside an 11-pull, the forced copy is within that multi, separately from the multi's ★4+/★3+ floors, and remaining draws start the next cycle.
- **Counter scope (default rule, notice-specified exceptions):** per banner page / per lineup. Simultaneous pickups count separately; daily-rotation lineups reset when the lineup changes (EN FAQ #44). A banner's own notice can override the default **for named counters only**:
  - (i) **Repeated appearances of the same named pickup within one campaign** (JP 2025-12-10 Part 2 Final Chapter All-Servants pickup): pity and +1 Bonus counts carry across sub-periods and aggregate toward 330 although the summon screen shows only the current sub-period's dates, but the **daily paid count is not preserved** — it resets at 00:00 on the lineup-change day and at the daily 04:00 JST reset.
  - (ii) **Clearing a story gate that adds a story-limited Craft Essence pickup to a lineup's pool mid-period** (EN LB4/LB5 Clear Support, Sep–Oct 2026): clearing the specified chapter during the summon period **does not reset the daily 1×, +1 Bonus, or Guaranteed Summon (pity) counts** — a daily pull already used that game-day stays used (the stays-used/no-second-daily reading is *inferred* from "will not be reset"; the notices do not explicitly address a second grant), and the daily count still resets at the normal 21:00 PDT/PST boundary. The exception operates inside each individual Servant lineup; it does not merge distinct pickups.
  - No carry-over after the overall pickup ends. **Pity, +1 bonus progress, and daily-paid eligibility are three separately scoped counters (`pityScopeId` / `bonusScopeId` / `dailyScopeId`)** — never key any of them to displayed period dates alone. Stable pickup identity is a fourth, separate thing: `scope.lineupId` (picker-constrained, maintainer-enumerated; persists across same-named sub-periods, changes for a different named pickup — campaign membership alone is *not* same-pickup proof; the JP 2025 campaign spans 184 summon varieties). A continuity exception preserves only the counters listed in its `preservedCounters`, and the JP repeat carry requires the same `lineupId` on both sides (§5 resolver). The daily effective key is `(dailyScopeId × game-day)`; day rollover is date/slot logic, not a stored-ID rewrite.
- **Reset conditions (pity, default scope):** only (a) obtaining the featured SSR within 329, or (b) the forced 330th. Then a new count begins from the next summon. **Spooks (off-rate SSRs) do not reset the featured counter.**
- **What counts toward pity:** paid SQ, free SQ, Summon Tickets, each multi's +1 bonus summon, the once-a-day 1× paid-SQ summon. Story Summon and Friend Point Summon are excluded.
- **Repeatability timeline:** once-per-banner originally (JP Jan 2022; pre-change EN notices show "one time only" / "Guaranteed Summon has ended"). JP limit removed **2024-08-04 18:00 JST**; EN implemented **2026-07-04 18:00 PDT** ("Implementation Date: 2026-07-04 18:00 PDT (GMT -7)", official EN campaign page). Third-party "June 2026" EN dates are wrong. Both timestamps are **pinned/official** (not inference): EN ruleset seed carries `https://fate-go.us/9th_anniversary/campaign/` ("Implementation Date: 2026-07-04 18:00 PDT (GMT -7)"), JP seed carries `https://news.fate-go.jp/2024/9th_anniversary/` (2024-08-04 18:00 JST). KR/CN/TW dates are **not verified** — print none.
- **Rates:** featured SSR on a solo pickup = 0.8% (of 1% total SSR Servants; was 0.7% in JP pre-2019). Rates are per-banner-notice values — default 0.8% in UI, always overridable from Summon Details. Historical double-SSR rate-ups were 0.4% each; post-pity evidence (Kamigame JP; official per-page singular "the Pickup ★5 Servant" wording) indicates simultaneous SSR pickups are separate pages/counters. No official text confirms what 330 would deliver on a hypothetical single-page double-SSR banner — **v1 guarantee claims are solo-only**, and public copy claims only this calculator's scope, never "the game never offers X."
- **Visible counter:** the count until the guarantee is checkable in that banner's **Summon History** (EN FAQ #44; JP FAQ #1457 / JP 9th Anniversary notice: the until-guarantee count is displayed there) — opened from the bottom-left menu on that summon screen, not a persistent on-screen counter in official descriptions. Summon History is per-screen, past-60-days only, up to 500 items per history (11× overflow exception), unavailable after a Limited Time Summon ends (EN FAQ #46). Users with older pulls or ended banners must use their own records.
- **SR (future phase):** current documented solo featured SR rate is 2.1% (JP change Jan 2023 per Famitsu; Kamigame current table solo 2.1 / double 1.4 / triple 0.8). Per-server/per-pickup-count verification against official Summon Details is required at the SR gate (§9) — never copy one server's table into another (Fandom's NA double-SR column is stale; official EN Aug 2024 double SR = 1.4% each).

### 11-pull floor caveat (approved on-page wording, verbatim)

> Assumptions: no disclosed soft-pity ramp before the hard guarantee, so pulls 1–329 of a cycle are treated as independent trials at the featured rate. 11-pull floors are not modelled: official details say the guaranteed ≥3★ Servant distribution differs from the published table and the slot mechanics are undisclosed, so percentages — especially for 11-pull multis — are an independent-per-summon approximation, not exact in-game distributions. The direction and size of any difference are not disclosed.

Never print "close approximation," "conservative," or "does not affect SSR odds" as game facts (the community absolute-rate-preservation theory is inference, labelled unverified speculation by Kamigame).

---

## 3. Cost conversion — action-level solvers

Summons drive probability; SQ/tickets/daily pulls only determine how many *counted* summons a budget buys and what a required counted number costs.

### Bonus mechanics

- Per scope: **bonus progress** b ∈ 0..9 = bonus-eligible draws since the last +1 bonus summon.
- Bonus-eligible draws: SQ singles (paid *or* free SQ, 3 SQ each), ticket singles (1 ticket), and each of the 10 draws of a 30-SQ multi. **Ticket→bonus advancement is community consensus + official-exclusion inference** (Kamigame/@wiki ticket guides; EN FAQ #48 explicitly excludes only the daily pull) — *no explicit official EN/JP sentence was found*. It is a ruleset property (`ticketAdvancesBonus` + `ticketAdvancesBonusEvidence: 'official'|'community'|'assumed'`) and an assumption carried into results whenever tickets are used — never printed as established official fact.
- The **daily 1× pull costs 1 Paid SQ specifically** (pack "extra" SQ is Free SQ), counts toward pity, and **does not advance +1** (EN FAQ #48). Once/day/lineup; daily scope per §2.
- At b=10 a bonus draw is granted in the same action (single action becomes 2 draws; a multi is 10+1 atomically) and b resets to 0. No deferring/declining. Bonus draws count toward pity.

### Shared counted function

```
eligible(t,e)   = e + (ticketAdvancesBonus ? t : 0)        // daily pulls never eligible
counted(t,e,d)  = t + e + d + floor((b0 + eligible(t,e)) / 10)
```
(t = tickets used, e = SQ singles, d = daily pulls used, b0 = bonus progress.) Canonical-singles rationale: 10 consecutive eligible singles always yield 11 counted for 30 SQ — identical cost/counted to a multi from any b0 — so the cost solver never depends on the unverified multi×b0 interaction (needed only for a future actual-purchase simulator; flag as assumed if ever built).

### Inverse solver — minimum SQ to reach *at least* R counted summons

Choose integers t ≤ tickets, d ≤ min(plannedDailyPulls, dailySlotsRemaining ?? ∞, paidSq ?? ∞), e ≥ 0 minimising SQ = 3e + d subject to counted ≥ R. Tie-breaking (lexicographic by first differing key): (1) SQ spent asc; (2) counted obtained asc (least overshoot); (3) tickets used desc; (4) daily pulls used **asc** (least scarce Paid SQ demanded); (5) SQ singles asc; (6) lexicographic ascending on (t, d, e). Mandatory label: *"Minimum SQ required to reach at least R counted summons, using N tickets [incl. D paid-SQ daily pulls] (delivers C counted, +O overshoot)."* Never the bare word "cheapest." Add a shortfall line when the optimum exceeds the wallet.

### Forward solver — maximum counted summons a wallet buys

Maximise counted subject to t ≤ tickets, d ≤ min(plannedDailyPulls, dailySlotsRemaining ?? ∞, paidSq ?? ∞), 3e + d ≤ wallet.sq. Tie-breaking: (1) counted desc; (2) SQ spent asc; (3) tickets desc; (4) daily pulls asc; (5) SQ singles asc; (6) lexicographic ascending (t, d, e). Unspendable SQ remainder (<3 once dailies exhausted) is reported, not hidden. Copy notes the forward maximum essentially always consumes all tickets. `manualPulls` budget mode bypasses both solvers (counted := manualPulls; breakdown null except total).

Shared DTO (both solvers, identical shape):
```ts
SpendBreakdown = {
  countedObtained, bonusPulls, ticketsUsed, dailyPullsUsed, sqSinglesUsed,
  sqSpent,            // 3*sqSinglesUsed + dailyPullsUsed
  paidSqRequired,     // = dailyPullsUsed (subset of sqSpent that must be Paid SQ)
  overshoot,          // inverse only; 0 forward
}
```
Invariant (tested): forward wallet → C counted; inverse(R=C) returns SQ ≤ wallet SQ with the same ticket usage. Paid SQ feasibility: when `paidSq` is known, d is hard-capped by it and results may be labelled feasible-from-entered-Paid-SQ; when unknown, results carry `daily-assumes-paid-sq` and the breakdown's daily component is labelled as *assumed* Paid SQ, never as an executable plan, in the DTO, exports, and UI.

### Golden vectors (must be unit tests)

Fresh SQ-only: R=87 → 240 SQ, 88 counted (overshoot 1); R=11 → 30/11; R=330 → 900/330. Tickets advance bonus: R=330,T=300 → 0 SQ; R=22,T=10 → 30 SQ (t=10,e=10,bonus 2). Tickets do **not** advance bonus: R=22,T=10 → 33 SQ; **R=330,T=300 → 84 SQ (t=300, e=28, bonus 2)**. Daily feasibility: paidSq=0 caps d=0 (cost via singles); paidSq unknown ⇒ d allowed only with the assumption rendered. Forward/inverse agreement on all of the above. Tie-break fixtures: R=1,T=10,D=10 has many 0-SQ optima — least-overshoot must win (t=1). Daily fixtures (all b0=0; ticketsHeld=0 unless stated; planned/`dailySlotsRemaining` count *remaining* daily opportunities — each still-unused opportunity counts once, each used opportunity 0, §5): F1 daily-heavy sq=16/paidSq=10/planned=10/slotsRemaining=10 → forward 12 counted/16 SQ, inverse R=12 same breakdown. F2 mixed sq=28/paidSq=10/planned=10/slotsRemaining=10 → 16/28 both ways. F3 no-paid sq=30/paidSq=0/planned=10/slotsRemaining=10 → d capped 0, 11 counted/30 SQ. F4 paid-unknown sq=13/paidSq absent/planned=10/slotsRemaining=10 → 11/13 SQ **with `daily-assumes-paid-sq`**, never labelled feasible. F5T tickets+dailies, tickets *advance* bonus: ticketsHeld=300, sq=30/paidSq=30/planned=30/slotsRemaining=30 → forward 360 counted/30 SQ (300t+30 bonus+30d), inverse R=330 → 0 SQ, inverse R=360 → (300t,30d,0e) = 360/30 SQ (unique optimum at 30 SQ). F5F tickets+dailies, tickets *don't* advance: forward 330/30 SQ, inverse R=330 → 30 SQ. JP two-window fixture: snapshot before 00:00 on a lineup-change day, banner continues past 04:00, both the 00:00 fragment and the 04:00 slot unused ⇒ `dailySlotsRemaining=2` covers that calendar date (d-cap includes both, subject to planned/paidSq); fragment already used ⇒ 1. (F5 must ship as the branch pair — a branchless "330 for 30 SQ" fixture is wrong. 30-daily fixtures require 30 available daily opportunities; never imply instant spendability.)

### Scoped 900 SQ sentence (on-page, generated from ruleset values)

> From a fresh counter on this banner/lineup (pity 0, bonus progress 0, no tickets or daily pulls), spending only on bonus-eligible summons bought with SQ: 300 such summons (= 900 SQ) earn 30 +1 bonus summons = 330 counted summons — enough to reach the guarantee. Tickets, daily paid summons, existing bonus progress, a different counter scope, or a different rate change the SQ total — enter them separately.

When `ticketAdvancesBonusEvidence ≠ 'official'`, solver outputs append: *"Assumes tickets advance +1 bonus progress for this server (community-sourced; not stated in official EN material)."*

---

## 4. Math model

### DP core (verified)

State (additional copies j, pity counter c ∈ 0..threshold−1 since last target copy). Per summon: hit with p (default 0.008, custom-capable), forced hit at c=threshold−1. On hit: j+1, c→0. Sink at "≥kMax+1 copies" (absorbing; labelled as such, never "exactly"; Σexact + sink = 1 invariant). Expand multis into individual summons. Anchors (p=0.008, c0=0, independently recomputed three times):

| Copies | 50% | 75% | 90% | 95% | 99% | Expected | Worst |
|---|---|---|---|---|---|---|---|
| 1 | 87 | 173 | 287 | 330 | 330 | 116.174 | 330 |
| 2 | 210 | 334 | 421 | 484 | 614 | 232.348 | 660 |
| 3 | 334 | 459 | 580 | 659 | 788 | 348.522 | 990 |
| 4 | 450 | 592 | 730 | 813 | 972 | 464.696 | 1320 |
| 5 | 565 | 724 | 875 | 967 | 1141 | 580.870 | 1650 |

NP1 CDF(329)=92.88%, atom 7.12% at 330 (95%/99% both reading 330 is correct — display CDF at N−1 and N so it doesn't look like a bug). c0=329 ⇒ first copy in exactly 1 summon.

### Structural certainty (never float-CDF equality)

Binary64 CDFs round to exactly 1.0 while the true tail is still >0 (e.g. no-pity p=0.008, k=1: float CDF hits 1.0 at N=4661 with true tail 5.5e-17; p=0.99, k=5: at N=14). `certainAt` is therefore derived **structurally** from {p, threshold, repeatPolicy, pity scope/guaranteeMode, k, c0, guaranteeUsed} via the mode matrix — the engine's float CDF is never consulted for certainty. Rules:

- k=0 ⇒ certainAt=0.
- `specificFirstCopyApplies = guaranteeMode==='specific' ∧ ruleset.pity.scope==='specific-target' ∧ threshold!==null ∧ (repeatPolicy==='repeatable' || (repeatPolicy==='once-per-lineup' && !guaranteeUsed))`. `firstCopyPityGuaranteedAt = specificFirstCopyApplies ? threshold−c0 : null` (k-independent; still reported at k=0). `pityGuaranteedAt`: repeatable ⇒ `W_k = (threshold−c0) + threshold(k−1)`; once-per-lineup unused ⇒ `threshold−c0` iff k=1, else null; once-per-lineup **used** ⇒ null for every k≥1; none/anyRateUp ⇒ null. k=0 ⇒ `certainAt=0, pityGuaranteedAt=null, guaranteeBasis=null`. (v4's shorthand predicate admitted once-used — regression fixture: once-used, c0=329, k=1, p=0.008 ⇒ `certainAt=null`.)
- `certainAt = (p===1) ? k : pityGuaranteedAt`; `guaranteeBasis`: 'pity' iff `pityGuaranteedAt!==null && (p!==1 || pityGuaranteedAt<=k)`, else 'rate-one' iff p===1, else null.
- Chart/table tails: snap CDF to 1 only at/after structural `certainAt`; where float saturation occurs with `certainAt=null`, plot-clamp to 1−2⁻⁵³ with a dashed "100% — approached, never reached (no finite guarantee)" asymptote and an open final marker. Percent formatter: `"100%"` only when `certainAt!=null && N>=certainAt`; values rounding to 100% at display precision render `">99.99%"`. The word "100%" in the forward strip obeys the same rule. q=1 with null certainAt renders "—" and invokes no inverse solve. Saturation fixtures (p=0.008 N=4661; p=0.99 k=5 N=14) assert engine `certainAt` ≠ saturation N.

### Mode matrix (finite 100% quantile?)

| Effective pity | p=0 | 0<p<1 | p=1 |
|---|---|---|---|
| repeatable + specific | finite, exactly W_k | finite, W_k | exactly k (rate certainty) |
| once-per-lineup unused + specific | copy1 finite; k≥2 ∞ | same | exactly k |
| once-per-lineup used | ∞ any k | ∞ | exactly k |
| none | never (CDF≡0); expected null | ∞ | exactly k |
| anyRateUp (target ≠ pool) | target ∞ | target ∞ | exactly k |

`anyRateUp` is reserved-invalid in v1 (semantics unverified; would also need a "pity delivers target with probability s" parameter). Degenerate table (reject, never clamp): k=0 → zeros/100%; q=0 → 0; q=1 → `certainAt` or "—"; p=0 with applicable hard pity → T_k=W_k, without → never; p=1 → T_k=k. Numeric safety: snap only at structural certainAt; quantile search capped at certainAt when it exists, else by an engine work budget whose trip is a loud error (distinct from a mathematical null); DP capped at min(N, W_{kMax+1}) where a bound exists; mass conservation + monotonicity invariants; unrounded closed forms asserted in tests (~1e-9 rel).

### Copies terminology (corrected — v2's "6 copies to NP5" was wrong)

First copy *is* NP1, fifth copy *is* NP5: **NP0→NP5 = 5 copies.** Store `currentNP` (0–5) and `targetNP` (1–5, ≥ currentNP); **derive** `additionalCopies = max(targetNP − currentNP, 0) + extraCopiesBeyondNP5`, never store it. `extraCopiesBeyondNP5` (UI cap 0–5, only when targetNP=5) covers beyond-max duplicates: a 6th+ copy is not an "NP6". **OFFICIAL (Servant Coin tables, JP `news.fate-go.jp/info/servant_coin/` + EN `webview.fate-go.us/2022/0522_servant_coin/`):** a ★5 (SSR) Servant acquired through Saint Quartz Summon (Limited Time Servant row) yields 90 Servant Coins for that Servant per acquisition — the table states no first-copy exclusion, so the first copy is included within that tabled scope. Servant Coins may also be awarded for Unregistered Spirit Origin / campaign exchanges, in campaign-varying amounts; that coin award is a separate system and does not imply the copy counts toward the USO threshold. **OFFICIAL (JP FAQ #302):** one Unregistered Spirit Origin is granted to the Present Box on the 6th and each subsequent qualifying acquisition of the same ★5 (SSR) Servant. The qualifying cumulative is described as "★5 (SSR) Servants obtained through Saint Quartz Summon, etc."; FAQ #302 names as *not* counting only (i) the Fate/stay night 20th Anniversary Special Exchange Ticket, (ii) the 20,000,000 DL Memorial Ticket, and (iii) the Special Summon added to the Da Vinci Workshop after clearing Singularity F. **UNRESOLVED:** FAQ #302 does not state a blanket exclusion for all campaign exchanges, and does not explicitly resolve whether copies obtained with normal Summon Tickets count toward the cumulative — do not assert either way. Mana/Rare Prisms arise only if the player later burns a copy, so never promise prism amounts. k=0 shows an "already owned" state with no table. The pure kernel accepts any k ≥ 0 within its work budget; caps above are UI/validation caps. Forward-strip NP labels print only when `currentNP` is set.

### `guaranteeUsed` ownership

Scenario `counters.guaranteeUsed` is **start-of-evaluation state only**. The spent transition lives *inside* the engine kernel: a `guaranteeSpent` flag initialized from the scenario flips on the first target hit — natural or forced — after which no further forced hits occur (once-per-lineup). `evaluate()` is pure: it never mutates scenario/store/URL; a result may carry an explanatory flag but it is never persisted. The user flips the input flag only when recording a real-world outcome (new snapshot: used=true, pityDone=0, currentNP incremented). Shared URLs encode only the start state.

---

## 5. Scenario + Ruleset schema v1 (frozen in Phase 0)

```ts
Ruleset = {
  id: string,                    // e.g. 'na-2026-07-04'
  region: string,                // per-server; never copy one server's table into another
  effectiveFrom: string,         // ISO 8601; EN repeatable: '2026-07-04T18:00:00-07:00'
  verifiedAsOf: string,          // ISO date; rendered on-page from config
  sourceUrls: string[],          // official notices backing every field below
  pity: { threshold: number|null, repeatPolicy: 'repeatable'|'once-per-lineup'|'none',
          scope: 'specific-target'|'any-rate-up'|'none' },
  supportedGuaranteeModes: GuaranteeMode[],   // v1: ['specific','none']; 'anyRateUp' reserved-invalid
  rates: { soloSSR: 0.008 },     // preset defaults only; scenario rate may override
  cost: { singleSQ: 3, multi: { pulls: 11, sq: 30 },
          ticketAdvancesBonus: boolean,
          ticketAdvancesBonusEvidence: 'official'|'community'|'assumed',
          dailyCountsToBonus: false, dailyCostsPaidSQ: 1, dailyCountsToPity: true },
  continuityDefaults: { pity:'reset-on-new-scope', bonus:'reset-on-new-scope', daily:'reset-on-new-scope' },
  continuityExceptions: Array<{ id: string, sourceUrls: string[],
          preservedCounters: Array<'pity'|'bonus'|'daily'>,
          applicability: { campaignIds: string[],        // required, non-empty; maintainer-curated keys
            event: 'lineup-repeat-same-named' | 'story-gate-mid-period',
            lineupIds: string[],               // maintainer-enumerated pickup identities for the
                                               // campaign. [] = any lineup in campaign ONLY where the
                                               // notice is genuinely campaign-wide. A page-specific
                                               // entry (e.g. JP-style repeats) MUST be non-empty when
                                               // seeded (enumerated + count-asserted, §7/§14).
            requireSameLineupId: boolean,      // fixture/seeded entries of both events: true
            fromDisplayPeriodIds: string[],              // [] = any period within campaign
            toDisplayPeriodIds: string[] } }>,           // [] = any period within campaign
  // Seeded entries: NONE in v1 rulesets — continuityExceptions ships empty ([]) in
  // every v1 ruleset (Phase-0 registry outcome, §13: notice-specific carry exceptions
  // are NOT modelled in v1; no carry UI is offered; site copy states this). The §5
  // resolver below is implemented and tested against synthetic fixture exceptions
  // (§7) only. A future ruleset version may add an entry as data alone (no schema
  // change) once its lineupIds are enumerated and count-asserted (§7 seed tests);
  // that activates the resolver for imports of that rulesetId. JP 2025 all-servants
  // (184 named pages ×4 repeats, pity+bonus; source: news.fate-go.jp/2025/2025_all_pu/)
  // and EN LB4/LB5 story-gate (2+5 pages, pity+bonus+daily; sources: EN LB4/LB5 Clear
  // Support notices + EN FAQ #44/#48) are documented in §2 as game rules, deliberately
  // unseeded in v1: both campaigns ended before launch, and JP enumeration would
  // require a 184-entry picker catalogue (§1: no servant database/datasets).
  // Seeds/fixtures validated by exact-key-whitelist seed tests (§7).
  // Applicability resolution is owned by ONE pure UI-action resolver in lib/ (no engine
  // involvement; UI action only — it has both scenarios plus the picker selections,
  // which are transient per-scenario UI state, never fields of Scenario/the URL):
  //   resolveCarriedException(prev, next,
  //     { prevCampaignId, nextCampaignId }: { prevCampaignId: string | null,
  //                                           nextCampaignId: string | null },
  //     exceptionId)
  // Campaign identity is an explicit resolver input, NEVER read from prev/next (Scenario
  // has no campaign field), derived from lineupId/displayPeriodId, or inferred from
  // unrelated component state. Reject unless prevCampaignId and nextCampaignId are both
  // non-null/non-empty, equal, and ∈ exception.applicability.campaignIds, where exception
  // is looked up by exceptionId in prev.rulesetId's ruleset (reject if absent, or if
  // next.rulesetId !== prev.rulesetId). Null (incl. an imported prev, which has no picker
  // selection) ⇒ reject: null === null is NOT a matching campaign; fall back to
  // reset-new-scope or the asserted badge path below. Picker-constrained, never free text.
  // When requireSameLineupId, prev.scope.lineupId === next.scope.lineupId is REQUIRED
  // (same-named pickup proof — campaign membership alone never suffices); both lineupIds
  // ∈ lineupIds whenever that list is non-empty ([] = any lineup in campaign; the
  // membership check applies whether or not requireSameLineupId);
  // fromDisplayPeriodIds (prev) / toDisplayPeriodIds (next) enforced when non-empty;
  // story-gate event additionally requires next.displayPeriodId === prev.displayPeriodId;
  // for each preserved counter the UI copies prev's scope ID to next (mismatch ⇒ reject,
  // do not mint fresh IDs to force a carry), non-preserved counters get newly minted IDs.
  // Snapshot validator cannot verify applicability (no predecessor/campaign in a link):
  // imported carried-exception scenarios render a persistent badge + export line —
  // "Carried-exception continuation asserted by this link: <id> (<campaignIds>, <event>).
  // [When the exception object is absent from the ruleset: <id> — exception not in this
  // ruleset's registry; not modelled in v1.]
  // Not verifiable from the link alone — counters are used as entered. [Keep as asserted]
  // [Reset counters to a new scope]" — recorded as carried-exception-asserted:<id> in
  // assumptionsApplied forever (never upgraded to "verified").
}

// Literal ruleset seeds (pin these URLs in sourceUrls; do not leave illustrative):
//  na-2026-07-04: effectiveFrom '2026-07-04T18:00:00-07:00',
//    sourceUrls [fate-go.us/9th_anniversary/campaign (repeatability operative text),
//                faq.fate-go.us/faq/show/44, faq.fate-go.us/faq/show/48]
//  jp-2024-08-04: effectiveFrom '2024-08-04T18:00:00+09:00',
//    sourceUrls [news.fate-go.jp/2024/9th_anniversary,
//                faq.fate-go.jp/faq/show/1457]
// Informational sources for §4 extra-copy yield copy (not ruleset mechanics):
//  news.fate-go.jp/info/servant_coin/, webview.fate-go.us/2022/0522_servant_coin/,
//  faq.fate-go.jp/faq/show/302, webview.fate-go.us/iframe/2023/0703_6th_anniversary,
//  news.fate-go.jp/2021/6th_anniversary/

Scenario = {
  version: 1,
  kind: 'currentLineup' | 'newLineup',     // display-period relation ONLY; governs nothing by itself
  label?: string,                          // user/URL-supplied; hostile-input rules apply
  target: {
    kind: 'ssr-servant',
    currentNP: number,                     // int 0..5 (0 = not owned)
    targetNP: number,                      // int 1..5, >= currentNP
    extraCopiesBeyondNP5?: number,         // int 0..5 (UI cap), default 0; nonzero only if targetNP===5
    // additionalCopies DERIVED (see §4). Never stored.
  },
  rate: { source: 'preset:solo-ssr' | 'custom', valuePerPull: number },   // finite, 0..1
  guaranteeMode: 'specific' | 'anyRateUp' | 'none',
  customGuaranteeOptIn?: boolean,          // required iff custom rate && guaranteeMode !== 'none'
  counters: {
    pityDone: number,                      // int 0..threshold-1 (330 unreachable: explain, never clamp)
    bonusProgress: number,                 // int 0..9
    guaranteeUsed: boolean,                // meaningful only under once-per-lineup
  },
  scope: {
    lineupId: string,                      // 1..64 chars; stable identity of the summon page / named
                                           // pickup. Picker-constrained (maintainer-enumerated), NEVER
                                           // free text in UI. Persists across same-named sub-periods;
                                           // changes for a different named pickup. Distinct from
                                           // displayPeriodId (sub-period) and from *ScopeIds (counter
                                           // groups). evaluate() ignores it (relabelling invariance).
    pityScopeId: string,                   // 1..64 chars, no control chars; counter-group identity
    bonusScopeId: string,                  // scoped independently of pity
    dailyScopeId: string,                  // daily counter-group; effective key = (dailyScopeId x game-day)
    displayPeriodId: string,               // UI/banner period; never a counter key by itself
    transition: 'fresh' | 'reset-new-scope' | 'carried-exception',
    continuityExceptionId?: string,        // required iff transition='carried-exception'
  },
  wallet: {
    sq: number,                            // total SQ (paid+free), safe int >= 0
    paidSq?: number,                       // optional subcount; safe int >= 0 and <= sq
    tickets: number,                       // safe int >= 0
    plannedDailyPulls: number,             // safe int >= 0, default 0. REMAINING daily 1× opportunities the user
                                          // plans to use FROM SNAPSHOT FORWARD, counted one by one. Exclude every
                                          // opportunity already used at snapshot (that pull is already in pityDone;
                                          // its Paid SQ is already spent from wallet balances). Ordinary reset
                                          // period: count 1 iff still unused, else 0 for that period. JP lineup-change
                                          // day: the 00:00 fragment and the following 04:00 slot are separate
                                          // opportunities — count each iff still unused (2 if both remain, 1 if
                                          // only one remains, e.g. fragment used but 04:00 unused, 0 if both used).
                                          // Never clock-derived; count remaining opportunities, not calendar dates.
    dailySlotsRemaining?: number,          // safe int >= 0 (0 = no daily opportunities remain).
                                          // Count of REMAINING daily 1× opportunities from snapshot forward
                                          // (NOT calendar days), counted exactly as plannedDailyPulls: each
                                          // still-unused opportunity counts once and each already-used
                                          // opportunity counts 0. JP lineup-change day: 00:00 fragment and
                                          // following 04:00 slot counted separately iff each still unused
                                          // (2/1/0 as in plannedDailyPulls). Absent = no cap.
  },
  budget: { source: 'wallet' } | { source: 'manualPulls', manualPulls: number },
  spendPolicy: 'ticketsFirst',             // only v1 policy; other values reserved-invalid
  rulesetId: string,                       // unknown id => reject
  endsOn?: string,                         // display-only staleness flag for shared links
}
```

**Transition semantics** (ownership: the UI transition action mints/copies scope IDs; the standalone validator checks within-snapshot canonicality — a snapshot has no predecessor field, so cross-scenario scope novelty is never validated):

| | `fresh` | `reset-new-scope` | `carried-exception` |
|---|---|---|---|
| Meaning | First scenario for current scope; no predecessor claimed | Counters restarted under new scope IDs; no carry claimed (default rule) | Continuation under a named notice exception |
| Scope IDs | As entered (UI mints at creation, then stable) | UI mints new pity/bonus/daily IDs | Inherited iff that counter ∈ exception's `preservedCounters`; newly minted otherwise |
| lineupId | As entered (picker) | As entered (picker; a new banner normally picks a new lineup) | Same `lineupId` required by the resolver where `requireSameLineupId` (synthetic fixture events in v1 — no seeded entries ship); validator checks shape only |
| displayPeriodId | Current period | New (UI); never a counter key | May be new sub-period (JP repeats) or unchanged (story gate) |
| pityDone / bonusProgress / guaranteeUsed | As entered (mid-banner entry like 187 is legitimate; not zeroed) | Transition action initializes 0 / 0 / false and mints new scope IDs — **transition-time initialization ONLY, not a permanent snapshot invariant**: a later snapshot in the same new scope may legitimately carry accrued non-zero counters (valid, cf. `fresh`) | Preserved ⇒ inherited + editable; not preserved ⇒ 0 / 0 / false (this one *is* a permanent within-snapshot canonicality invariant, validator-enforced) |
| Daily eligibility | (dailyScopeId × game-day) as entered | New daily scope + fresh daily slot | Inherited iff 'daily' ∈ preservedCounters (EN story-clear); else new daily scope (JP repeats: resets 00:00 lineup-change day, in addition to 04:00 JST) |
| continuityExceptionId | Absent | Absent | **Required**; if the exception exists in the ruleset, snapshot canonicality is enforced; if absent (always in v1), the snapshot is importable only as asserted (badge below), with generic range checks only and no canonicality enforcement |

`kind` (display-period relation only) and `transition` (counter-scope history only) are **orthogonal**: neither implies the other, and every kind × transition combination is valid (subject only to the `continuityExceptionId` ⇔ carried-exception rule). `kind` still governs nothing numeric. The UI "new banner" action conventionally creates `kind='newLineup'` + `transition='reset-new-scope'` — that bundling is a creation convention, NOT a validator invariant. The imported carried-exception badge's [Reset counters to a new scope] action is explicit: preserve `kind`; set `transition='reset-new-scope'`; mint new pity/bonus/daily scope IDs; `pityDone=0`, `bonusProgress=0`, `guaranteeUsed=false`; clear `continuityExceptionId`; remove `carried-exception-asserted:*` from `assumptionsApplied`; leave `plannedDailyPulls` untouched. `plannedDailyPulls` is a plan input and is **never** auto-locked by `kind`/`transition` (it describes the future banner's remaining daily opportunities).

**Validation** (`validateScenario(input, ruleset) → {ok, scenario?, notices[], errors[]}` — one pure function gating UI entry *and* URL import; engine receives only `ok` output; input never mutated; only decode-canonicalisations below may normalise, always with a notice):

- `paidSq` absent (unknown ⇒ daily cap ∞ + `daily-assumes-paid-sq` assumption) or safe int ≥0 and ≤ `wallet.sq`; output `paidSqRequired ≤ paidSq` when known.
- `plannedDailyPulls` materialised int ≥0; `dailySlotsRemaining` absent ⇒ no cap, else safe int ≥0. planned > slotsRemaining or > paidSq is **valid** (solver caps) — not an error.
- `extraCopiesBeyondNP5 ?? 0` safe int 0–5; nonzero with `targetNP<5` ⇒ reject.
- `continuityExceptionId` present (non-empty) ⇔ `transition=='carried-exception'`. If the exception exists in the ruleset ⇒ snapshot canonicality holds (non-preserved counters canonical: pityDone=0 ∧ guaranteeUsed=false when 'pity'∉preserved; bonusProgress=0 when 'bonus'∉preserved; a carried nonzero value without the matching preserved counter ⇒ reject). If absent from the ruleset (every v1 ruleset) ⇒ accept with notice `carried-exception-asserted:<id>`, counters used as entered, NEVER upgraded to "verified" — reachable only via import, since UI creation goes through the resolver, which rejects an unknown exceptionId.
- `guaranteeUsed`: boolean; `true` ⇒ `repeatPolicy=='once-per-lineup' ∧ guaranteeMode=='specific'`, otherwise canonicalise to false + notice. Never derived from `currentNP`.
- Scope IDs: required strings, trimmed length 1–64, no control characters, case-sensitive. `lineupId` likewise shape-only (1–64, no control chars) in the validator — same-lineup/campaign equality is a resolver-only rule (a standalone snapshot has no predecessor, so it is unverifiable; imported carried exceptions keep the asserted badge, with `lineupId` displayed as asserted). `transition='reset-new-scope'` (like `'fresh'`) imposes NO counter-value canonicality beyond the generic range/mode rules below — its 0/0/false values are transition-time initialization, not snapshot invariants. `evaluate()` must be invariant under relabelling scope/display/lineup IDs (counters/mode held fixed) — pinned by test.
- Ruleset: `threshold===null ⇔ repeatPolicy==='none' ⇔ pity.scope==='none'`; non-null threshold safe int ≥1. Scenario `guaranteeMode=='specific'` ⇒ threshold non-null, `pityDone` safe int in `0..threshold−1`. `guaranteeMode=='none'` ⇒ pityDone canonical 0 + notice.
- `currentNP` safe int 0–5; `targetNP` safe int 1–5; `currentNP ≤ targetNP` else reject (never clamp). A stored/encoded `additionalCopies` field is not in the schema (whitelist-dropped on decode).
- `valuePerPull` finite in [0,1] (reject NaN/±∞). `preset:solo-ssr` ⇒ value must equal the ruleset preset. `customGuaranteeOptIn==true` iff custom rate ∧ guaranteeMode≠'none' (canonicalised away + notice otherwise).
- Mode matrix: `guaranteeMode ∈ ruleset.supportedGuaranteeModes` (v1: specific, none; anyRateUp rejected). `specific` ⇒ ruleset `pity.scope=='specific-target'` ∧ threshold≠null ∧ repeatPolicy≠'none'; a differing scope is valid only via a different (hypothetical) ruleset object, never a scenario override. Unknown `rulesetId` ⇒ reject.
- `sq`, `tickets` safe ints ≥0 (present even in manualPulls mode); `manualPulls` safe int ≥0, required iff budget.source='manualPulls', absent otherwise; `spendPolicy=='ticketsFirst'` only; `version==1`. Malformed-URL fixtures (negative / fractional / non-finite / oversized) required for numeric fields incl. `bonusProgress` and `manualPulls`.
- `bonusProgress` must be a safe integer in 0..9 (always validated; independent of pity threshold/repeatPolicy/scope and of scenario `guaranteeMode` — never canonicalised by pity state; bonus is a separately scoped mechanic and a no-guarantee/custom user still accrues it toward `counted()`. No `cost.bonusEnabled` flag in v1: every seeded ruleset has the +1 mechanic; if a no-bonus ruleset is ever seeded, add the flag then with absent⇒true migration). `customGuaranteeOptIn`, when present, must be a boolean — non-boolean ⇒ **reject** (codec parses only exact `true`/`false` strings, never truthy coercion).
- `guaranteeUsed=true` ⇒ `pityDone` canonicalised to 0 + notice `pity-done-canonicalised-guarantee-used` (applied *after* guaranteeUsed applicability canonicalisation, so repeatable+used=true keeps its live pityDone). UI shows "guarantee already used for this lineup" instead of any remaining-count helper in that state.
- Huge-but-valid wallets pass validation; solvers/evaluate trip the loud work-budget error rather than looping — never silently cap.

**URL grammar:** query params (hash rejected — monopolizes anchors), indexed scenarios from day one: `?v=1&n=2&0.engine=ssr&0.copies=…&1.…`. Internal state is always `Scenario[]` (solo link = n=1); numeric cap on n is a config constant but codec/engine loops stay generic (test length-8 synthetic states). `v` is codec version; unknown future `v` ⇒ safe defaults + notice, never misparse; old-version parsers/migrations kept forever with golden-link fixtures. Sync: single store owns `replaceState` writes (whitelist-rebuilt `URLSearchParams`, equality short-circuit, guarded `popstate`); back exits the site (documented, intentional). Shared-link input is untrusted: codec output passes the same `validateScenario()` before any engine call; unknown params dropped with notice.

Results carry `{scenario, ruleset, guarantee fields (§4 taxonomy), breakdown, assumptionsApplied[]}` so qualifiers travel into screenshots/exports/shared text.

---

## 6. UX / design contract (frozen before first component)

- **Theme:** one dark theme, done well. Working tokens: `--bg:#0C1526; --surface:#13203A; --ink:#EDE6D6; --muted:#A8B2C6` (verified 8.56:1 on bg, 7.60:1 on surface; CI asserts ≥7:1 for *every* token×surface pair actually rendered); `--gold:#D9B45B` accents/borders/large-bold only, never small body text; `--focus:#FFD97A` 3px ring with offset.
- **Type:** two role-locked faces max — one self-hosted variable sans with tabular numerals for all UI/numbers, one display serif for wordmark/headings only. Record font name+license+subset in repo; no silent substitution. Sentence-case labels; tracked caps reserved for overlines.
- **Mobile-first (design at 320px, enhance ≥1024px):** no horizontal scroll, no text <14px at 320px; base percentile table exactly 3 columns (Confidence | Pulls needed | SQ still needed) with extras as in-cell subtext or ≥1024px enhancement columns; full-word row labels; percentile rows ascending, divider, *Expected average* (labelled "long-run average, not a typical banner"), then conditional guarantee row per §4 taxonomy ("Guaranteed by pity" only for hard-pity; rate-certainty and first-copy-only and no-guarantee states get their own wordings, §4); inputs ≥16px font (iOS zoom), steppers ≥48px targets; only SQ/tickets side-by-side under 480px; DOM order = mobile order (headline → inputs → table → assumptions → chart → footer), desktop grid enhances the same DOM so focus order never differs from visual order; tabular numerals everywhere; 200%-zoom and landscape tested.
- **Pity entry:** dual mode — segmented "Pulls done" ⇄ "Pulls remaining until guaranteed" converting to canonical `pityDone`, **shown only when `specificFirstCopyApplies === true`** (§4: `guaranteeMode==='specific'` ∧ `pity.scope==='specific-target'` ∧ threshold≠null ∧ (repeatPolicy==='repeatable' ∨ (once-per-lineup ∧ !guaranteeUsed))). Otherwise show "Pulls done" only — with `guaranteeUsed=true`: "The once-per-lineup guarantee has already been used for this lineup."; otherwise: "No target-specific hard guarantee applies in this mode/ruleset — there is no finite pulls-remaining value." (Under `guaranteeMode='none'` or once-used, `pityDone` canonicalises to 0 per §5 — the entry must not imply a live counter.) The both-numbers helper ("187 done → 143 to go (the 330th pull)") renders only under `specificFirstCopyApplies`; operational label ("Pulls on this banner/lineup since the featured SSR last appeared") with spook/rotation explanation and a pointer to Summon History; quick actions are effect-labelled and never bundled: "Reset pity to 0" sets `pityDone=0` only — it changes neither `currentNP` nor `guaranteeUsed` (use for "just started on this lineup" or a corrected pity entry). Do not label any pity-only action "just got the rate-up SSR". Recording a hit is separate: in v1 (seeded rulesets are repeatable; legacy once-per-lineup toggle excluded §9) the user updates owned-copy/`currentNP` explicitly and separately from Reset pity, and `guaranteeUsed` stays false. When/if a legacy once-per-lineup UI is ever added, its distinct "Record target copy" action must atomically increment `currentNP` (validated ≤5), set `pityDone=0`, and set `guaranteeUsed=true` iff `repeatPolicy==='once-per-lineup'` (leaving it false under repeatable); `guaranteeUsed` is flipped only by that explicit recording action, never derived from `currentNP` (§§4–5). No legacy Record/Reset bundle is built in v1; entering 330+ explains instead of clamping. Number + steppers (±1, ±10 chips) primary; slider is a later enhancer on the same store (sparse ticks 0/110/220/330, `aria-valuetext` with both numbers, touch-tested).
- **Rate entry:** preset radio-cards in plain words ("Featured SSR, solo rate-up — 0.8% ≈ 1 in 125 pulls") + custom field with `%` suffix, decimal inputmode, live echo ("0.8% = 1 in ~125"), non-blocking sanity warnings (>1%? probable decimal slip with one-click fixes). Store `source+value`; echo in assumptions. Custom mode ⇒ guarantee off by default (§4).
- **Custom-mode result-block warning (mandatory where results render/export):**
  > Custom mode: the 330 guarantee is **not** modelled for this target. This estimates chances at your entered rate only. On split or rotating banners there may be no 330 guarantee for the specific Servant you want, and a rotating lineup resets the count — do not read this as a guaranteed copy.
  With hypothetical opt-in, append: *"Hypothetical guarantee applied at your request: results assume a 330-style hard pity that may not match any current banner's rules."*
- **Wallet readout** generated from the engine breakdown, never hand-computed in UI: "23 tickets + 900 SQ → 353 pulls (incl. bonus pulls)." SQ column header: *"SQ still needed (after using your N tickets first)"* + optimal-packaging footnote; ticket-threshold crossings get in-cell subtext ("uses 41 of your 60 tickets"). When Paid SQ is known, daily-pull results are labelled feasible-from-entered-Paid-SQ; when unknown, the breakdown is labelled as *including an assumed amount* of Paid SQ (`daily-assumes-paid-sq` in DTO, exports, and UI). Manual-pulls mode sits behind a visible segmented source control; inactive fields greyed but retained; strip echoes the active source. Daily inputs are labelled *"Daily 1× Paid SQ pulls remaining (from now on)"* with helper *"Count each remaining daily 1× opportunity once. Don't count an opportunity you have already used — that pull is already in your pity count above and its Paid SQ is already spent. Normally there is one per reset period. On a JP lineup-change day there can be two on the same calendar date: the 00:00 fragment and the 04:00 slot. Count each that still remains — e.g. if you used the 00:00 fragment but not the 04:00 slot, count 1 for that date; if both remain, count 2; if both are used, count 0 for that date."*; slots-remaining field labelled *"Daily 1× Paid SQ opportunities remaining"* with helper *"Count each remaining opportunity once, exactly as above: still-unused counts 1, already-used counts 0. On a JP lineup-change day count the 00:00 fragment and the 04:00 slot separately (2 if both remain, 1 if only one remains, 0 if both were used)."* No clock/game-day computation anywhere in `lib/` solvers (clock-invariance test) — inputs are snapshot opportunity counts, never derived from the clock.
- **Forward strip** is generated text: "With your 73 pulls: 78% chance of getting the 2 copies you still need." NP labels only when `currentNP` is set. "100%" wording only under the §4 structural-certainty formatter rules.
- **Assumptions layering:** generated lines directly under the table (rate source, guarantee mode, tickets-first, bundle pricing, verified-as-of — all from `assumptionsApplied[]`), full model behind a disclosure, short disclaimer always visible in footer. No literal `330`/`0.8%`/`900` in markup copy — grep-test enforces it outside ruleset + tests. Validity chip above the table: "Valid only while this pickup scope is active at this rate. Counters normally reset on lineup change/banner end — some banners carry pity/+1 across repeated periods; check this banner's Summon Details. Carry across periods is not modelled here — enter your current counts for this lineup."
- **Copy tone:** dry instrument voice in instructions/errors; lore flavour confined to headings. Banned in rows: "coin flip" (50% row reads "Median — 50% by this many pulls"); 90% row: "90% ★ planning point — where many players aim" (star+bold+words, never colour/star alone). No count-ups/draw-ins; `prefers-reduced-motion` respected (instant updates default). Debounced (~600ms) single polite live-region announces the headline only; inputs keep raw digits while focused (commas in outputs only); `inputmode="numeric/decimal"` on numeric fields.
- **Comparison UI:** shared base scenario + per-scenario overrides (only differing fields editable); diff-summary chips label every divergence ("B: pity reset to 0 — new banner won't carry your counter"); mobile = one aligned table with stacked deltas, never side-by-side tables; scenarios labelled as mutually exclusive alternatives ("spend here instead of there, not both"); deltas always text-labelled, never colour-only.
- **Sticky mobile headline bar:** deferred enhancer, spec frozen (appears only after headline scrolls out via IntersectionObserver, hides when table in view, ≤56px + safe-area inset, page-end padding = bar height, duplicate `aria-hidden`, dismissible) — presentation-only because state is single-store.
- **Chart:** secondary, below fold, renders `cdfSeries` from the same `evaluate()` (snapshot test: chart 90% annotation == table 90% row); mobile uses sparse axis ticks + HTML annotations beneath (SVG scaling would shrink labels illegible at 320px); text equivalent = generated annotation list + the table above; pity cliff/expected/90% markers labelled in text, never colour alone. Tail rendering per §4 (plot-clamp to 1−2⁻⁵³ with dashed asymptote when no finite certainty; never a filled endpoint at 100%). Chart data shape is multi-series from the start.
- **Share-link UX:** "Viewing a shared scenario" banner (dismiss-to-defaults); privacy line near copy-link (§11 text). Imported `carried-exception` scenarios additionally render the persistent asserted-exception badge (wording in §5) with [Keep as asserted] / [Reset counters to a new scope] actions; the reset action preserves `kind` and is tested for both `currentLineup` and `newLineup` imports (§5).
- **Design-language guardrail:** describe the look as *"an original celestial-instrumentation aesthetic inspired by the subject matter"* — never "FGO-native look." Generic astrolabe/star-chart geometry drawn originally is fine; anything mimicking a specific game logo/icon/UI element (summon-circle glyph layouts, summon button, class icons, SQ icon, card/CE frames, Chaldea/Atlas emblems) is not. Three-question test per decoration: provenance (generic/original, not traced), recognisability (not a specific game mark), context (not presented as an official in-universe interface). Record provenance notes for decorative SVGs in repo.
- **Component registry** (each with default/focus/error/disabled states, added-never-forked): Panel, Field, Stepper, RadioCard, SegmentedControl, DataTable, HeadlineStrip, Disclosure, AssumptionList, FooterNote, Badge.

---

## 7. Tech architecture

- **Shell:** Astro static (`site` + `base` + `output:'static'` from day one — without `base`, project-site assets 404). No integrations by default.
- **Interactive UI:** **Svelte 5 island in v1** (`@astrojs/svelte`, `client:only="svelte"`; the designed fallback skeleton at final dimensions and the `<noscript>` explanation are static Astro-shell markup siblings **outside** the island (never inside the `.svelte` component — a never-mounted client-only component cannot render its own no-JS fallback), removed when the island mounts; island self-initializes its store from the URL codec — no Astro-passed props, no duplicated static calculator markup). Confinement: `.svelte` components are thin views over pure store transitions in `lib/`; documented Svelte idiom subset only; `lib/` never imports framework code. No logic in components, no Svelte stores imported by `lib/`.
- **Logic `src/lib/` (pure):** ruleset data modules, engine registry (`engines/ssr.ts` now; `engines/sr.ts` later as registry entry + own codec fields + panel fields) over a shared pity kernel (with the `guaranteeSpent` state, §4), scenario model + versioned URL codec, cost solvers (§3), chart-data/SVG builder. `chart.ts` applies **context-correct escaping** per interpolation site (XML text-node vs attribute-value escaping; scenario labels are hostile input) and receives finite/clamped numbers only; one hostile-label fixture (`label='"><script>…`) in tests.
- **URL sync:** single store module owns it — `history.replaceState` with whitelist-rebuilt `URLSearchParams` (never `location.search=`), equality short-circuit, guarded `popstate`, input events never dispatched programmatically; back exits the site (documented, intentional). Keyed `{#each}` scenario panels preserve DOM/focus across updates (asserted by component tests).
- **Compute:** synchronous DP behind a debounce/rAF scheduler seam (worst case ~5M simple ops, tens of ms); Worker only on a measured trigger (~100ms p95 mid-range Android with multi-scenario × SR state space).
- **Tests:** Vitest with explicit `vitest.config.ts` (no `site`/`base` coupling) + `astro check` + `svelte-check` + `tsc`, all gated in CI before deploy (`astro build` alone typechecks nothing). Layered suite: hand-worked examples, naive brute-force oracle for toy configs, property tests (monotonicity, mass conservation incl. sink semantics, cap/snapping invariants, structural-certainty matrix over p∈{0,0.008,1} × k∈{0,1,2,5} × once-used/unused × c0=T−1, saturation fixtures asserting `certainAt` ≠ float-saturation N, codec round-trips + migration fixtures, permanently-kept toy second ruleset proving the kernel isn't solo-fused, scope-relabelling invariance of `evaluate()`), golden scenarios per ruleset (regenerable only after seeded MC cross-check + eyeball diff — never `-u` to silence CI), transition fixtures on synthetic exceptions (JP-style pity+bonus carry with daily reset, EN story-gate-style all-three carry intraday with daily still resetting 21:00 — mechanism fixtures only, shipped v1 registries are empty per §5/§13; resolver accept/reject matrix incl. same-campaign+same-listed-lineup accept, different-campaigns reject, different-lineupId reject under `requireSameLineupId`, lineup absent from a non-empty `lineupIds` list reject, equal-valid-campaign-not-in-this-exception reject, prev/next campaign null/empty/both-null reject, unknown exceptionId or `next.rulesetId !== prev.rulesetId` reject, synthetic non-empty `fromDisplayPeriodIds`/`toDisplayPeriodIds` rejects, story-gate changed-displayPeriod reject, `requireSameLineupId=false` membership-only semantics, `lineupIds: []` wildcard semantics; imported carried URL stays asserted and is never upgraded to verified; default rotation: all scopes new; day rollover alone: only daily key changes; badge reset preserves `kind` for both kinds; `reset-new-scope` later snapshot with accrued counters stays valid), ruleset-seed validation tests (exact-key whitelist on every seeded Ruleset/exception/applicability object — unknown keys such as `from`/`to` reject; required keys incl. `fromDisplayPeriodIds`/`toDisplayPeriodIds` present; a deliberately corrupted seed using `from`/`to` must fail; shipped v1 seeds assert `continuityExceptions.length === 0`), component tests phased in with dynamic UI (add/remove/duplicate/focus, URL↔store sync), 320px viewport visual-regression with long labels and large pull/SQ values (do not assume the 3-column table fits — prove it), one Playwright smoke (shared-link load → compare → chart renders) once comparison lands. Monte Carlo stays dev-only/seeded/manual with an independent action-level simulator, asserting CDF agreement on a fixed grid (329/330, c0=329, p∈{0,1}) at tolerance max(0.5pp, 4·SE) on CDF values — never quantile equality.
- **Deps/ops:** exact-pinned direct deps + committed lockfile; `.nvmrc` = LTS *major* mirrored in `engines`; monthly Dependabot **grouped lockstep** PR (astro/vite/vitest/svelte/checkers + `github-actions` ecosystem); **all GitHub Actions `uses:` SHA-pinned** with `# vX.Y.Z` comments (Dependabot refreshes the comment; pin only release-tagged commits; review grouped Dependabot PRs to confirm each `uses:` stays SHA-pinned — not rewound to a mutable tag — with its `# vX.Y.Z` comment updated to match the new SHA); deploy via `withastro/action` + `deploy-pages` gated on tests/checks in one workflow, least-privilege permissions; no per-deploy `dist/` release asset (a failed build/upload or a failed/cancelled deploy-pages deployment leaves the last successful Pages deployment serving; recovery is revert/redeploy from a tagged commit + lockfile per §10 — attaching `dist/` to manually cut tagged releases only is the cheap long-neglect hedge, with the built-in Pages artifact covering same-day re-deploy; any *change* still needs a working build, which batched upgrades keep alive; never patch minified output). Public repo (free Pages), no secrets ever. README: one-time Settings→Pages→GitHub Actions step, local dev commands (`npm ci`/`dev`/`test`/`build`, never edit `dist/`), file/contract map, extension checklists ("add an engine/scenario field": registry → codec schema → panel → tests → migration fixture), neglect-recovery playbook.
- **Docs:** `docs/contracts.md` (engine interface, URL grammar + compatibility policy, Svelte idiom subset, upgrade grouping) + short ADRs (kernel/ruleset/schema/UI decisions) + `docs/competitors.md` evidence index (§8). Cheap insurance for future maintainers and AI agents.

---

## 8. Differentiation — dated snapshot + evidence policy

**Evidence policy (v4 addition):** Every competitor claim below is backed by a record in `docs/competitors.md` (tool, URL(s), fetch date, verbatim observed snippet, claims supported, recheck-by date, method — browser vs text fetch, since JS-rendered controls are invisible to text fetches). Full-page snapshots live **local-only** under gitignored `evidence/competitors/` (public repo ⇒ committing them would publish competitor pages); only short verbatim snippets are committed, integrity anchored by recording filename + SHA-256 in the index. Records are never edited in place or deleted — they are marked `superseded`. Expiry: recheck-by = fetch + 90 days for present-tense/absence claims, +180 days for dated historical quotes; expired ⇒ internal-only until rechecked. The §10 quarterly triage scans recheck-by dates. **Publication gate:** own-product positive claims need no competitor recheck; any competitor-naming or absence claim used in launch/announcement/README copy must be rechecked in a real browser ≤14 days before publication, regardless of recheck-by. Unexpired-but-absence claims ("no X") are inherently provisional — word them that way. Each record also carries **`status: supported | partial | unverified-detail`** (per competitor, per-claim where mixed) and **`method: browser-snapshot | page-source-html | page-source-js | rendered-text-fetch | search-snippet`** (search-snippet never sole basis), plus a mandatory `snapshot: <filename> + SHA-256` **or** explicit `snapshot: none-source-only` flag (the latter forces internal-only status for public wording). JS asset URLs are recorded *with* version query (e.g. `gachacalc.js?v=b256a749`). Current downgrades until a browser snapshot exists: GachaData visual slider rendering/share-button appearance as public copy (numeric constants — cap 7, pity max 329, clean-slate ceilings, 900 SQ — are JS-source-supported internally); Pocket absence claims stay provisional phrasing. FGOTier SR values, Shipfu SR constants, fgosavings verbatim text, and Pocket's no-SQ FAQ are source-confirmed (see §12 round-3 disposition) and need no deletion from the index.

| Tool | Verified snapshot (fetched 2026-12-15; recheck before publication) | Usable positioning |
|---|---|---|
| Pocket Dev Tools | NA solo repeatable 330 from 2026-07-04; current counter, custom rate, planned pulls (incl. bonuses), 1–20 additional copies; probability + required pulls (graph; single advanced target %, default 90%); copy results / save TXT. **No SQ conversion** (FAQ verbatim), no tickets/bonus-progress inputs, no two-scenario comparison, no saved scenarios on the tool page. | Differentiate on SQ+tickets+bonus-in and the simultaneous percentile table only. Never claim copy-text, multi-copy, or current-counter exclusivity vs Pocket. |
| GachaData | Pull Planner is **multi-copy since 2026-08-24**: pity slider + copies slider 1–7 (JS-source confirmed; visual rendering snapshot-gated), clean-slate repeatable ceilings, SQ-priced (900/spark), share links. Static no-JS table is single-copy only. | Do **not** call GachaData NP1-only. |
| FGOTier | SQ/tickets-in, at-least-one-copy table; 330 = 900 SQ; SR selector options in page source encode 2.1/1.4/0.8% (opened-dropdown visual snapshot pending for any public UI claim). | Dated snapshot only. |
| Shipfu | Main calc at-least-one-copy with 900 SQ pity note; droprate inline JS encodes SR servant 1.5/1.2/0.7% (1/2/3 rate-ups; also 0.7/0.5 for 4/5). | Cite encoded values as a dated snapshot; "stale" only vs §9-verified per-server rates. |
| fgosavings | Verbatim live text: 0.8% SSR / 1.5% SR single rate-up; "ten pull guaranteed 4\*" not incorporated (site's wording); **"Pity is not included in the NP2+ calculations"** (NP1 geometric, NP2+ binomial). | Accurate to quote with fetch date. |
| West Games | Counter + SQ/tickets + bonus counter 0–9 + copies 1–5 + single confidence checkpoint; 900 SQ = 330 counted; static banner-comparison **grid** (banner-type reference, not scenario comparison); **pity modelled as spent after first rate-up copy** (pre-July-2026 rules) despite a July 6, 2026 page date. Highest-risk row — recheck first at the gate. | Dated snapshot only — recheck before publishing. |

**Allowed claims (positive, own-product, verifiable):** "Repeatable 330 model for solo featured-SSR pickups, starting from your current counter." / "Enter SQ, tickets, bonus progress, and daily pulls — we convert to counted summons" *(only once those inputs ship)* / "Compare banners side by side" *(feature statement, no exclusivity)*.

**Forbidden anywhere (site, README, meta, social):** "only correct / only repeatable-pity / only calculator with pity input"; undated "others get it wrong"; "first/exact/100% accurate" for multi-summon distributions; comparison exclusivity; any SR-accuracy claim pre-gate; "GachaData is NP1-only."

Durable differentiation is presentation: SQ+tickets+bonus-in UX (vs Pocket's pulls-only), simultaneous 50/75/90/95/99% table (vs single target), explicit multi-copy worst cases, comparison with correct counter-reset semantics, original celestial-instrumentation look. Market it as such — the math core is already commoditized.

---

## 9. Phases (dependency order, not dates; expansion welcome)

0. **Contracts freeze:** schema §5, rulesets as data (§2/§4 sources pinned), cost solvers + tie-breaks (§3), degenerate/mode matrices + structural certainty (§4), transition semantics (§5), theme tokens + table contract (§6), golden test list. Exit = the §13 checklist.
1. **Core launch:** pure engine + Svelte island + hero percentile table + forward strip + wallet inputs (SQ, optional paidSq subcount, tickets, bonus progress, planned daily pulls, manual-pulls mode) + assumptions/disclaimer + verified-as-of stamp. Copy-as-text sharing interim.
2. **Share URLs + chart:** URL button on the frozen codec; CDF chart over the same series (multi-series-ready).
3. **Comparison:** `scenarios[]` rendering with shared-base+overrides; `newLineup` locks counters only when the scope actually changes; pity never carries to a future banner in v1 (notice-specific carry exceptions are not modelled — stated in copy; a sourced exception may be added as ruleset data in a later version, §10/§13); deltas = Δchance-at-budget and ΔSQ-to-90%.
4. **SR/4★ targets (verification-gated):** per-server/per-pickup-count rates from official Summon Details (resolve the documented JP solo 2.1% against per-server tables — never copy one server's table into another); guaranteed-slot distribution pinned or explicitly labelled unmodelled; separate engine module behind the registry; brute-force single-multi enumeration tests. Multi-target joint odds later as a distinct scenario type — never conflated with comparison alternatives.

Excluded until verified: legacy UI toggle (engine supports the mode; preset may follow), `anyRateUp` guarantee mode, banner calendars/savings timelines, accounts/storage persistence (localStorage scenario library may come later behind a persistence port, URL-present ⇒ URL wins), pull simulator, servant database/images, dollar conversion.

---

## 10. Maintenance contract

- Quiet month (no feature work): **~1.5–2.5 hrs** — batched triage, ruleset spot-checks, competitor-evidence expiry scan.
- Actively expanding: **~3–6 hrs/month** excluding feature development; launch month 4–8 hrs; add 1–3 hrs in a major dependency-batch or rule-change verification month.
- Resume after 6+ months ignored: **3–8 hrs** (occasionally 1–2 days) — deployed site keeps serving; only rebuilding breaks. Tagged releases + lockfile are the recovery points.
- **Ruleset monitoring triggers:** EN FAQ #44/#46/#48 and JP FAQ #1457 changes; JP anniversary (early Aug) and EN anniversary (early Jul) campaign pages; any official notice mentioning rates/pity/bonus/daily pulls; any live banner whose Summon Details deviate from preset; **the FGO/TYPE-MOON guideline pages themselves** (reserved unannounced changes); competitor-evidence recheck-by dates (§8). Process per bump: config change → seeded MC cross-check → golden diff review → tests → `verifiedAsOf` stamp → changelog entry.
- **Support:** monthly batched triage; bug reports require a shareable scenario URL (ruleset version + inputs = reproducible case); taxonomy distinguishes wrong-entry / docs ambiguity / rules dispute / codec problem / UI-a11y defect / engine bug; FAQ absorbs repeats; no continuous availability, no DM support.
- **Analytics decision:** must be made consciously before launch (none-by-default is acceptable). If ever added: privacy, account, retention, and maintenance obligations explicit; footer updated in the same change.
- **Guardrails:** calculation library never imports Astro/DOM/framework; ruleset constants live only in versioned data modules; no engine function reads form fields; every view renders from the shared result DTO; every ruleset records region/effective-date/source/last-verified; every new mechanic requires spec + oracle examples + regression fixtures before release; old share-link versions keep working per stated policy; dependency upgrades batched, never silent (SHA-pinned Actions); every feature PR updates extension guide/FAQ assumptions.

---

## 11. Legal / branding posture

Practical fan-project hygiene, not legal advice or clearance. The FGO derivative-work guidelines are framed around doujinshi/games/goods/figures distributed at events; the TYPE-MOON page is broader but still medium-specific. **Neither page is an explicit licence for websites**, and rights holders offer no case-by-case permissions — so compliance is conservative-by-analogy: the asset prohibitions (no copied game images/video — traced work included; no similar logos/icons/marks or binding/packaging; no scenario transcription beyond limited quotation; no music) are treated as binding on this site, and the site stays non-commercial and asset-free. A disclaimer does not grant permission; it addresses endorsement confusion and signals good faith — different jobs, both necessary. The gameplay-video monetisation guideline does not transfer to websites by analogy.

- **Title qualifier travels:** page header, `<title>`, `og:title`/meta description, README, and line 1 of text exports all read `ANIMUSPHERE — unofficial FGO summon odds calculator (fan tool)`. Link official pages as plain text links only — never official logo badges/buttons.
- **Footer (minimum):**
  > ANIMUSPHERE is an unofficial, non-commercial fan project, not affiliated with or endorsed by TYPE-MOON, Aniplex, Lasengle, or the FGO Project. "Fate/Grand Order" and related names belong to their respective owners and are used only to describe the subject of this calculator. No game images, logos, music, or scenario text are used here; all design and code are original. Rates and guarantee rules are paraphrased summaries — verify them in your in-game Summon Details, which differ by server, banner, and date.
  >
  > Privacy: This site itself uses no accounts, analytics, advertising, or tracking scripts, and loads no third-party fonts or scripts. It is hosted on GitHub Pages. GitHub states that a visitor's IP address is logged and stored for security purposes, whether or not you are signed in to GitHub. Your browser also sends the requested URL — including any scenario parameters — to GitHub to load the page, so do not put private information in a label: anyone with a shared link can see those parameters, and the URL may remain in your browser history. GitHub's general privacy statement describes additional technical/website-usage data it may process for its services generally (such as request dates/times, pages viewed, and device information) and cookies, but its Pages documentation does not specify every field retained in Pages request logs. I do not operate GitHub's hosting infrastructure or receive its logs.
- **Name origin:** at most one factual sentence where explained ("ANIMUSPHERE takes its name from a fictional magus family in Fate/Grand Order"), adjacent to the disclaimer. Never roleplay as an in-universe organisation; never "official," "Chaldea/Atlas Institute tool," or family-member framing. Paraphrase rules in original words; do not paste banner-notice text blocks wholesale.
- **Never print:** "trademark clear / name available / domain free" (GitHub `@Animusphere` and `animu-sphere` org already exist), "no data collection," "completely private," or "your data never leaves your device" (contradicted by host logs + URL state).
- **Re-audit triggers (before adding any):** ads/affiliate/paid tiers/donations/sponsorships; analytics or any third-party script/font/embed; servant/CE names-as-database or images; screenshots of game UI; verbatim banner-notice text; copied scenario summaries. Update footer + privacy text in the same change.
- **Design line:** generic celestial instrumentation (astrolabe rings, star charts, navy/gold palette, original serif wordmark in plain text, functional vocabulary like Saint Quartz/Featured SSR) is fine. Anything recognisable as a specific game logo/icon/UI element (Chaldea/Atlas emblems, class icons, SQ icon, card/CE frames, summon-button look, summon-circle glyph layouts copied from the interface) is not. The §6 three-question test (provenance / recognisability / context) applies to every decorative SVG/CSS element; provenance notes live in the repo.

---

## 12. External-audit dispositions

**Round 1 (ChatGPT audit of v2, verified claim-by-claim):**

| Finding | Disposition in v3/v4 |
|---|---|
| CRITICAL: NP5 = 6 copies (our error) | Accepted; corrected copy derivation (§4). |
| Counter continuity exceptions | Accepted; default rule + notice exceptions, separately-scoped counters (§2, §5). |
| Once/no-pity worst-case semantics, missing `guaranteeUsed` | Accepted; mode matrix + result taxonomy (§4). |
| Daily pulls need Paid SQ | Accepted, extended into solver + optional `paidSq` subcount (§3, §5). |
| Ticket→bonus not officially verified | Accepted as evidence-status item (ruleset field + assumption in results; both branches tested). |
| "Close approximation" unsupported | Accepted; replacement wording (§2). |
| Forward/inverse solver contracts | Accepted; both frozen with tie-breaks (§3). |
| Schema inconsistencies | Accepted; one canonical schema (§5). |
| Competitor evidence stale/incomplete | Accepted in part: GachaData corrected (multi-copy since 2026-08-24); fgosavings quote verified verbatim; Pocket clarified. All date-stamped (§8). |
| Guidelines ≠ web licence | Accepted as labelling rule; §11 hardened. |
| SHA-pin Actions | Adopted (LOW severity, near-zero cost under grouped Dependabot). |
| EN effective-time evidence | Already satisfied in v2; procedural only. |
| Muted contrast | Verified passing (8.56:1 / 7.60:1); kept as CI assertions. |
| Anchors/DP/architecture/SR gate | Independently verified correct; unchanged. |

**Round 2 (ChatGPT audit of v3, verified claim-by-claim):**

| Finding | Disposition in v4 |
|---|---|
| HIGH: daily-paid continuity contradiction (§2 vs §5 comment) | **Accepted in full** (primary sources quoted). `dailyScopeId` added; EN story-clear exception preserves daily intraday; JP repeats exception does not (§2, §5, fixtures §7). |
| MEDIUM: continuity-exception registry underspecified (no activation/applicability fields) | Accepted with refinement: resolver semantics owned by UI transition action; registry entries carry `preservedCounters` + source URLs + seeded IDs; validator checks snapshot canonicality (exception exists, non-preserved counters canonical). Applicability resolution is tested via transition fixtures, not inferred by the engine. |
| MEDIUM: assumed vs confirmed Paid SQ feasibility | Accepted; labelled in DTO/exports/UI (§3, §6). |
| MEDIUM: q=1 must be structural, not float CDF | Accepted; structural derivation (§4) with saturation fixtures and tail-rendering rules. |
| MEDIUM: transition contracts undefined (`fresh`/`reset-new-scope`/`carried-exception`) | Accepted; executable table + invariants (§5). |
| Added cost vector (300 tickets, no-advance → 84 SQ) | Verified by recomputation; added to goldens (§3). |
| Competitor evidence records | Accepted in tiered/minimal form: committed index + local-only snapshots, 90/180-day expiry, ≤14-day publication gate (§8). |
| Schema invariants list | Accepted with exact rule text; plus additions (scope-ID format/constraint, `pityDone` vs threshold=null, `currentNP ≤ targetNP`, rate/custom-opt-in coherence, unknown-rulesetId rejection, kind↔transition coherence, wallet/budget/policy validation) (§5). Explicitly rejected: cross-scenario scope-ID novelty enforcement (no predecessor reference exists; ownership is the UI transition action). |
| Anchors/cost vectors recheck | Verified correct again; no new anchor error. |

**Round 3 (ChatGPT audit of v3, verified claim-by-claim):**

| Finding | Disposition in v5 |
|---|---|
| HIGH: structural-certainty predicate admits once-per-lineup `guaranteeUsed=true` | **Accepted.** Named `specificFirstCopyApplies` predicate with `(repeatable \|\| (once && !guaranteeUsed))`, k-split pity bounds, k=0 rule, basis attribution; regression fixture once-used/c0=329/k=1 ⇒ certainAt=null (§4). |
| MEDIUM: daily-used state unrepresented | **Accepted via remaining-available semantics** — `plannedDailyPulls`/`dailyHorizonDays` (renamed `dailySlotsRemaining` in v6) count remaining slots from snapshot forward (today counts iff unused); explicit clock/`dailyUsedToday` state rejected for stateless snapshots (staleness + reproducibility). Labels/helpers + fixtures (used-today = exactly one fewer pull; clock-invariance) in §3/§5/§6. |
| MEDIUM: continuity registry lacks applicability | **Accepted.** `applicability{campaignIds,event,from,to}` + UI-only resolver; imported carried exceptions carry a persistent "asserted, not verifiable from link alone" badge (§5, §6). |
| MEDIUM: validator omits bonusProgress/manualPulls (and optIn typing) | **Accepted.** Safe-int rules + malformed-URL fixtures (§5). `paidSq≤sq`, horizon/planned ints, scope-ID format, unknown rulesetId were already explicit in v4. |
| MEDIUM: EN effective timestamp source pin | **Accepted procedurally.** Timestamp itself pinned/official (campaign page verbatim 2026-07-04 18:00 PDT; JP 2024-08-04 18:00 JST) — literal `sourceUrls` seeds added (§2, §5). |
| MEDIUM: competitor details need browser evidence | **Accepted in tiered form.** All five gaps closed at source level 2026-12-15 (Pocket FAQ body in HTML; GachaData cap 7/pity 329/ceilings in JS; FGOTier SR option labels; Shipfu JS constants; fgosavings verbatim from `/probability`). `status`/`method`/`snapshot` record fields added; GachaData visuals + Pocket absences remain snapshot-gated for public copy (§8). |
| LOW: daily fixtures sparse; guaranteeUsed+pityDone canonical state; coin/USO source URLs | **Accepted.** F1–F5T/F5F daily fixtures added (ChatGPT's tickets+dailies row corrected: advance branch forward=360/inverse-at-330=0 SQ). `guaranteeUsed=true` ⇒ pityDone canonical 0 + notice. Coin/USO copy corrected to Saint Quartz Summon-acquired counting + Present Box, with official JP/EN source URLs (§2, §4). |
| Anchors/cost vectors (all seven listed) | Verified correct again; no arithmetic defect. |

**Round 4 (ChatGPT audit of v5, verified claim-by-claim):**

| Finding | Disposition in v6 |
|---|---|
| HIGH: continuity resolver lacks stable lineup identity | **Partially accepted.** Core defect confirmed (JP notice: 同名 = same-named page; campaign spans 184 varieties, so campaign membership proves nothing). Remedy amended: picker-constrained, maintainer-enumerated `scope.lineupId` + `applicability.lineupIds` (JP seed required non-empty) + `requireSameLineupId`, enforced by the UI resolver only (prev+next both present); validator shape-only — a bare equality check alone would be circular (scope IDs are minted by the carry action itself) and imported links stay "asserted, not verifiable." EN story-gate already had a same-period proxy; the hole was the JP repeat path (§2, §5). |
| MEDIUM: badge reset conflicts with `reset-new-scope ⇒ newLineup` | **Accepted.** `kind` ⊥ `transition` (every combination valid; "new banner" bundling is a creation convention, not an invariant). Badge reset action fully specified: preserve kind, mint new scope IDs, zero counters, clear exception + assertion (§5, §6). |
| MEDIUM: validator references nonexistent `pity.mode` | **Accepted.** Clause struck; `bonusProgress` validated 0..9 independent of all pity state. No speculative `cost.bonusEnabled` in v1 (add only if a no-bonus ruleset is ever seeded) (§5). |
| MEDIUM: `reset-new-scope` snapshot semantics ambiguous | **Accepted.** 0/0/false is transition-time initialization only, not a permanent snapshot invariant (later accrued counters valid); carried-exception's non-preserved-zero rule stays a validator-enforced invariant (§5). |
| MEDIUM: `dailyHorizonDays` names slots as days | **Accepted.** Renamed `dailySlotsRemaining` before freeze (post-freeze would need a permanent codec alias); UI relabelled to opportunities; JP 00:00-fragment + 04:00 two-window fixture added. Remaining-available semantics unchanged (§3, §5, §6). |
| MEDIUM: USO exclusions overgeneralized | **Accepted.** FAQ #302 names only three non-counting acquisitions (sn20th exchange ticket, 20M DL memorial ticket, Singularity-F Special Summon); blanket "campaign exchanges don't count" removed; ticket-copy counting marked UNRESOLVED; 6th-copy-included and 90-coins-incl-first scoped to their official tables (§4, §14). |
| MEDIUM: remaining-until-guaranteed UI must be conditional | **Accepted.** Segmented mode + both-numbers helper shown only when `specificFirstCopyApplies`; otherwise Pulls-done only with the applicable already-used / no-guarantee explanation (§6). |
| LOW: F5T inverse golden doesn't pair with forward 360 | **Accepted.** Added inverse R=360 → (300t, 30d, 0e) = 360/30 SQ, verified as the unique optimum at 30 SQ (§3). |
| LOW: privacy wording overstates Pages logging | **Partially accepted.** GitHub's Pages docs confirm only IP logging (security); request time/URL/browser fields come from the general privacy statement's service-wide categories, not a Pages-specific log schema. Replacement keeps the certain parts (IP logged; browser sends URL incl. parameters to the host; link recipients + history warnings) without asserting Pages retention of every field (§11). |
| Competitor rendered-view gaps (FGOTier/Shipfu) | **Partially accepted.** All six competitor claims re-confirmed live 2026-12-15. FGOTier SR values are static HTML `<option>`s (+ no-JS fallback table) — stronger than the audit's "not exposed" (true only of a closed dropdown's visual); Shipfu values confirmed in inline JS. V5's status/method/snapshot tiering + ≤14-day publication gate already prevents public claims without a browser recheck; only fix is a parenthetical on the FGOTier row (§8). GachaData visuals + Pocket absences stay snapshot-gated. |
| `<noscript>` inside client-only island (§7 note) | **Partially accepted.** Underspecification, not error: skeleton + `<noscript>` now specified as static Astro-shell siblings outside the island, removed on mount; Dependabot SHA-preservation review sentence added (§7). |
| Anchors / cost vectors / §4 matrix / §11 legal posture | Independently recomputed/rechecked against official sources — all correct; no defect. |

**Round 5 (ChatGPT audit of v6, verified claim-by-claim):**

| Finding | Disposition in v7 |
|---|---|
| HIGH: resolver lacks campaign identity input | **Accepted.** `Scenario` has no campaign field and the documented signature carried no campaign channel. Fixed with an explicit typed resolver context `{prevCampaignId, nextCampaignId}` (transient picker state, never persisted; null incl. both-null and imported-prev ⇒ reject; exception looked up in `prev.rulesetId`'s ruleset, `next.rulesetId` must match). Persisting campaignId (forgeable, launders asserted imports) and deriving it from lineupId/displayPeriodId (no uniqueness invariant; changes on JP repeats) both rejected. Regression matrix expanded (§7) (§5). |
| MEDIUM: seed examples use `from`/`to` not schema keys | **Accepted.** Schema keys `fromDisplayPeriodIds`/`toDisplayPeriodIds` everywhere (seed shorthand removed under the empty-registry outcome; discipline lands on synthetic fixtures + future activations); exact-key-whitelist seed tests reject unknown keys incl. a deliberately corrupted `from`/`to` seed (§5, §7). |
| MEDIUM: §13 conflicts on empty vs seeded registry | **Accepted; resolved as Option B (registry-wide empty in v1).** The conflict was real. ChatGPT's "enumerate 184 now, fail the build" prescription disputed for v1: fetched JP schedule = 184 named pages ×4 repeats (image schedule; text on 8 subpages), so enumeration means a 184-entry picker catalogue contradicting §1 (no servant database/datasets); all three campaigns ended before launch and EN LB6/LB7 already recur the story-gate clause, staling an LB4/LB5 seed. `evaluate()` ignores identity fields, so no core accuracy is lost; resolver is implemented + synthetic-fixture tested, activation remains data-only later (§5, §7, §9, §13, §14). Validator gains an unknown-exception asserted-import path; badge gains an exception-absent fallback. |
| MEDIUM: planned-daily helper vs JP two-window rule | **Accepted.** Snapshot after the 00:00 fragment but before 04:00 has 1 opportunity left that date; singular "today iff unused / start from tomorrow" undercounted it. Harmonized to remaining-opportunities language (2/1/0 by fragment+04:00 use) in §5 field comments, §6 helpers, §3/§13 shorthand (§3, §5, §6). |
| UX: "just got the rate-up SSR → 0" conflates pity reset with recording a hit | **Accepted as refinement.** §6 quick actions split: "Reset pity to 0" is pityDone-only (never labelled as recording a hit); recording is separate (v1: explicit `currentNP` update; future legacy "Record target copy" atomically increments currentNP, zeroes pityDone, sets guaranteeUsed iff once-per-lineup). No legacy bundle in v1 (§6). |
| Architecture note: per-deploy `dist/` release asset is unnecessary machinery | **Accepted (MODIFY).** Failed build/upload/deploy leaves the last successful Pages deployment serving; per-deploy releases would force `contents: write` + another maintained action. Dropped; recovery stays tagged-commit + lockfile (§10), `dist/` may attach to manually cut tagged releases only (§7). |
| Competitor rendered-view caveats; legal/privacy summary | Re-confirmed live/source — no plan overclaim and no edit (audit's fgosavings non-retrieval was its own pass limitation; verbatim text re-retrieved; FGOTier static-HTML options confirmed). §8 tiering + publication gate already correct. |
| Anchors / cost vectors incl. F5T R=360 / §4 matrix / game rules | Independently recomputed and rechecked against official sources — all correct; no defect. ChatGPT's "do not re-audit probability/solvers absent a concrete mismatch" noted. |

---

## 13. Phase 0 exit checklist

Every item done-with-evidence (source URL + verifiedAsOf, test, or rendered copy) or explicitly deferred behind a named gate:

- ☐ Copies corrected: `currentNP`/`targetNP` stored, `additionalCopies` derived (NP0→NP5 = 5), extra-copies-beyond-NP5 labelled, k=0 handled. Grep-ban "1..6"/"NP6" as a level.
- ☐ Scopes: `pityScopeId`/`bonusScopeId`/`dailyScopeId` distinct from `displayPeriodId` and from picker-constrained `lineupId` (stable named-pickup identity); per-counter continuity defaults; **continuityExceptions = [] in all v1 rulesets (Phase-0 registry outcome — Option B: no exceptions seeded, none assumed; no carry-exception UI; site copy states notice-specific carry exceptions are not modelled)**. Transition table (§5) implemented as UI-action semantics (fresh/reset-new-scope; carried creation impossible while the registry is empty) + snapshot validator rules (carried imports asserted-only per §5); fixtures: resolver accept/reject matrix on synthetic exceptions (§7) + default rotation + day rollover + badge reset for both kinds.
- ☐ Mode matrix (§4) frozen incl. structural `certainAt` derivation (no float-equality certainty), `guaranteeUsed` start-state + engine spent-transition, result taxonomy, degenerate table, numeric caps/snapping, saturation fixtures.
- ☐ Solvers (§3) frozen: shared breakdown DTO, both tie-break orders (lexicographic ascending pinned), golden vectors incl. 300-ticket false-branch (84 SQ), daily-feasibility cases, forward/inverse agreement property.
- ☐ Ticket→bonus: evidence level recorded per ruleset (`community` for current EN/JP); assumption travels into results whenever tickets are used.
- ☐ Paid SQ: optional `paidSq` subcount validated ≤ sq; `paidSqRequired` output; `daily-assumes-paid-sq` assumption whenever the split is unknown and dailies are used; daily-slot semantics (`dailySlotsRemaining` = remaining opportunities over remaining banner life).
- ☐ Copy: 11-pull sentence (§2 verbatim), custom-mode warning, scoped conversion sentence, privacy paragraph (§11) — all rendered from ruleset/result config; grep-bans on literals, "close approximat", "cheapest/optimally priced", "does not affect SSR odds".
- ☐ Schema unified (§5): one naming form; `validateScenario()` shared by UI + URL import (incl. unknown-rulesetId rejection); context-correct SVG escaping + hostile-label fixture; scope-relabelling invariance test; codec frozen at v1 (nothing has shipped yet); seed-validation exact-key test (§7) green for every shipped ruleset seed (asserts `continuityExceptions: []` in shipped seeds; exact keys on synthetic fixture exceptions; corrupted `from`/`to` seed fails).
- ☐ Competitor evidence: `docs/competitors.md` index created from the 2026-12-15 fetches (URLs, verbatim snippets, `status`/`method` fields, snapshot filename+SHA-256 or explicit source-only flag, recheck-by dates, JS asset URLs with version queries); local-only snapshots hashed; publication gate adopted (§8).
- ☐ Structural certainty (§4): named `specificFirstCopyApplies` predicate implemented exactly; once-used regression fixture (c0=329,k=1 ⇒ certainAt=null); saturation fixtures assert certainAt ≠ float-saturation N; tail formatter/asymptote rules implemented.
- ☐ Daily semantics (§3/§5/§6): `plannedDailyPulls`/`dailySlotsRemaining` = remaining opportunities (each still-unused opportunity once; JP lineup-change day 2/1/0 by fragment/04:00 use) with labels/helpers; fixtures incl. used-vs-unused exactly-one-pull difference, JP 00:00-fragment + 04:00 two-window day, EN story-clear intraday, clock-invariance (no `Date` in lib solvers).
- ☐ Transitions (§5): resolver implemented to the §5 signature (explicit picker-campaign context `{prevCampaignId, nextCampaignId}`; same-lineup + same-campaign + membership rules per §5) and tested with synthetic fixture exceptions for both event types (JP-style pity+bonus and EN story-gate pity+bonus+daily accept/reject — test fixtures, NOT shipped seeds); **shipped v1 registries empty — seed test asserts continuityExceptions.length === 0 for every v1 ruleset and no carry action is exposed in the UI**; `kind` ⊥ `transition` (no coherence invariant); imported carried-exception (unknown exception) renders the asserted badge, never verified, with [Keep as asserted]/[Reset counters to a new scope]; badge reset preserves `kind` (tested both kinds, via synthetic carried import); `reset-new-scope` 0/0/false = transition-time init only (later accrued snapshot valid); `guaranteeUsed=true` ⇒ pityDone canonical 0 + notice.
- ☐ Validators (§5): `bonusProgress` 0..9 safe-int independent of pity state (no `pity.mode`), `lineupId` shape-only 1–64, `manualPulls` safe-int iff manual source, `customGuaranteeOptIn` boolean-type reject, `paidSq≤sq` — all with malformed-URL fixtures (negative/fractional/non-finite/oversized).
- ☐ Legal (§11): qualifier in title/meta/README/exports; footer + privacy text; guideline pages in monitoring triggers; re-audit trigger list adopted.
- ☐ Theme/table contract frozen (§6): dark tokens with CI contrast assertions per token×surface pair, type roles, mobile guarantees incl. 320px visual-regression (long labels, large pull/SQ values), component registry; pity remaining-mode gated on `specificFirstCopyApplies` (§6).
- ☐ Infra: `site`/`base` config, SHA-pinned Actions + Dependabot groups (npm + github-actions) with SHA-preservation review, Vitest + checkers in CI, fallback skeleton + `<noscript>` as Astro-shell markup outside the Svelte island, `docs/contracts.md` + ADRs started.
- ☐ SR remains gated (§9): no SR odds shipped behind a rate-swap; verification list owns the gate.

## 14. Open items (explicitly unresolved — do not silently assume)

1. Ticket→bonus advancement: community consensus + official-exclusion inference; no explicit official EN/JP sentence found. (`ticketAdvancesBonusEvidence` carries this per ruleset; solver tests cover both branches.)
2. Guaranteed-slot distribution in 11-pulls: undisclosed; direction/magnitude of any effect on featured-SSR odds unknown. Community data would need hundreds of thousands of pulls/arm to resolve — not planned.
3. Multi×pre-existing-bonus-progress interaction for *actual-purchase simulation* (cost solver avoids it via canonical singles).
4. Double-SSR single-page guarantee semantics (specific vs any) — no such banner type evidenced post-pity; `anyRateUp` stays reserved-invalid.
5. Per-server SR rates (NA vs JP, per pickup count) — resolve from official Summon Details at the SR gate; conflicting community tables exist.
6. KR/CN/TW ruleset dates/rates — unverified; print none until sourced per region.
7. Exact in-dialog placement/format of the remaining-count display beyond JP 「確定召喚までの回数…召喚履歴より確認」 — community-only detail; do not print as official.
8. Competitor visual rendering (GachaData slider/share-button appearance; FGOTier opened-dropdown appearance) and Pocket absence claims (no comparison/saved scenarios) remain snapshot-gated for public copy until a browser capture exists; the underlying constants (GachaData cap 7, pity max 329, ceilings; FGOTier SR option values in static HTML; Shipfu SR constants in inline JS; Pocket FAQ body, copies 1–20, single 90% target) are source-confirmed 2026-12-15. EN story-clear "daily used stays used" remains labelled inference from "will not be reset."
9. USO cumulative counting: whether copies obtained with normal Summon Tickets count toward the 6-copy threshold is not explicitly resolved by JP FAQ #302 ("Saint Quartz Summon, etc."; only three named exclusions) — do not assert either way in copy (§4).
10. Continuity-exception activation (post-v1, data-only): v1 ships an empty registry (Option B, §5/§13). Activating JP 2025 repeats requires enumerating 184 named-page `lineupId`s (×4 repeats each; main schedule is image-only, text on 8 subpages) with count/uniqueness seed tests — slug↔page correctness is not machine-verifiable. EN story-gate campaigns enumerate cheaply (LB4: 2 pages, LB5: 5 pages) but recur (LB6/LB7 already carry the identical clause), so each activation is per-campaign data work under §10 monitoring — never an empty-`lineupIds` wildcard for JP.
