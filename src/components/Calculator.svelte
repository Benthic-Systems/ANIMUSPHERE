<script lang="ts">
  import { onMount } from 'svelte';
  import { decodeScenarios, encodeScenarios } from '../lib/codec';
  import {
    assumptionLines,
    buildShareText,
    customModeWarning,
    ELEVEN_PULL_CAVEAT,
    forwardStripText,
    QUANTILE_LABELS,
    scopedConversionSentence,
    ticketEvidenceSentence,
    VALIDITY_CHIP,
    walletReadoutText,
  } from '../lib/copy';
  import { getRuleset, RULESETS } from '../lib/rulesets';
  import { buildResult, type AssembledResult } from '../lib/result';
  import { validateScenario } from '../lib/validate';
  import { evaluate, structuralCertainty, WorkBudgetError, type EvaluateResult } from '../lib/engine';
  import { resetToNewScope } from '../lib/resolver';
  import { buildChartModel, renderChartSvg } from '../lib/chart';
  import { buildComparison, deltaText, summarizeDifferences } from '../lib/compare';
  import { guardedReplacementQuery, queriesEqual, replacementQuery, urlWithScenarios } from '../lib/urlSync';
  import type { Scenario, ValidationResult } from '../lib/types';
  import Panel from './Panel.svelte';
  import Field from './Field.svelte';
  import Stepper from './Stepper.svelte';
  import RadioCard from './RadioCard.svelte';
  import SegmentedControl from './SegmentedControl.svelte';
  import DataTable from './DataTable.svelte';
  import type { PercentileRow as Row } from '../lib/types';
  import HeadlineStrip from './HeadlineStrip.svelte';
  import Disclosure from './Disclosure.svelte';
  import AssumptionList from './AssumptionList.svelte';
  import FooterNote from './FooterNote.svelte';

  // Phase 1 core calculator (plan §9). Thin view over pure lib/: every number on
  // screen comes from buildResult()/copy builders, never hand-computed here.
  const NA_ID = 'na-2026-07-04';
  const JP_ID = 'jp-2024-08-04';

  let regionId = $state(NA_ID);
  let rateMode = $state<'preset' | 'custom'>('preset');
  let customRateStr = $state('');
  let hypothetical = $state(false);
  let currentNP = $state(0);
  let targetNP = $state(1);
  let extraCopies = $state(0);
  let pityMode = $state<'done' | 'remaining'>('done');
  let pityDoneStr = $state('0');
  let remainingStr = $state('');
  let bonusStr = $state('0');
  let sqStr = $state('300');
  let ticketsStr = $state('0');
  let paidKnown = $state(false);
  let paidSqStr = $state('');
  let plannedDailyStr = $state('0');
  let slotsKnown = $state(false);
  let dailySlotsStr = $state('');
  let budgetMode = $state<'wallet' | 'manualPulls'>('wallet');
  let manualPullsStr = $state('100');
  let scopeIds = $state({ pity: 'pity-scope-main', bonus: 'bonus-scope-main', daily: 'daily-scope-main', lineup: 'na-2026-07-04-solo-ssr', period: 'current' });
  // Imported-scenario identity preserved across rebuilds (audit M4): a shared
  // link's kind/transition/exception/guaranteeUsed/label must not be laundered
  // into a fresh scenario. guaranteeOverride holds an imported guaranteeMode
  // until the user edits rate/guarantee controls.
  let kindState = $state<Scenario['kind']>('currentLineup');
  let transitionState = $state<Scenario['scope']['transition']>('fresh');
  let exceptionIdState = $state<string | undefined>(undefined);
  let guaranteeUsedState = $state(false);
  let labelState = $state<string | undefined>(undefined);
  let endsOnState = $state<string | undefined>(undefined);
  let guaranteeOverride = $state<'specific' | 'none' | null>(null);
  let importNotices = $state<string[]>([]);
  let importBannerDismissed = $state(false);
  // True when the on-screen plan came from a shared link (even a canonical
  // one with no notices), so the banner always offers Keep / Start fresh.
  let importedFromLink = $state(false);
  // Shown plans whose imported counts claim a carry-over from an earlier
  // banner, in reset order (A before B). The banner names its target plan
  // and resets sequentially; empty means no carried claim is on screen.
  let carriedTargets = $state<('A' | 'B')[]>([]);
  let copied = $state(false);
  let linkCopied = $state(false);
  let newBannerNoticeB = $state('');
  let liveText = $state('');
  // Gates URL write-back until the mount hydrate has run (Phase 2 sync).
  let hydrated = $state(false);
  // Non-reactive sync bookkeeping (read inside effects/handlers only).
  // Extra scenarios from a multi-plan link, held in validated (canonical) form so
  // write-back never truncates the link to the first plan.
  let preservedExtras = $state<Scenario[]>([]);
  // Incoming URL that cannot be fully represented here (unhydratable link or
  // unshowable extras): while the on-screen plan is still the untouched one,
  // the writer must leave that URL exactly as it arrived.
  let protectedQuery: string | null = null;
  let protectedEncoding: string | null = null;
  let lastSeenSearch = '';

  // Plan B comparison state (Phase 3): independent scalars mirroring Plan A,
  // plus its own imported identity snapshot. Plan B starts as a copy of
  // Plan A; the two plans are alternatives, never combined.
  let compareMode = $state(false);
  let bInitialized = $state(false);
  let regionIdB = $state(NA_ID);
  let rateModeB = $state<'preset' | 'custom'>('preset');
  let customRateStrB = $state('');
  let hypotheticalB = $state(false);
  let currentNPB = $state(0);
  let targetNPB = $state(1);
  let extraCopiesB = $state(0);
  let pityModeB = $state<'done' | 'remaining'>('done');
  let pityDoneStrB = $state('0');
  let remainingStrB = $state('');
  let bonusStrB = $state('0');
  let sqStrB = $state('300');
  let ticketsStrB = $state('0');
  let paidKnownB = $state(false);
  let paidSqStrB = $state('');
  let plannedDailyStrB = $state('0');
  let slotsKnownB = $state(false);
  let dailySlotsStrB = $state('');
  let budgetModeB = $state<'wallet' | 'manualPulls'>('wallet');
  let manualPullsStrB = $state('100');
  let guaranteeOverrideB = $state<'specific' | 'none' | null>(null);
  let bIdentity = $state({
    kind: 'currentLineup' as Scenario['kind'],
    transition: 'fresh' as Scenario['scope']['transition'],
    exceptionId: undefined as string | undefined,
    guaranteeUsed: false,
    label: undefined as string | undefined,
    endsOn: undefined as string | undefined,
    scopeIds: { pity: 'pity-scope-main', bonus: 'bonus-scope-main', daily: 'daily-scope-main', lineup: 'na-2026-07-04-solo-ssr', period: 'current' },
  });

  const parseIntStrict = (v: string): number => (/^\d+$/.test(v.trim()) ? Number(v.trim()) : NaN);
  const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

  const ruleset = $derived(getRuleset(regionId) ?? RULESETS[0]);
  const threshold = $derived(ruleset.pity.threshold ?? 0);
  const derivedGuaranteeMode = $derived(rateMode === 'preset' ? 'specific' : hypothetical ? 'specific' : 'none');
  const guaranteeMode = $derived(guaranteeOverride ?? derivedGuaranteeMode);
  const pityApplicable = $derived.by(() => {
    const c0parsed = pityMode === 'remaining' ? threshold - parseIntStrict(remainingStr) : parseIntStrict(pityDoneStr);
    return structuralCertainty({
      p: Number.isFinite(rateValue) ? rateValue : 0,
      threshold: ruleset.pity.threshold,
      repeatPolicy: ruleset.pity.repeatPolicy,
      pityScope: ruleset.pity.scope,
      guaranteeMode,
      k: Math.max(targetNP - currentNP, 0) + extraCopies,
      c0: Number.isFinite(c0parsed) ? c0parsed : 0,
      guaranteeUsed: guaranteeUsedState,
    }).specificFirstCopyApplies;
  });
  const effectivePityMode = $derived(pityApplicable ? pityMode : 'done');

  const CUSTOM_PCT_RE = /^(?:\d+\.?\d*|\.\d+)$/;
  const parseCustomPct = (v: string): number => (CUSTOM_PCT_RE.test(v.trim()) ? Number(v.trim()) : NaN);
  const rateValue = $derived.by(() => {
    if (rateMode === 'preset') return ruleset.rates.soloSSR;
    const pct = parseCustomPct(customRateStr);
    return Number.isFinite(pct) ? pct / 100 : NaN;
  });
  const customPct = $derived(rateMode === 'custom' ? parseCustomPct(customRateStr) : NaN);
  const canonicalDoneDisplay = $derived.by(() => {
    const done = effectivePityMode === 'done' ? parseIntStrict(pityDoneStr) : threshold - parseIntStrict(remainingStr);
    return Number.isFinite(done) && done >= 0 && done < threshold ? done : null;
  });

  // Plan B derivations (same rules as Plan A, B values).
  const rulesetB = $derived(getRuleset(regionIdB) ?? RULESETS[0]);
  const thresholdB = $derived(rulesetB.pity.threshold ?? 0);
  const derivedGuaranteeModeB = $derived(rateModeB === 'preset' ? 'specific' : hypotheticalB ? 'specific' : 'none');
  const guaranteeModeB = $derived(guaranteeOverrideB ?? derivedGuaranteeModeB);
  const rateValueB = $derived.by(() => {
    if (rateModeB === 'preset') return rulesetB.rates.soloSSR;
    const pct = parseCustomPct(customRateStrB);
    return Number.isFinite(pct) ? pct / 100 : NaN;
  });
  const customPctB = $derived(rateModeB === 'custom' ? parseCustomPct(customRateStrB) : NaN);
  const pityApplicableB = $derived.by(() => {
    const c0parsed = pityModeB === 'remaining' ? thresholdB - parseIntStrict(remainingStrB) : parseIntStrict(pityDoneStrB);
    return structuralCertainty({
      p: Number.isFinite(rateValueB) ? rateValueB : 0,
      threshold: rulesetB.pity.threshold,
      repeatPolicy: rulesetB.pity.repeatPolicy,
      pityScope: rulesetB.pity.scope,
      guaranteeMode: guaranteeModeB,
      k: Math.max(targetNPB - currentNPB, 0) + extraCopiesB,
      c0: Number.isFinite(c0parsed) ? c0parsed : 0,
      guaranteeUsed: bIdentity.guaranteeUsed,
    }).specificFirstCopyApplies;
  });
  const effectivePityModeB = $derived(pityApplicableB ? pityModeB : 'done');
  const canonicalDoneDisplayB = $derived.by(() => {
    const done = effectivePityModeB === 'done' ? parseIntStrict(pityDoneStrB) : thresholdB - parseIntStrict(remainingStrB);
    return Number.isFinite(done) && done >= 0 && done < thresholdB ? done : null;
  });
  const descFor = (id: string, hasHint: boolean, hasError: boolean): string | undefined => {
    const parts: string[] = [];
    if (hasHint) parts.push(`${id}-hint`);
    if (hasError) parts.push(`${id}-error`);
    return parts.length > 0 ? parts.join(' ') : undefined;
  };
  const noticeText = (n: string): string => {
    if (n.startsWith('Plan B: ')) return `Plan B: ${noticeText(n.slice('Plan B: '.length))}`;
    if (n.startsWith('unknown-param-dropped:')) return 'Some link settings were ignored.';
    if (n.startsWith('duplicate-param-dropped:')) return 'A repeated link setting was ignored.';
    if (n === 'unknown-codec-version') return 'This link uses a newer format this version cannot read safely.';
    if (n === 'scenario-count-exceeds-cap') return 'This link has too many scenarios to load safely.';
    if (n === 'codec-version-defaulted' || n === 'scenario-count-defaulted') return 'This link is missing some standard settings.';
    if (n.startsWith('carried-exception-asserted:')) return 'This link claims a carry-over from an earlier banner period. It has not been verified.';
    if (n.startsWith('pityDone-canonicalised') || n.startsWith('pity-done-canonicalised')) return 'Pulls done was set to 0. It is not used here.';
    if (n.startsWith('guaranteeUsed-canonicalised')) return 'An old flag was cleared. It only matters on old banners.';
    if (n.startsWith('customGuaranteeOptIn-canonicalised')) return 'An extra guarantee setting was removed.';
    if (n.includes('canonicalised')) return 'Some link settings were tidied up.';
    return n;
  };

  const retainedInt = (raw: string): number | undefined => {
    const v = parseIntStrict(raw);
    return Number.isSafeInteger(v) ? v : undefined;
  };

  function buildScenarioInput(): Scenario {
    const pityDone =
      effectivePityMode === 'done' ? parseIntStrict(pityDoneStr) : threshold - parseIntStrict(remainingStr);
    const rateSource = rateMode === 'preset' ? 'preset:solo-ssr' : 'custom';
    const manual = budgetMode === 'manualPulls';
    // Manual mode bypasses the wallet solvers, but greyed retained values that
    // parse still round-trip into the URL so a reload keeps them; unparsable
    // retained text counts as 0/unknown here (raw strings stay in the inputs
    // and are re-validated when switching back to wallet mode).
    const mSq = retainedInt(sqStr) ?? 0;
    const mPaid = retainedInt(paidSqStr);
    const mSlots = retainedInt(dailySlotsStr);
    return {
      version: 1,
      kind: kindState,
      ...(labelState !== undefined ? { label: labelState } : {}),
      target: { kind: 'ssr-servant', currentNP, targetNP, extraCopiesBeyondNP5: extraCopies },
      rate: { source: rateSource, valuePerPull: rateValue },
      guaranteeMode,
      ...(rateMode === 'custom' && hypothetical ? { customGuaranteeOptIn: true } : {}),
      counters: { pityDone, bonusProgress: parseIntStrict(bonusStr), guaranteeUsed: guaranteeUsedState },
      scope: {
        lineupId: scopeIds.lineup,
        pityScopeId: scopeIds.pity,
        bonusScopeId: scopeIds.bonus,
        dailyScopeId: scopeIds.daily,
        displayPeriodId: scopeIds.period,
        transition: transitionState,
        ...(exceptionIdState !== undefined ? { continuityExceptionId: exceptionIdState } : {}),
      },
      wallet: manual
        ? {
            sq: mSq,
            ...(paidKnown && mPaid !== undefined && mPaid <= mSq ? { paidSq: mPaid } : {}),
            tickets: retainedInt(ticketsStr) ?? 0,
            plannedDailyPulls: retainedInt(plannedDailyStr) ?? 0,
            ...(slotsKnown && mSlots !== undefined ? { dailySlotsRemaining: mSlots } : {}),
          }
        : {
            sq: parseIntStrict(sqStr),
            ...(paidKnown ? { paidSq: parseIntStrict(paidSqStr) } : {}),
            tickets: parseIntStrict(ticketsStr),
            plannedDailyPulls: parseIntStrict(plannedDailyStr),
            ...(slotsKnown ? { dailySlotsRemaining: parseIntStrict(dailySlotsStr) } : {}),
          },
      budget: manual ? { source: 'manualPulls', manualPulls: parseIntStrict(manualPullsStr) } : { source: 'wallet' },
      spendPolicy: 'ticketsFirst',
      rulesetId: regionId,
      ...(endsOnState !== undefined ? { endsOn: endsOnState } : {}),
    } as Scenario;
  }

  function buildScenarioInputB(): Scenario {
    const pityDone =
      effectivePityModeB === 'done' ? parseIntStrict(pityDoneStrB) : thresholdB - parseIntStrict(remainingStrB);
    const rateSource = rateModeB === 'preset' ? 'preset:solo-ssr' : 'custom';
    const manual = budgetModeB === 'manualPulls';
    const mSq = retainedInt(sqStrB) ?? 0;
    const mPaid = retainedInt(paidSqStrB);
    const mSlots = retainedInt(dailySlotsStrB);
    return {
      version: 1,
      kind: bIdentity.kind,
      ...(bIdentity.label !== undefined ? { label: bIdentity.label } : {}),
      target: { kind: 'ssr-servant', currentNP: currentNPB, targetNP: targetNPB, extraCopiesBeyondNP5: extraCopiesB },
      rate: { source: rateSource, valuePerPull: rateValueB },
      guaranteeMode: guaranteeModeB,
      ...(rateModeB === 'custom' && hypotheticalB ? { customGuaranteeOptIn: true } : {}),
      counters: { pityDone, bonusProgress: parseIntStrict(bonusStrB), guaranteeUsed: bIdentity.guaranteeUsed },
      scope: {
        lineupId: bIdentity.scopeIds.lineup,
        pityScopeId: bIdentity.scopeIds.pity,
        bonusScopeId: bIdentity.scopeIds.bonus,
        dailyScopeId: bIdentity.scopeIds.daily,
        displayPeriodId: bIdentity.scopeIds.period,
        transition: bIdentity.transition,
        ...(bIdentity.exceptionId !== undefined ? { continuityExceptionId: bIdentity.exceptionId } : {}),
      },
      wallet: manual
        ? {
            sq: mSq,
            ...(paidKnownB && mPaid !== undefined && mPaid <= mSq ? { paidSq: mPaid } : {}),
            tickets: retainedInt(ticketsStrB) ?? 0,
            plannedDailyPulls: retainedInt(plannedDailyStrB) ?? 0,
            ...(slotsKnownB && mSlots !== undefined ? { dailySlotsRemaining: mSlots } : {}),
          }
        : {
            sq: parseIntStrict(sqStrB),
            ...(paidKnownB ? { paidSq: parseIntStrict(paidSqStrB) } : {}),
            tickets: parseIntStrict(ticketsStrB),
            plannedDailyPulls: parseIntStrict(plannedDailyStrB),
            ...(slotsKnownB ? { dailySlotsRemaining: parseIntStrict(dailySlotsStrB) } : {}),
          },
      budget: manual ? { source: 'manualPulls', manualPulls: parseIntStrict(manualPullsStrB) } : { source: 'wallet' },
      spendPolicy: 'ticketsFirst',
      rulesetId: regionIdB,
      ...(bIdentity.endsOn !== undefined ? { endsOn: bIdentity.endsOn } : {}),
    } as Scenario;
  }

  // Memoised engine evaluation: wallet-only keystrokes reuse the DP result
  // (keyed by engine inputs only) instead of recomputing it per character.
  // One cache slot per plan so A/B alternating never thrashes.
  const evalCaches: Record<'A' | 'B', { key: string; value: EvaluateResult | null }> = {
    A: { key: '', value: null },
    B: { key: '', value: null },
  };
  function evaluatedFor(scenario: Scenario, rs: typeof ruleset, slot: 'A' | 'B'): EvaluateResult {
    const key = JSON.stringify([
      rs.id,
      scenario.target.currentNP, scenario.target.targetNP, scenario.target.extraCopiesBeyondNP5,
      scenario.rate.valuePerPull, scenario.guaranteeMode,
      scenario.counters.pityDone, scenario.counters.guaranteeUsed,
      rs.pity.threshold, rs.pity.repeatPolicy, rs.pity.scope,
    ]);
    const cache = evalCaches[slot];
    if (key !== cache.key || cache.value === null) {
      cache.key = key;
      cache.value = evaluate(scenario, rs);
    }
    return cache.value;
  }

  const computed = $derived.by(() => {
    const input = buildScenarioInput();
    const validation = validateScenario(input, ruleset);
    let result: AssembledResult | null = null;
    let resultError: string | null = null;
    if (validation.ok && validation.scenario) {
      try {
        result = buildResult(validation.scenario, ruleset, {
          validationNotices: validation.notices,
          evaluated: evaluatedFor(validation.scenario, ruleset, 'A'),
        });
      } catch (e) {
        resultError =
          e instanceof WorkBudgetError
            ? 'That wallet is too large to work out here. Try smaller SQ or ticket numbers.'
            : 'Calculation could not complete for these inputs.';
      }
    }
    return { validation, result, resultError };
  });

  const computedB = $derived.by(() => {
    if (!compareMode) {
      return { validation: { ok: false, notices: [], errors: [] }, result: null, resultError: null } as {
        validation: ValidationResult;
        result: AssembledResult | null;
        resultError: string | null;
      };
    }
    const input = buildScenarioInputB();
    const validation = validateScenario(input, rulesetB);
    let result: AssembledResult | null = null;
    let resultError: string | null = null;
    if (validation.ok && validation.scenario) {
      try {
        result = buildResult(validation.scenario, rulesetB, {
          validationNotices: validation.notices,
          evaluated: evaluatedFor(validation.scenario, rulesetB, 'B'),
        });
      } catch (e) {
        resultError =
          e instanceof WorkBudgetError
            ? 'That wallet is too large to work out here. Try smaller SQ or ticket numbers.'
            : 'Calculation could not complete for these inputs.';
      }
    }
    return { validation, result, resultError };
  });

  const stripText = $derived.by(() => {
    const r = computed.result;
    if (!r || r.forwardCdf === null) return '';
    return forwardStripText({
      counted: budgetMode === 'manualPulls' ? parseIntStrict(manualPullsStr) : (r.forward?.countedObtained ?? 0),
      cdf: r.forwardCdf,
      certainAt: r.structural.certainAt,
      currentNP,
      targetNP,
      additionalCopies: r.additionalCopies,
      manual: budgetMode === 'manualPulls',
    });
  });
  const readoutText = $derived.by(() => {
    const r = computed.result;
    if (!r) return '';
    return walletReadoutText({
      manual: budgetMode === 'manualPulls',
      manualPulls: parseIntStrict(manualPullsStr),
      ticketsUsed: r.forward?.ticketsUsed,
      sqSpent: r.forward?.sqSpent,
      countedObtained: r.forward?.countedObtained,
      bonusPulls: r.forward?.bonusPulls,
    });
  });

  const stripTextB = $derived.by(() => {
    const r = computedB.result;
    if (!r || r.forwardCdf === null) return '';
    return forwardStripText({
      counted: budgetModeB === 'manualPulls' ? parseIntStrict(manualPullsStrB) : (r.forward?.countedObtained ?? 0),
      cdf: r.forwardCdf,
      certainAt: r.structural.certainAt,
      currentNP: currentNPB,
      targetNP: targetNPB,
      additionalCopies: r.additionalCopies,
      manual: budgetModeB === 'manualPulls',
    });
  });
  const readoutTextB = $derived.by(() => {
    const r = computedB.result;
    if (!r) return '';
    return walletReadoutText({
      manual: budgetModeB === 'manualPulls',
      manualPulls: parseIntStrict(manualPullsStrB),
      ticketsUsed: r.forward?.ticketsUsed,
      sqSpent: r.forward?.sqSpent,
      countedObtained: r.forward?.countedObtained,
      bonusPulls: r.forward?.bonusPulls,
    });
  });

  $effect(() => {
    const parts: string[] = [];
    if (stripText) parts.push(stripText);
    if (compareMode && stripTextB) parts.push(`Plan B: ${stripTextB}`);
    if (compareMode && compareModel) {
      parts.push(compareModel.lines.join(' '));
      if (compareModel.guarantee.note) parts.push(compareModel.guarantee.note);
    }
    const text = parts.join(' ');
    const handle = setTimeout(() => {
      liveText = text;
    }, 600);
    return () => clearTimeout(handle);
  });

  // Plan B divergence chips (Phase 3): every field group that differs from
  // Plan A, labelled in plain words.
  const bDiffLines = $derived.by(() => {
    if (!compareMode) return [];
    const a = computed.validation.scenario;
    const b = computedB.validation.scenario;
    if (!a || !b) return [];
    return summarizeDifferences(a, b);
  });
  // While either plan is mid-edit the diff chips cannot be computed; say so
  // instead of silently dropping all orientation.
  const bNotReady = $derived(
    compareMode && (!computed.validation.scenario || !computedB.validation.scenario),
  );
  const linkCopyReady = $derived(writerArray() !== null);

  const compareModel = $derived.by(() => {
    if (!compareMode || !computed.result || !computedB.result) return null;
    return buildComparison(computed.result, computedB.result);
  });

  // Chart model over the same evaluate() series the table renders (Phase 2);
  // in compare mode both plans overlay as two labelled series (Phase 3).
  const chartModel = $derived.by(() => {
    const r = computed.result;
    const inputs: Parameters<typeof buildChartModel>[0][number][] = [];
    if (r && r.additionalCopies > 0) {
      inputs.push({
        label: compareMode ? 'Plan A' : r.scenario.label,
        cdfSeries: r.cdfSeries,
        quantiles: r.quantiles,
        expectedPulls: r.expectedPulls,
        certainAt: r.structural.certainAt,
        guaranteeBasis: r.structural.guaranteeBasis,
        firstCopyPityGuaranteedAt: r.structural.firstCopyPityGuaranteedAt,
        additionalCopies: r.additionalCopies,
        youPulls: r.forwardCountedPulls,
      });
    }
    const rb = computedB.result;
    if (compareMode && rb && rb.additionalCopies > 0) {
      inputs.push({
        label: 'Plan B',
        cdfSeries: rb.cdfSeries,
        quantiles: rb.quantiles,
        expectedPulls: rb.expectedPulls,
        certainAt: rb.structural.certainAt,
        guaranteeBasis: rb.structural.guaranteeBasis,
        firstCopyPityGuaranteedAt: rb.structural.firstCopyPityGuaranteedAt,
        additionalCopies: rb.additionalCopies,
        youPulls: rb.forwardCountedPulls,
      });
    }
    if (inputs.length === 0) return null;
    return buildChartModel(inputs, { labelSeries: compareMode });
  });
  const chartSvg = $derived(chartModel ? renderChartSvg(chartModel) : '');

  /** Guarded write decision that can never throw into the effect/copy path. */
  function safeGuardedQuery(scenarios: Scenario[]): string | null {
    try {
      return guardedReplacementQuery(window.location.search, scenarios, protectedQuery, protectedEncoding);
    } catch {
      return null;
    }
  }

  /**
   * The one writer array for every encode site (effect, copy link, popstate
   * guard, protection snapshot): Plan A, Plan B when comparing, then any
   * preserved extra plans beyond those two (indices stay disjoint, so a
   * stored link is never truncated or shifted on load). Null while a shown
   * plan is invalid: the writer then holds the last good URL.
   */
  function writerArray(): Scenario[] | null {
    const a = computed.validation.scenario;
    if (!a) return null;
    const list: Scenario[] = [a];
    if (compareMode) {
      const b = computedB.validation.scenario;
      if (!b) return null;
      list.push(b);
    }
    list.push(...preservedExtras);
    return list;
  }

  // Share-link write-back (Phase 2): the single replaceState writer. Only a
  // validated scenario is ever encoded, so half-typed values keep the last
  // good URL. Equality short-circuit lives in urlSync; popstate below is
  // guarded by the same check, so writes never loop. Back exits the site.
  $effect(() => {
    if (!hydrated) return;
    const scenario = computed.validation.scenario;
    if (!scenario) return;
    const all = writerArray();
    if (!all) return;
    // Protected import: leave the incoming URL untouched while the on-screen
    // plan is still the untouched one (first genuine edit ends protection).
    // Recomputed fresh at fire time, so protection and Plan B validity are
    // rechecked against the state when the timer actually writes.
    if (safeGuardedQuery(all) === null) return;
    const handle = setTimeout(() => {
      const fresh = writerArray();
      const next = fresh ? safeGuardedQuery(fresh) : null;
      if (next !== null) {
        history.replaceState(null, '', `${window.location.pathname}?${next}${window.location.hash}`);
        lastSeenSearch = window.location.search;
      }
    }, 400);
    return () => clearTimeout(handle);
  });

  const errorText = (code: string, pityThreshold: number = threshold): string => {
    const map: Record<string, string> = {
      'pityDone-invalid': `Enter a whole number below ${pityThreshold}. At ${pityThreshold} the guaranteed copy should already have triggered. Check Summon History.`,
      'bonusProgress-invalid': 'Enter a whole number from 0 to 9.',
      'sq-invalid': 'Enter a whole number of 0 or more.',
      'tickets-invalid': 'Enter a whole number of 0 or more.',
      'paidSq-invalid': 'Paid SQ must be a whole number and no more than your total SQ.',
      'plannedDailyPulls-invalid': 'Enter a whole number of 0 or more.',
      'dailySlotsRemaining-invalid': 'Enter a whole number of 0 or more.',
      'manualPulls-invalid': 'Enter a whole number of 0 or more.',
      'valuePerPull-invalid': 'Enter a percentage between 0 and 100.',
      'currentNP-gt-targetNP': 'Your target must be at least the copies you already own.',
      'extraCopiesBeyondNP5-requires-targetNP5': 'Extra copies past the max level only apply at the top target.',
      'extraCopiesBeyondNP5-invalid': 'Enter a whole number from 0 to 5.',
      'currentNP-invalid': 'Copies owned must be a whole number from 0 to 5.',
      'targetNP-invalid': 'Target must be a whole number from 1 to 5.',
    };
    return map[code] ?? 'Please check this entry.';
  };

  function fieldError(code: string): string | undefined {
    return computed.validation.errors.includes(code) ? errorText(code) : undefined;
  }

  function fieldErrorB(code: string): string | undefined {
    return computedB.validation.errors.includes(code) ? errorText(code, thresholdB) : undefined;
  }

  function adjustPity(delta: number) {
    if (effectivePityMode === 'done') {
      const cur = parseIntStrict(pityDoneStr);
      const base = Number.isFinite(cur) ? cur : 0;
      pityDoneStr = String(Math.min(Math.max(base + delta, 0), threshold - 1));
    } else {
      const cur = parseIntStrict(remainingStr);
      const base = Number.isFinite(cur) ? cur : threshold;
      remainingStr = String(Math.min(Math.max(base + delta, 1), threshold));
    }
  }
  function resetPity() {
    pityDoneStr = '0';
    if (threshold > 0) remainingStr = String(threshold);
  }

  /** Convert the canonical count on mode switch. Never silently reset it. */
  function setPityMode(next: 'done' | 'remaining') {
    if (next === 'remaining') {
      const done = parseIntStrict(pityDoneStr);
      if (Number.isFinite(done) && done >= 0 && done < threshold) remainingStr = String(threshold - done);
    } else {
      const rem = parseIntStrict(remainingStr);
      if (Number.isFinite(rem) && rem >= 1 && rem <= threshold) pityDoneStr = String(threshold - rem);
    }
    pityMode = next;
  }

  function setRegion(next: string) {
    regionId = next;
    guaranteeOverride = null;
    scopeIds.lineup = `${next}-solo-ssr`;
    const done = parseIntStrict(pityDoneStr);
    if (Number.isFinite(done) && done >= 0 && done < threshold) remainingStr = String(threshold - done);
  }
  function setRateMode(next: 'preset' | 'custom') {
    rateMode = next;
    guaranteeOverride = null;
  }
  function setHypothetical(v: boolean) {
    hypothetical = v;
    guaranteeOverride = null;
  }

  function setRegionB(next: string) {
    regionIdB = next;
    guaranteeOverrideB = null;
    bIdentity.scopeIds.lineup = `${next}-solo-ssr`;
    const done = parseIntStrict(pityDoneStrB);
    if (Number.isFinite(done) && done >= 0 && done < thresholdB) remainingStrB = String(thresholdB - done);
  }
  function setRateModeB(next: 'preset' | 'custom') {
    rateModeB = next;
    guaranteeOverrideB = null;
  }
  function setHypotheticalB(v: boolean) {
    hypotheticalB = v;
    guaranteeOverrideB = null;
  }

  function adjustPityB(delta: number) {
    if (effectivePityModeB === 'done') {
      const cur = parseIntStrict(pityDoneStrB);
      const base = Number.isFinite(cur) ? cur : 0;
      pityDoneStrB = String(Math.min(Math.max(base + delta, 0), thresholdB - 1));
    } else {
      const cur = parseIntStrict(remainingStrB);
      const base = Number.isFinite(cur) ? cur : thresholdB;
      remainingStrB = String(Math.min(Math.max(base + delta, 1), thresholdB));
    }
  }
  function resetPityB() {
    pityDoneStrB = '0';
    if (thresholdB > 0) remainingStrB = String(thresholdB);
  }
  /**
   * Start Plan B as a new banner (Phase 3): fresh scope IDs and zeroed
   * counters via the resolver, kind becomes newLineup. This is the only
   * action that locks counters; merely comparing never carries pity.
   */
  function startBAsNewBanner() {
    const snapshot = computedB.validation.scenario;
    if (!snapshot) {
      newBannerNoticeB = 'Fix the Plan B entries above first.';
      return;
    }
    newBannerNoticeB = '';
    const r = resetToNewScope(snapshot, { mintId: () => globalThis.crypto.randomUUID() });
    if (!r.ok) {
      newBannerNoticeB = 'Could not reset the counters. Please try again.';
      return;
    }
    hydrateSecond({ ...r.scenario, kind: 'newLineup' });
    if (carriedTargets.includes('B')) {
      carriedTargets = carriedTargets.filter((t) => t !== 'B');
      importNotices = importNotices.filter((n) => !n.startsWith('Plan B: carried-exception-asserted:'));
      if (carriedTargets.length === 0) {
        importNotices = [];
        importBannerDismissed = true;
      }
    }
  }
  /** Stop comparing. Extra plans beyond the shown two drop with B, disclosed in the UI. */
  function stopCompare() {
    compareMode = false;
    preservedExtras = [];
  }
  function setPityModeB(next: 'done' | 'remaining') {
    if (next === 'remaining') {
      const done = parseIntStrict(pityDoneStrB);
      if (Number.isFinite(done) && done >= 0 && done < thresholdB) remainingStrB = String(thresholdB - done);
    } else {
      const rem = parseIntStrict(remainingStrB);
      if (Number.isFinite(rem) && rem >= 1 && rem <= thresholdB) pityDoneStrB = String(thresholdB - rem);
    }
    pityModeB = next;
  }

  function initBFromA() {
    newBannerNoticeB = '';
    regionIdB = regionId;
    rateModeB = rateMode;
    customRateStrB = customRateStr;
    hypotheticalB = hypothetical;
    guaranteeOverrideB = guaranteeMode;
    currentNPB = currentNP;
    targetNPB = targetNP;
    extraCopiesB = extraCopies;
    pityModeB = pityMode;
    pityDoneStrB = pityDoneStr;
    remainingStrB = remainingStr;
    bonusStrB = bonusStr;
    sqStrB = sqStr;
    ticketsStrB = ticketsStr;
    paidKnownB = paidKnown;
    paidSqStrB = paidSqStr;
    plannedDailyStrB = plannedDailyStr;
    slotsKnownB = slotsKnown;
    dailySlotsStrB = dailySlotsStr;
    budgetModeB = budgetMode;
    manualPullsStrB = manualPullsStr;
    bIdentity = {
      kind: kindState,
      transition: transitionState,
      exceptionId: exceptionIdState,
      guaranteeUsed: guaranteeUsedState,
      label: labelState,
      endsOn: endsOnState,
      scopeIds: { ...scopeIds },
    };
    bInitialized = true;
  }
  function enableCompare() {
    if (!bInitialized) initBFromA();
    compareMode = true;
  }

  function hydrateSecond(s: Scenario) {
    newBannerNoticeB = '';
    regionIdB = s.rulesetId;
    rateModeB = s.rate.source === 'custom' ? 'custom' : 'preset';
    customRateStrB = rateModeB === 'custom' ? String(parseFloat((s.rate.valuePerPull * 100).toPrecision(12))) : '';
    hypotheticalB = s.customGuaranteeOptIn === true;
    guaranteeOverrideB = s.guaranteeMode === 'specific' || s.guaranteeMode === 'none' ? s.guaranteeMode : null;
    currentNPB = s.target.currentNP;
    targetNPB = s.target.targetNP;
    extraCopiesB = s.target.extraCopiesBeyondNP5 ?? 0;
    pityDoneStrB = String(s.counters.pityDone);
    const rs = getRuleset(s.rulesetId);
    const t = rs?.pity.threshold ?? 0;
    remainingStrB = t > 0 ? String(t - s.counters.pityDone) : '';
    bonusStrB = String(s.counters.bonusProgress);
    bIdentity = {
      kind: s.kind,
      transition: s.scope.transition,
      exceptionId: s.scope.continuityExceptionId,
      guaranteeUsed: s.counters.guaranteeUsed,
      label: s.label,
      endsOn: s.endsOn,
      scopeIds: {
        pity: s.scope.pityScopeId,
        bonus: s.scope.bonusScopeId,
        daily: s.scope.dailyScopeId,
        lineup: s.scope.lineupId,
        period: s.scope.displayPeriodId,
      },
    };
    sqStrB = String(s.wallet.sq);
    ticketsStrB = String(s.wallet.tickets);
    paidKnownB = s.wallet.paidSq !== undefined;
    paidSqStrB = s.wallet.paidSq === undefined ? '' : String(s.wallet.paidSq);
    plannedDailyStrB = String(s.wallet.plannedDailyPulls);
    slotsKnownB = s.wallet.dailySlotsRemaining !== undefined;
    dailySlotsStrB = s.wallet.dailySlotsRemaining === undefined ? '' : String(s.wallet.dailySlotsRemaining);
    budgetModeB = s.budget.source;
    if (s.budget.source === 'manualPulls') manualPullsStrB = String(s.budget.manualPulls);
    bInitialized = true;
  }

  function onRateKeydown(e: KeyboardEvent, which: 'A' | 'B' = 'A') {
    const buttons = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('[role="radio"]')];
    const idx = buttons.indexOf(e.target as HTMLButtonElement);
    if (idx < 0) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') nextIdx = (idx + 1) % buttons.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') nextIdx = (idx - 1 + buttons.length) % buttons.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = buttons.length - 1;
    if (nextIdx === null) return;
    e.preventDefault();
    if (which === 'B') setRateModeB(nextIdx === 0 ? 'preset' : 'custom');
    else setRateMode(nextIdx === 0 ? 'preset' : 'custom');
    buttons[nextIdx].focus();
  }

  const tableRows = $derived.by((): Row[] => {
    const r = computed.result;
    if (!r) return [];
    const labels = QUANTILE_LABELS;
    const ticketTotal = parseIntStrict(ticketsStr);
    const walletSqNow = budgetMode === 'wallet' ? parseIntStrict(sqStr) : NaN;
    const shortPart = (sqSpent: number): string | undefined =>
      Number.isFinite(walletSqNow) && sqSpent > walletSqNow
        ? `you have ${fmt(walletSqNow)} SQ, short by ${fmt(sqSpent - walletSqNow)} SQ`
        : undefined;
    const subtextsFor = (b: { ticketsUsed: number; dailyAssumesPaidSq: boolean; sqSpent: number } | null): string | undefined => {
      if (!b) return undefined;
      const parts: string[] = [];
      if (b.ticketsUsed > 0 && Number.isFinite(ticketTotal) && b.ticketsUsed < ticketTotal) {
        parts.push(`uses ${fmt(b.ticketsUsed)} of your ${fmt(ticketTotal)} tickets`);
      }
      if (b.dailyAssumesPaidSq) parts.push('incl. assumed Paid SQ');
      const short = shortPart(b.sqSpent);
      if (short) parts.push(short);
      return parts.length > 0 ? parts.join(' · ') : undefined;
    };
    let rows: Row[] = r.inverseByQuantile.map((item) => {
      const b = item.breakdown;
      return {
        label: labels[item.q] ?? `${item.q * 100}%`,
        pulls: item.pulls === null ? '-' : fmt(item.pulls),
        sq: b === null ? '-' : `${fmt(b.sqSpent)} SQ`,
        subtext: subtextsFor(b),
      };
    });
    // Merge duplicate rows at the guarantee cliff: when a confidence level
    // already needs the guaranteed-copy pull count, one "95% or higher" row
    // (the guaranteed copy) replaces the identical rows below it.
    let mergedGuarantee = false;
    const st0 = r.structural;
    if (st0.certainAt !== null && (st0.guaranteeBasis === 'pity' || st0.guaranteeBasis === 'rate-one')) {
      const dupIdx = r.inverseByQuantile
        .map((item, i) => (item.pulls === st0.certainAt ? i : -1))
        .filter((i) => i >= 0);
      if (dupIdx.length > 0) {
        const first = dupIdx[0];
        const firstItem = r.inverseByQuantile[first];
        const baseLabel = (labels[firstItem.q] ?? `${firstItem.q * 100}%`).replace(/ \(.*\)$/, '');
        const basisWord = st0.guaranteeBasis === 'pity' ? 'the guaranteed copy' : 'every pull works';
        const mergedSub = [subtextsFor(firstItem.breakdown), basisWord].filter(Boolean).join(' · ');
        const merged: Row = {
          label: `${baseLabel} or higher`,
          pulls: fmt(st0.certainAt),
          sq: firstItem.breakdown === null ? '-' : `${fmt(firstItem.breakdown.sqSpent)} SQ`,
          subtext: mergedSub,
          kind: 'guarantee',
        };
        rows = rows.filter((_, i) => !dupIdx.includes(i));
        rows.splice(first, 0, merged);
        mergedGuarantee = true;
      }
    }
    const expDaily = r.expectedBreakdown?.dailyAssumesPaidSq ? ' · incl. assumed Paid SQ' : '';
    const expShort = r.expectedBreakdown ? shortPart(r.expectedBreakdown.sqSpent) : undefined;
    rows.push({
      label: 'Average',
      pulls: r.expectedPulls === null ? '-' : fmt(r.expectedPulls),
      sq: r.expectedBreakdown === null ? '-' : `${fmt(r.expectedBreakdown.sqSpent)} SQ`,
      subtext: `Average over many games. Not a typical banner.${expDaily}${expShort ? ` · ${expShort}` : ''}`,
      kind: 'expected',
    });
    const st = r.structural;
    const gSq = r.guaranteeBreakdown === null ? '-' : `${fmt(r.guaranteeBreakdown.sqSpent)} SQ`;
    const gShort = r.guaranteeBreakdown ? shortPart(r.guaranteeBreakdown.sqSpent) : undefined;
    const gSub =
      [r.guaranteeBreakdown?.dailyAssumesPaidSq ? 'incl. assumed Paid SQ' : null, gShort].filter(Boolean).join(' · ') || undefined;
    if (mergedGuarantee) {
      // merged into the confidence rows above
    } else if (st.certainAt !== null && st.guaranteeBasis === 'pity') {
      rows.push({ label: 'Guaranteed copy', pulls: fmt(st.certainAt), sq: gSq, subtext: gSub, kind: 'guarantee' });
    } else if (st.certainAt !== null && st.guaranteeBasis === 'rate-one') {
      rows.push({ label: 'Sure thing (every pull works)', pulls: fmt(st.certainAt), sq: gSq, subtext: gSub, kind: 'guarantee' });
    } else if (st.firstCopyPityGuaranteedAt !== null) {
      rows.push({
        label: 'First copy guaranteed',
        pulls: fmt(st.firstCopyPityGuaranteedAt),
        sq: gSq,
        subtext: `Later copies: no end guarantee${r.guaranteeBreakdown?.dailyAssumesPaidSq ? ' · may need Paid SQ' : ''}${gShort ? ` · ${gShort}` : ''}`,
        kind: 'guarantee',
      });
    } else {
      rows.push({ label: 'No guaranteed copy here', pulls: '-', sq: '-', kind: 'guarantee' });
    }
    return rows;
  });

  const sqHeader = 'SQ needed';

  const assumptionDisplayLines = $derived(
    computed.result ? assumptionLines(computed.result.assumptionsApplied, ruleset) : [],
  );
  const assumptionDisplayLinesB = $derived(
    compareMode && computedB.result ? assumptionLines(computedB.result.assumptionsApplied, rulesetB) : [],
  );
  const guaranteeHeader = $derived.by(() => {
    const g = compareModel?.guarantee;
    if (!g) return 'Guaranteed copy';
    if (g.labelA === g.labelB) {
      if (g.labelA === 'Already owned') return 'Copies already owned';
      return g.labelA === 'No guaranteed copy here' ? 'Guarantee' : g.labelA;
    }
    return 'Guarantee';
  });
  const bAssumptionsDiffer = $derived(
    compareMode &&
      computedB.result !== null &&
      JSON.stringify(assumptionDisplayLinesB) !== JSON.stringify(assumptionDisplayLines),
  );

  const anyDailyAssumed = $derived.by(() => {
    const r = computed.result;
    if (!r) return false;
    return [
      r.forward,
      r.expectedBreakdown,
      r.guaranteeBreakdown,
      ...r.inverseByQuantile.map((x) => x.breakdown),
    ].some((b) => b?.dailyAssumesPaidSq);
  });
  const anyDailyUsed = $derived.by(() => {
    const r = computed.result;
    if (!r) return false;
    return [
      r.forward,
      r.expectedBreakdown,
      r.guaranteeBreakdown,
      ...r.inverseByQuantile.map((x) => x.breakdown),
    ].some((b) => (b?.dailyPullsUsed ?? 0) > 0);
  });
  const dailyFlagsOf = (r: NonNullable<typeof computed.result> | null) =>
    r === null
      ? { assumed: false, used: false }
      : {
          assumed: [r.forward, r.expectedBreakdown, r.guaranteeBreakdown, ...r.inverseByQuantile.map((x) => x.breakdown)].some(
            (b) => b?.dailyAssumesPaidSq,
          ),
          used: [r.forward, r.expectedBreakdown, r.guaranteeBreakdown, ...r.inverseByQuantile.map((x) => x.breakdown)].some(
            (b) => (b?.dailyPullsUsed ?? 0) > 0,
          ),
        };
  const dailyFlagsB = $derived(dailyFlagsOf(computedB.result));
  const walletSqA = $derived(budgetMode === 'wallet' ? parseIntStrict(sqStr) : NaN);
  const walletSqB = $derived(budgetModeB === 'wallet' ? parseIntStrict(sqStrB) : NaN);
  const shortBy = (sq: number | null, walletSq: number): string | null =>
    sq !== null && Number.isFinite(walletSq) && sq > walletSq ? `short by ${fmt(sq - walletSq)} SQ` : null;

  async function copyText(text: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        return true;
      } catch {
        return false;
      }
    }
  }

  async function copyShareText() {
    const r = computed.result;
    if (!r) return;
    let text = buildShareText(r);
    if (compareMode && compareModel) {
      text += `\n\nComparison (Plan B minus Plan A):\n${compareModel.lines.map((l) => `- ${l}`).join('\n')}`;
      if (compareModel.guarantee.note) text += `\n- ${compareModel.guarantee.note}`;
      const rb = computedB.result;
      if (rb && rb.scenario.rate.source === 'custom') {
        text += `\n\nPlan B: ${customModeWarning(rb.scenario.customGuaranteeOptIn === true)}`;
      }
    }
    if (await copyText(text)) {
      copied = true;
      setTimeout(() => {
        copied = false;
      }, 2000);
    }
  }

  async function copyLink() {
    // Build the copied link straight from the validated on-screen plans, so
    // it is correct even inside the debounce window and copying never
    // rewrites a protected incoming link in the address bar. While Plan B
    // is mid-edit (invalid) there is nothing safe to copy: hold.
    const all = writerArray();
    if (!all) return;
    let linkUrl: string;
    try {
      // Protected import untouched so far: copy the incoming URL verbatim,
      // never a rebuilt (possibly truncated/shifted) encoding of it.
      linkUrl =
        protectedQuery !== null && safeGuardedQuery(all) === null
          ? window.location.href
          : urlWithScenarios(window.location.href, all);
    } catch {
      return;
    }
    if (await copyText(linkUrl)) {
      linkCopied = true;
      setTimeout(() => {
        linkCopied = false;
      }, 2000);
    }
  }

  function hydrate(s: Scenario) {
    regionId = s.rulesetId;
    rateMode = s.rate.source === 'custom' ? 'custom' : 'preset';
    if (rateMode === 'custom') customRateStr = String(parseFloat((s.rate.valuePerPull * 100).toPrecision(12)));
    hypothetical = s.customGuaranteeOptIn === true;
    // Preserve an imported guaranteeMode that UI derivation would otherwise flip
    // (e.g. preset + none from a shared link) until the user edits rate controls.
    guaranteeOverride = s.guaranteeMode === 'specific' || s.guaranteeMode === 'none' ? s.guaranteeMode : null;
    kindState = s.kind;
    transitionState = s.scope.transition;
    exceptionIdState = s.scope.continuityExceptionId;
    guaranteeUsedState = s.counters.guaranteeUsed;
    labelState = s.label;
    endsOnState = s.endsOn;
    currentNP = s.target.currentNP;
    targetNP = s.target.targetNP;
    extraCopies = s.target.extraCopiesBeyondNP5 ?? 0;
    pityDoneStr = String(s.counters.pityDone);
    const rs = getRuleset(s.rulesetId);
    const t = rs?.pity.threshold ?? 0;
    remainingStr = t > 0 ? String(t - s.counters.pityDone) : '';
    bonusStr = String(s.counters.bonusProgress);
    scopeIds = {
      pity: s.scope.pityScopeId,
      bonus: s.scope.bonusScopeId,
      daily: s.scope.dailyScopeId,
      lineup: s.scope.lineupId,
      period: s.scope.displayPeriodId,
    };
    sqStr = String(s.wallet.sq);
    ticketsStr = String(s.wallet.tickets);
    paidKnown = s.wallet.paidSq !== undefined;
    paidSqStr = s.wallet.paidSq === undefined ? '' : String(s.wallet.paidSq);
    plannedDailyStr = String(s.wallet.plannedDailyPulls);
    slotsKnown = s.wallet.dailySlotsRemaining !== undefined;
    dailySlotsStr = s.wallet.dailySlotsRemaining === undefined ? '' : String(s.wallet.dailySlotsRemaining);
    budgetMode = s.budget.source;
    if (s.budget.source === 'manualPulls') manualPullsStr = String(s.budget.manualPulls);
  }

  /** Protect the current URL from write-back while the plan is untouched. */
  function protectUrlWithCurrentPlan() {
    protectedQuery = window.location.search;
    const list = writerArray();
    protectedEncoding = list ? encodeScenarios(list) : null;
  }

  function hydrateFromLocation(): boolean {
    lastSeenSearch = window.location.search;
    if (window.location.search.length === 0) {
      importedFromLink = false;
      carriedTargets = [];
      compareMode = false;
      bInitialized = false;
      importNotices = [];
      importBannerDismissed = true;
      preservedExtras = [];
      protectedQuery = null;
      protectedEncoding = null;
      if (threshold > 0 && remainingStr === '') remainingStr = String(threshold);
      return true;
    }
    const { scenarios, notices } = decodeScenarios(window.location.search);
    importNotices = [...notices];
    importBannerDismissed = false;
    importedFromLink = true; // any non-empty query counts as an opened link (incl. n=0)
    newBannerNoticeB = '';
    // NOTE: carriedTargets/preservedExtras are deliberately NOT cleared here.
    // Failure returns below keep the whole previous working set (plans,
    // extras, carried targets, snapshot) on screen; the success path
    // reassigns both. Clearing early would strip disclosures from a kept
    // Plan B and silently drop its extras on the next write.
    if (scenarios.length === 0) {
      // Unhydratable link (unknown version/count): show the notices, keep the
      // incoming URL untouched until the user makes a first genuine edit.
      protectUrlWithCurrentPlan();
      if (threshold > 0 && remainingStr === '') remainingStr = String(threshold);
      return false;
    }
    // Read-import: scenarios[0] drives the screen. A first scenario that
    // fails validation is reported, never silently skipped for a later one.
    const raw = scenarios[0];
    const rid = (raw as { rulesetId?: string })?.rulesetId;
    const rs = rid ? getRuleset(rid) : undefined;
    if (!rs) {
      importNotices.push('This link uses an unknown server/ruleset.');
      protectUrlWithCurrentPlan();
      if (threshold > 0 && remainingStr === '') remainingStr = String(threshold);
      return false;
    }
    const v = validateScenario(raw, rs);
    if (!(v.ok && v.scenario)) {
      importNotices.push(...v.errors.map((c) => errorText(c, rs.pity.threshold ?? threshold)));
      protectUrlWithCurrentPlan();
      if (threshold > 0 && remainingStr === '') remainingStr = String(threshold);
      return false;
    }
    hydrate(v.scenario);
    const aCarried = v.scenario.scope.transition === 'carried-exception';
    importNotices.push(...v.notices);
    // Plan B promotion (Phase 3): a valid second scenario becomes editable
    // Plan B as validated (accrued counters kept); anything beyond it stays
    // preserved in the link. Indices are disjoint: shown plans first, then
    // preserved extras, so write-back never truncates or shifts a link.
    let secondValid: Scenario | null = null;
    const validatedRest: Scenario[] = [];
    let extrasFailed = false;
    let droppedExtras = false;
    const restRaws = scenarios.slice(1);
    for (let idx = 0; idx < restRaws.length; idx++) {
      const rawX = restRaws[idx];
      const xId = (rawX as { rulesetId?: string })?.rulesetId;
      const xrs = xId ? getRuleset(xId) : undefined;
      const xv = xrs ? validateScenario(rawX, xrs) : null;
      if (xv?.ok && xv.scenario) {
        if (idx === 0) {
          secondValid = xv.scenario;
          importNotices.push(...xv.notices.map((n) => `Plan B: ${n}`));
        } else if (secondValid) {
          validatedRest.push(xv.scenario);
          for (const n of xv.notices) {
            const plain = noticeText(n);
            if (plain !== n) importNotices.push(`Extra plan: ${plain}`);
          }
        } else {
          // No valid second plan: a later plan cannot be preserved at its
          // index (admitting it would shift it into the Plan B slot on the
          // next write). It is dropped on first write, disclosed below.
          droppedExtras = true;
        }
      } else {
        extrasFailed = true;
        if (idx === 0 && xv) importNotices.push(...xv.notices.map((n) => `Plan B: ${n}`));
      }
    }
    preservedExtras = secondValid ? validatedRest : [];
    if (secondValid) {
      hydrateSecond(secondValid);
      compareMode = true;
      carriedTargets = [
        ...(aCarried ? (['A'] as const) : []),
        ...(secondValid.scope.transition === 'carried-exception' ? (['B'] as const) : []),
      ];
    } else {
      compareMode = false;
      bInitialized = false;
      carriedTargets = aCarried ? ['A'] : [];
    }
    if (restRaws.length > 1 && secondValid) {
      importNotices.push('This link has more than two plans. Only the first two are shown; the rest stay in the link.');
    }
    if (droppedExtras) {
      importNotices.push('This link has extra plans that cannot be shown here. They will be removed when you edit.');
    }
    if (extrasFailed || droppedExtras) {
      if (extrasFailed) importNotices.push('This link has extra plans this version cannot show yet.');
      protectedQuery = window.location.search;
      protectedEncoding = encodeScenarios([v.scenario, ...(secondValid ? [secondValid] : []), ...preservedExtras]);
    } else {
      protectedQuery = null;
      protectedEncoding = null;
    }
    if (threshold > 0 && remainingStr === '') remainingStr = String(threshold);
    return true;
  }

  onMount(() => {
    document.querySelector('[data-shell-skeleton]')?.remove();
    hydrateFromLocation();
    hydrated = true;
    // Guarded popstate: ignore navigations that already match the on-screen
    // plan (our own replaceState writes never fire popstate, and equivalent
    // spellings compare equal), otherwise re-read the plan from the URL.
    const onPopstate = () => {
      // Same-document traversals (anchors) keep the search we last saw or
      // wrote; ignore those so typing and focus are never clobbered.
      if (queriesEqual(window.location.search, lastSeenSearch)) return;
      const list = writerArray();
      if (list && safeGuardedQuery(list) === null) return;
      hydrateFromLocation();
    };
    window.addEventListener('popstate', onPopstate);
    return () => window.removeEventListener('popstate', onPopstate);
  });

  function applyBadgeReset() {
    const target = carriedTargets[0];
    if (!target) return;
    const finish = () => {
      carriedTargets = carriedTargets.filter((t) => t !== target);
      // Prune only the resolved plan's carried notice; other notices stay.
      importNotices = importNotices.filter((n) =>
        target === 'A' ? !n.startsWith('carried-exception-asserted:') : !n.startsWith('Plan B: carried-exception-asserted:'),
      );
      if (carriedTargets.length === 0) {
        importNotices = [];
        importBannerDismissed = true;
      }
    };
    if (target === 'B') {
      const currentB = computedB.validation.scenario;
      if (!currentB) {
        importNotices = [
          ...importNotices,
          compareMode
            ? 'Fix the Plan B entries first, then reset.'
            : 'Turn on Two plans and fix the Plan B entries, then reset.',
        ];
        importBannerDismissed = false;
        return;
      }
      const rb = resetToNewScope(currentB, { mintId: () => globalThis.crypto.randomUUID() });
      if (!rb.ok) {
        importNotices = [...importNotices, 'Could not reset the counters. Please try again.'];
        return;
      }
      hydrateSecond(rb.scenario);
      finish();
      return;
    }
    const current = computed.validation.scenario;
    if (!current) {
      importNotices = [...importNotices, 'Fix the entries first, then reset.'];
      importBannerDismissed = false;
      return;
    }
    const r = resetToNewScope(current, { mintId: () => globalThis.crypto.randomUUID() });
    if (!r.ok) {
      importNotices = [...importNotices, 'Could not reset the counters. Please try again.'];
      return;
    }
    hydrate(r.scenario);
    guaranteeOverride = r.scenario.guaranteeMode === 'specific' || r.scenario.guaranteeMode === 'none' ? r.scenario.guaranteeMode : null;
    finish();
  }

  /** Banner [Start fresh]: back to the plain defaults. */
  function resetToDefaults() {
    const t = getRuleset(NA_ID)?.pity.threshold ?? 0;
    regionId = NA_ID;
    rateMode = 'preset';
    customRateStr = '';
    hypothetical = false;
    currentNP = 0;
    targetNP = 1;
    extraCopies = 0;
    pityMode = 'done';
    pityDoneStr = '0';
    remainingStr = t > 0 ? String(t) : '';
    bonusStr = '0';
    sqStr = '300';
    ticketsStr = '0';
    paidKnown = false;
    paidSqStr = '';
    plannedDailyStr = '0';
    slotsKnown = false;
    dailySlotsStr = '';
    budgetMode = 'wallet';
    manualPullsStr = '100';
    scopeIds = { pity: 'pity-scope-main', bonus: 'bonus-scope-main', daily: 'daily-scope-main', lineup: 'na-2026-07-04-solo-ssr', period: 'current' };
    kindState = 'currentLineup';
    transitionState = 'fresh';
    exceptionIdState = undefined;
    guaranteeUsedState = false;
    labelState = undefined;
    endsOnState = undefined;
    guaranteeOverride = null;
    importNotices = [];
    importBannerDismissed = true;
    importedFromLink = false;
    newBannerNoticeB = '';
    carriedTargets = [];
    compareMode = false;
    bInitialized = false;
    preservedExtras = [];
    protectedQuery = null;
    protectedEncoding = null;
    history.replaceState(null, '', `${window.location.pathname}${window.location.hash}`);
    lastSeenSearch = window.location.search;
  }
