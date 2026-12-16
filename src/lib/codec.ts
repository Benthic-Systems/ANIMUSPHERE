import type { Scenario } from './types';

// Versioned URL codec v1 (plan §5): query params, indexed scenarios.
// `v` is the codec version. Unknown future `v` ⇒ safe defaults + notice, never misparse.
// Decoded output is untrusted: it must pass validateScenario() before any engine call.

const FIELDS = [
  'kind', 'label', 'currentNP', 'targetNP', 'extra', 'rateSource', 'rate', 'guaranteeMode', 'optIn',
  'pityDone', 'bonus', 'guaranteeUsed', 'lineupId', 'pityScope', 'bonusScope', 'dailyScope', 'period',
  'transition', 'exception', 'sq', 'paidSq', 'tickets', 'plannedDaily', 'dailySlots', 'budget',
  'manualPulls', 'spend', 'ruleset', 'endsOn',
] as const;

// Strict numeric grammars: anything else decodes to NaN, which the validator
// then rejects. Empty/whitespace/hex params must NEVER silently become 0/16.
export const MAX_SCENARIOS = 8;

const INT_RE = /^-?\d+$/;
const RATE_RE = /^-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const numInt = (v: string | undefined): number | undefined =>
  v === undefined ? undefined : INT_RE.test(v) ? Number(v) : NaN;
const numRate = (v: string | undefined): number | undefined =>
  v === undefined ? undefined : RATE_RE.test(v) ? Number(v) : NaN;
const num = numInt;
const boolExact = (v: string | undefined): boolean | string | undefined =>
  v === undefined ? undefined : v === 'true' ? true : v === 'false' ? false : v;

export function encodeScenarios(scenarios: readonly Scenario[]): string {
  const params = new URLSearchParams();
  params.set('v', '1');
  params.set('n', String(scenarios.length));
  scenarios.forEach((s, i) => {
    const p = (k: string, v: string | undefined) => {
      if (v !== undefined) params.set(`${i}.${k}`, v);
    };
    p('kind', s.kind);
    p('label', s.label);
    p('currentNP', String(s.target.currentNP));
    p('targetNP', String(s.target.targetNP));
    p('extra', String(s.target.extraCopiesBeyondNP5 ?? 0));
    p('rateSource', s.rate.source);
    p('rate', String(s.rate.valuePerPull));
    p('guaranteeMode', s.guaranteeMode);
    p('optIn', s.customGuaranteeOptIn === undefined ? undefined : String(s.customGuaranteeOptIn));
    p('pityDone', String(s.counters.pityDone));
    p('bonus', String(s.counters.bonusProgress));
    p('guaranteeUsed', String(s.counters.guaranteeUsed));
    p('lineupId', s.scope.lineupId);
    p('pityScope', s.scope.pityScopeId);
    p('bonusScope', s.scope.bonusScopeId);
    p('dailyScope', s.scope.dailyScopeId);
    p('period', s.scope.displayPeriodId);
    p('transition', s.scope.transition);
    p('exception', s.scope.continuityExceptionId);
    p('sq', String(s.wallet.sq));
    p('paidSq', s.wallet.paidSq === undefined ? undefined : String(s.wallet.paidSq));
    p('tickets', String(s.wallet.tickets));
    p('plannedDaily', String(s.wallet.plannedDailyPulls));
    p('dailySlots', s.wallet.dailySlotsRemaining === undefined ? undefined : String(s.wallet.dailySlotsRemaining));
    p('budget', s.budget.source);
    p('manualPulls', s.budget.source === 'manualPulls' ? String(s.budget.manualPulls) : undefined);
    p('spend', s.spendPolicy);
    p('ruleset', s.rulesetId);
    p('endsOn', s.endsOn);
  });
  return params.toString();
}

export interface DecodeResult {
  scenarios: unknown[];
  notices: string[];
}

export function decodeScenarios(query: string | URLSearchParams): DecodeResult {
  const notices: string[] = [];
  const params = typeof query === 'string' ? new URLSearchParams(query.startsWith('?') ? query.slice(1) : query) : query;
  const versionRaw = params.get('v');
  if (versionRaw === null) notices.push('codec-version-defaulted');
  const version = versionRaw === null ? 1 : INT_RE.test(versionRaw) ? Number(versionRaw) : NaN;
  if (version !== 1) {
    notices.push('unknown-codec-version');
    return { scenarios: [], notices };
  }
  const nRawStr = params.get('n');
  if (nRawStr === null) notices.push('scenario-count-defaulted');
  const nRaw = nRawStr === null ? 1 : INT_RE.test(nRawStr) ? Number(nRawStr) : NaN;
  if (!Number.isSafeInteger(nRaw) || nRaw < 0) {
    notices.push('scenario-count-invalid');
    return { scenarios: [], notices };
  }
  const n = nRaw;
  if (n > MAX_SCENARIOS) {
    notices.push('scenario-count-exceeds-cap');
    return { scenarios: [], notices };
  }

  // Drop unknown/duplicate/out-of-range params with a notice (plan §5:
  // unknown params dropped WITH notice; whitelist-rebuilt on re-encode).
  const seen = new Set<string>();
  for (const key of params.keys()) {
    if (seen.has(key)) continue;
    seen.add(key);
    if (params.getAll(key).length > 1) notices.push(`duplicate-param-dropped:${key}`);
    if (key === 'v' || key === 'n') continue;
    const m = /^(0|[1-9]\d*)\.([A-Za-z]+)$/.exec(key);
    if (!m || !(FIELDS as readonly string[]).includes(m[2]) || Number(m[1]) >= n) {
      notices.push(`unknown-param-dropped:${key}`);
    }
  }

  const scenarios: unknown[] = [];
  for (let i = 0; i < n; i++) {
    const g = (k: string) => params.get(`${i}.${k}`) ?? undefined;
    const budgetSource = g('budget');
    scenarios.push({
      version: 1,
      kind: g('kind'),
      label: g('label'),
      target: {
        kind: 'ssr-servant',
        currentNP: num(g('currentNP')),
        targetNP: num(g('targetNP')),
        extraCopiesBeyondNP5: num(g('extra')),
      },
      rate: { source: g('rateSource'), valuePerPull: numRate(g('rate')) },
      guaranteeMode: g('guaranteeMode'),
      customGuaranteeOptIn: boolExact(g('optIn')),
      counters: {
        pityDone: num(g('pityDone')),
        bonusProgress: num(g('bonus')),
        guaranteeUsed: boolExact(g('guaranteeUsed')),
      },
      scope: {
        lineupId: g('lineupId'),
        pityScopeId: g('pityScope'),
        bonusScopeId: g('bonusScope'),
        dailyScopeId: g('dailyScope'),
        displayPeriodId: g('period'),
        transition: g('transition'),
        continuityExceptionId: g('exception'),
      },
      wallet: {
        sq: num(g('sq')),
        paidSq: num(g('paidSq')),
        tickets: num(g('tickets')),
        plannedDailyPulls: num(g('plannedDaily')),
        dailySlotsRemaining: num(g('dailySlots')),
      },
      budget:
        budgetSource === 'manualPulls'
          ? { source: 'manualPulls', manualPulls: num(g('manualPulls')) }
          : budgetSource === 'wallet'
            ? // Pass manualPulls through so the validator can reject it in wallet mode.
              { source: 'wallet', manualPulls: num(g('manualPulls')) }
            : { source: budgetSource },
      spendPolicy: g('spend'),
      rulesetId: g('ruleset'),
      endsOn: g('endsOn'),
    });
  }
  return { scenarios, notices };
}
