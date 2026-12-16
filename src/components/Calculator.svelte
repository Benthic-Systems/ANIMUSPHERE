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
  import { guardedReplacementQuery, queriesEqual, replacementQuery, urlWithScenarios } from '../lib/urlSync';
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
  // True when the on-screen plan came from a shared link (even a canonical
  // one with no notices), so the banner always offers Keep / Start fresh.
  let importedFromLink = $state(false);
  // True only when the banner belongs to a successfully imported carried
  // plan; failed imports keep the old plan on screen but must not inherit
  // its carried-exception wording.
  let bannerIsCarried = $state(false);
  let copied = $state(false);
  let linkCopied = $state(false);
  let liveText = $state('');
  // Gates URL write-back until the mount hydrate has run (Phase 2 sync).
  let hydrated = $state(false);
  // Non-reactive sync bookkeeping (read inside effects/handlers only).
  // Extra scenarios from a multi-plan link, re-encoded verbatim-validated so
  // write-back never truncates the link to the first plan.
  let preservedExtras: Scenario[] = [];
  // Incoming URL that cannot be fully represented here (unhydratable link or
  // unshowable extras): while the on-screen plan is still the untouched one,
  // the writer must leave that URL exactly as it arrived.
  let protectedQuery: string | null = null;
  let protectedEncoding: string | null = null;
  let lastSeenSearch = '';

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

  $effect(() => {
    const text = stripText;
    const handle = setTimeout(() => {
      liveText = text;
    }, 600);
    return () => clearTimeout(handle);
  });

  // Chart model over the same evaluate() series the table renders (Phase 2).
  const chartModel = $derived.by(() => {
    const r = computed.result;
    if (!r || r.additionalCopies === 0) return null;
    return buildChartModel([
      {
        label: r.scenario.label,
        cdfSeries: r.cdfSeries,
        quantiles: r.quantiles,
        expectedPulls: r.expectedPulls,
        certainAt: r.structural.certainAt,
        guaranteeBasis: r.structural.guaranteeBasis,
        firstCopyPityGuaranteedAt: r.structural.firstCopyPityGuaranteedAt,
        additionalCopies: r.additionalCopies,
      },
    ]);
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

  // Share-link write-back (Phase 2): the single replaceState writer. Only a
  // validated scenario is ever encoded, so half-typed values keep the last
  // good URL. Equality short-circuit lives in urlSync; popstate below is
  // guarded by the same check, so writes never loop. Back exits the site.
  $effect(() => {
    if (!hydrated) return;
    const scenario = computed.validation.scenario;
    if (!scenario) return;
    const all = [scenario, ...preservedExtras];
    // Protected import: leave the incoming URL untouched while the on-screen
    // plan is still the untouched one (first genuine edit ends protection).
    if (safeGuardedQuery(all) === null) return;
    const handle = setTimeout(() => {
      const next = safeGuardedQuery([scenario, ...preservedExtras]);
      if (next !== null) {
        history.replaceState(null, '', `${window.location.pathname}?${next}${window.location.hash}`);
        lastSeenSearch = window.location.search;
      }
    }, 400);
    return () => clearTimeout(handle);
  });

  const errorText = (code: string): string => {
    const map: Record<string, string> = {
      'pityDone-invalid': `Enter a whole number below ${threshold}. At ${threshold} the guaranteed copy should already have triggered. Check Summon History.`,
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
    const labels = QUANTILE_LABELS;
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
        pulls: item.pulls === null ? '-' : fmt(item.pulls),
        sq: b === null ? '-' : `${fmt(b.sqSpent)} SQ`,
        subtext: subtextsFor(b),
      };
    });
    const expDaily = r.expectedBreakdown?.dailyAssumesPaidSq ? ' · incl. assumed Paid SQ' : '';
    rows.push({
      label: 'Average',
      pulls: r.expectedPulls === null ? '-' : fmt(r.expectedPulls),
      sq: r.expectedBreakdown === null ? '-' : `${fmt(r.expectedBreakdown.sqSpent)} SQ`,
      subtext: `Average over many games. Not a typical banner.${expDaily}`,
      kind: 'expected',
    });
    const st = r.structural;
    const gSq = r.guaranteeBreakdown === null ? '-' : `${fmt(r.guaranteeBreakdown.sqSpent)} SQ`;
    if (st.certainAt !== null && st.guaranteeBasis === 'pity') {
      rows.push({ label: 'Guaranteed copy', pulls: fmt(st.certainAt), sq: gSq, kind: 'guarantee' });
    } else if (st.certainAt !== null && st.guaranteeBasis === 'rate-one') {
      rows.push({ label: 'Sure thing (every pull works)', pulls: fmt(st.certainAt), sq: gSq, kind: 'guarantee' });
    } else if (st.firstCopyPityGuaranteedAt !== null) {
      rows.push({
        label: 'First copy guaranteed',
        pulls: fmt(st.firstCopyPityGuaranteedAt),
        sq: gSq,
        subtext: `Later copies: no end guarantee${r.guaranteeBreakdown?.dailyAssumesPaidSq ? ' · may need Paid SQ' : ''}`,
        kind: 'guarantee',
      });
    } else {
      rows.push({ label: 'No guaranteed copy here', pulls: '-', sq: '-', kind: 'guarantee' });
    }
    return rows;
  });

  const sqHeader = 'SQ still needed';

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
    if (await copyText(buildShareText(r))) {
      copied = true;
      setTimeout(() => {
        copied = false;
      }, 2000);
    }
  }

  async function copyLink() {
    const scenario = computed.validation.scenario;
    if (!scenario) return;
    // Build the copied link straight from the validated on-screen plan, so
    // it is correct even inside the debounce window and copying never
    // rewrites a protected incoming link in the address bar.
    const all = [scenario, ...preservedExtras];
    let linkUrl: string;
    try {
      linkUrl = urlWithScenarios(window.location.href, all);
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
    const sc = computed.validation.scenario;
    protectedEncoding = sc ? encodeScenarios([sc, ...preservedExtras]) : null;
  }

  function hydrateFromLocation(): boolean {
    lastSeenSearch = window.location.search;
    if (window.location.search.length === 0) {
      importedFromLink = false;
      bannerIsCarried = false;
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
    bannerIsCarried = false;
    preservedExtras = [];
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
      importNotices.push(...v.errors.map(errorText));
      protectUrlWithCurrentPlan();
      if (threshold > 0 && remainingStr === '') remainingStr = String(threshold);
      return false;
    }
    hydrate(v.scenario);
    bannerIsCarried = v.scenario.scope.transition === 'carried-exception';
    importNotices.push(...v.notices);
    // Preserve further plans from a multi-plan link so write-back never
    // truncates it; extras that cannot be represented protect the URL.
    const extrasOk: Scenario[] = [];
    let extrasFailed = false;
    for (const extraRaw of scenarios.slice(1)) {
      const erid = (extraRaw as { rulesetId?: string })?.rulesetId;
      const ers = erid ? getRuleset(erid) : undefined;
      const ev = ers ? validateScenario(extraRaw, ers) : null;
      if (ev?.ok && ev.scenario) extrasOk.push(ev.scenario);
      else extrasFailed = true;
    }
    if (extrasFailed) {
      // Keep the representable extras; only the unshowable ones are dropped,
      // and only once the user genuinely edits (protection until then).
      preservedExtras = extrasOk;
      importNotices.push('This link has extra plans this version cannot show yet.');
      protectedQuery = window.location.search;
      protectedEncoding = encodeScenarios([v.scenario, ...extrasOk]);
    } else {
      preservedExtras = extrasOk;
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
      const current = computed.validation.scenario;
      if (current && replacementQuery(window.location.search, [current, ...preservedExtras]) === null) return;
      hydrateFromLocation();
    };
    window.addEventListener('popstate', onPopstate);
    return () => window.removeEventListener('popstate', onPopstate);
  });

  function applyBadgeReset() {
    const current = computed.validation.scenario;
    if (!current) return;
    const r = resetToNewScope(current, { mintId: () => globalThis.crypto.randomUUID() });
    if (!r.ok) {
      importNotices = [...importNotices, 'Could not reset the counters. Please try again.'];
      return;
    }
    hydrate(r.scenario);
    guaranteeOverride = r.scenario.guaranteeMode === 'specific' || r.scenario.guaranteeMode === 'none' ? r.scenario.guaranteeMode : null;
    bannerIsCarried = false;
    importNotices = [];
    importBannerDismissed = true;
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
    bannerIsCarried = false;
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
      {#if anyDailyAssumed}
        <p class="field-hint">Daily pulls below include an assumed amount of Paid SQ. Enter your Paid SQ split to be sure.</p>
      {:else if anyDailyUsed}
        <p class="field-hint">Daily pulls below use your entered Paid SQ.</p>
      {/if}
    {:else if computed.resultError}
      <p class="field-error">{computed.resultError}</p>
    {:else}
      <HeadlineStrip text="Fill in the boxes to see your odds." />
    {/if}
  </section>

  {#if !importBannerDismissed && (importNotices.length > 0 || importedFromLink)}
    <!-- bannerIsCarried is set only by a successful carried import -->
    <div class="import-banner" role="status">
      <p><strong>You opened a shared plan.</strong></p>
      {#each [...new Set(importNotices.map(noticeText))] as line (line)}
        <p>{line}</p>
      {/each}
      {#if importedFromLink && importNotices.length === 0}
        <p>These settings came from the link.</p>
      {/if}
      {#if bannerIsCarried}
        <p>
          This link claims a carry-over from an earlier banner ({exceptionIdState}). We cannot check it from the link.
          The counts are used as entered.
        </p>
        <div class="chip-row">
          <button type="button" class="chip-btn" onclick={() => (importBannerDismissed = true)}>Keep as claimed</button>
          <button type="button" class="chip-btn" onclick={applyBadgeReset}>Reset counts to zero</button>
          <button type="button" class="chip-btn" onclick={resetToDefaults}>Start fresh</button>
        </div>
      {:else}
        <div class="chip-row">
          <button type="button" class="chip-btn" onclick={() => (importBannerDismissed = true)}>Keep this plan</button>
          <button type="button" class="chip-btn" onclick={resetToDefaults}>Start fresh</button>
        </div>
      {/if}
    </div>
  {/if}

  <div class="panels">
    <div class="panel-wide">
      <Panel title="Your plan">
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
              aria-describedby={descFor('custom-rate', false, !!fieldError('valuePerPull-invalid'))}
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
      <p class="field-hint">Rules checked on {ruleset.verifiedAsOf}</p>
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
          options={[{ value: 'done', label: 'Done' }, { value: 'remaining', label: 'Still needed' }]}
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
            hint={pityApplicable ? undefined : 'Not used here. No guaranteed copy applies in this mode/ruleset.'}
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
          <button type="button" class="chip-btn" disabled={!pityApplicable} onclick={() => adjustPity(-10)}>−10</button>
          <button type="button" class="chip-btn" disabled={!pityApplicable} onclick={() => adjustPity(-1)}>−1</button>
          <button type="button" class="chip-btn" disabled={!pityApplicable} onclick={() => adjustPity(1)}>+1</button>
          <button type="button" class="chip-btn" disabled={!pityApplicable} onclick={() => adjustPity(10)}>+10</button>
          <button type="button" class="chip-btn" disabled={!pityApplicable} onclick={resetPity}>Reset pity to 0</button>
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
        </div>
      </Panel>
    </div>

    <div class="panel-wide" id="odds">
      <Panel title="Your odds">
        {#if computed.result && computed.result.additionalCopies === 0}
          <p>You already have these copies. No more pulls are needed for this goal.</p>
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
          <Disclosure title="How this works">
            <ul class="assumption-list">
              <li>{ELEVEN_PULL_CAVEAT}</li>
              <li>{scopedConversionSentence(ruleset)}</li>
              {#if ticketEvidenceSentence(ruleset)}
                <li>{ticketEvidenceSentence(ruleset)}</li>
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
        {:else if computed.resultError}
          <p class="field-error">{computed.resultError}</p>
        {:else if computed.validation.errors.length > 0}
          <p>Fix these entries to see your odds:</p>
          <AssumptionList items={[...new Set(computed.validation.errors)].map(errorText)} />
        {/if}
        {#if computed.validation.scenario}
          <div class="share-row">
            <button type="button" class="copy-btn" onclick={copyLink}>{linkCopied ? 'Link copied' : 'Copy link'}</button>
            <p class="share-note">Anyone with this link can see these settings.</p>
          </div>
        {/if}
      </Panel>
    </div>

    {#if chartModel && chartSvg}
      <div class="panel-wide" id="chart">
        <Panel title="Your chance as pulls grow">
          <figure class="chart-figure">
            <div role="img" aria-label={chartModel.ariaLabel}>{@html chartSvg}</div>
          </figure>
          <ul class="chart-annotations">
            {#each chartModel.annotations as line (line)}
              <li>{line}</li>
            {/each}
          </ul>
          <p class="field-hint">The table above has the same numbers.</p>
        </Panel>
      </div>
    {/if}
  </div>
</div>
