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
  if (!Array.isArray(r.continuityExceptions)) {
    errors.push('continuityExceptions: not-an-array');
  } else {
    r.continuityExceptions.forEach((e: unknown, i: number) => {
      checkKeys(e, EXCEPTION_KEYS, EXCEPTION_KEYS, `continuityExceptions[${i}]`, errors);
      const ex = e as Record<string, any>;
      checkKeys(ex?.applicability, APPLICABILITY_KEYS, APPLICABILITY_KEYS, `continuityExceptions[${i}].applicability`, errors);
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
