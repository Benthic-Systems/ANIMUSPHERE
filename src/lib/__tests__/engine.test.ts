import { describe, expect, it } from 'vitest';
import { evaluate, structuralCertainty, WorkBudgetError } from '../engine';
import { RULESET_NA_2026_07_04 } from '../rulesets';
import { makeScenario, ONCE_RULESET, TOY_RULESET } from './fixtures';

const ANCHORS: Record<number, { q: number[]; expected: number; worst: number }> = {
  1: { q: [87, 173, 287, 330, 330], expected: 116.174, worst: 330 },
  2: { q: [210, 334, 421, 484, 614], expected: 232.348, worst: 660 },
  3: { q: [334, 459, 580, 659, 788], expected: 348.522, worst: 990 },
  4: { q: [450, 592, 730, 813, 972], expected: 464.696, worst: 1320 },
  5: { q: [565, 724, 875, 967, 1141], expected: 580.87, worst: 1650 },
};

describe('NP anchors (p=0.008, threshold 330, c0=0)', () => {
  for (const [kStr, exp] of Object.entries(ANCHORS)) {
    const k = Number(kStr);
    it(`k=${k} quantiles/expected/worst`, () => {
      const s = makeScenario({ target: { kind: 'ssr-servant', currentNP: 0, targetNP: k } });
      const r = evaluate(s, RULESET_NA_2026_07_04);
      expect([0.5, 0.75, 0.9, 0.95, 0.99].map((q) => r.quantile(q))).toEqual(exp.q);
      expect(r.expectedPulls).toBeCloseTo(exp.expected, 3);
      expect(r.structural.certainAt).toBe(exp.worst);
      expect(r.structural.guaranteeBasis).toBe('pity');
    });
  }

  it('NP1 boundary CDF(329) and atom at 330', () => {
    const r = evaluate(makeScenario(), RULESET_NA_2026_07_04);
    expect(r.cdfAt(329)).toBeCloseTo(0.928823, 6);
    expect(r.cdfAt(330)).toBe(1);
    expect(r.cdfAt(329)).toBeLessThan(1);
  });

  it('c0=329 ⇒ first copy in exactly 1 summon', () => {
    const s = makeScenario({ counters: { pityDone: 329, bonusProgress: 0, guaranteeUsed: false } });
    const r = evaluate(s, RULESET_NA_2026_07_04);
    expect(r.structural.firstCopyPityGuaranteedAt).toBe(1);
    expect(r.structural.certainAt).toBe(1);
    expect(r.quantile(0.5)).toBe(1);
  });
});

describe('structural certainty matrix', () => {
  const base = { threshold: 330, pityScope: 'specific-target' as const, guaranteeMode: 'specific' as const };
  it('repeatable bounds', () => {
    expect(structuralCertainty({ ...base, p: 0.008, repeatPolicy: 'repeatable', k: 2, c0: 329, guaranteeUsed: false }).certainAt).toBe(331);
    expect(structuralCertainty({ ...base, p: 0, repeatPolicy: 'repeatable', k: 5, c0: 0, guaranteeUsed: false }).certainAt).toBe(1650);
  });
  it('once-per-lineup unused bounds only copy 1', () => {
    expect(structuralCertainty({ ...base, p: 0.008, repeatPolicy: 'once-per-lineup', k: 1, c0: 0, guaranteeUsed: false }).certainAt).toBe(330);
    expect(structuralCertainty({ ...base, p: 0.008, repeatPolicy: 'once-per-lineup', k: 2, c0: 0, guaranteeUsed: false }).certainAt).toBeNull();
  });
  it('once-per-lineup USED regression: c0=329,k=1 ⇒ certainAt null', () => {
    const r = structuralCertainty({ ...base, p: 0.008, repeatPolicy: 'once-per-lineup', k: 1, c0: 329, guaranteeUsed: true });
    expect(r.certainAt).toBeNull();
    expect(r.specificFirstCopyApplies).toBe(false);
    expect(r.firstCopyPityGuaranteedAt).toBeNull();
  });
  it('k=0 and p=1 cells', () => {
    expect(structuralCertainty({ ...base, p: 0.008, repeatPolicy: 'repeatable', k: 0, c0: 10, guaranteeUsed: false }).certainAt).toBe(0);
    const r = structuralCertainty({ ...base, p: 1, repeatPolicy: 'once-per-lineup', k: 5, c0: 0, guaranteeUsed: true });
    expect(r.certainAt).toBe(5);
    expect(r.guaranteeBasis).toBe('rate-one');
  });
  it('float saturation is not certainty', () => {
    const s = makeScenario({ guaranteeMode: 'none', rate: { source: 'custom', valuePerPull: 0.008 } });
    const r = evaluate(s, RULESET_NA_2026_07_04);
    expect(r.structural.certainAt).toBeNull();
    expect(r.quantile(1)).toBeNull(); // never the float-saturation N (4661)
    expect(r.cdfAt(4661)).toBeGreaterThan(0.999999);
  });
});

