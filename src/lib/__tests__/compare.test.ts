import { describe, expect, it } from 'vitest';
import { buildComparison, deltaText, summarizeDifferences } from '../compare';
import { RULESET_NA_2026_07_04 } from '../rulesets';
import { buildResult } from '../result';
import { makeScenario, ONCE_RULESET } from './fixtures';

const NA = RULESET_NA_2026_07_04;
const np = (n: number) => makeScenario({ target: { kind: 'ssr-servant', currentNP: 0, targetNP: n } });

describe('buildComparison', () => {
  it('NP1 vs NP5 anchors: pulls, expected, guarantee deltas', () => {
    const m = buildComparison(buildResult(np(1), NA), buildResult(np(5), NA));
    const row90 = m.rows.find((r) => r.q === 0.9)!;
    expect(row90.pullsA).toBe(287);
    expect(row90.pullsB).toBe(875);
    expect(row90.deltaPulls).toBe(588);
    expect(row90.sqA).toBe(783);
    expect(row90.sqB).toBe(2388);
    expect(row90.deltaSq).toBe(1605);
    expect(m.expected.pullsA).toBe(116);
    expect(m.expected.pullsB).toBe(581);
    expect(m.expected.deltaPulls).toBe(465);
    expect(m.guarantee.pullsA).toBe(330);
    expect(m.guarantee.pullsB).toBe(1650);
    expect(m.guarantee.deltaPulls).toBe(1320);
    expect(m.guarantee.sqA).toBe(900);
    expect(m.guarantee.sqB).toBe(4500);
    expect(m.guarantee.deltaSq).toBe(3600);
    expect(m.guarantee.note).toBeNull();
  });

  it('chance line uses structural 100% only at the guarantee', () => {
    const m = buildComparison(buildResult(np(1), NA), buildResult(np(5), NA));
    // Both default wallets buy 330 counted pulls: Plan A is certain, Plan B is not.
    expect(m.lines).toContain('Plan A has 330 pulls: 100% chance. Plan B has 330 pulls: 13% chance.');
    expect(m.lines).toContain('Plan B chance is 87 points lower than Plan A.');
    expect(m.lines).toContain('To reach 90%: Plan B needs 1,605 more SQ than Plan A.');
  });

  it('identical plans: zero deltas and same-SQ line', () => {
    const m = buildComparison(buildResult(np(1), NA), buildResult(np(1), NA));
    expect(m.rows.every((r) => r.deltaPulls === 0 && r.deltaSq === 0)).toBe(true);
    expect(m.lines).toContain('To reach 90%: both plans need the same SQ.');
    expect(m.lines).toContain('Plan A has 330 pulls: 100% chance. Plan B has 330 pulls: 100% chance.');
    expect(m.lines).toContain('Plan B chance is the same as Plan A with your pulls.');
  });

  it('manual-pulls side: SQ line explains SQ is not counted', () => {
    const b = makeScenario({ budget: { source: 'manualPulls', manualPulls: 200 } });
    const m = buildComparison(buildResult(np(1), NA), buildResult(b, NA));
    expect(m.rows.find((r) => r.q === 0.9)?.sqB).toBeNull();
    expect(m.lines).toContain('SQ to reach 90% is not counted when you type pulls directly.');
    // Pull quantiles still compare.
    expect(m.rows.find((r) => r.q === 0.9)?.deltaPulls).toBe(0);
  });

  it('guarantee mismatch: only one side reaches a guarantee', () => {
    const a = makeScenario({ guaranteeMode: 'none' });
    const m = buildComparison(buildResult(a, NA), buildResult(np(1), NA));
    expect(m.guarantee.pullsA).toBeNull();
    expect(m.guarantee.pullsB).toBe(330);
    expect(m.guarantee.deltaPulls).toBeNull();
    expect(m.guarantee.note).toBe('Only Plan B reaches a guarantee here.');
    expect(m.lines).toContain('Only Plan B reaches a guarantee here.');
  });

  it('never plan (0% custom, no guarantee) vs normal plan', () => {
    const a = makeScenario({ rate: { source: 'custom', valuePerPull: 0 }, guaranteeMode: 'none' });
    const m = buildComparison(buildResult(a, NA), buildResult(np(1), NA));
    expect(m.rows[0].pullsA).toBeNull();
    expect(m.rows[0].deltaPulls).toBeNull();
    expect(m.expected.pullsA).toBeNull();
    expect(m.lines).toContain('Plan A never reaches 90% here.');
  });

  it('cross-category guarantees never delta unlike scopes', () => {
    const once = makeScenario({
      rulesetId: 'toy-once-per-lineup',
      target: { kind: 'ssr-servant', currentNP: 0, targetNP: 2 },
    });
    const repeatable = makeScenario({ target: { kind: 'ssr-servant', currentNP: 0, targetNP: 2 } });
    const m = buildComparison(buildResult(once, ONCE_RULESET), buildResult(repeatable, NA));
    expect(m.guarantee.labelA).toBe('First copy guaranteed');
    expect(m.guarantee.labelB).toBe('Guaranteed copy');
    expect(m.guarantee.deltaPulls).toBeNull();
    expect(m.guarantee.deltaSq).toBeNull();
    expect(m.guarantee.note).toContain('Plan A: First copy guaranteed. Plan B: Guaranteed copy.');
  });

  it('already-owned Plan A (k=0) vs NP1 Plan B', () => {
    const a = makeScenario({ target: { kind: 'ssr-servant', currentNP: 1, targetNP: 1 } });
    const m = buildComparison(buildResult(a, NA), buildResult(np(1), NA));
    const row90 = m.rows.find((r) => r.q === 0.9)!;
    expect(row90.pullsA).toBe(0);
    expect(row90.deltaPulls).toBe(287);
    // k=0 guarantee is "already owned" at 0 pulls, never the pity cap, and
    // unlike scopes do not delta against each other.
    expect(m.guarantee.labelA).toBe('Already owned');
    expect(m.guarantee.pullsA).toBe(0);
    expect(m.guarantee.deltaPulls).toBeNull();
    expect(m.guarantee.note).toContain('Plan A: Already owned. Plan B: Guaranteed copy.');
  });

  it('already-owned vs already-owned: no guarantee delta', () => {
    const a = makeScenario({ target: { kind: 'ssr-servant', currentNP: 2, targetNP: 2 } });
    const m = buildComparison(buildResult(a, NA), buildResult(a, NA));
    expect(m.guarantee.labelA).toBe('Already owned');
    expect(m.guarantee.deltaPulls).toBe(0);
    expect(m.guarantee.note).toBeNull();
  });
});