</script>

<div class="calculator" style="min-height: var(--scaffold-height)">
  <div aria-live="polite" class="visually-hidden">{liveText}</div>

  <section aria-label="Headline">
    {#if computed.result}
      <HeadlineStrip text={stripText} />
      <p class="wallet-readout tnum">{readoutText}</p>
    {/if}
    {#if compareMode && computedB.result}
      <HeadlineStrip text={`Plan B: ${stripTextB}`} />
      <p class="wallet-readout tnum">Plan B: {readoutTextB}</p>
    {:else if compareMode && computedB.resultError}
      <p class="field-error">Plan B: {computedB.resultError}</p>
    {/if}
    {#if computed.result && anyDailyAssumed}
      <p class="field-hint">{compareMode ? 'Plan A: ' : ''}Daily pulls below include an assumed amount of Paid SQ. Enter your Paid SQ split to be sure.</p>
    {:else if computed.result && anyDailyUsed}
      <p class="field-hint">{compareMode ? 'Plan A: ' : ''}Daily pulls below use your entered Paid SQ.</p>
    {/if}
    {#if compareMode && dailyFlagsB.assumed}
      <p class="field-hint">Plan B: Daily pulls below include an assumed amount of Paid SQ. Enter your Paid SQ split to be sure.</p>
    {:else if compareMode && dailyFlagsB.used}
      <p class="field-hint">Plan B: Daily pulls below use your entered Paid SQ.</p>
    {/if}
    {#if !computed.result && !computedB.result}
      {#if computed.resultError}
        <p class="field-error">{computed.resultError}</p>
      {:else}
        <HeadlineStrip text="Fill in the boxes to see your odds." />
      {/if}
    {:else if !computed.result && computed.resultError}
      <p class="field-error">{computed.resultError}</p>
    {/if}
  </section>

  {#if !importBannerDismissed && (importNotices.length > 0 || importedFromLink)}
    <!-- carriedTargets is set only by a successful carried import -->
    <div class="import-banner" role="status">
      <p><strong>You opened a shared plan.</strong></p>
      {#each [...new Set(importNotices.filter((n) => !n.includes('carried-exception-asserted:')).map(noticeText))] as line (line)}
        <p>{line}</p>
      {/each}
      {#if importedFromLink && importNotices.length === 0}
        <p>These settings came from the link.</p>
      {/if}
      {#if carriedTargets.length > 0}
        <p>
          Plan {carriedTargets[0]}: This link claims counts carried over from an earlier banner. We cannot check it from the link.
          The counts are used as entered.
        </p>
        <div class="chip-row">
          <button type="button" class="chip-btn" onclick={() => (importBannerDismissed = true)}>Keep as claimed</button>
          <button type="button" class="chip-btn" onclick={applyBadgeReset}>Reset Plan {carriedTargets[0]} counts to zero</button>
          <button type="button" class="chip-btn" onclick={resetToDefaults}>Reset to defaults</button>
        </div>
      {:else}
        <div class="chip-row">
          <button type="button" class="chip-btn" onclick={() => (importBannerDismissed = true)}>Use these settings</button>
          <button type="button" class="chip-btn" onclick={resetToDefaults}>Reset to defaults</button>
        </div>
      {/if}
    </div>
  {/if}

  <div class="panels">
    <div class="panel-wide">
      <Panel title="Your plan">
        <div class="compare-toggle-row">
          <SegmentedControl
            label="Plans to compare"
            id="compare-plans"
            options={[{ value: 'one', label: 'One plan' }, { value: 'two', label: 'Two plans' }]}
            value={compareMode ? 'two' : 'one'}
            onChange={(v) => (v === 'two' ? enableCompare() : stopCompare())}
          />
          {#if compareMode}
            <p class="field-hint">Plans are alternatives: spend here or there, not both.</p>
          {/if}
          {#if compareMode && preservedExtras.length > 0}
            <p class="field-hint">Stopping the comparison also removes the extra plans in this link.</p>
          {/if}
          {#if !compareMode && preservedExtras.length > 0}
            <p class="field-hint">This link has extra plans beyond the two shown. They stay in the link.</p>
          {/if}
        </div>
        <div class="input-sections">
          <section class="input-section" aria-labelledby="input-server-title">
            <h3 class="section-title" id="input-server-title">Server and chance</h3>
      <SegmentedControl
        label="Server"
        id="server"
        options={[{ value: NA_ID, label: 'North America' }, { value: JP_ID, label: 'Japan' }]}
        value={regionId}
        onChange={setRegion}
      />
      <div class="radio-cards" role="radiogroup" tabindex={-1} aria-label="Rate" onkeydown={onRateKeydown}>
        <RadioCard
          selected={rateMode === 'preset'}
          tabIndex={rateMode === 'preset' ? 0 : -1}
          title="Featured Servant, only one on the banner"
          description={`${ruleset.rates.soloSSR * 100}% = about 1 in ${Math.round(1 / ruleset.rates.soloSSR)} pulls`}
          onSelect={() => setRateMode('preset')}
        />
        <RadioCard
          selected={rateMode === 'custom'}
          tabIndex={rateMode === 'custom' ? 0 : -1}
          title="My own chance"
          description="Copy the chance from Summon Details"
          onSelect={() => setRateMode('custom')}
        />
      </div>
      {#if rateMode === 'custom'}
        <Field label="Your chance" id="custom-rate" error={fieldError('valuePerPull-invalid')}>
          <div class="input-suffix">
            <input
              id="custom-rate"
              type="text"
              inputmode="decimal"
              bind:value={customRateStr}
              placeholder={String(ruleset.rates.soloSSR * 100)}
              aria-describedby={descFor('custom-rate', Number.isFinite(customPct) && customPct >= 0, !!fieldError('valuePerPull-invalid'))}
              aria-invalid={!!fieldError('valuePerPull-invalid')}
            />
            <span class="suffix" aria-hidden="true">%</span>
          </div>
        </Field>
        {#if Number.isFinite(customPct) && customPct > 0}
          <p class="field-hint tnum" id="custom-rate-hint">{customPct}% = 1 in ~{Math.round(100 / customPct)} pulls</p>
        {:else if customPct === 0}
          <p class="field-hint" id="custom-rate-hint">0% = never hits</p>
        {/if}
        {#if Number.isFinite(customPct) && customPct > 1}
          <p class="field-hint">
            Over 1% is unusual. Probably a decimal slip.
            <button type="button" class="chip-btn" onclick={() => (customRateStr = String(customPct / 10))}>Use {customPct / 10}%</button>
            <button type="button" class="chip-btn" onclick={() => (customRateStr = String(customPct / 100))}>Use {customPct / 100}%</button>
          </p>
        {/if}
        <label class="checkbox-row">
          <input type="checkbox" checked={hypothetical} onchange={(e) => setHypothetical(e.currentTarget.checked)} />
          Pretend there is a guaranteed copy (may not match any real banner)
        </label>
        <p class="field-hint">No guaranteed copy is counted for custom chances, unless you tick the box above.</p>
      {/if}
          </section>
          <section class="input-section" aria-labelledby="input-copies-title">
            <h3 class="section-title" id="input-copies-title">Copies</h3>
      <Stepper label="Copies you own now" id="copies-owned" value={currentNP} min={0} max={5} onChange={(n) => (currentNP = n)} />
      <Stepper label="Copies you want" id="target-copies" value={targetNP} min={1} max={5} onChange={(n) => (targetNP = n)} />
      {#if targetNP === 5}
        <Stepper label="Extra copies past the max" id="extra-copies" value={extraCopies} min={0} max={5} onChange={(n) => (extraCopies = n)} />
        <p class="field-hint">Past the max level, extra copies are just duplicates.</p>
      {/if}
      {#if fieldError('currentNP-gt-targetNP')}
        <p class="field-error">{fieldError('currentNP-gt-targetNP')}</p>
      {/if}
      {#if fieldError('extraCopiesBeyondNP5-requires-targetNP5')}
        <p class="field-error">{fieldError('extraCopiesBeyondNP5-requires-targetNP5')}</p>
      {/if}
          </section>
          <section class="input-section" aria-labelledby="input-pity-title">
            <h3 class="section-title" id="input-pity-title">Pulls toward the guaranteed copy</h3>
      {#if pityApplicable}
        <SegmentedControl
          label="Count pulls as"
          id="pity-entry"
          options={[{ value: 'done', label: 'Pulls done' }, { value: 'remaining', label: 'Pulls still needed' }]}
          value={effectivePityMode}
          onChange={(v) => setPityMode(v as 'done' | 'remaining')}
        />
      {/if}
      <fieldset class="fieldset" disabled={!pityApplicable} style="padding-bottom:0">
        {#if effectivePityMode === 'done'}
          <Field
            label="Pulls you already did"
            id="pity-done"
            help="Since the featured Servant last appeared. Other servants do not reset it. A rotating lineup resets it when the lineup changes. Check Summon History on the banner screen."
            hint={pityApplicable ? undefined : 'Not used here.'}
            error={fieldError('pityDone-invalid')}
          >
            <input id="pity-done" type="text" inputmode="numeric" bind:value={pityDoneStr} disabled={!pityApplicable} aria-describedby={descFor('pity-done', !pityApplicable, !!fieldError('pityDone-invalid'))} aria-invalid={!!fieldError('pityDone-invalid')} />
          </Field>
        {:else}
          <Field
            label="Pulls still needed"
            id="pity-remaining"
            hint="We turn this into pulls done for you."
            error={fieldError('pityDone-invalid')}
          >
            <input id="pity-remaining" type="text" inputmode="numeric" bind:value={remainingStr} aria-describedby={descFor('pity-remaining', true, !!fieldError('pityDone-invalid'))} aria-invalid={!!fieldError('pityDone-invalid')} />
          </Field>
        {/if}
        {#if pityApplicable && canonicalDoneDisplay !== null}
          <p class="field-hint tnum">{fmt(canonicalDoneDisplay)} done → {fmt(threshold - canonicalDoneDisplay)} to go.</p>
        {/if}
        <div class="chip-row" aria-label="Pity quick adjustments">
          <button type="button" class="chip-btn" disabled={!pityApplicable} aria-label="10 fewer pulls done" onclick={() => adjustPity(-10)}>−10</button>
          <button type="button" class="chip-btn" disabled={!pityApplicable} aria-label="1 fewer pull done" onclick={() => adjustPity(-1)}>−1</button>
          <button type="button" class="chip-btn" disabled={!pityApplicable} aria-label="1 more pull done" onclick={() => adjustPity(1)}>+1</button>
          <button type="button" class="chip-btn" disabled={!pityApplicable} aria-label="10 more pulls done" onclick={() => adjustPity(10)}>+10</button>
        </div>
        <div class="chip-row">
          <button type="button" class="chip-btn" disabled={!pityApplicable} onclick={resetPity}>Reset pulls done to 0</button>
        </div>
      </fieldset>
      <p class="field-hint">Reset only changes this count. Update copies owned when you pull the featured Servant.</p>
      <Field label="Free pull progress" id="bonus-progress" help="Every 10 pulls earns 1 free pull." error={fieldError('bonusProgress-invalid')}>
        <input id="bonus-progress" type="text" inputmode="numeric" bind:value={bonusStr} aria-describedby={descFor('bonus-progress', false, !!fieldError('bonusProgress-invalid'))} aria-invalid={!!fieldError('bonusProgress-invalid')} />
      </Field>
          </section>
          <section class="input-section" aria-labelledby="input-resources-title">
            <h3 class="section-title" id="input-resources-title">What you have</h3>
      <SegmentedControl
        label="Count from"
        id="counting-from"
        options={[{ value: 'wallet', label: 'What I have' }, { value: 'manualPulls', label: 'I type a number' }]}
        value={budgetMode}
        onChange={(v) => (budgetMode = v as 'wallet' | 'manualPulls')}
      />
      <fieldset class="fieldset" disabled={budgetMode !== 'wallet'}>
        <div class="wallet-grid">
          <Field label="Saint Quartz you have" id="sq" error={fieldError('sq-invalid')}>
            <input id="sq" type="text" inputmode="numeric" bind:value={sqStr} aria-describedby={descFor('sq', false, !!fieldError('sq-invalid'))} aria-invalid={!!fieldError('sq-invalid')} />
          </Field>
          <Field label="Tickets you have" id="tickets" error={fieldError('tickets-invalid')}>
            <input id="tickets" type="text" inputmode="numeric" bind:value={ticketsStr} aria-describedby={descFor('tickets', false, !!fieldError('tickets-invalid'))} aria-invalid={!!fieldError('tickets-invalid')} />
          </Field>
        </div>
        <label class="checkbox-row">
          <input type="checkbox" bind:checked={paidKnown} />
          I know how many paid stones I have
        </label>
        <Field label="Paid stones" id="paid-sq" help="Paid SQ is SQ you bought. Daily cheap pulls need Paid SQ." error={paidKnown ? fieldError('paidSq-invalid') : undefined}>
          <input id="paid-sq" type="text" inputmode="numeric" bind:value={paidSqStr} disabled={!paidKnown} aria-describedby={descFor('paid-sq', false, paidKnown && !!fieldError('paidSq-invalid'))} aria-invalid={paidKnown && !!fieldError('paidSq-invalid')} />
        </Field>
        <Field
          label="Daily cheap pulls still to use"
          id="planned-daily"
          help="Count each daily chance you have not used yet. A used pull is already in your pull count and its Paid SQ is spent. Usually one chance a day. On a JP lineup-change day there can be two: after midnight and at 4:00 a.m."
          error={fieldError('plannedDailyPulls-invalid')}
        >
          <input id="planned-daily" type="text" inputmode="numeric" bind:value={plannedDailyStr} aria-describedby={descFor('planned-daily', false, !!fieldError('plannedDailyPulls-invalid'))} aria-invalid={!!fieldError('plannedDailyPulls-invalid')} />
        </Field>
        <label class="checkbox-row">
          <input type="checkbox" bind:checked={slotsKnown} />
          Only count daily pulls for some days
        </label>
        <Field
          label="Days of daily pulls left"
          id="daily-slots"
          error={slotsKnown ? fieldError('dailySlotsRemaining-invalid') : undefined}
        >
          <input id="daily-slots" type="text" inputmode="numeric" bind:value={dailySlotsStr} disabled={!slotsKnown} aria-describedby={descFor('daily-slots', false, slotsKnown && !!fieldError('dailySlotsRemaining-invalid'))} aria-invalid={slotsKnown && !!fieldError('dailySlotsRemaining-invalid')} />
        </Field>
      </fieldset>
      {#if budgetMode === 'manualPulls'}
        <Field label="Pulls you can spend" id="manual-pulls" error={fieldError('manualPulls-invalid')}>
          <input id="manual-pulls" type="text" inputmode="numeric" bind:value={manualPullsStr} aria-describedby={descFor('manual-pulls', false, !!fieldError('manualPulls-invalid'))} aria-invalid={!!fieldError('manualPulls-invalid')} />
        </Field>
      {/if}
          </section>
          {#if compareMode}
          <section class="input-section input-section-wide" aria-labelledby="input-planb-title">
            <h3 class="section-title" id="input-planb-title">Plan B</h3>
            <p class="field-hint">Plan B starts as a copy of Plan A. Change only the boxes you want to compare.</p>
            {#if bNotReady}
              <p class="field-hint">Plan B is not ready yet. Fix the entries above.</p>
            {:else if bDiffLines.length > 0}
              <div class="diff-row">
                {#each bDiffLines as line (line)}<span class="badge diff-chip">{line}</span>{/each}
              </div>
            {:else if computed.validation.scenario && computedB.validation.scenario}
              <p class="field-hint">Plan B is the same as Plan A so far.</p>
            {/if}
            <div class="b-fields">
              <SegmentedControl
                label="Server"
                labelPrefix="Plan B: "
                id="server-b"
                options={[{ value: NA_ID, label: 'North America' }, { value: JP_ID, label: 'Japan' }]}
                value={regionIdB}
                onChange={setRegionB}
              />
              <div class="radio-cards" role="radiogroup" tabindex={-1} aria-label="Rate Plan B" onkeydown={(e) => onRateKeydown(e, 'B')}>
                <RadioCard
                  selected={rateModeB === 'preset'}
                  tabIndex={rateModeB === 'preset' ? 0 : -1}
                  ariaLabel={`Plan B: Featured Servant, only one on the banner. ${rulesetB.rates.soloSSR * 100}% = about 1 in ${Math.round(1 / rulesetB.rates.soloSSR)} pulls`}
                  title="Featured Servant, only one on the banner"
                  description={`${rulesetB.rates.soloSSR * 100}% = about 1 in ${Math.round(1 / rulesetB.rates.soloSSR)} pulls`}
                  onSelect={() => setRateModeB('preset')}
                />
                <RadioCard
                  selected={rateModeB === 'custom'}
                  tabIndex={rateModeB === 'custom' ? 0 : -1}
                  ariaLabel="Plan B: My own chance. Copy the chance from Summon Details"
                  title="My own chance"
                  description="Copy the chance from Summon Details"
                  onSelect={() => setRateModeB('custom')}
                />
              </div>
              {#if rateModeB === 'custom'}
                <Field label="Your chance" labelPrefix="Plan B: " id="custom-rate-b" error={fieldErrorB('valuePerPull-invalid')}>
                  <div class="input-suffix">
                    <input
                      id="custom-rate-b"
                      type="text"
                      inputmode="decimal"
                      bind:value={customRateStrB}
                      placeholder={String(rulesetB.rates.soloSSR * 100)}
                      aria-describedby={descFor('custom-rate-b', Number.isFinite(customPctB) && customPctB >= 0, !!fieldErrorB('valuePerPull-invalid'))}
                      aria-invalid={!!fieldErrorB('valuePerPull-invalid')}
                    />
                    <span class="suffix" aria-hidden="true">%</span>
                  </div>
                </Field>
                {#if Number.isFinite(customPctB) && customPctB > 0}
                  <p class="field-hint tnum" id="custom-rate-b-hint">{customPctB}% = 1 in ~{Math.round(100 / customPctB)} pulls</p>
                {:else if customPctB === 0}
                  <p class="field-hint" id="custom-rate-b-hint">0% = never hits</p>
                {/if}
                {#if Number.isFinite(customPctB) && customPctB > 1}
                  <p class="field-hint">
                    Over 1% is unusual. Probably a decimal slip.
                    <button type="button" class="chip-btn" onclick={() => (customRateStrB = String(customPctB / 10))}>Use {customPctB / 10}%</button>
                    <button type="button" class="chip-btn" onclick={() => (customRateStrB = String(customPctB / 100))}>Use {customPctB / 100}%</button>
                  </p>
                {/if}
                <label class="checkbox-row">
                  <input type="checkbox" checked={hypotheticalB} onchange={(e) => setHypotheticalB(e.currentTarget.checked)} />
                  <span><span class="visually-hidden">Plan B: </span>Pretend there is a guaranteed copy (may not match any real banner)</span>
                </label>
                <p class="field-hint">No guaranteed copy is counted for custom chances, unless you tick the box above.</p>
              {/if}
              <Stepper label="Copies you own now" labelPrefix="Plan B: " id="copies-owned-b" value={currentNPB} min={0} max={5} onChange={(n) => (currentNPB = n)} />
              <Stepper label="Copies you want" labelPrefix="Plan B: " id="target-copies-b" value={targetNPB} min={1} max={5} onChange={(n) => (targetNPB = n)} />
              {#if targetNPB === 5}
                <Stepper label="Extra copies past the max" labelPrefix="Plan B: " id="extra-copies-b" value={extraCopiesB} min={0} max={5} onChange={(n) => (extraCopiesB = n)} />
                <p class="field-hint">Past the max level, extra copies are just duplicates.</p>
              {/if}
              {#if fieldErrorB('currentNP-gt-targetNP')}
                <p class="field-error">{fieldErrorB('currentNP-gt-targetNP')}</p>
              {/if}
              {#if fieldErrorB('extraCopiesBeyondNP5-requires-targetNP5')}
                <p class="field-error">{fieldErrorB('extraCopiesBeyondNP5-requires-targetNP5')}</p>
              {/if}
              {#if pityApplicableB}
                <SegmentedControl
                  label="Count pulls as"
                  labelPrefix="Plan B: "
                  id="pity-entry-b"
                  options={[{ value: 'done', label: 'Pulls done' }, { value: 'remaining', label: 'Pulls still needed' }]}
                  value={effectivePityModeB}
                  onChange={(v) => setPityModeB(v as 'done' | 'remaining')}
                />
              {/if}
              <fieldset class="fieldset" disabled={!pityApplicableB} style="padding-bottom:0">
                {#if effectivePityModeB === 'done'}
                  <Field
                    label="Pulls you already did"
                    labelPrefix="Plan B: "
                    id="pity-done-b"
                    help="Since the featured Servant last appeared. Other servants do not reset it. A rotating lineup resets it when the lineup changes. Check Summon History on the banner screen."
                    helpAriaLabel="Help for Plan B pulls you already did"
                    hint={pityApplicableB ? undefined : 'Not used here.'}
                    error={fieldErrorB('pityDone-invalid')}
                  >
                    <input id="pity-done-b" type="text" inputmode="numeric" bind:value={pityDoneStrB} disabled={!pityApplicableB} aria-describedby={descFor('pity-done-b', !pityApplicableB, !!fieldErrorB('pityDone-invalid'))} aria-invalid={!!fieldErrorB('pityDone-invalid')} />
                  </Field>
                {:else}
                  <Field
                    label="Pulls still needed"
                    labelPrefix="Plan B: "
                    id="pity-remaining-b"
                    hint="We turn this into pulls done for you."
                    error={fieldErrorB('pityDone-invalid')}
                  >
                    <input id="pity-remaining-b" type="text" inputmode="numeric" bind:value={remainingStrB} aria-describedby={descFor('pity-remaining-b', true, !!fieldErrorB('pityDone-invalid'))} aria-invalid={!!fieldErrorB('pityDone-invalid')} />
                  </Field>
                {/if}
                {#if pityApplicableB && canonicalDoneDisplayB !== null}
                  <p class="field-hint tnum">{fmt(canonicalDoneDisplayB)} done → {fmt(thresholdB - canonicalDoneDisplayB)} to go.</p>
                {/if}
                <div class="chip-row" aria-label="Plan B pity quick adjustments">
                  <button type="button" class="chip-btn" disabled={!pityApplicableB} aria-label="Plan B: 10 fewer pulls done" onclick={() => adjustPityB(-10)}>−10</button>
                  <button type="button" class="chip-btn" disabled={!pityApplicableB} aria-label="Plan B: 1 fewer pull done" onclick={() => adjustPityB(-1)}>−1</button>
                  <button type="button" class="chip-btn" disabled={!pityApplicableB} aria-label="Plan B: 1 more pull done" onclick={() => adjustPityB(1)}>+1</button>
                  <button type="button" class="chip-btn" disabled={!pityApplicableB} aria-label="Plan B: 10 more pulls done" onclick={() => adjustPityB(10)}>+10</button>
                </div>
                <div class="chip-row">
                  <button type="button" class="chip-btn" disabled={!pityApplicableB} aria-label="Plan B: Reset pulls done to 0" onclick={resetPityB}>Reset pulls done to 0</button>
                </div>
              </fieldset>
              <div class="chip-row">
                <button type="button" class="chip-btn" onclick={startBAsNewBanner}>Start counts at zero (new banner)</button>
              </div>
              {#if newBannerNoticeB}
                <p class="field-hint">{newBannerNoticeB}</p>
              {/if}
              <Field label="Free pull progress" labelPrefix="Plan B: " id="bonus-progress-b" help="Every 10 pulls earns 1 free pull." helpAriaLabel="Help for Plan B free pull progress" error={fieldErrorB('bonusProgress-invalid')}>
                <input id="bonus-progress-b" type="text" inputmode="numeric" bind:value={bonusStrB} aria-describedby={descFor('bonus-progress-b', false, !!fieldErrorB('bonusProgress-invalid'))} aria-invalid={!!fieldErrorB('bonusProgress-invalid')} />
              </Field>
              <SegmentedControl
                label="Count from"
                labelPrefix="Plan B: "
                id="counting-from-b"
                options={[{ value: 'wallet', label: 'What I have' }, { value: 'manualPulls', label: 'I type a number' }]}
                value={budgetModeB}
                onChange={(v) => (budgetModeB = v as 'wallet' | 'manualPulls')}
              />
              <fieldset class="fieldset" disabled={budgetModeB !== 'wallet'}>
                <div class="wallet-grid">
                  <Field label="Saint Quartz you have" labelPrefix="Plan B: " id="sq-b" error={fieldErrorB('sq-invalid')}>
                    <input id="sq-b" type="text" inputmode="numeric" bind:value={sqStrB} aria-describedby={descFor('sq-b', false, !!fieldErrorB('sq-invalid'))} aria-invalid={!!fieldErrorB('sq-invalid')} />
                  </Field>
                  <Field label="Tickets you have" labelPrefix="Plan B: " id="tickets-b" error={fieldErrorB('tickets-invalid')}>
                    <input id="tickets-b" type="text" inputmode="numeric" bind:value={ticketsStrB} aria-describedby={descFor('tickets-b', false, !!fieldErrorB('tickets-invalid'))} aria-invalid={!!fieldErrorB('tickets-invalid')} />
                  </Field>
                </div>
                <label class="checkbox-row">
                  <input type="checkbox" bind:checked={paidKnownB} />
                  <span><span class="visually-hidden">Plan B: </span>I know how many paid stones I have</span>
                </label>
                <Field label="Paid stones" labelPrefix="Plan B: " id="paid-sq-b" help="Paid SQ is SQ you bought. Daily cheap pulls need Paid SQ." helpAriaLabel="Help for Plan B paid stones" error={paidKnownB ? fieldErrorB('paidSq-invalid') : undefined}>
                  <input id="paid-sq-b" type="text" inputmode="numeric" bind:value={paidSqStrB} disabled={!paidKnownB} aria-describedby={descFor('paid-sq-b', false, paidKnownB && !!fieldErrorB('paidSq-invalid'))} aria-invalid={paidKnownB && !!fieldErrorB('paidSq-invalid')} />
                </Field>
                <Field
                  label="Daily cheap pulls still to use"
                  labelPrefix="Plan B: "
                  id="planned-daily-b"
                  help="Count each daily chance you have not used yet. A used pull is already in your pull count and its Paid SQ is spent. Usually one chance a day. On a JP lineup-change day there can be two: after midnight and at 4:00 a.m."
                  helpAriaLabel="Help for Plan B daily cheap pulls still to use"
                  error={fieldErrorB('plannedDailyPulls-invalid')}
                >
                  <input id="planned-daily-b" type="text" inputmode="numeric" bind:value={plannedDailyStrB} aria-describedby={descFor('planned-daily-b', false, !!fieldErrorB('plannedDailyPulls-invalid'))} aria-invalid={!!fieldErrorB('plannedDailyPulls-invalid')} />
                </Field>
                <label class="checkbox-row">
                  <input type="checkbox" bind:checked={slotsKnownB} />
                  <span><span class="visually-hidden">Plan B: </span>Only count daily pulls for some days</span>
                </label>
                <Field
                  label="Days of daily pulls left"
                  labelPrefix="Plan B: "
                  id="daily-slots-b"
                  error={slotsKnownB ? fieldErrorB('dailySlotsRemaining-invalid') : undefined}
                >
                  <input id="daily-slots-b" type="text" inputmode="numeric" bind:value={dailySlotsStrB} disabled={!slotsKnownB} aria-describedby={descFor('daily-slots-b', false, slotsKnownB && !!fieldErrorB('dailySlotsRemaining-invalid'))} aria-invalid={slotsKnownB && !!fieldErrorB('dailySlotsRemaining-invalid')} />
                </Field>
              </fieldset>
              {#if budgetModeB === 'manualPulls'}
                <Field label="Pulls you can spend" labelPrefix="Plan B: " id="manual-pulls-b" error={fieldErrorB('manualPulls-invalid')}>
                  <input id="manual-pulls-b" type="text" inputmode="numeric" bind:value={manualPullsStrB} aria-describedby={descFor('manual-pulls-b', false, !!fieldErrorB('manualPulls-invalid'))} aria-invalid={!!fieldErrorB('manualPulls-invalid')} />
                </Field>
              {/if}
            </div>
            {#if computedB.resultError}
              <p class="field-error">{computedB.resultError}</p>
            {:else if computedB.validation.errors.length > 0}
              <p>Fix these Plan B entries:</p>
              <AssumptionList items={[...new Set(computedB.validation.errors)].map((c) => errorText(c, thresholdB))} />
            {/if}
          </section>
          {/if}
        </div>
      </Panel>
    </div>

    <div class="panel-wide" id="odds">
      <Panel title="Your odds">
        {#if computed.result}
          <p class="validity-note">{VALIDITY_CHIP}</p>
          {#if computed.result.scenario.rate.source === 'custom'}
            <p class="field-hint">{customModeWarning(computed.result.scenario.customGuaranteeOptIn === true)}</p>
          {/if}
          {#if compareMode && computedB.result && computedB.result.scenario.rate.source === 'custom'}
            <p class="field-hint">Plan B: {customModeWarning(computedB.result.scenario.customGuaranteeOptIn === true)}</p>
          {/if}
          {#if compareMode && compareModel}
            <table class="data-table compare-table">
              <caption class="visually-hidden">Pulls and Saint Quartz needed for Plan A and Plan B at each confidence level, with the difference in words</caption>
              <thead>
                <tr>
                  <th scope="col">Confidence</th>
                  <th scope="col">Pulls needed</th>
                  <th scope="col">{sqHeader}</th>
                </tr>
              </thead>
              <tbody>
                {#each compareModel.rows as row (row.q)}
                  <tr>
                    <th scope="row">{row.label}</th>
                    <td class="tnum">Plan A: {row.pullsA === null ? '-' : fmt(row.pullsA)}<br>Plan B: {row.pullsB === null ? '-' : fmt(row.pullsB)}{#if row.deltaPulls !== null}<span class="cell-subtext">Plan B: {deltaText(row.deltaPulls, 'pulls')}</span>{/if}</td>
                    <td class="tnum">Plan A: {row.sqA === null ? '-' : `${fmt(row.sqA)} SQ`}<br>Plan B: {row.sqB === null ? '-' : `${fmt(row.sqB)} SQ`}{#if row.deltaSq !== null || (row.pullsA !== null && row.pullsB !== null)}<span class="cell-subtext">Plan B: {deltaText(row.deltaSq, 'SQ')}</span>{/if}{#if row.dailyA}<span class="cell-subtext">Plan A incl. assumed Paid SQ</span>{/if}{#if row.dailyB}<span class="cell-subtext">Plan B incl. assumed Paid SQ</span>{/if}{#if shortBy(row.sqA, walletSqA)}<span class="cell-subtext">Plan A {shortBy(row.sqA, walletSqA)}</span>{/if}{#if shortBy(row.sqB, walletSqB)}<span class="cell-subtext">Plan B {shortBy(row.sqB, walletSqB)}</span>{/if}</td>
                  </tr>
                {/each}
                <tr class="row-expected">
                  <th scope="row">
                    Average
                    <span class="cell-subtext">Average over many games. Not a typical banner.</span>
                  </th>
                  <td class="tnum">Plan A: {compareModel.expected.pullsA === null ? '-' : fmt(compareModel.expected.pullsA)}<br>Plan B: {compareModel.expected.pullsB === null ? '-' : fmt(compareModel.expected.pullsB)}{#if compareModel.expected.deltaPulls !== null}<span class="cell-subtext">Plan B: {deltaText(compareModel.expected.deltaPulls, 'pulls')}</span>{/if}</td>
                  <td class="tnum">Plan A: {compareModel.expected.sqA === null ? '-' : `${fmt(compareModel.expected.sqA)} SQ`}<br>Plan B: {compareModel.expected.sqB === null ? '-' : `${fmt(compareModel.expected.sqB)} SQ`}{#if compareModel.expected.deltaSq !== null || (compareModel.expected.pullsA !== null && compareModel.expected.pullsB !== null)}<span class="cell-subtext">Plan B: {deltaText(compareModel.expected.deltaSq, 'SQ')}</span>{/if}{#if compareModel.expected.dailyA}<span class="cell-subtext">Plan A incl. assumed Paid SQ</span>{/if}{#if compareModel.expected.dailyB}<span class="cell-subtext">Plan B incl. assumed Paid SQ</span>{/if}{#if shortBy(compareModel.expected.sqA, walletSqA)}<span class="cell-subtext">Plan A {shortBy(compareModel.expected.sqA, walletSqA)}</span>{/if}{#if shortBy(compareModel.expected.sqB, walletSqB)}<span class="cell-subtext">Plan B {shortBy(compareModel.expected.sqB, walletSqB)}</span>{/if}</td>
                </tr>
                <tr class="row-guarantee">
                  <th scope="row">
                    {guaranteeHeader}
                    {#if compareModel.guarantee.note}<span class="cell-subtext">{compareModel.guarantee.note}</span>{/if}
                  </th>
                  <td class="tnum">Plan A: {compareModel.guarantee.pullsA === null ? '-' : fmt(compareModel.guarantee.pullsA)}<span class="cell-subtext">{compareModel.guarantee.labelA}</span><br>Plan B: {compareModel.guarantee.pullsB === null ? '-' : fmt(compareModel.guarantee.pullsB)}<span class="cell-subtext">{compareModel.guarantee.labelB}</span>{#if !compareModel.guarantee.note}<span class="cell-subtext">Plan B: {deltaText(compareModel.guarantee.deltaPulls, 'pulls')}</span>{/if}</td>
                  <td class="tnum">Plan A: {compareModel.guarantee.sqA === null ? '-' : `${fmt(compareModel.guarantee.sqA)} SQ`}<br>Plan B: {compareModel.guarantee.sqB === null ? '-' : `${fmt(compareModel.guarantee.sqB)} SQ`}{#if !compareModel.guarantee.note}<span class="cell-subtext">Plan B: {deltaText(compareModel.guarantee.deltaSq, 'SQ')}</span>{/if}{#if compareModel.guarantee.dailyA}<span class="cell-subtext">Plan A incl. assumed Paid SQ</span>{/if}{#if compareModel.guarantee.dailyB}<span class="cell-subtext">Plan B incl. assumed Paid SQ</span>{/if}{#if shortBy(compareModel.guarantee.sqA, walletSqA)}<span class="cell-subtext">Plan A {shortBy(compareModel.guarantee.sqA, walletSqA)}</span>{/if}{#if shortBy(compareModel.guarantee.sqB, walletSqB)}<span class="cell-subtext">Plan B {shortBy(compareModel.guarantee.sqB, walletSqB)}</span>{/if}</td>
                </tr>
              </tbody>
            </table>
            <h3 class="compare-subhead">Comparison</h3>
            <AssumptionList items={compareModel.lines} />
          {:else if computed.result.additionalCopies === 0}
            <p>You already have these copies. No more pulls are needed for this goal.</p>
            {#if compareMode && !computedB.result}
              <p class="field-hint">Plan B needs fixes. Showing Plan A only.</p>
            {/if}
          {:else}
            {#if compareMode}
              <p class="field-hint">Plan B needs fixes. Showing Plan A only.</p>
            {/if}
            <DataTable {sqHeader} rows={tableRows} />
          {/if}
          {#if compareMode}
            <h3 class="compare-subhead">Plan A assumptions</h3>
          {/if}
          <AssumptionList items={assumptionDisplayLines} />
          {#if bAssumptionsDiffer}
            <h3 class="compare-subhead">Plan B assumptions</h3>
            <AssumptionList items={assumptionDisplayLinesB} />
          {/if}
          <Disclosure title="How this works">
            <ul class="assumption-list">
              <li>{ELEVEN_PULL_CAVEAT}</li>
              <li>{scopedConversionSentence(ruleset)}</li>
              {#if ticketEvidenceSentence(ruleset)}
                <li>{ticketEvidenceSentence(ruleset)}</li>
              {/if}
              {#if compareMode && rulesetB.id !== ruleset.id}
                <li>Plan B: {scopedConversionSentence(rulesetB)}</li>
                {#if ticketEvidenceSentence(rulesetB)}
                  <li>Plan B: {ticketEvidenceSentence(rulesetB)}</li>
                {/if}
              {/if}
              <li>Daily pulls cost 1 Paid SQ. They count toward the guaranteed copy. They do not count toward the free pull.</li>
              <li>Counts reset when the banner changes. We do not carry counts over.</li>
              <li>Summon History shows your count for the last 60 days (500 entries max). Older pulls need your own notes.</li>
            </ul>
          </Disclosure>
          <FooterNote text="These numbers use what you entered. Check Summon Details in game." />
          <button type="button" class="copy-btn" onclick={copyShareText}>
            {copied ? 'Copied' : 'Copy scenario as text'}
          </button>
        {:else if compareMode && computedB.result}
          <p>Plan B is ready. Plan A needs fixes before the comparison shows.</p>
          {#if computedB.result.scenario.rate.source === 'custom'}
            <p class="field-hint">Plan B: {customModeWarning(computedB.result.scenario.customGuaranteeOptIn === true)}</p>
          {/if}
          <h3 class="compare-subhead">Plan B assumptions</h3>
          <AssumptionList items={assumptionLines(computedB.result.assumptionsApplied, rulesetB)} />
        {:else if computed.resultError}
          <p class="field-error">{computed.resultError}</p>
        {:else if computed.validation.errors.length > 0}
          <p>Fix these entries to see your odds:</p>
          <AssumptionList items={[...new Set(computed.validation.errors)].map((c) => errorText(c))} />
        {/if}
        {#if computed.validation.scenario}
          <div class="share-row">
            <button type="button" class="copy-btn" disabled={!linkCopyReady} onclick={copyLink}>{linkCopied ? 'Link copied' : 'Copy link'}</button>
            <p class="share-note">Anyone with this link can see these settings.</p>
            {#if compareMode && !linkCopyReady}
              <p class="share-note">Fix Plan B entries to copy the link.</p>
            {/if}
          </div>
        {/if}
      </Panel>
    </div>

    {#if chartModel && chartSvg}
      <div class="panel-wide" id="chart">
        <Panel title="Your chance as pulls grow">
          <figure class="chart-figure">
            <div
              role="img"
              aria-label={chartModel.series.length > 1
                ? 'Line chart comparing Plan A and Plan B. Solid line: Plan A. Dashed line: Plan B.'
                : compareMode
                  ? `Line chart for ${chartModel.series[0].label}: chance of getting the copies you need, as pulls grow.`
                  : chartModel.ariaLabel}
            >{@html chartSvg}</div>
          </figure>
          {#if chartModel.series.length > 1}
            <p class="field-hint">Solid line: Plan A. Dashed line: Plan B.</p>
          {:else if compareMode}
            <p class="field-hint">Line: {chartModel.series[0].label}.</p>
          {/if}
          <p class="field-hint">The table above lists pulls and SQ at each chance level.</p>
          <Disclosure title="Chart numbers as text">
            <ul class="chart-annotations">
              {#each chartModel.annotations as line (line)}
                <li>{line}</li>
              {/each}
            </ul>
          </Disclosure>
        </Panel>
      </div>
    {/if}
  </div>
</div>
