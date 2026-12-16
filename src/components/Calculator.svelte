<script lang="ts">
  import { onMount } from 'svelte';
  import { decodeScenarios } from '../lib/codec';
  import {
    assumptionLines,
    buildShareText,
    customModeWarning,
    ELEVEN_PULL_CAVEAT,
    forwardStripText,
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
  import type { Scenario } from '../lib/types';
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
  import Badge from './Badge.svelte';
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
  let copied = $state(false);
  let liveText = $state('');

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
  const descFor = (id: string, hasHint: boolean, hasError: boolean): string | undefined => {
    const parts: string[] = [];
    if (hasHint) parts.push(`${id}-hint`);
    if (hasError) parts.push(`${id}-error`);
    return parts.length > 0 ? parts.join(' ') : undefined;
  };
  const noticeText = (n: string): string => {
    if (n.startsWith('unknown-param-dropped:')) return 'Some link settings were ignored.';
    if (n.startsWith('duplicate-param-dropped:')) return 'A repeated link setting was ignored.';
    if (n === 'unknown-codec-version') return 'This link uses a newer format this version cannot read safely.';
    if (n === 'scenario-count-exceeds-cap') return 'This link has too many scenarios to load safely.';
    if (n === 'codec-version-defaulted' || n === 'scenario-count-defaulted') return 'This link is missing some standard settings.';
    if (n.startsWith('carried-exception-asserted:')) return 'This link claims a carry-over from an earlier banner period. It has not been verified.';
    return n;
  };

  const finiteOr0 = (raw: string) => {
    const v = parseIntStrict(raw);
    return Number.isFinite(v) ? v : 0;
  };

  function buildScenarioInput(): Scenario {
    const pityDone =
      effectivePityMode === 'done' ? parseIntStrict(pityDoneStr) : threshold - parseIntStrict(remainingStr);
    const rateSource = rateMode === 'preset' ? 'preset:solo-ssr' : 'custom';
    const manual = budgetMode === 'manualPulls';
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
        ? // Manual mode bypasses the wallet solvers; greyed retained text must not
          // block results, so unparsable retained fields count as 0 here (the raw
          // strings are kept and re-validated when switching back to wallet mode).
          { sq: finiteOr0(sqStr), tickets: finiteOr0(ticketsStr), plannedDailyPulls: finiteOr0(plannedDailyStr) }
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

  // Memoised engine evaluation: wallet-only keystrokes reuse the DP result
  // (keyed by engine inputs only) instead of recomputing it per character.
  let evalCacheKey = '';
  let evalCacheValue: EvaluateResult | null = null;
  function evaluatedFor(scenario: Scenario): EvaluateResult {
    const key = JSON.stringify([
      scenario.target.currentNP, scenario.target.targetNP, scenario.target.extraCopiesBeyondNP5,
      scenario.rate.valuePerPull, scenario.guaranteeMode,
      scenario.counters.pityDone, scenario.counters.guaranteeUsed,
      ruleset.pity.threshold, ruleset.pity.repeatPolicy, ruleset.pity.scope,
    ]);
    if (key !== evalCacheKey || evalCacheValue === null) {
      evalCacheKey = key;
      evalCacheValue = evaluate(scenario, ruleset);
    }
    return evalCacheValue;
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
          evaluated: evaluatedFor(validation.scenario),
        });
      } catch (e) {
        resultError =
          e instanceof WorkBudgetError
            ? 'That wallet is too large to work out here — try smaller SQ or ticket numbers.'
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

  $effect(() => {
    const text = stripText;
    const handle = setTimeout(() => {
      liveText = text;
    }, 600);
    return () => clearTimeout(handle);
  });

  const errorText = (code: string): string => {
    const map: Record<string, string> = {
      'pityDone-invalid': `Enter a whole number below ${threshold}. At ${threshold} the guaranteed copy should already have triggered — check Summon History.`,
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

  /** Convert the canonical count on mode switch — never silently reset it. */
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

  function onRateKeydown(e: KeyboardEvent) {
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
    setRateMode(nextIdx === 0 ? 'preset' : 'custom');
    buttons[nextIdx].focus();
  }

  const tableRows = $derived.by((): Row[] => {
    const r = computed.result;
    if (!r) return [];
    const labels: Record<number, string> = {
      0.5: 'Median — 50%',
      0.75: '75%',
      0.9: '90% ★ planning point — where many players aim',
      0.95: '95%',
      0.99: '99%',
    };
    const ticketTotal = parseIntStrict(ticketsStr);
    const subtextsFor = (b: { ticketsUsed: number; dailyAssumesPaidSq: boolean } | null): string | undefined => {
      if (!b) return undefined;
      const parts: string[] = [];
      if (b.ticketsUsed > 0 && Number.isFinite(ticketTotal) && b.ticketsUsed < ticketTotal) {
        parts.push(`uses ${fmt(b.ticketsUsed)} of your ${fmt(ticketTotal)} tickets`);
      }
      if (b.dailyAssumesPaidSq) parts.push('incl. assumed Paid SQ');
      return parts.length > 0 ? parts.join(' · ') : undefined;
    };
    const rows: Row[] = r.inverseByQuantile.map((item) => {
      const b = item.breakdown;
      return {
        label: labels[item.q] ?? `${item.q * 100}%`,
        pulls: item.pulls === null ? '—' : fmt(item.pulls),
        sq: b === null ? '—' : `${fmt(b.sqSpent)} SQ`,
        subtext: subtextsFor(b),
      };
    });
    const expDaily = r.expectedBreakdown?.dailyAssumesPaidSq ? ' · incl. assumed Paid SQ' : '';
    rows.push({
      label: 'Expected average',
      pulls: r.expectedPulls === null ? '—' : fmt(r.expectedPulls),
      sq: r.expectedBreakdown === null ? '—' : `${fmt(r.expectedBreakdown.sqSpent)} SQ`,
      subtext: `long-run average, not a typical banner${expDaily}`,
      kind: 'expected',
    });
    const st = r.structural;
    const gSq = r.guaranteeBreakdown === null ? '—' : `${fmt(r.guaranteeBreakdown.sqSpent)} SQ`;
    if (st.certainAt !== null && st.guaranteeBasis === 'pity') {
      rows.push({ label: 'Guaranteed by pity', pulls: fmt(st.certainAt), sq: gSq, kind: 'guarantee' });
    } else if (st.certainAt !== null && st.guaranteeBasis === 'rate-one') {
      rows.push({ label: 'Certain by rate (every pull hits)', pulls: fmt(st.certainAt), sq: gSq, kind: 'guarantee' });
    } else if (st.firstCopyPityGuaranteedAt !== null) {
      rows.push({
        label: 'First copy guaranteed by pity',
        pulls: fmt(st.firstCopyPityGuaranteedAt),
        sq: gSq,
        subtext: `later copies: no finite guarantee${r.guaranteeBreakdown?.dailyAssumesPaidSq ? ' · incl. assumed Paid SQ' : ''}`,
        kind: 'guarantee',
      });
    } else {
      rows.push({ label: 'No finite guarantee', pulls: '—', sq: '—', kind: 'guarantee' });
    }
    return rows;
  });

  const sqHeader = $derived.by(() => {
    if (budgetMode === 'manualPulls') return 'SQ still needed';
    const held = parseIntStrict(ticketsStr);
    const n = Number.isFinite(held) ? held : 0;
    return `SQ still needed (after using your ${fmt(n)} tickets first)`;
  });

  const assumptionDisplayLines = $derived(
    computed.result ? assumptionLines(computed.result.assumptionsApplied, ruleset) : [],
  );

  const shortfallText = $derived.by(() => {
    const r = computed.result;
    if (!r || budgetMode !== 'wallet') return null;
    const walletSq = parseIntStrict(sqStr);
    if (!Number.isFinite(walletSq)) return null;
    const labels: Record<number, string> = { 0.5: '50%', 0.75: '75%', 0.9: '90%', 0.95: '95%', 0.99: '99%' };
    const unaffordable: string[] = [];
    for (const item of r.inverseByQuantile) {
      if (item.breakdown && item.breakdown.sqSpent > walletSq) unaffordable.push(labels[item.q] ?? `${item.q * 100}%`);
    }
    if (r.guaranteeBreakdown && r.guaranteeBreakdown.sqSpent > walletSq) unaffordable.push('the guarantee');
    if (unaffordable.length === 0) return null;
    return `Your SQ (${fmt(walletSq)}) is not enough for: ${unaffordable.join(', ')}.`;
  });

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

  async function copyShareText() {
    const r = computed.result;
    if (!r) return;
    const text = buildShareText(r);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    copied = true;
    setTimeout(() => {
      copied = false;
    }, 2000);
  }

  function hydrate(s: Scenario) {
    regionId = s.rulesetId;
    rateMode = s.rate.source === 'custom' ? 'custom' : 'preset';
    if (rateMode === 'custom') customRateStr = String(s.rate.valuePerPull * 100);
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

  onMount(() => {
    document.querySelector('[data-shell-skeleton]')?.remove();
    if (window.location.search.length === 0) {
      if (threshold > 0 && remainingStr === '') remainingStr = String(threshold);
      return;
    }
    const { scenarios, notices } = decodeScenarios(window.location.search);
    importNotices = [...notices];
    // Phase 1 read-import: scenarios[0] only. A first scenario that fails
    // validation is reported, never silently skipped for a later one.
    if (scenarios.length > 0) {
      const raw = scenarios[0];
      const rid = (raw as { rulesetId?: string })?.rulesetId;
      const rs = rid ? getRuleset(rid) : undefined;
      if (!rs) {
        importNotices.push('This link uses an unknown server/ruleset.');
      } else {
        const v = validateScenario(raw, rs);
        if (v.ok && v.scenario) {
          hydrate(v.scenario);
          importNotices.push(...v.notices);
        } else {
          importNotices.push(...v.errors.map(errorText));
        }
      }
    }
    if (threshold > 0 && remainingStr === '') remainingStr = String(threshold);
  });

  function applyBadgeReset() {
    const current = computed.validation.scenario;
    if (!current) return;
    const r = resetToNewScope(current, { mintId: () => globalThis.crypto.randomUUID() });
    if (!r.ok) {
      importNotices = [...importNotices, 'Could not reset the counters — please try again.'];
      return;
    }
    hydrate(r.scenario);
    guaranteeOverride = r.scenario.guaranteeMode === 'specific' || r.scenario.guaranteeMode === 'none' ? r.scenario.guaranteeMode : null;
    importNotices = [];
    importBannerDismissed = true;
  }
</script>

<div class="calculator" style="min-height: var(--scaffold-height)">
  <div aria-live="polite" class="visually-hidden">{liveText}</div>

  <section aria-label="Headline">
    {#if computed.result}
      <HeadlineStrip text={stripText} />
      <p class="wallet-readout tnum">{readoutText}</p>
      {#if anyDailyAssumed}
        <p class="field-hint">Daily pulls below include an assumed amount of Paid SQ. Enter your Paid SQ split to be sure.</p>
      {:else if anyDailyUsed}
        <p class="field-hint">Daily pulls below use your entered Paid SQ.</p>
      {/if}
    {:else if computed.resultError}
      <p class="field-error">{computed.resultError}</p>
    {:else}
      <HeadlineStrip text="Enter your banner and resources to see your odds." />
    {/if}
  </section>

  {#if !importBannerDismissed && importNotices.length > 0}
    <div class="import-banner" role="status">
      <p><strong>Viewing a shared scenario.</strong></p>
      {#each [...new Set(importNotices.map(noticeText))] as line (line)}
        <p>{line}</p>
      {/each}
      {#if transitionState === 'carried-exception'}
        <p>
          Carried-exception continuation asserted by this link: {exceptionIdState} — exception not in this ruleset's registry; not modelled in v1.
          Not verifiable from the link alone — counters are used as entered.
        </p>
        <div class="chip-row">
          <button type="button" class="chip-btn" onclick={() => (importBannerDismissed = true)}>Keep as asserted</button>
          <button type="button" class="chip-btn" onclick={applyBadgeReset}>Reset counters to a new scope</button>
        </div>
      {/if}
    </div>
  {/if}

  <div class="panels">
    <Panel title="Server and rate">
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
          title="Featured SSR, solo rate-up"
          description={`${ruleset.rates.soloSSR * 100}% ≈ 1 in ${Math.round(1 / ruleset.rates.soloSSR)} pulls`}
          onSelect={() => setRateMode('preset')}
        />
        <RadioCard
          selected={rateMode === 'custom'}
          tabIndex={rateMode === 'custom' ? 0 : -1}
          title="Custom rate"
          description="From this banner's Summon Details"
          onSelect={() => setRateMode('custom')}
        />
      </div>
      {#if rateMode === 'custom'}
        <Field label="Custom rate" id="custom-rate" hint="The guaranteed copy is off by default for custom rates." error={fieldError('valuePerPull-invalid')}>
          <div class="input-suffix">
            <input
              id="custom-rate"
              type="text"
              inputmode="decimal"
              bind:value={customRateStr}
              placeholder={String(ruleset.rates.soloSSR * 100)}
              aria-describedby={descFor('custom-rate', true, !!fieldError('valuePerPull-invalid'))}
              aria-invalid={!!fieldError('valuePerPull-invalid')}
            />
            <span class="suffix" aria-hidden="true">%</span>
          </div>
        </Field>
        {#if Number.isFinite(customPct) && customPct > 0}
          <p class="field-hint tnum">{customPct}% = 1 in ~{Math.round(100 / customPct)} pulls</p>
        {:else if customPct === 0}
          <p class="field-hint">0% = never hits</p>
        {/if}
        {#if Number.isFinite(customPct) && customPct > 1}
          <p class="field-hint">
            Over 1% is unusual — probably a decimal slip.
            <button type="button" class="chip-btn" onclick={() => (customRateStr = String(customPct / 10))}>Use {customPct / 10}%</button>
            <button type="button" class="chip-btn" onclick={() => (customRateStr = String(customPct / 100))}>Use {customPct / 100}%</button>
          </p>
        {/if}
        <label class="checkbox-row">
          <input type="checkbox" checked={hypothetical} onchange={(e) => setHypothetical(e.currentTarget.checked)} />
          Apply a hypothetical guaranteed copy at my request (may not match any real banner)
        </label>
        <p class="field-hint">{customModeWarning(hypothetical)}</p>
      {/if}
      <p class="field-hint">Rules verified as of {ruleset.verifiedAsOf} · effective {ruleset.effectiveFrom.slice(0, 10)}</p>
    </Panel>

    <Panel title="Target copies">
      <Stepper label="Copies already owned" id="copies-owned" value={currentNP} min={0} max={5} onChange={(n) => (currentNP = n)} />
      <Stepper label="Target copies (NP level)" id="target-copies" value={targetNP} min={1} max={5} onChange={(n) => (targetNP = n)} />
      {#if targetNP === 5}
        <Stepper label="Extra copies beyond NP5" id="extra-copies" value={extraCopies} min={0} max={5} onChange={(n) => (extraCopies = n)} />
        <p class="field-hint">Copies past NP5 are duplicates, not a higher NP level.</p>
      {/if}
      {#if fieldError('currentNP-gt-targetNP')}
        <p class="field-error">{fieldError('currentNP-gt-targetNP')}</p>
      {/if}
      {#if fieldError('extraCopiesBeyondNP5-requires-targetNP5')}
        <p class="field-error">{fieldError('extraCopiesBeyondNP5-requires-targetNP5')}</p>
      {/if}
    </Panel>

    <Panel title="Pity counter and bonus">
      {#if pityApplicable}
        <SegmentedControl
          label="Pity entry"
          id="pity-entry"
          options={[{ value: 'done', label: 'Pulls done' }, { value: 'remaining', label: 'Pulls remaining until guaranteed' }]}
          value={effectivePityMode}
          onChange={(v) => setPityMode(v as 'done' | 'remaining')}
        />
      {/if}
      <fieldset class="fieldset" disabled={!pityApplicable} style="padding-bottom:0">
        {#if effectivePityMode === 'done'}
          <Field
            label="Pulls already done on this banner"
            id="pity-done"
            hint={pityApplicable
              ? 'Counted since the featured Servant last appeared. Other SSRs do not reset it. A rotating lineup resets it when the lineup changes. You can check it in Summon History on the banner screen.'
              : 'Not used here: no guaranteed copy applies in this mode/ruleset, so this count is ignored.'}
            error={fieldError('pityDone-invalid')}
          >
            <input id="pity-done" type="text" inputmode="numeric" bind:value={pityDoneStr} disabled={!pityApplicable} aria-describedby={descFor('pity-done', true, !!fieldError('pityDone-invalid'))} aria-invalid={!!fieldError('pityDone-invalid')} />
          </Field>
        {:else}
          <Field
            label="Pulls still needed for the guaranteed copy"
            id="pity-remaining"
            hint="We convert this to pulls done for you."
            error={fieldError('pityDone-invalid')}
          >
            <input id="pity-remaining" type="text" inputmode="numeric" bind:value={remainingStr} aria-describedby={descFor('pity-remaining', true, !!fieldError('pityDone-invalid'))} aria-invalid={!!fieldError('pityDone-invalid')} />
          </Field>
        {/if}
        {#if pityApplicable && canonicalDoneDisplay !== null}
          <p class="field-hint tnum">{fmt(canonicalDoneDisplay)} done → {fmt(threshold - canonicalDoneDisplay)} to go.</p>
        {/if}
        <div class="chip-row" aria-label="Pity quick adjustments">
          <button type="button" class="chip-btn" disabled={!pityApplicable} onclick={() => adjustPity(-10)}>−10</button>
          <button type="button" class="chip-btn" disabled={!pityApplicable} onclick={() => adjustPity(-1)}>−1</button>
          <button type="button" class="chip-btn" disabled={!pityApplicable} onclick={() => adjustPity(1)}>+1</button>
          <button type="button" class="chip-btn" disabled={!pityApplicable} onclick={() => adjustPity(10)}>+10</button>
          <button type="button" class="chip-btn" disabled={!pityApplicable} onclick={resetPity}>Reset pity to 0</button>
        </div>
      </fieldset>
      <p class="field-hint">“Reset pity to 0” only changes this count. When you pull the featured Servant, also update “Copies already owned” above.</p>
      <Field label="Bonus progress (next free pull)" id="bonus-progress" hint="Every 10 pulls earns one free bonus pull." error={fieldError('bonusProgress-invalid')}>
        <input id="bonus-progress" type="text" inputmode="numeric" bind:value={bonusStr} aria-describedby={descFor('bonus-progress', true, !!fieldError('bonusProgress-invalid'))} aria-invalid={!!fieldError('bonusProgress-invalid')} />
      </Field>
    </Panel>

    <Panel title="Resources">
      <SegmentedControl
        label="Counting from"
        id="counting-from"
        options={[{ value: 'wallet', label: 'My wallet' }, { value: 'manualPulls', label: 'Manual pulls' }]}
        value={budgetMode}
        onChange={(v) => (budgetMode = v as 'wallet' | 'manualPulls')}
      />
      <fieldset class="fieldset" disabled={budgetMode !== 'wallet'}>
        <div class="wallet-grid">
          <Field label="Saint Quartz (total)" id="sq" error={fieldError('sq-invalid')}>
            <input id="sq" type="text" inputmode="numeric" bind:value={sqStr} aria-describedby={descFor('sq', false, !!fieldError('sq-invalid'))} aria-invalid={!!fieldError('sq-invalid')} />
          </Field>
          <Field label="Summon tickets" id="tickets" error={fieldError('tickets-invalid')}>
            <input id="tickets" type="text" inputmode="numeric" bind:value={ticketsStr} aria-describedby={descFor('tickets', false, !!fieldError('tickets-invalid'))} aria-invalid={!!fieldError('tickets-invalid')} />
          </Field>
        </div>
        <label class="checkbox-row">
          <input type="checkbox" bind:checked={paidKnown} />
          I know how much of my SQ is paid
        </label>
        <Field label="Paid SQ (part of your total)" id="paid-sq" error={paidKnown ? fieldError('paidSq-invalid') : undefined}>
          <input id="paid-sq" type="text" inputmode="numeric" bind:value={paidSqStr} disabled={!paidKnown} aria-describedby={descFor('paid-sq', false, paidKnown && !!fieldError('paidSq-invalid'))} aria-invalid={paidKnown && !!fieldError('paidSq-invalid')} />
        </Field>
        <Field
          label="Daily discounted pulls you still plan to use"
          id="planned-daily"
          hint="Count each daily chance you have not used yet. A pull you already used is already in your pity count and its Paid SQ is spent. Usually there is one chance per day. On a JP lineup-change day there can be two on the same date: after midnight (0:00) and at 4:00 a.m. Count each one still left — for example, if you used the midnight one but not the 4:00 one, count 1 for that date."
          error={fieldError('plannedDailyPulls-invalid')}
        >
          <input id="planned-daily" type="text" inputmode="numeric" bind:value={plannedDailyStr} aria-describedby={descFor('planned-daily', true, !!fieldError('plannedDailyPulls-invalid'))} aria-invalid={!!fieldError('plannedDailyPulls-invalid')} />
        </Field>
        <label class="checkbox-row">
          <input type="checkbox" bind:checked={slotsKnown} />
          Cap daily pulls by the days left
        </label>
        <Field
          label="Daily chances left (only if capping)"
          id="daily-slots"
          hint="Leave this off unless you want a cap. Count chances the same way as above: unused counts 1, already used counts 0."
          error={slotsKnown ? fieldError('dailySlotsRemaining-invalid') : undefined}
        >
          <input id="daily-slots" type="text" inputmode="numeric" bind:value={dailySlotsStr} disabled={!slotsKnown} aria-describedby={descFor('daily-slots', true, slotsKnown && !!fieldError('dailySlotsRemaining-invalid'))} aria-invalid={slotsKnown && !!fieldError('dailySlotsRemaining-invalid')} />
        </Field>
      </fieldset>
      {#if budgetMode === 'manualPulls'}
        <Field label="Pulls available" id="manual-pulls" hint="Just type the total pulls you can spend." error={fieldError('manualPulls-invalid')}>
          <input id="manual-pulls" type="text" inputmode="numeric" bind:value={manualPullsStr} aria-describedby={descFor('manual-pulls', true, !!fieldError('manualPulls-invalid'))} aria-invalid={!!fieldError('manualPulls-invalid')} />
        </Field>
      {/if}
    </Panel>

    <div class="panel-wide" id="odds">
      <Panel title="Odds">
        {#if computed.result && computed.result.additionalCopies === 0}
          <p>You already own the copies you are tracking — no further pulls are needed for this target.</p>
        {:else if computed.result}
          <Badge text={VALIDITY_CHIP} />
          {#if computed.result.scenario.rate.source === 'custom'}
            <p class="field-hint">{customModeWarning(computed.result.scenario.customGuaranteeOptIn === true)}</p>
          {/if}
          <DataTable {sqHeader} rows={tableRows} />
          <AssumptionList items={assumptionDisplayLines} />
          {#if shortfallText}
            <p class="shortfall">{shortfallText}</p>
          {/if}
          <Disclosure title="Full model and assumptions">
            <p>{ELEVEN_PULL_CAVEAT}</p>
            <p>{scopedConversionSentence(ruleset)}</p>
            {#if ticketEvidenceSentence(ruleset)}
              <p>{ticketEvidenceSentence(ruleset)}</p>
            {/if}
            <p>Daily discounted pulls cost 1 Paid SQ each, count toward pity, and do not advance the free bonus pull. They reset once a day for each lineup, and normally reset when the lineup changes. Carry-over between periods is not modelled here.</p>
            <p>Summon History on the banner screen shows your count toward the guaranteed copy for the past 60 days (up to 500 entries). For older pulls, use your own records.</p>
          </Disclosure>
          <FooterNote text="These numbers use the rate and counts you entered. Check this banner's Summon Details for the real rules." />
          <button type="button" class="copy-btn" onclick={copyShareText}>
            {copied ? 'Copied' : 'Copy scenario as text'}
          </button>
        {:else if computed.resultError}
          <p class="field-error">{computed.resultError}</p>
        {:else if computed.validation.errors.length > 0}
          <p>Fix the highlighted entries to see your odds:</p>
          <AssumptionList items={[...new Set(computed.validation.errors)].map(errorText)} />
        {/if}
      </Panel>
    </div>
  </div>
</div>
