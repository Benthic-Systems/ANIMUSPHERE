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
  let copied = $state(false);
  let liveText = $state('');

  const parseIntStrict = (v: string): number => (/^\d+$/.test(v.trim()) ? Number(v.trim()) : NaN);
  const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

  const ruleset = $derived(getRuleset(regionId) ?? RULESETS[0]);
  const threshold = $derived(ruleset.pity.threshold ?? 0);
  const guaranteeMode = $derived(rateMode === 'preset' ? 'specific' : hypothetical ? 'specific' : 'none');
  const pityApplicable = $derived(guaranteeMode === 'specific' && ruleset.pity.repeatPolicy === 'repeatable');
  const effectivePityMode = $derived(pityApplicable ? pityMode : 'done');

  const rateValue = $derived.by(() => {
    if (rateMode === 'preset') return ruleset.rates.soloSSR;
    const pct = Number(customRateStr);
    return Number.isFinite(pct) && customRateStr.trim() !== '' ? pct / 100 : NaN;
  });
  const customPct = $derived(rateMode === 'custom' ? Number(customRateStr) : NaN);

  function buildScenarioInput(): Scenario {
    const pityDone =
      effectivePityMode === 'done' ? parseIntStrict(pityDoneStr) : threshold - parseIntStrict(remainingStr);
    const rateSource = rateMode === 'preset' ? 'preset:solo-ssr' : 'custom';
    return {
      version: 1,
      kind: 'currentLineup',
      target: { kind: 'ssr-servant', currentNP, targetNP, extraCopiesBeyondNP5: extraCopies },
      rate: { source: rateSource, valuePerPull: rateValue },
      guaranteeMode,
      ...(rateMode === 'custom' && hypothetical ? { customGuaranteeOptIn: true } : {}),
      counters: { pityDone, bonusProgress: parseIntStrict(bonusStr), guaranteeUsed: false },
      scope: {
        lineupId: scopeIds.lineup,
        pityScopeId: scopeIds.pity,
        bonusScopeId: scopeIds.bonus,
        dailyScopeId: scopeIds.daily,
        displayPeriodId: scopeIds.period,
        transition: 'fresh',
      },
      wallet: {
        sq: parseIntStrict(sqStr),
        ...(paidKnown ? { paidSq: parseIntStrict(paidSqStr) } : {}),
        tickets: parseIntStrict(ticketsStr),
        plannedDailyPulls: parseIntStrict(plannedDailyStr),
        ...(slotsKnown ? { dailySlotsRemaining: parseIntStrict(dailySlotsStr) } : {}),
      },
      budget: budgetMode === 'manualPulls' ? { source: 'manualPulls', manualPulls: parseIntStrict(manualPullsStr) } : { source: 'wallet' },
      spendPolicy: 'ticketsFirst',
      rulesetId: regionId,
    } as Scenario;
  }

  const computed = $derived.by(() => {
    const input = buildScenarioInput();
    const validation = validateScenario(input, ruleset);
    let result: AssembledResult | null = null;
    let resultError: string | null = null;
    if (validation.ok && validation.scenario) {
      try {
        result = buildResult(validation.scenario, ruleset, { validationNotices: validation.notices });
      } catch (e) {
        resultError = e instanceof Error ? e.message : 'Calculation could not complete for these inputs.';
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
      'pityDone-invalid': `Enter a whole number of pulls already done, from 0 up to one less than the guarantee (${threshold}). If you have done the full count, the guaranteed copy should already have triggered — check Summon History.`,
      'bonusProgress-invalid': 'Bonus progress must be a whole number from 0 to 9.',
      'sq-invalid': 'Saint Quartz must be a whole number of 0 or more.',
      'tickets-invalid': 'Tickets must be a whole number of 0 or more.',
      'paidSq-invalid': 'Paid SQ must be a whole number, and cannot exceed your total SQ.',
      'plannedDailyPulls-invalid': 'Planned daily pulls must be a whole number of 0 or more.',
      'dailySlotsRemaining-invalid': 'Remaining daily opportunities must be a whole number of 0 or more.',
      'manualPulls-invalid': 'Manual pulls must be a whole number of 0 or more.',
      'valuePerPull-invalid': 'Enter the rate as a percentage between 0 and 100.',
      'customGuaranteeOptIn-required': 'Tick the hypothetical-guarantee box, or turn the guarantee off for custom rates.',
    };
    return map[code] ?? 'Check this field and try again.';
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
      remainingStr = String(Math.min(Math.max(base + delta, 0), threshold));
    }
  }
  function resetPity() {
    pityDoneStr = '0';
    if (threshold > 0) remainingStr = String(threshold);
  }
  function jumpRemaining(chunk: number) {
    const cur = parseIntStrict(remainingStr);
    const base = Number.isFinite(cur) ? cur : threshold;
    remainingStr = String(Math.min(Math.max(base + chunk, 0), threshold));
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
    const rows: Row[] = r.inverseByQuantile.map((item) => {
      const b = item.breakdown;
      let subtext: string | undefined;
      if (b && b.ticketsUsed > 0 && Number.isFinite(ticketTotal) && b.ticketsUsed < ticketTotal) {
        subtext = `uses ${fmt(b.ticketsUsed)} of your ${fmt(ticketTotal)} tickets`;
      } else if (b?.dailyAssumesPaidSq) {
        subtext = 'incl. assumed Paid SQ';
      }
      return {
        label: labels[item.q] ?? `${item.q * 100}%`,
        pulls: item.pulls === null ? '—' : fmt(item.pulls),
        sq: b === null ? '—' : `${fmt(b.sqSpent)} SQ`,
        subtext,
      };
    });
    rows.push({
      label: 'Expected average',
      pulls: r.expectedPulls === null ? '—' : fmt(r.expectedPulls),
      sq: r.expectedBreakdown === null ? '—' : `${fmt(r.expectedBreakdown.sqSpent)} SQ`,
      subtext: 'long-run average, not a typical banner',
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
        subtext: 'later copies: no finite guarantee',
        kind: 'guarantee',
      });
    } else {
      rows.push({ label: 'No finite guarantee', pulls: '—', sq: '—', kind: 'guarantee' });
    }
    return rows;
  });

  const sqHeader = $derived.by(() => {
    const median = computed.result?.inverseByQuantile.find((x) => x.q === 0.5);
    const n = median?.breakdown?.ticketsUsed ?? parseIntStrict(ticketsStr) ?? 0;
    const within = Number.isFinite(n) ? n : 0;
    return `SQ still needed (after using your ${fmt(within)} tickets first)`;
  });

  const assumptionDisplayLines = $derived(
    computed.result ? assumptionLines(computed.result.assumptionsApplied, ruleset) : [],
  );

  const shortfallText = $derived.by(() => {
    const r = computed.result;
    if (!r || budgetMode !== 'wallet') return null;
    const walletSq = parseIntStrict(sqStr);
    const ninety = r.inverseByQuantile.find((x) => x.q === 0.9);
    if (!ninety?.breakdown || !Number.isFinite(walletSq) || ninety.breakdown.sqSpent <= walletSq) return null;
    return `Your entered SQ (${fmt(walletSq)}) is short of the ${fmt(ninety.breakdown.sqSpent)} SQ needed at the 90% planning point.`;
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
    currentNP = s.target.currentNP;
    targetNP = s.target.targetNP;
    extraCopies = s.target.extraCopiesBeyondNP5 ?? 0;
    pityDoneStr = String(s.counters.pityDone);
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
    const { scenarios } = decodeScenarios(window.location.search);
    for (const raw of scenarios) {
      const rid = (raw as { rulesetId?: string })?.rulesetId;
      const rs = rid ? getRuleset(rid) : undefined;
      if (rs) {
        const v = validateScenario(raw, rs);
        if (v.ok && v.scenario) {
          hydrate(v.scenario);
          break;
        }
      }
    }
    if (threshold > 0 && remainingStr === '') remainingStr = String(threshold);
  });

  $effect(() => {
    // Keep the remaining-mode field in sync when the ruleset changes.
    if (remainingStr === '') remainingStr = String(threshold);
    if (targetNP < currentNP) targetNP = currentNP;
    if (targetNP < 5) extraCopies = 0;
    scopeIds.lineup = `${regionId}-solo-ssr`;
  });
