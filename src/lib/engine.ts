import type { Ruleset, Scenario } from './types';

// Pure summon kernel (plan §4). Certainty is derived STRUCTURALLY from
// mode/ruleset state — the float CDF is never consulted for certainty.

export type GuaranteeBasis = 'pity' | 'rate-one' | null;

export interface StructuralCertainty {
  specificFirstCopyApplies: boolean;
  firstCopyPityGuaranteedAt: number | null;
  pityGuaranteedAt: number | null;
  certainAt: number | null;
  guaranteeBasis: GuaranteeBasis;
}

export function additionalCopiesOf(scenario: Scenario): number {
  return Math.max(scenario.target.targetNP - scenario.target.currentNP, 0) + (scenario.target.extraCopiesBeyondNP5 ?? 0);
}

export function structuralCertainty(args: {
  p: number;
  threshold: number | null;
  repeatPolicy: Ruleset['pity']['repeatPolicy'];
  pityScope: Ruleset['pity']['scope'];
  guaranteeMode: Scenario['guaranteeMode'];
  k: number;
  c0: number;
  guaranteeUsed: boolean;
}): StructuralCertainty {
  const { p, threshold, repeatPolicy, pityScope, guaranteeMode, k, c0, guaranteeUsed } = args;
  const specificFirstCopyApplies =
    guaranteeMode === 'specific' &&
    pityScope === 'specific-target' &&
    threshold !== null &&
    (repeatPolicy === 'repeatable' || (repeatPolicy === 'once-per-lineup' && !guaranteeUsed));
  const firstCopyPityGuaranteedAt = specificFirstCopyApplies && threshold !== null ? threshold - c0 : null;

  if (k === 0) {
    return { specificFirstCopyApplies, firstCopyPityGuaranteedAt, pityGuaranteedAt: null, certainAt: 0, guaranteeBasis: null };
  }

  let pityGuaranteedAt: number | null = null;
  if (guaranteeMode === 'specific' && pityScope === 'specific-target' && threshold !== null) {
    if (repeatPolicy === 'repeatable') {
      pityGuaranteedAt = threshold - c0 + threshold * (k - 1);
    } else if (repeatPolicy === 'once-per-lineup' && !guaranteeUsed) {
      pityGuaranteedAt = k === 1 ? threshold - c0 : null;
    }
    // once-per-lineup used / 'none' ⇒ null for every k >= 1
  }

  const certainAt = p === 1 ? k : pityGuaranteedAt;
  const guaranteeBasis: GuaranteeBasis =
    pityGuaranteedAt !== null && (p !== 1 || pityGuaranteedAt <= k) ? 'pity' : p === 1 ? 'rate-one' : null;
  return { specificFirstCopyApplies, firstCopyPityGuaranteedAt, pityGuaranteedAt, certainAt, guaranteeBasis };
}

export class WorkBudgetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WorkBudgetError';
  }
}

export interface EvaluateResult {
  additionalCopies: number;
  structural: StructuralCertainty;
  cdfAt: (n: number) => number;
  quantile: (q: number) => number | null; // q=1 ⇒ certainAt or null (never a float-saturation N)
  expectedPulls: number | null;
  cdfSeries: readonly number[]; // index = pulls N; cdfSeries[0] is CDF(0)
}

const DEFAULT_MAX_STEPS = 20000;

/**
 * Evaluate summon odds for a validated scenario against a ruleset.
 * Assumes `scenario` passed validateScenario() against `ruleset`.
 * Independent-per-summon model (plan §2 11-pull caveat): each summon is a
 * Bernoulli(p) trial, with a forced hit at the pity threshold while the
 * specific-target guarantee is live (see structuralCertainty).
 */
