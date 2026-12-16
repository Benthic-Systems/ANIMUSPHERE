import type { Ruleset } from './types';

// Exact-key-whitelist validation for ruleset seed objects (plan §7).
// A deliberately corrupted seed (e.g. applicability `from`/`to` instead of
// `fromDisplayPeriodIds`/`toDisplayPeriodIds`) must fail.

const RULESET_KEYS = ['id', 'region', 'effectiveFrom', 'verifiedAsOf', 'sourceUrls', 'pity', 'supportedGuaranteeModes', 'rates', 'cost', 'continuityDefaults', 'continuityExceptions'];
const PITY_KEYS = ['threshold', 'repeatPolicy', 'scope'];
const RATES_KEYS = ['soloSSR'];
const COST_KEYS = ['singleSQ', 'multi', 'ticketAdvancesBonus', 'ticketAdvancesBonusEvidence', 'dailyCountsToBonus', 'dailyCostsPaidSQ', 'dailyCountsToPity'];
const MULTI_KEYS = ['pulls', 'sq'];
const DEFAULTS_KEYS = ['pity', 'bonus', 'daily'];
const EXCEPTION_KEYS = ['id', 'sourceUrls', 'preservedCounters', 'applicability'];
const APPLICABILITY_KEYS = ['campaignIds', 'event', 'lineupIds', 'requireSameLineupId', 'fromDisplayPeriodIds', 'toDisplayPeriodIds'];

function checkKeys(obj: unknown, allowed: string[], required: string[], path: string, errors: string[]) {
  if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) {
    errors.push(`${path}: not-an-object`);
    return;
  }
  const keys = Object.keys(obj);
  for (const k of keys) if (!allowed.includes(k)) errors.push(`${path}: unknown-key ${k}`);
  for (const k of required) if (!keys.includes(k)) errors.push(`${path}: missing-key ${k}`);
}

