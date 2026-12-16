import type { Ruleset, Scenario, ValidationResult } from './types';

// One pure validator gating UI entry AND URL import (plan §5).
// Input is never mutated. The scenario is rebuilt field-by-field (whitelist):
// unknown fields are dropped with a notice, never retained — a stored
// `additionalCopies` therefore cannot survive validation. Only the listed
// canonicalisations may normalise, always with a notice.

type Rec = Record<string, unknown>;
const isRecord = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const isSafeInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);
const CONTROL_RE = /[\u0000-\u001F\u007F-\u009F]/;
const validId = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length >= 1 && v.trim().length <= 64 && !CONTROL_RE.test(v);

export function validateScenario(input: unknown, ruleset: Ruleset): ValidationResult {
  const notices: string[] = [];
  const errors: string[] = [];
  const err = (code: string) => errors.push(code);

  // Ruleset guard: a malformed ruleset object is an error result, never a throw.
  if (
    !isRecord(ruleset) ||
    !isRecord((ruleset as Rec).pity) ||
    !Array.isArray((ruleset as Rec).supportedGuaranteeModes) ||
    !isRecord((ruleset as Rec).cost) ||
    !isRecord((ruleset as Rec).rates)
  ) {
    return { ok: false, notices, errors: ['ruleset-malformed'] };
  }
  if (!isRecord(input)) return { ok: false, notices, errors: ['scenario-not-object'] };
  const s = input;

  const dropUnknown = (obj: Rec, allowed: readonly string[], path: string) => {
    for (const k of Object.keys(obj)) {
      if (!allowed.includes(k)) notices.push(`unknown-field-dropped:${path}${k}`);
    }
  };
  dropUnknown(s, ['version', 'kind', 'label', 'target', 'rate', 'guaranteeMode', 'customGuaranteeOptIn', 'counters', 'scope', 'wallet', 'budget', 'spendPolicy', 'rulesetId', 'endsOn'], '');

  const target = isRecord(s.target) ? s.target : undefined;
  const rate = isRecord(s.rate) ? s.rate : undefined;
  const counters = isRecord(s.counters) ? s.counters : undefined;
  const scope = isRecord(s.scope) ? s.scope : undefined;
  const wallet = isRecord(s.wallet) ? s.wallet : undefined;
  const budget = isRecord(s.budget) ? s.budget : undefined;
  if (target) dropUnknown(target, ['kind', 'currentNP', 'targetNP', 'extraCopiesBeyondNP5'], 'target.');
  if (rate) dropUnknown(rate, ['source', 'valuePerPull'], 'rate.');
  if (counters) dropUnknown(counters, ['pityDone', 'bonusProgress', 'guaranteeUsed'], 'counters.');
  if (scope) dropUnknown(scope, ['lineupId', 'pityScopeId', 'bonusScopeId', 'dailyScopeId', 'displayPeriodId', 'transition', 'continuityExceptionId'], 'scope.');
  if (wallet) dropUnknown(wallet, ['sq', 'paidSq', 'tickets', 'plannedDailyPulls', 'dailySlotsRemaining'], 'wallet.');
  if (budget) dropUnknown(budget, ['source', 'manualPulls'], 'budget.');

  if (s.version !== 1) err('version-must-be-1');
  if (typeof s.rulesetId !== 'string' || s.rulesetId !== ruleset.id) err('unknown-rulesetId');
  if (s.kind !== 'currentLineup' && s.kind !== 'newLineup') err('kind-invalid');
  if (s.label !== undefined && typeof s.label !== 'string') err('label-invalid');
  if (s.endsOn !== undefined && typeof s.endsOn !== 'string') err('endsOn-invalid');
  if (s.spendPolicy !== 'ticketsFirst') err('spendPolicy-invalid');

  // Target
  if (!target) err('target-missing');
  else {
    if (target.kind !== 'ssr-servant') err('target-kind-invalid');
    if (!isSafeInt(target.currentNP) || target.currentNP < 0 || target.currentNP > 5) err('currentNP-invalid');
    if (!isSafeInt(target.targetNP) || target.targetNP < 1 || target.targetNP > 5) err('targetNP-invalid');
    if (isSafeInt(target.currentNP) && isSafeInt(target.targetNP) && target.currentNP > target.targetNP) err('currentNP-gt-targetNP');
    const extra = target.extraCopiesBeyondNP5 ?? 0;
    if (!isSafeInt(extra) || extra < 0 || extra > 5) err('extraCopiesBeyondNP5-invalid');
    else if (extra !== 0 && target.targetNP !== 5) err('extraCopiesBeyondNP5-requires-targetNP5');
  }

  // Rate
  if (!rate) err('rate-missing');
  else {
    if (rate.source !== 'preset:solo-ssr' && rate.source !== 'custom') err('rate-source-invalid');
    if (typeof rate.valuePerPull !== 'number' || !Number.isFinite(rate.valuePerPull) || rate.valuePerPull < 0 || rate.valuePerPull > 1) err('valuePerPull-invalid');
    else if (rate.source === 'preset:solo-ssr' && rate.valuePerPull !== ruleset.rates.soloSSR) err('preset-rate-mismatch');
  }

  // Guarantee mode + opt-in (both directions of the iff are enforced).
  const guaranteeMode = s.guaranteeMode;
  if (!['specific', 'anyRateUp', 'none'].includes(guaranteeMode as string)) err('guaranteeMode-invalid');
  else if (!ruleset.supportedGuaranteeModes.includes(guaranteeMode as Scenario['guaranteeMode'])) err('guaranteeMode-unsupported');
  if (s.customGuaranteeOptIn !== undefined && typeof s.customGuaranteeOptIn !== 'boolean') err('customGuaranteeOptIn-not-boolean');
  const optInRequired = !!rate && rate.source === 'custom' && guaranteeMode !== 'none';
  let customGuaranteeOptIn: boolean | undefined;
  if (optInRequired) {
    if (s.customGuaranteeOptIn !== true) err('customGuaranteeOptIn-required');
    else customGuaranteeOptIn = true;
  } else if (s.customGuaranteeOptIn !== undefined) {
    notices.push('customGuaranteeOptIn-canonicalised-away');
  }

  // Counters. pityDone is type/range-checked BEFORE any canonicalisation, so
  // malformed values reject in every mode (canonicalisation only ever turns a
  // well-formed counter to 0).
  if (!counters) err('counters-missing');
  let pityDone = counters?.pityDone;
  let bonusProgress = counters?.bonusProgress;
  let guaranteeUsed = counters?.guaranteeUsed;
  // Raw (pre-canonicalisation) values feed the carried-exception check below.
  const rawPityDone = pityDone;
  if (counters) {
    if (typeof guaranteeUsed !== 'boolean') err('guaranteeUsed-not-boolean');
    if (!isSafeInt(bonusProgress) || bonusProgress < 0 || bonusProgress > 9) err('bonusProgress-invalid');
    if (!isSafeInt(pityDone) || pityDone < 0) err('pityDone-invalid');
    // guaranteeUsed applicability canonicalisation FIRST (plan §5).
    if (guaranteeUsed === true && !(ruleset.pity.repeatPolicy === 'once-per-lineup' && guaranteeMode === 'specific')) {
      guaranteeUsed = false;
      notices.push('guaranteeUsed-canonicalised-false');
    }
    if (guaranteeMode === 'none' && isSafeInt(pityDone) && pityDone !== 0) {
      pityDone = 0;
      notices.push('pityDone-canonicalised-zero-no-guarantee');
    }
    if (guaranteeMode === 'specific') {
      if (ruleset.pity.threshold === null || ruleset.pity.scope !== 'specific-target' || ruleset.pity.repeatPolicy === 'none') err('specific-requires-specific-target-pity');
      if (!isSafeInt(pityDone) || ruleset.pity.threshold === null || pityDone < 0 || pityDone > ruleset.pity.threshold - 1) err('pityDone-invalid');
    }
    if (guaranteeUsed === true && pityDone !== 0) {
      pityDone = 0;
      notices.push('pity-done-canonicalised-guarantee-used');
    }
  }

  // Scope (IDs stored trimmed — padded/unpadded spellings are the same group).
  if (!scope) err('scope-missing');
  let continuityExceptionId: string | undefined;
  if (scope) {
    for (const f of ['lineupId', 'pityScopeId', 'bonusScopeId', 'dailyScopeId', 'displayPeriodId'] as const) {
      if (!validId(scope[f])) err(`${f}-invalid`);
    }
    const transition = scope.transition;
    if (!['fresh', 'reset-new-scope', 'carried-exception'].includes(transition as string)) err('transition-invalid');
    if (scope.continuityExceptionId !== undefined && !validId(scope.continuityExceptionId)) err('continuityExceptionId-invalid');
    const hasException = validId(scope.continuityExceptionId);
    if (transition === 'carried-exception' && !hasException) err('continuityExceptionId-required');
    if (transition !== 'carried-exception' && hasException) err('continuityExceptionId-forbidden');
    if (hasException) continuityExceptionId = (scope.continuityExceptionId as string).trim();

    if (transition === 'carried-exception' && hasException) {
      const exception = ruleset.continuityExceptions.find((e) => e.id === continuityExceptionId);
      if (!exception) {
        // Option B (v1): unknown exception ⇒ asserted import only, never verified.
        notices.push(`carried-exception-asserted:${continuityExceptionId}`);
      } else {
        const preserved = new Set(exception.preservedCounters);
        // Precedence (documented in docs/contracts.md): the carried check sees
        // pityDone BEFORE the none-mode canonicalisation above, so mode toggling
        // cannot rescue a non-preserved carried counter. guaranteeUsed uses its
        // post-applicability-canonicalisation value.
        if (!preserved.has('pity') && (rawPityDone !== 0 || guaranteeUsed !== false)) err('carried-nonpreserved-pity-not-canonical');
        if (!preserved.has('bonus') && bonusProgress !== 0) err('carried-nonpreserved-bonus-not-canonical');
      }
    }
  }

  // Wallet / budget
  if (!wallet) err('wallet-missing');
  if (wallet) {
    if (!isSafeInt(wallet.sq) || wallet.sq < 0) err('sq-invalid');
    if (!isSafeInt(wallet.tickets) || wallet.tickets < 0) err('tickets-invalid');
    if (wallet.paidSq !== undefined && (!isSafeInt(wallet.paidSq) || wallet.paidSq < 0 || (isSafeInt(wallet.sq) && wallet.paidSq > wallet.sq))) err('paidSq-invalid');
    if (wallet.plannedDailyPulls !== undefined && (!isSafeInt(wallet.plannedDailyPulls) || wallet.plannedDailyPulls < 0)) err('plannedDailyPulls-invalid');
    if (wallet.dailySlotsRemaining !== undefined && (!isSafeInt(wallet.dailySlotsRemaining) || wallet.dailySlotsRemaining < 0)) err('dailySlotsRemaining-invalid');
  }
  if (!budget) err('budget-missing');
  else if (budget.source === 'manualPulls') {
    if (!isSafeInt(budget.manualPulls) || budget.manualPulls < 0) err('manualPulls-invalid');
  } else if (budget.source === 'wallet') {
    if (budget.manualPulls !== undefined) err('manualPulls-forbidden-in-wallet-mode');
  } else err('budget-source-invalid');

  if (errors.length > 0) return { ok: false, notices, errors };

  const scenario: Scenario = {
    version: 1,
    kind: s.kind as Scenario['kind'],
    ...(s.label !== undefined ? { label: s.label as string } : {}),
    target: {
      kind: 'ssr-servant',
      currentNP: target!.currentNP as number,
      targetNP: target!.targetNP as number,
      extraCopiesBeyondNP5: (target!.extraCopiesBeyondNP5 ?? 0) as number,
    },
    rate: { source: rate!.source as Scenario['rate']['source'], valuePerPull: rate!.valuePerPull as number },
    guaranteeMode: guaranteeMode as Scenario['guaranteeMode'],
    ...(customGuaranteeOptIn !== undefined ? { customGuaranteeOptIn } : {}),
    counters: {
      pityDone: pityDone as number,
      bonusProgress: bonusProgress as number,
      guaranteeUsed: guaranteeUsed as boolean,
    },
    scope: {
      lineupId: (scope!.lineupId as string).trim(),
      pityScopeId: (scope!.pityScopeId as string).trim(),
      bonusScopeId: (scope!.bonusScopeId as string).trim(),
      dailyScopeId: (scope!.dailyScopeId as string).trim(),
      displayPeriodId: (scope!.displayPeriodId as string).trim(),
      transition: scope!.transition as Scenario['scope']['transition'],
      ...(continuityExceptionId !== undefined ? { continuityExceptionId } : {}),
    },
    wallet: {
      sq: wallet!.sq as number,
      ...(wallet!.paidSq !== undefined ? { paidSq: wallet!.paidSq as number } : {}),
      tickets: wallet!.tickets as number,
      plannedDailyPulls: (wallet!.plannedDailyPulls ?? 0) as number,
      ...(wallet!.dailySlotsRemaining !== undefined ? { dailySlotsRemaining: wallet!.dailySlotsRemaining as number } : {}),
    },
    budget:
      budget!.source === 'manualPulls'
        ? { source: 'manualPulls', manualPulls: budget!.manualPulls as number }
        : { source: 'wallet' },
    spendPolicy: 'ticketsFirst',
    rulesetId: s.rulesetId as string,
    ...(s.endsOn !== undefined ? { endsOn: s.endsOn as string } : {}),
  };
  return { ok: true, scenario, notices, errors };
}
