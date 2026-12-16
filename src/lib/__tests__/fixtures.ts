import type { Ruleset, Scenario } from '../types';
import { RULESET_NA_2026_07_04 } from '../rulesets';

export interface ScenarioOverrides extends Omit<Partial<Scenario>, 'target' | 'rate' | 'counters' | 'scope' | 'wallet' | 'budget'> {
  target?: Partial<Scenario['target']>;
  rate?: Partial<Scenario['rate']>;
  counters?: Partial<Scenario['counters']>;
  scope?: Partial<Scenario['scope']>;
  wallet?: Partial<Scenario['wallet']>;
  budget?: Scenario['budget'];
}

export function makeScenario(overrides: ScenarioOverrides = {}): Scenario {
  const base: Scenario = {
    version: 1,
    kind: 'currentLineup',
    target: { kind: 'ssr-servant', currentNP: 0, targetNP: 1, extraCopiesBeyondNP5: 0 },
    rate: { source: 'preset:solo-ssr', valuePerPull: 0.008 },
    guaranteeMode: 'specific',
    counters: { pityDone: 0, bonusProgress: 0, guaranteeUsed: false },
    scope: {
      lineupId: 'test-lineup',
      pityScopeId: 'pity-scope-1',
      bonusScopeId: 'bonus-scope-1',
      dailyScopeId: 'daily-scope-1',
      displayPeriodId: 'period-1',
      transition: 'fresh',
    },
    wallet: { sq: 900, tickets: 0, plannedDailyPulls: 0 },
    budget: { source: 'wallet' },
    spendPolicy: 'ticketsFirst',
    rulesetId: 'na-2026-07-04',
  };
  const merged = { ...base, ...overrides } as Scenario;
  if (overrides.target) merged.target = { ...base.target, ...overrides.target };
  if (overrides.rate) merged.rate = { ...base.rate, ...overrides.rate };
  if (overrides.counters) merged.counters = { ...base.counters, ...overrides.counters };
  if (overrides.scope) merged.scope = { ...base.scope, ...overrides.scope };
  if (overrides.wallet) merged.wallet = { ...base.wallet, ...overrides.wallet };
  if (overrides.budget) merged.budget = overrides.budget;
  return merged;
}

/** Permanently-kept toy ruleset: proves the kernel is not solo-fused to 330/0.008. */
export const TOY_RULESET: Ruleset = {
  ...RULESET_NA_2026_07_04,
  id: 'toy-threshold-5',
  pity: { threshold: 5, repeatPolicy: 'repeatable', scope: 'specific-target' },
  rates: { soloSSR: 0.5 },
  continuityExceptions: [],
};

export const ONCE_RULESET: Ruleset = {
  ...RULESET_NA_2026_07_04,
  id: 'toy-once-per-lineup',
  pity: { threshold: 330, repeatPolicy: 'once-per-lineup', scope: 'specific-target' },
  continuityExceptions: [],
};