export function validateRulesetSeed(seed: unknown): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  checkKeys(seed, RULESET_KEYS, RULESET_KEYS, 'ruleset', errors);
  if (errors.length > 0 && (typeof seed !== 'object' || seed === null)) return { ok: false, errors };
  const r = seed as Record<string, any>;
  checkKeys(r.pity, PITY_KEYS, PITY_KEYS, 'pity', errors);
  checkKeys(r.rates, RATES_KEYS, RATES_KEYS, 'rates', errors);
  checkKeys(r.cost, COST_KEYS, COST_KEYS, 'cost', errors);
  if (r.cost && typeof r.cost === 'object') checkKeys(r.cost.multi, MULTI_KEYS, MULTI_KEYS, 'cost.multi', errors);
  checkKeys(r.continuityDefaults, DEFAULTS_KEYS, DEFAULTS_KEYS, 'continuityDefaults', errors);

  // Value invariants (plan §5): keys alone are not a valid seed.
  const nonEmptyStr = (v: unknown) => typeof v === 'string' && v.length > 0;
  for (const f of ['id', 'region', 'effectiveFrom', 'verifiedAsOf']) {
    if (!nonEmptyStr(r[f])) errors.push(`${f}: not-non-empty-string`);
  }
  if (!Array.isArray(r.sourceUrls) || !r.sourceUrls.every((u: unknown) => typeof u === 'string')) {
    errors.push('sourceUrls: not-string-array');
  }
  const pity = r.pity as Record<string, any> | undefined;
  if (pity) {
    const comboOk =
      (pity.threshold === null && pity.repeatPolicy === 'none' && pity.scope === 'none') ||
      (Number.isSafeInteger(pity.threshold) &&
        pity.threshold >= 1 &&
        (pity.repeatPolicy === 'repeatable' || pity.repeatPolicy === 'once-per-lineup') &&
        pity.scope === 'specific-target');
    if (!comboOk) errors.push('pity: threshold/repeatPolicy/scope incoherent');
  }
  if (!Array.isArray(r.supportedGuaranteeModes) || !r.supportedGuaranteeModes.every((m: unknown) => m === 'specific' || m === 'none')) {
    errors.push('supportedGuaranteeModes: must be a subset of [specific, none] in v1');
  }
  const rates = r.rates as Record<string, any> | undefined;
  if (rates && !(typeof rates.soloSSR === 'number' && Number.isFinite(rates.soloSSR) && rates.soloSSR >= 0 && rates.soloSSR <= 1)) {
    errors.push('rates.soloSSR: not-finite-in-0..1');
  }
  const cost = r.cost as Record<string, any> | undefined;
  if (cost) {
    if (cost.singleSQ !== 3) errors.push('cost.singleSQ: must be 3');
    if (!cost.multi || cost.multi.pulls !== 11 || cost.multi.sq !== 30) errors.push('cost.multi: must be 11 pulls / 30 SQ');
    if (typeof cost.ticketAdvancesBonus !== 'boolean') errors.push('cost.ticketAdvancesBonus: not-boolean');
    if (!['official', 'community', 'assumed'].includes(cost.ticketAdvancesBonusEvidence)) errors.push('cost.ticketAdvancesBonusEvidence: invalid');
    if (cost.dailyCountsToBonus !== false) errors.push('cost.dailyCountsToBonus: must be false');
    if (cost.dailyCostsPaidSQ !== 1) errors.push('cost.dailyCostsPaidSQ: must be 1');
    if (cost.dailyCountsToPity !== true) errors.push('cost.dailyCountsToPity: must be true');
  }
  const defaults = r.continuityDefaults as Record<string, any> | undefined;
  if (defaults) {
    for (const c of ['pity', 'bonus', 'daily']) {
      if (defaults[c] !== 'reset-on-new-scope') errors.push(`continuityDefaults.${c}: must be reset-on-new-scope`);
    }
  }
  if (!Array.isArray(r.continuityExceptions)) {
    errors.push('continuityExceptions: not-an-array');
  } else {
    r.continuityExceptions.forEach((e: unknown, i: number) => {
      checkKeys(e, EXCEPTION_KEYS, EXCEPTION_KEYS, `continuityExceptions[${i}]`, errors);
      const ex = e as Record<string, any>;
      checkKeys(ex?.applicability, APPLICABILITY_KEYS, APPLICABILITY_KEYS, `continuityExceptions[${i}].applicability`, errors);
      const path = `continuityExceptions[${i}]`;
      if (!nonEmptyStr(ex?.id)) errors.push(`${path}.id: not-non-empty-string`);
      if (!Array.isArray(ex?.sourceUrls) || !ex.sourceUrls.every((u: unknown) => typeof u === 'string')) errors.push(`${path}.sourceUrls: not-string-array`);
      if (!Array.isArray(ex?.preservedCounters) || !ex.preservedCounters.every((c: unknown) => ['pity', 'bonus', 'daily'].includes(c as string))) errors.push(`${path}.preservedCounters: invalid`);
      const ap = ex?.applicability as Record<string, any> | undefined;
      if (ap) {
        if (!Array.isArray(ap.campaignIds) || ap.campaignIds.length === 0 || !ap.campaignIds.every((c: unknown) => typeof c === 'string' && c.length > 0)) errors.push(`${path}.applicability.campaignIds: must be non-empty strings`);
        if (!['lineup-repeat-same-named', 'story-gate-mid-period'].includes(ap.event)) errors.push(`${path}.applicability.event: invalid`);
        for (const f of ['lineupIds', 'fromDisplayPeriodIds', 'toDisplayPeriodIds']) {
          if (!Array.isArray(ap[f]) || !ap[f].every((v: unknown) => typeof v === 'string')) errors.push(`${path}.applicability.${f}: not-string-array`);
        }
        if (typeof ap.requireSameLineupId !== 'boolean') errors.push(`${path}.applicability.requireSameLineupId: not-boolean`);
      }
    });
  }
  return { ok: errors.length === 0, errors };
}

export function assertV1EmptyRegistry(rulesets: readonly Ruleset[]): void {
  for (const r of rulesets) {
    if (r.continuityExceptions.length !== 0) {
      throw new Error(`v1 ruleset ${r.id} must ship continuityExceptions: [] (plan §5 Option B)`);
    }
  }
}