describe('toy ruleset (kernel not solo-fused)', () => {
  it('threshold 5 at p=0.5', () => {
    const s = makeScenario({
      rulesetId: 'toy-threshold-5',
      rate: { source: 'preset:solo-ssr', valuePerPull: 0.5 },
    });
    const r = evaluate(s, TOY_RULESET);
    expect(r.structural.certainAt).toBe(5);
    expect(r.quantile(0.99)).toBe(5);
    expect(r.quantile(0.5)).toBe(1);
  });
});

describe('once-per-lineup DP spent transition (evaluate-level)', () => {
  const onceScenario = (c0: number, k: number) =>
    makeScenario({
      rulesetId: 'toy-once-per-lineup',
      target: { kind: 'ssr-servant', currentNP: 0, targetNP: k },
      counters: { pityDone: c0, bonusProgress: 0, guaranteeUsed: false },
    });

  it('unused c0=329 k=2: first copy forced at 1, second geometric', () => {
    const r = evaluate(onceScenario(329, 2), ONCE_RULESET);
    expect(r.structural.certainAt).toBeNull();
    expect(r.quantile(0.5)).toBe(88);
    expect(r.expectedPulls).toBeCloseTo(126, 6);
  });

  it('unused c0=0 k=2: natural first hit spends the guarantee', () => {
    const r = evaluate(onceScenario(0, 2), ONCE_RULESET);
    expect(r.expectedPulls).toBeCloseTo(241.174, 3);
  });

  it('used c0 canonical cell: no finite bound, first copy geometric', () => {
    const s = onceScenario(0, 1);
    s.counters.guaranteeUsed = true;
    const r = evaluate(s, ONCE_RULESET);
    expect(r.structural.certainAt).toBeNull();
    expect(r.expectedPulls).toBeCloseTo(125, 6);
  });
});

describe('degenerate rates at evaluate level', () => {
  it('p=0 repeatable k=2: deterministic at 660', () => {
    const s = makeScenario({
      target: { kind: 'ssr-servant', currentNP: 0, targetNP: 2 },
      rate: { source: 'custom', valuePerPull: 0 },
    });
    const r = evaluate(s, RULESET_NA_2026_07_04);
    expect(r.expectedPulls).toBe(660);
    expect(r.quantile(0.5)).toBe(660);
  });

  it('p=0 none: mathematical never (nulls, not a budget throw)', () => {
    const s = makeScenario({ guaranteeMode: 'none', rate: { source: 'custom', valuePerPull: 0 } });
    const r = evaluate(s, RULESET_NA_2026_07_04);
    expect(r.expectedPulls).toBeNull();
    expect(r.quantile(0.5)).toBeNull();
    expect(r.quantile(1)).toBeNull();
    expect(r.cdfAt(100)).toBe(0);
  });

  it('p=1 none k=5: certain at 5 (rate-one)', () => {
    const s = makeScenario({
      guaranteeMode: 'none',
      rate: { source: 'custom', valuePerPull: 1 },
      target: { kind: 'ssr-servant', currentNP: 0, targetNP: 5 },
    });
    const r = evaluate(s, RULESET_NA_2026_07_04);
    expect(r.expectedPulls).toBe(5);
    expect(r.quantile(0.5)).toBe(5);
    expect(r.structural.guaranteeBasis).toBe('rate-one');
  });

  it('tiny valid custom rate trips the loud budget instead of truncating silently', () => {
    const s = makeScenario({ guaranteeMode: 'none', rate: { source: 'custom', valuePerPull: 0.0001 } });
    expect(() => evaluate(s, RULESET_NA_2026_07_04)).toThrow(WorkBudgetError);
  });

  it('p=0.99 k=5 saturation fixture: certainAt null, quantile(1) null', () => {
    const s = makeScenario({
      guaranteeMode: 'none',
      rate: { source: 'custom', valuePerPull: 0.99 },
      target: { kind: 'ssr-servant', currentNP: 0, targetNP: 5 },
    });
    const r = evaluate(s, RULESET_NA_2026_07_04);
    expect(r.structural.certainAt).toBeNull();
    expect(r.quantile(1)).toBeNull();
    expect(r.cdfAt(14)).toBeGreaterThan(0.999999);
  });
});

describe('scope relabelling invariance', () => {
  it('evaluate() identical under relabelled scope/display/lineup IDs', () => {
    const a = makeScenario({
      scope: { lineupId: 'L-a', pityScopeId: 'p-a', bonusScopeId: 'b-a', dailyScopeId: 'd-a', displayPeriodId: 'per-a', transition: 'fresh' },
    });
    const b = makeScenario({
      scope: { lineupId: 'L-b', pityScopeId: 'p-b', bonusScopeId: 'b-b', dailyScopeId: 'd-b', displayPeriodId: 'per-b', transition: 'fresh' },
    });
    const ra = evaluate(a, RULESET_NA_2026_07_04);
    const rb = evaluate(b, RULESET_NA_2026_07_04);
    expect(rb.cdfSeries).toEqual(ra.cdfSeries);
    expect(rb.expectedPulls).toBe(ra.expectedPulls);
  });
});
