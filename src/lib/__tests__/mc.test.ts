import { describe, expect, it } from 'vitest';
import { evaluate } from '../engine';
import { RULESET_NA_2026_07_04 } from '../rulesets';
import { makeScenario } from './fixtures';

// Seeded Monte-Carlo cross-check (plan §7): independent action-level simulator
// vs engine CDF at 329/330, c0=329, p∈{0,1}-adjacent grid points.
// Deterministic PRNG (mulberry32, fixed seed) — same result every run.
// Tolerance: max(0.5pp, 4·SE) on CDF values (never quantile equality).

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function simulateCdf(opts: { p: number; c0: number; threshold: number | null; atN: number; trials: number; seed: number; k?: number }): number {
  const rand = mulberry32(opts.seed);
  const want = opts.k ?? 1;
  let hits = 0;
  for (let trial = 0; trial < opts.trials; trial++) {
    let counter = opts.c0;
    let copies = 0;
    for (let n = 0; n < opts.atN && copies < want; n++) {
      const forced = opts.threshold !== null && counter >= opts.threshold - 1;
      if (forced || rand() < opts.p) {
        copies++;
        counter = 0;
      } else if (opts.threshold !== null) {
        counter++;
      }
    }
    if (copies >= want) hits++;
  }
  return hits / opts.trials;
}

describe('seeded MC cross-check vs engine CDF', () => {
  it('repeatable p=0.008 at N=329 and N=330 (c0=0)', () => {
    const engine = evaluate(makeScenario(), RULESET_NA_2026_07_04);
    const trials = 20000;
    for (const atN of [329, 330]) {
      const sim = simulateCdf({ p: 0.008, c0: 0, threshold: 330, atN, trials, seed: 42 });
      const exact = engine.cdfAt(atN);
      const se = Math.sqrt((exact * (1 - exact)) / trials);
      const tolerance = Math.max(0.005, 4 * se);
      expect(Math.abs(sim - exact), `N=${atN} sim=${sim} exact=${exact}`).toBeLessThanOrEqual(tolerance);
    }
  });

  it('c0=329 forces the first copy on summon 1 (p=0.008)', () => {
    const engine = evaluate(
      makeScenario({ counters: { pityDone: 329, bonusProgress: 0, guaranteeUsed: false } }),
      RULESET_NA_2026_07_04,
    );
    expect(engine.cdfAt(1)).toBe(1);
    expect(simulateCdf({ p: 0.008, c0: 329, threshold: 330, atN: 1, trials: 1000, seed: 7 })).toBe(1);
  });

  it('p=1 simulator and engine agree deterministically', () => {
    const s = makeScenario({ rate: { source: 'custom', valuePerPull: 1 }, target: { kind: 'ssr-servant', currentNP: 0, targetNP: 2 } });
    const engine = evaluate(s, RULESET_NA_2026_07_04);
    expect(engine.cdfAt(2)).toBe(1);
    expect(simulateCdf({ p: 1, c0: 0, threshold: null, atN: 2, trials: 500, seed: 3, k: 2 })).toBe(1);
    // Two copies need two summons at p=1 (one copy per summon).
    expect(simulateCdf({ p: 1, c0: 0, threshold: null, atN: 1, trials: 500, seed: 3, k: 2 })).toBe(0);
  });
});