export function evaluate(scenario: Scenario, ruleset: Ruleset, opts?: { maxSteps?: number }): EvaluateResult {
  const k = additionalCopiesOf(scenario);
  const p = scenario.rate.valuePerPull;
  const c0 = scenario.counters.pityDone;
  const structural = structuralCertainty({
    p,
    threshold: ruleset.pity.threshold,
    repeatPolicy: ruleset.pity.repeatPolicy,
    pityScope: ruleset.pity.scope,
    guaranteeMode: scenario.guaranteeMode,
    k,
    c0,
    guaranteeUsed: scenario.counters.guaranteeUsed,
  });

  if (k === 0) {
    const cdf = [1];
    return { additionalCopies: 0, structural, cdfAt: () => 1, quantile: () => 0, expectedPulls: 0, cdfSeries: cdf };
  }

  // p=0 with no applicable hard pity is provably "never" — a mathematical null,
  // distinct from a work-budget trip (plan §4 degenerate matrix).
  if (p === 0 && structural.certainAt === null) {
    return {
      additionalCopies: k,
      structural,
      cdfAt: () => 0,
      quantile: (q: number) => (q <= 0 ? 0 : null),
      expectedPulls: null,
      cdfSeries: [0],
    };
  }

  if (structural.certainAt !== null && structural.certainAt > (opts?.maxSteps ?? DEFAULT_MAX_STEPS)) {
    throw new WorkBudgetError(`certainAt ${structural.certainAt} exceeds step budget ${opts?.maxSteps ?? DEFAULT_MAX_STEPS}`);
  }

  const liveSpecific =
    scenario.guaranteeMode === 'specific' &&
    ruleset.pity.scope === 'specific-target' &&
    ruleset.pity.threshold !== null &&
    ruleset.pity.repeatPolicy !== 'none';
  const threshold = liveSpecific ? (ruleset.pity.threshold as number) : null;
  const once = ruleset.pity.repeatPolicy === 'once-per-lineup';

  // DP state: key `${copies}|${counter}|${spent}` → probability.
  // copies is capped at k (sink = ">= k copies"). Counter collapses to 0
  // when there is no live pity or the once-per-lineup guarantee is spent.
  type State = { copies: number; counter: number; spent: boolean };
  const keyOf = (s: State) => `${s.copies}|${s.counter}|${s.spent ? 1 : 0}`;
  let dist = new Map<string, { state: State; prob: number }>();
  const init: State = { copies: 0, counter: threshold !== null && !(once && scenario.counters.guaranteeUsed) ? Math.min(c0, threshold - 1) : 0, spent: once ? scenario.counters.guaranteeUsed : false };
  dist.set(keyOf(init), { state: init, prob: 1 });

  const cdf: number[] = [0]; // CDF(0) = 0 for k >= 1; cdf[n] = CDF after n summons
  let expected = 1; // E[pulls] = sum_{N>=0} (1 - CDF(N)); N=0 term is 1
  const certainAt = structural.certainAt;
  const maxSteps = opts?.maxSteps ?? DEFAULT_MAX_STEPS;
  const hardStop = certainAt !== null ? certainAt : maxSteps;

  let finished = false;
  for (let n = 1; ; n++) {
    const next = new Map<string, { state: State; prob: number }>();
    const add = (state: State, prob: number) => {
      if (prob <= 0) return;
      const key = keyOf(state);
      const cur = next.get(key);
      if (cur) cur.prob += prob;
      else next.set(key, { state, prob });
    };
    for (const { state, prob } of dist.values()) {
      const forced = threshold !== null && !state.spent && state.counter >= threshold - 1;
      const hitP = forced ? 1 : p;
      // miss
      if (hitP < 1) {
        const c = threshold !== null && !state.spent ? Math.min(state.counter + 1, threshold - 1) : 0;
        add({ copies: state.copies, counter: c, spent: state.spent }, prob * (1 - hitP));
      }
      // hit
      if (hitP > 0) {
        const spentAfter = once ? true : state.spent;
        add({ copies: Math.min(state.copies + 1, k), counter: 0, spent: spentAfter }, prob * hitP);
      }
    }
    dist = next;
    if (dist.size > 200000) throw new WorkBudgetError('engine state budget exceeded');

    const sink = [...dist.values()].reduce((acc, e) => (e.state.copies >= k ? acc + e.prob : acc), 0);
    cdf.push(sink);
    if (certainAt === null || n < certainAt) expected += 1 - sink;
    if (certainAt !== null ? n >= certainAt : sink > 1 - 1e-13) {
      finished = true;
      break;
    }
    if (n >= hardStop) break;
  }

  // Never silently truncate: stopping at the step budget with probability mass
  // still outstanding is a loud WorkBudgetError (plan §4/§5), distinct from a
  // mathematical null. Saturation (sink > 1 - 1e-13) is the only other exit.
  if (!finished) {
    throw new WorkBudgetError(
      `engine step budget ${maxSteps} exhausted with CDF at ${cdf[cdf.length - 1]} (certainAt=${certainAt})`,
    );
  }

  const expectedPulls: number | null =
    p === 0 && certainAt === null ? null : p === 0 ? certainAt : expected;

  const cdfAt = (x: number): number => {
    if (x <= 0) return k === 0 ? 1 : 0;
    if (certainAt !== null && x >= certainAt) return 1;
    const idx = Math.min(Math.floor(x), cdf.length - 1);
    return cdf[idx] ?? 0;
  };

  const quantile = (q: number): number | null => {
    if (q <= 0) return 0;
    if (q >= 1) return certainAt;
    for (let i = 0; i < cdf.length; i++) if (cdf[i] >= q) return i;
    throw new WorkBudgetError(`quantile(${q}) not reached within step budget ${cdf.length - 1}`);
  };

  return { additionalCopies: k, structural, cdfAt, quantile, expectedPulls, cdfSeries: cdf };
}