describe('summarizeDifferences', () => {
  it('identical scenarios produce no lines', () => {
    expect(summarizeDifferences(makeScenario(), makeScenario())).toEqual([]);
  });

  it('new-banner zero counters get their own plain line', () => {
    const a = makeScenario({ counters: { pityDone: 187, bonusProgress: 4, guaranteeUsed: false } });
    const b = makeScenario({ counters: { pityDone: 0, bonusProgress: 0, guaranteeUsed: false } });
    expect(summarizeDifferences(a, b)).toContain('counts start at zero (new banner)');
    expect(summarizeDifferences(a, b)).toContain('free pull progress is 0, not 4');
  });

  it('field groups are labelled with values', () => {
    const a = makeScenario();
    const b = makeScenario({
      rulesetId: 'jp-2024-08-04',
      target: { kind: 'ssr-servant', currentNP: 0, targetNP: 5 },
      wallet: { sq: 100, tickets: 0, plannedDailyPulls: 0 },
    });
    const lines = summarizeDifferences(a, b);
    expect(lines).toContain('server differs');
    expect(lines).toContain('copies differ');
    expect(lines).toContain('Saint Quartz you have is 100, not 900');
  });
});

describe('deltaText', () => {
  it('plain signed words', () => {
    expect(deltaText(12, 'pulls')).toBe('12 more pulls');
    expect(deltaText(-3, 'SQ')).toBe('3 fewer SQ');
    expect(deltaText(0, 'pulls')).toBe('No difference');
    expect(deltaText(null, 'SQ')).toBe('Cannot compare');
    expect(deltaText(1234, 'SQ')).toBe('1,234 more SQ');
    expect(deltaText(1, 'pulls')).toBe('1 more pull');
    expect(deltaText(-1, 'pulls')).toBe('1 fewer pull');
  });
});
