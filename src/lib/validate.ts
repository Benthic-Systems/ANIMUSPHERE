import type { Ruleset, Scenario, ValidationResult } from './types';

// One pure validator gating UI entry AND URL import (plan §5).
// Input is never mutated; only decode-canonicalisations below may normalise, always with a notice.

const isSafeInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const hasControl = (s: string) => [...s].some((ch) => ch.charCodeAt(0) < 0x20 || ch.charCodeAt(0) === 0x7f);
const validId = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length >= 1 && v.trim().length <= 64 && !hasControl(v);

export function validateScenario(input: unknown, ruleset: Ruleset): ValidationResult {
  const notices: string[] = [];
  const errors: string[] = [];
  if (!isRecord(input)) return { ok: false, notices, errors: ['scenario-not-object'] };

  // Work on a deep clone; never mutate the caller's input.
  const s = structuredClone(input) as Record<string, any>;
  const err = (code: string) => errors.push(code);

  if (s.version !== 1) err('version-must-be-1');
  if (typeof s.rulesetId !== 'string' || s.rulesetId !== ruleset.id) err('unknown-rulesetId');
  if (s.kind !== 'currentLineup' && s.kind !== 'newLineup') err('kind-invalid');
  if (s.label !== undefined && typeof s.label !== 'string') err('label-invalid');

  // Target
  if (!isRecord(s.target)) err('target-missing');
  else {
    if (s.target.kind !== 'ssr-servant') err('target-kind-invalid');
    if (!isSafeInt(s.target.currentNP) || s.target.currentNP < 0 || s.target.currentNP > 5) err('currentNP-invalid');
    if (!isSafeInt(s.target.targetNP) || s.target.targetNP < 1 || s.target.targetNP > 5) err('targetNP-invalid');
    if (isSafeInt(s.target.currentNP) && isSafeInt(s.target.targetNP) && s.target.currentNP > s.target.targetNP) err('currentNP-gt-targetNP');
    const extra = s.target.extraCopiesBeyondNP5 ?? 0;
    s.target.extraCopiesBeyondNP5 = extra;
    if (!isSafeInt(extra) || extra < 0 || extra > 5) err('extraCopiesBeyondNP5-invalid');
    else if (extra !== 0 && s.target.targetNP !== 5) err('extraCopiesBeyondNP5-requires-targetNP5');
  }

  // Rate
  if (!isRecord(s.rate)) err('rate-missing');
  else {
    if (s.rate.source !== 'preset:solo-ssr' && s.rate.source !== 'custom') err('rate-source-invalid');
    if (typeof s.rate.valuePerPull !== 'number' || !Number.isFinite(s.rate.valuePerPull) || s.rate.valuePerPull < 0 || s.rate.valuePerPull > 1) err('valuePerPull-invalid');
    else if (s.rate.source === 'preset:solo-ssr' && s.rate.valuePerPull !== ruleset.rates.soloSSR) err('preset-rate-mismatch');
  }

  // Guarantee mode / opt-in typing
  if (!['specific', 'anyRateUp', 'none'].includes(s.guaranteeMode)) err('guaranteeMode-invalid');
  else if (!ruleset.supportedGuaranteeModes.includes(s.guaranteeMode)) err('guaranteeMode-unsupported');
  if (s.customGuaranteeOptIn !== undefined && typeof s.customGuaranteeOptIn !== 'boolean') err('customGuaranteeOptIn-not-boolean');
  const optInRequired = isRecord(s.rate) && s.rate.source === 'custom' && s.guaranteeMode !== 'none';
  if (s.customGuaranteeOptIn === true && !optInRequired) {
    notices.push('customGuaranteeOptIn-canonicalised-away');
    s.customGuaranteeOptIn = undefined;
  }

  // Counters
  if (!isRecord(s.counters)) err('counters-missing');
  else {
    if (typeof s.counters.guaranteeUsed !== 'boolean') err('guaranteeUsed-not-boolean');
    if (!isSafeInt(s.counters.bonusProgress) || s.counters.bonusProgress < 0 || s.counters.bonusProgress > 9) err('bonusProgress-invalid');
    // guaranteeUsed applicability canonicalisation comes FIRST (plan §5).
    if (s.counters.guaranteeUsed === true && !(ruleset.pity.repeatPolicy === 'once-per-lineup' && s.guaranteeMode === 'specific')) {
      s.counters.guaranteeUsed = false;
      notices.push('guaranteeUsed-canonicalised-false');
    }
    if (s.guaranteeMode === 'specific') {
      if (ruleset.pity.threshold === null || ruleset.pity.scope !== 'specific-target' || ruleset.pity.repeatPolicy === 'none') err('specific-requires-specific-target-pity');
      if (!isSafeInt(s.counters.pityDone) || ruleset.pity.threshold === null || s.counters.pityDone < 0 || s.counters.pityDone > ruleset.pity.threshold - 1) err('pityDone-invalid');
    } else if (s.guaranteeMode === 'none') {
      if (s.counters.pityDone !== 0) {
        s.counters.pityDone = 0;
        notices.push('pityDone-canonicalised-zero-no-guarantee');
      }
    }
    if (s.counters.guaranteeUsed === true) {
      if (s.counters.pityDone !== 0) {
        s.counters.pityDone = 0;
        notices.push('pity-done-canonicalised-guarantee-used');
      }
    }
  }

  // Scope
  if (!isRecord(s.scope)) err('scope-missing');
  else {
    for (const f of ['lineupId', 'pityScopeId', 'bonusScopeId', 'dailyScopeId', 'displayPeriodId'] as const) {
      if (!validId(s.scope[f])) err(`${f}-invalid`);
    }
    if (!['fresh', 'reset-new-scope', 'carried-exception'].includes(s.scope.transition as string)) err('transition-invalid');
    const hasException = typeof s.scope.continuityExceptionId === 'string' && s.scope.continuityExceptionId.length > 0;
    if (s.scope.transition === 'carried-exception' && !hasException) err('continuityExceptionId-required');
    if (s.scope.transition !== 'carried-exception' && s.scope.continuityExceptionId !== undefined) {
      // Present-but-empty is normalised by the codec; a real value here breaks the ⇔ rule.
      if (hasException) err('continuityExceptionId-forbidden');
      else s.scope.continuityExceptionId = undefined;
    }
    if (s.scope.transition === 'carried-exception' && hasException && isRecord(s.counters)) {
      const exception = ruleset.continuityExceptions.find((e) => e.id === s.scope.continuityExceptionId);
      if (!exception) {
        // Option B (v1): unknown exception ⇒ asserted import only, never verified.
        notices.push(`carried-exception-asserted:${s.scope.continuityExceptionId}`);
      } else {
        const preserved = new Set(exception.preservedCounters);
        if (!preserved.has('pity') && (s.counters.pityDone !== 0 || s.counters.guaranteeUsed !== false)) err('carried-nonpreserved-pity-not-canonical');
        if (!preserved.has('bonus') && s.counters.bonusProgress !== 0) err('carried-nonpreserved-bonus-not-canonical');
      }
    }
  }

  // Wallet / budget
  if (!isRecord(s.wallet)) err('wallet-missing');
  else {
    if (!isSafeInt(s.wallet.sq) || s.wallet.sq < 0) err('sq-invalid');
    if (!isSafeInt(s.wallet.tickets) || s.wallet.tickets < 0) err('tickets-invalid');
    if (s.wallet.paidSq !== undefined && (!isSafeInt(s.wallet.paidSq) || s.wallet.paidSq < 0 || (isSafeInt(s.wallet.sq) && s.wallet.paidSq > s.wallet.sq))) err('paidSq-invalid');
    if (s.wallet.plannedDailyPulls === undefined) s.wallet.plannedDailyPulls = 0;
    if (!isSafeInt(s.wallet.plannedDailyPulls) || s.wallet.plannedDailyPulls < 0) err('plannedDailyPulls-invalid');
    if (s.wallet.dailySlotsRemaining !== undefined && (!isSafeInt(s.wallet.dailySlotsRemaining) || s.wallet.dailySlotsRemaining < 0)) err('dailySlotsRemaining-invalid');
  }
  if (!isRecord(s.budget)) err('budget-missing');
  else if (s.budget.source === 'manualPulls') {
    if (!isSafeInt(s.budget.manualPulls) || s.budget.manualPulls < 0) err('manualPulls-invalid');
  } else if (s.budget.source === 'wallet') {
    if (s.budget.manualPulls !== undefined) err('manualPulls-forbidden-in-wallet-mode');
  } else err('budget-source-invalid');
  if (s.spendPolicy !== 'ticketsFirst') err('spendPolicy-invalid');
  if (s.endsOn !== undefined && typeof s.endsOn !== 'string') err('endsOn-invalid');

  if (errors.length > 0) return { ok: false, notices, errors };
  return { ok: true, scenario: s as Scenario, notices, errors };
}