</script>

<div class="calculator" style="min-height: var(--scaffold-height)">
  <div aria-live="polite" class="visually-hidden">{liveText}</div>

  <section aria-label="Headline">
    {#if computed.result}
      <HeadlineStrip text={stripText} />
      <p class="wallet-readout tnum">{readoutText}</p>
      {#if computed.result.forward?.dailyAssumesPaidSq}
        <p class="field-hint">Daily-pull results include an assumed amount of Paid SQ — enter your Paid SQ split to label them feasible.</p>
      {:else if computed.result.forward && computed.result.forward.dailyPullsUsed > 0}
        <p class="field-hint">Daily-pull results are feasible from your entered Paid SQ.</p>
      {/if}
    {:else if computed.resultError}
      <p class="field-error" role="alert">Calculation could not complete: {computed.resultError}</p>
    {:else}
      <HeadlineStrip text="Enter your banner and resources to see your odds." />
    {/if}
  </section>

  <div class="panels">
    <Panel title="Server and rate">
      <SegmentedControl
        label="Server"
        options={[{ value: NA_ID, label: 'North America' }, { value: JP_ID, label: 'Japan' }]}
        value={regionId}
        onChange={(v) => (regionId = v)}
      />
      <div class="radio-cards" role="radiogroup" aria-label="Rate">
        <RadioCard
          selected={rateMode === 'preset'}
          title="Featured SSR, solo rate-up"
          description={`${ruleset.rates.soloSSR * 100}% ≈ 1 in ${Math.round(1 / ruleset.rates.soloSSR)} pulls`}
          onSelect={() => (rateMode = 'preset')}
        />
        <RadioCard
          selected={rateMode === 'custom'}
          title="Custom rate"
          description="From this banner's Summon Details"
          onSelect={() => (rateMode = 'custom')}
        />
      </div>
      {#if rateMode === 'custom'}
        <Field label="Custom rate %" id="custom-rate" hint="The guarantee is off by default for custom rates." error={fieldError('valuePerPull-invalid')}>
          <input id="custom-rate" type="text" inputmode="decimal" bind:value={customRateStr} placeholder="0.8" aria-describedby="custom-rate-hint" />
        </Field>
        {#if Number.isFinite(customPct) && customPct > 1}
          <p class="field-hint" role="alert">
            That is over 1% — more likely a decimal slip than a banner rate.
            <button type="button" class="chip-btn" onclick={() => (customRateStr = String(customPct / 10))}>Use {customPct / 10}%</button>
            <button type="button" class="chip-btn" onclick={() => (customRateStr = String(customPct / 100))}>Use {customPct / 100}%</button>
          </p>
        {/if}
        <label class="checkbox-row">
          <input type="checkbox" bind:checked={hypothetical} />
          Apply a hypothetical hard guarantee at my request (may not match any real banner)
        </label>
        <p class="field-hint">{customModeWarning(hypothetical)}</p>
      {/if}
      <p class="field-hint">Rules verified as of {ruleset.verifiedAsOf} · effective {ruleset.effectiveFrom.slice(0, 10)}</p>
    </Panel>

    <Panel title="Target copies">
      <Stepper label="Copies already owned" value={currentNP} min={0} max={5} onChange={(n) => (currentNP = n)} />
      <Stepper label="Target copies (NP level)" value={targetNP} min={1} max={5} onChange={(n) => (targetNP = n)} />
      {#if targetNP === 5}
        <Stepper label="Extra copies beyond NP5" value={extraCopies} min={0} max={5} onChange={(n) => (extraCopies = n)} />
        <p class="field-hint">Copies past NP5 are duplicates, not a higher NP level.</p>
      {/if}
    </Panel>

    <Panel title="Pity counter and bonus">
      {#if pityApplicable}
        <SegmentedControl
          label="Pity entry"
          options={[{ value: 'done', label: 'Pulls done' }, { value: 'remaining', label: 'Pulls remaining until guaranteed' }]}
          value={effectivePityMode}
          onChange={(v) => (pityMode = v as 'done' | 'remaining')}
        />
      {/if}
      {#if effectivePityMode === 'done'}
        <Field
          label="Pulls done on this banner/lineup since the featured SSR last appeared"
          id="pity-done"
          hint={pityApplicable
            ? 'Off-rate SSRs do not reset this counter. Rotating lineups reset it when the lineup changes. Check Summon History on the banner screen.'
            : 'No target-specific hard guarantee applies in this mode — there is no finite pulls-remaining value.'}
          error={fieldError('pityDone-invalid')}
        >
          <input id="pity-done" type="text" inputmode="numeric" bind:value={pityDoneStr} aria-describedby="pity-done-hint" />
        </Field>
      {:else}
        <Field
          label="Pulls remaining until guaranteed"
          id="pity-remaining"
          hint="Converted to pulls done for you. Off-rate SSRs do not reset the counter; rotating lineups reset it when the lineup changes."
          error={fieldError('pityDone-invalid')}
        >
          <input id="pity-remaining" type="text" inputmode="numeric" bind:value={remainingStr} aria-describedby="pity-remaining-hint" />
        </Field>
      {/if}
      {#if pityApplicable && effectivePityMode === 'done' && parseIntStrict(pityDoneStr) >= 0}
        <p class="field-hint tnum">{fmt(parseIntStrict(pityDoneStr))} done → {fmt(threshold - parseIntStrict(pityDoneStr))} to go (the final guaranteed pull).</p>
      {/if}
      <div class="chip-row" aria-label="Pity quick adjustments">
        <button type="button" class="chip-btn" onclick={() => adjustPity(-10)}>−10</button>
        <button type="button" class="chip-btn" onclick={() => adjustPity(-1)}>−1</button>
        <button type="button" class="chip-btn" onclick={() => adjustPity(1)}>+1</button>
        <button type="button" class="chip-btn" onclick={() => adjustPity(10)}>+10</button>
        <button type="button" class="chip-btn" onclick={resetPity}>Reset pity to 0</button>
      </div>
      <p class="field-hint">“Reset pity to 0” changes only the pity count — it does not record a copy you own. Update “Copies already owned” separately when you pull the featured Servant.</p>
      <Field label="Bonus progress (pulls toward the next +1 bonus)" id="bonus-progress" error={fieldError('bonusProgress-invalid')}>
        <input id="bonus-progress" type="text" inputmode="numeric" bind:value={bonusStr} />
      </Field>
    </Panel>

    <Panel title="Resources">
      <SegmentedControl
        label="Counting from"
        options={[{ value: 'wallet', label: 'My wallet' }, { value: 'manualPulls', label: 'Manual pulls' }]}
        value={budgetMode}
        onChange={(v) => (budgetMode = v as 'wallet' | 'manualPulls')}
      />
      <fieldset class="fieldset" disabled={budgetMode !== 'wallet'}>
        <div class="wallet-grid">
          <Field label="Saint Quartz (total)" id="sq" error={fieldError('sq-invalid')}>
            <input id="sq" type="text" inputmode="numeric" bind:value={sqStr} />
          </Field>
          <Field label="Summon tickets" id="tickets" error={fieldError('tickets-invalid')}>
            <input id="tickets" type="text" inputmode="numeric" bind:value={ticketsStr} />
          </Field>
        </div>
        <label class="checkbox-row">
          <input type="checkbox" bind:checked={paidKnown} />
          I know how much of my SQ is Paid SQ
        </label>
        <Field label="Paid SQ (subset of total)" id="paid-sq" error={paidKnown ? fieldError('paidSq-invalid') : undefined}>
          <input id="paid-sq" type="text" inputmode="numeric" bind:value={paidSqStr} disabled={!paidKnown} />
        </Field>
        <Field
          label="Daily 1× Paid SQ pulls remaining (from now on)"
          id="planned-daily"
          hint="Count each remaining daily 1× opportunity once. Don't count an opportunity you have already used — that pull is already in your pity count above and its Paid SQ is already spent. Normally there is one per reset period. On a JP lineup-change day there can be two on the same calendar date: the 00:00 fragment and the 04:00 slot. Count each that still remains — e.g. if you used the 00:00 fragment but not the 04:00 slot, count 1 for that date; if both remain, count 2; if both are used, count 0 for that date."
          error={fieldError('plannedDailyPulls-invalid')}
        >
          <input id="planned-daily" type="text" inputmode="numeric" bind:value={plannedDailyStr} aria-describedby="planned-daily-hint" />
        </Field>
        <label class="checkbox-row">
          <input type="checkbox" bind:checked={slotsKnown} />
          Limit by remaining daily opportunities
        </label>
        <Field
          label="Daily 1× Paid SQ opportunities remaining"
          id="daily-slots"
          hint="Count each remaining opportunity once, exactly as above: still-unused counts 1, already-used counts 0. On a JP lineup-change day count the 00:00 fragment and the 04:00 slot separately (2 if both remain, 1 if only one remains, 0 if both were used)."
          error={slotsKnown ? fieldError('dailySlotsRemaining-invalid') : undefined}
        >
          <input id="daily-slots" type="text" inputmode="numeric" bind:value={dailySlotsStr} disabled={!slotsKnown} aria-describedby="daily-slots-hint" />
        </Field>
      </fieldset>
      {#if budgetMode === 'manualPulls'}
        <Field label="Pulls available" id="manual-pulls" error={fieldError('manualPulls-invalid')}>
          <input id="manual-pulls" type="text" inputmode="numeric" bind:value={manualPullsStr} />
        </Field>
      {/if}
    </Panel>

    <div class="panel-wide" id="odds">
      <Panel title="Odds">
        {#if computed.result && computed.result.additionalCopies === 0}
          <p>You already own the copies you are tracking — no further pulls are needed for this target.</p>
        {:else if computed.result}
          <Badge text={VALIDITY_CHIP} />
          <DataTable {sqHeader} rows={tableRows} />
          {#if shortfallText}
            <p class="shortfall">{shortfallText}</p>
          {/if}
          <p class="table-footnote">SQ uses optimal packaging: your tickets and planned daily pulls first, then additional summons at the standard SQ price.</p>
          <AssumptionList items={assumptionDisplayLines} />
          <Disclosure title="Full model and assumptions">
            <p>{ELEVEN_PULL_CAVEAT}</p>
            <p>{scopedConversionSentence(ruleset)}</p>
            {#if ticketEvidenceSentence(ruleset)}
              <p>{ticketEvidenceSentence(ruleset)}</p>
            {/if}
            <p>Daily 1× Paid SQ pulls count toward pity and never advance the +1 bonus. The daily counter resets once per lineup per game day, and normally resets when the lineup changes; carry across periods is not modelled here.</p>
            <p>Summon History on the banner screen shows your count toward the guarantee (past 60 days, up to 500 items per history, unavailable after the banner ends). Users with older pulls or ended banners need their own records.</p>
          </Disclosure>
          <FooterNote text="Estimates from your entered counters at the modelled rate — verify rates and guarantee rules in this banner's Summon Details." />
          <button type="button" class="copy-btn" onclick={copyShareText}>
            {copied ? 'Copied' : 'Copy scenario as text'}
          </button>
        {:else if computed.validation.errors.length > 0}
          <p role="alert">Some entries need attention before odds can be calculated:</p>
          <AssumptionList items={[...new Set(computed.validation.errors)].map(errorText)} />
        {/if}
      </Panel>
    </div>
  </div>
</div>
