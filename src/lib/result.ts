import { additionalCopiesOf, evaluate, type StructuralCertainty } from './engine';
import { solveForward, solveInverse, type SpendBreakdown } from './solvers';
import type { Ruleset, Scenario } from './types';

// Assembled result DTO (plan §5): qualifiers travel with every result so they
// reach screenshots/exports/shared text. `assumptionsApplied` is generated here,
// never hand-assembled in UI (§6).

export interface AssembledResult {
  scenario: Scenario;
  ruleset: Ruleset;
  additionalCopies: number;
  structural: StructuralCertainty;
  expectedPulls: number | null;
  quantiles: { q: number; pulls: number | null }[];
  forward: SpendBreakdown | null; // null in manualPulls mode (plan §3)
  inverseByQuantile: { q: number; pulls: number | null; breakdown: SpendBreakdown | null }[];
  assumptionsApplied: string[];
}

const QUANTILES = [0.5, 0.75, 0.9, 0.95, 0.99];

export function buildResult(
  scenario: Scenario,
  ruleset: Ruleset,
  opts?: { validationNotices?: readonly string[] },
): AssembledResult {
  const evaluated = evaluate(scenario, ruleset);
  const manual = scenario.budget.source === 'manualPulls';
  const forward = manual ? null : solveForward(scenario.wallet, ruleset, scenario.counters.bonusProgress);
  const inverseByQuantile = QUANTILES.map((q) => {
    const pulls = evaluated.quantile(q);
    return {
      q,
      pulls,
      breakdown:
        manual || pulls === null
          ? null
          : solveInverse(pulls, scenario.wallet, ruleset, scenario.counters.bonusProgress),
    };
  });

  const assumptionsApplied: string[] = [
    `ruleset:${ruleset.id}`,
    `verified-as-of:${ruleset.verifiedAsOf}`,
    `rate:${scenario.rate.source}:${scenario.rate.valuePerPull}`,
    `guarantee:${scenario.guaranteeMode}`,
    'spend:ticketsFirst',
    'continuity-exceptions:not-modelled-v1',
  ];
  if (scenario.customGuaranteeOptIn === true) assumptionsApplied.push('custom-guarantee-opt-in:hypothetical');
  const ticketBearing = [forward, ...inverseByQuantile.map((x) => x.breakdown)].some(
    (b) => b !== null && b.ticketsUsed > 0,
  );
  if (ticketBearing) assumptionsApplied.push(`ticket-advances-bonus:${ruleset.cost.ticketAdvancesBonusEvidence}`);
  const dailyAssumed = [forward, ...inverseByQuantile.map((x) => x.breakdown)].some(
    (b) => b !== null && b.dailyAssumesPaidSq,
  );
  if (dailyAssumed) assumptionsApplied.push('daily-assumes-paid-sq');
  if (manual) assumptionsApplied.push(`budget:manualPulls:${scenario.budget.source === 'manualPulls' ? scenario.budget.manualPulls : 0}`);
  for (const n of opts?.validationNotices ?? []) {
    if (n.startsWith('carried-exception-asserted:')) assumptionsApplied.push(n);
  }

  return {
    scenario,
    ruleset,
    additionalCopies: additionalCopiesOf(scenario),
    structural: evaluated.structural,
    expectedPulls: evaluated.expectedPulls,
    quantiles: QUANTILES.map((q) => ({ q, pulls: evaluated.quantile(q) })),
    forward,
    inverseByQuantile,
    assumptionsApplied,
  };
}
