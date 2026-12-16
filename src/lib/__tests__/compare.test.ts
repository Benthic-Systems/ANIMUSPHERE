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
    expect(m.lines).toContain('Plan B chance is the same as Plan A.');
  });

  it('manual-pulls side: SQ line explains SQ is not counted', () => {
    const b = makeScenario({ budget: { source: 'manualPulls', manualPulls: 200 } });
    const m = buildComparison(buildResult(np(1), NA), buildResult(b, NA));
    expect(m.rows.find((r) => r.q === 0.9)?.sqB).toBeNull();
    expect(m.lines).toContain('SQ to reach 90% is not counted for a plan where you type your pulls.');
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
    // The note lives on the guarantee row, never duplicated into the lines.
    expect(m.lines).not.toContain('Only Plan B reaches a guarantee here.');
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

  it('points line is derived from the displayed percents', () => {
    const a = makeScenario({ rate: { source: 'custom', valuePerPull: 0.01079 }, guaranteeMode: 'none' });
    const b = makeScenario({ rate: { source: 'custom', valuePerPull: 0.01133 }, guaranteeMode: 'none' });
    const m = buildComparison(buildResult(a, NA), buildResult(b, NA));
    expect(m.lines).toContain('Plan A has 330 pulls: 97% chance. Plan B has 330 pulls: 98% chance.');
    // 98 - 97 = 1 displayed point, singular, even though raw CDFs differ by ~0.46 points.
    expect(m.lines).toContain('Plan B chance is 1 point higher than Plan A.');
  });

  it('structural 100% vs >99.9% never claims "same chance"', () => {
    const b = makeScenario({ rate: { source: 'custom', valuePerPull: 0.01605 }, guaranteeMode: 'none' });
    const m = buildComparison(buildResult(np(1), NA), buildResult(b, NA));
    expect(m.lines.some((l) => l.includes('>99.9%'))).toBe(true);
    expect(m.lines).toContain('Plan A gets the copies for sure at that many pulls. Plan B does not.');
    expect(m.lines.some((l) => l.includes('same as Plan A'))).toBe(false);
  });

  it('already-owned chance line does not attribute 100% to a pull count', () => {
    const a = makeScenario({ target: { kind: 'ssr-servant', currentNP: 1, targetNP: 1 } });
    const m = buildComparison(buildResult(a, NA), buildResult(np(1), NA));
    expect(m.lines[0]).toContain('Plan A: you already have the copies.');
  });

  it('manual pulls plus never-reaches-90% still reports the never plan', () => {
    const a = makeScenario({ budget: { source: 'manualPulls', manualPulls: 200 } });
    const b = makeScenario({ rate: { source: 'custom', valuePerPull: 0 }, guaranteeMode: 'none' });
    const m = buildComparison(buildResult(a, NA), buildResult(b, NA));
    expect(m.lines).toContain('Plan B never reaches 90% here.');
  });

  it('hypothetical guarantee is labelled pretend, never a real guarantee', () => {
    const b = makeScenario({ rate: { source: 'custom', valuePerPull: 0.016 }, guaranteeMode: 'specific', customGuaranteeOptIn: true });
    const m = buildComparison(buildResult(np(1), NA), buildResult(b, NA));
    expect(m.guarantee.labelB).toBe('Pretend guaranteed copy');
    expect(m.guarantee.note).toBe('Plan B guaranteed copy is pretend (your own chance).');
  });

  it('sure-thing (rate-one) vs pity guarantee: same scope, delta computed, no kind note', () => {
    const a = makeScenario({ rate: { source: 'custom', valuePerPull: 1 }, guaranteeMode: 'none' });
    const m = buildComparison(buildResult(a, NA), buildResult(np(1), NA));
    expect(m.guarantee.labelA).toBe('Sure thing (every pull works)');
    expect(m.guarantee.deltaPulls).toBe(329);
    expect(m.guarantee.note).toBeNull();
  });

  it('no guarantee in either plan gets an explicit note', () => {
    const a = makeScenario({ guaranteeMode: 'none' });
    const m = buildComparison(buildResult(a, NA), buildResult(a, NA));
    expect(m.guarantee.note).toBe('No guaranteed copy in either plan.');
    expect(m.guarantee.deltaPulls).toBeNull();
  });

  it('expected delta is the difference of the rounded displayed values', () => {
    const b = makeScenario({ target: { kind: 'ssr-servant', currentNP: 2, targetNP: 5 } });
    const m = buildComparison(buildResult(np(1), NA), buildResult(b, NA));
    expect(m.expected.pullsA).toBe(116);
    expect(m.expected.pullsB).toBe(349);
    // 349 - 116 = 233 displayed; round(rawB - rawA) would be 232.
    expect(m.expected.deltaPulls).toBe(233);
  });

  it('owned certainty wording never credits pull counts', () => {
    const a = makeScenario({ target: { kind: 'ssr-servant', currentNP: 1, targetNP: 1 } });
    const b = makeScenario({ rate: { source: 'custom', valuePerPull: 0.01605 }, guaranteeMode: 'none' });
    const m = buildComparison(buildResult(a, NA), buildResult(b, NA));
    expect(m.lines).toContain('Plan B is not certain to get the copies with those pulls.');
    expect(m.lines.some((l) => l.includes('for sure at that many pulls'))).toBe(false);
  });

  it('owned vs owned emits no dangling chance comparison', () => {
    const a = makeScenario({ target: { kind: 'ssr-servant', currentNP: 2, targetNP: 2 } });
    const m = buildComparison(buildResult(a, NA), buildResult(a, NA));
    expect(m.lines[0]).toContain('Plan A: you already have the copies. Plan B: you already have the copies.');
    expect(m.lines.some((l) => l.includes('same as Plan A'))).toBe(false);
  });

  it('one typed pull is singular', () => {
    const a = makeScenario({ budget: { source: 'manualPulls', manualPulls: 1 } });
    const m = buildComparison(buildResult(a, NA), buildResult(np(1), NA));
    expect(m.lines[0]).toContain('Plan A has 1 pull you typed:');
  });

  it('pretend guarantee vs no guarantee: pretend note wins and nothing deltas', () => {
    const a = makeScenario({ guaranteeMode: 'none' });
    const b = makeScenario({ rate: { source: 'custom', valuePerPull: 0.016 }, guaranteeMode: 'specific', customGuaranteeOptIn: true });
    const m = buildComparison(buildResult(a, NA), buildResult(b, NA));
    expect(m.guarantee.note).toBe('Plan B guaranteed copy is pretend (your own chance).');
    expect(m.guarantee.deltaPulls).toBeNull();
  });

  it('pretend first-copy guarantee is labelled pretend', () => {
    const b = makeScenario({
      rulesetId: 'toy-once-per-lineup',
      rate: { source: 'custom', valuePerPull: 0.016 },
      guaranteeMode: 'specific',
      customGuaranteeOptIn: true,
      target: { kind: 'ssr-servant', currentNP: 0, targetNP: 2 },
    });
    const m = buildComparison(buildResult(np(1), NA), buildResult(b, ONCE_RULESET));
    expect(m.guarantee.labelB).toBe('Pretend first copy guaranteed');
  });

  it('guarantee row carries the assumed-Paid-SQ flags', () => {
    const a = makeScenario({ wallet: { sq: 900, tickets: 0, plannedDailyPulls: 3 } });
    const m = buildComparison(buildResult(a, NA), buildResult(a, NA));
    expect(m.guarantee.dailyA).toBe(true);
    expect(m.guarantee.dailyB).toBe(true);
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
    const b = makeScenario({ kind: 'newLineup', counters: { pityDone: 0, bonusProgress: 0, guaranteeUsed: false } });
    expect(summarizeDifferences(a, b)).toContain('Counts start at zero in Plan B (new banner)');
    expect(summarizeDifferences(a, b)).toContain('Free pull progress: Plan A 4, Plan B 0');
  });

  it('zero pulls done without a fresh scope is not called a new banner', () => {
    const a = makeScenario({ counters: { pityDone: 187, bonusProgress: 0, guaranteeUsed: false } });
    const b = makeScenario({ counters: { pityDone: 0, bonusProgress: 0, guaranteeUsed: false } });
    const lines = summarizeDifferences(a, b);
    expect(lines).toContain('Pulls done: Plan A 187, Plan B 0');
    expect(lines.some((l) => l.includes('new banner'))).toBe(false);
  });

  it('guaranteeUsed, manual pulls, and paid stones get their own lines', () => {
    const a = makeScenario({ budget: { source: 'manualPulls', manualPulls: 100 } });
    const b = makeScenario({
      budget: { source: 'manualPulls', manualPulls: 200 },
      counters: { pityDone: 0, bonusProgress: 0, guaranteeUsed: true },
      wallet: { sq: 900, tickets: 0, plannedDailyPulls: 0, paidSq: 100 },
    });
    const lines = summarizeDifferences(a, b);
    expect(lines).toContain('Guaranteed copy already used: Plan A no, Plan B yes');
    expect(lines).toContain('Pulls you can spend: Plan A 100, Plan B 200');
    expect(lines).toContain('Paid stones you have: Plan A not set, Plan B 100');
  });

  it('chance chip percent has no float artefacts', () => {
    const a = makeScenario();
    const b = makeScenario({ rate: { source: 'custom', valuePerPull: 0.014 } });
    expect(summarizeDifferences(a, b)).toContain('Chance: Plan A uses the normal featured chance, Plan B uses 1.4% (your own chance)');
  });

  it('banner chip never leaks the raw currentLineup kind', () => {
    const a = makeScenario();
    const b = makeScenario({ kind: 'newLineup' });
    expect(summarizeDifferences(a, b)).toContain('Banner: Plan A is this banner, Plan B is a new banner');
  });

  it('field groups are labelled with values', () => {
    const a = makeScenario();
    const b = makeScenario({
      rulesetId: 'jp-2024-08-04',
      target: { kind: 'ssr-servant', currentNP: 0, targetNP: 5 },
      wallet: { sq: 100, tickets: 0, plannedDailyPulls: 0 },
    });
    const lines = summarizeDifferences(a, b);
    expect(lines).toContain('Server: Plan A is North America, Plan B is Japan');
    expect(lines).toContain('Copies you want: Plan A 1, Plan B 5');
    expect(lines).toContain('Saint Quartz you have: Plan A 900, Plan B 100');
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
