import { describe, expect, it } from 'vitest';
import { decodeScenarios, encodeScenarios } from '../codec';
import { RULESETS, RULESET_NA_2026_07_04 } from '../rulesets';
import { assertV1EmptyRegistry, validateRulesetSeed } from '../seedValidation';
import { validateScenario } from '../validate';
import { makeScenario, ONCE_RULESET } from './fixtures';

const NA = RULESET_NA_2026_07_04;

describe('validateScenario', () => {
  it('accepts the base scenario and does not mutate input', () => {
    const s = makeScenario();
    const before = JSON.stringify(s);
    const r = validateScenario(s, NA);
    expect(r.ok).toBe(true);
    expect(JSON.stringify(s)).toBe(before);
  });

  it('rejects malformed numerics (negative/fractional/oversized)', () => {
    expect(validateScenario(makeScenario({ wallet: { sq: -1, tickets: 0, plannedDailyPulls: 0 } }), NA).ok).toBe(false);
    expect(validateScenario(makeScenario({ wallet: { sq: 10.5, tickets: 0, plannedDailyPulls: 0 } }), NA).ok).toBe(false);
    expect(validateScenario(makeScenario({ counters: { pityDone: 0, bonusProgress: 10, guaranteeUsed: false } }), NA).ok).toBe(false);
    expect(validateScenario(makeScenario({ counters: { pityDone: 330, bonusProgress: 0, guaranteeUsed: false } }), NA).ok).toBe(false);
  });

  it('paidSq must be ≤ sq', () => {
    expect(validateScenario(makeScenario({ wallet: { sq: 10, paidSq: 11, tickets: 0, plannedDailyPulls: 0 } }), NA).ok).toBe(false);
  });

  it('bonusProgress validated independent of pity state (no pity.mode)', () => {
    const s = makeScenario({ guaranteeMode: 'none', counters: { pityDone: 0, bonusProgress: 7, guaranteeUsed: false } });
    const r = validateScenario(s, NA);
    expect(r.ok).toBe(true);
    expect(r.scenario?.counters.bonusProgress).toBe(7); // NOT canonicalised away
  });

  it('guaranteeMode none canonicalises pityDone to 0 with notice', () => {
    const s = makeScenario({ guaranteeMode: 'none', counters: { pityDone: 50, bonusProgress: 0, guaranteeUsed: false } });
    const r = validateScenario(s, NA);
    expect(r.ok).toBe(true);
    expect(r.scenario?.counters.pityDone).toBe(0);
    expect(r.notices).toContain('pityDone-canonicalised-zero-no-guarantee');
  });

  it('guaranteeUsed=true under repeatable: canonicalised false, live pityDone kept', () => {
    const s = makeScenario({ counters: { pityDone: 187, bonusProgress: 0, guaranteeUsed: true } });
    const r = validateScenario(s, NA);
    expect(r.ok).toBe(true);
    expect(r.scenario?.counters.guaranteeUsed).toBe(false);
    expect(r.scenario?.counters.pityDone).toBe(187);
    expect(r.notices).toContain('guaranteeUsed-canonicalised-false');
    expect(r.notices).not.toContain('pity-done-canonicalised-guarantee-used');
  });

  it('guaranteeUsed=true under once-per-lineup: pityDone canonicalised to 0 + notice', () => {
    const s = makeScenario({ rulesetId: 'toy-once-per-lineup', counters: { pityDone: 100, bonusProgress: 0, guaranteeUsed: true } });
    const r = validateScenario(s, ONCE_RULESET);
    expect(r.ok).toBe(true);
    expect(r.scenario?.counters.pityDone).toBe(0);
    expect(r.notices).toContain('pity-done-canonicalised-guarantee-used');
  });

  it('customGuaranteeOptIn non-boolean rejects', () => {
    const s = { ...makeScenario(), rate: { source: 'custom', valuePerPull: 0.01 }, customGuaranteeOptIn: 'yes' };
    expect(validateScenario(s, NA).ok).toBe(false);
  });

  it('unknown rulesetId rejects', () => {
    expect(validateScenario(makeScenario({ rulesetId: 'nope' }), NA).ok).toBe(false);
  });

  it('manualPulls required iff manual source', () => {
    expect(validateScenario(makeScenario({ budget: { source: 'manualPulls', manualPulls: -3 } }), NA).ok).toBe(false);
    expect(validateScenario(makeScenario({ budget: { source: 'manualPulls', manualPulls: 42 } }), NA).ok).toBe(true);
  });

  it('extraCopiesBeyondNP5 nonzero requires targetNP 5', () => {
    const s = makeScenario({ target: { kind: 'ssr-servant', currentNP: 0, targetNP: 3, extraCopiesBeyondNP5: 1 } });
    expect(validateScenario(s, NA).ok).toBe(false);
  });

  it('carried-exception with unknown exception (v1 empty registry) ⇒ asserted, ok', () => {
    const s = makeScenario({ scope: { transition: 'carried-exception', continuityExceptionId: 'some-legacy-exception' } });
    const r = validateScenario(s, NA);
    expect(r.ok).toBe(true);
    expect(r.notices).toContain('carried-exception-asserted:some-legacy-exception');
  });

  it('reset-new-scope later snapshot with accrued counters stays valid', () => {
    const s = makeScenario({
      scope: { transition: 'reset-new-scope' },
      counters: { pityDone: 187, bonusProgress: 3, guaranteeUsed: false },
    });
    expect(validateScenario(s, NA).ok).toBe(true);
  });
});

describe('URL codec', () => {
  it('round-trip: encode → decode → validate', () => {
    const s = makeScenario({
      label: 'test scenario',
      counters: { pityDone: 187, bonusProgress: 4, guaranteeUsed: false },
      wallet: { sq: 500, paidSq: 100, tickets: 12, plannedDailyPulls: 3, dailySlotsRemaining: 5 },
    });
    const encoded = encodeScenarios([s]);
    const { scenarios, notices } = decodeScenarios(encoded);
    expect(notices).toEqual([]);
    expect(scenarios).toHaveLength(1);
    const r = validateScenario(scenarios[0], NA);
    expect(r.ok).toBe(true);
    expect(r.scenario).toEqual(s);
  });

  it('two-scenario indexed round-trip', () => {
    const a = makeScenario();
    const b = makeScenario({ target: { kind: 'ssr-servant', currentNP: 1, targetNP: 2 }, kind: 'newLineup' });
    const { scenarios } = decodeScenarios(encodeScenarios([a, b]));
    expect(scenarios).toHaveLength(2);
    expect(validateScenario(scenarios[1], NA).ok).toBe(true);
  });

  it('unknown future codec version ⇒ safe defaults + notice, no misparse', () => {
    const { scenarios, notices } = decodeScenarios('v=2&n=1&0.kind=currentLineup');
    expect(scenarios).toEqual([]);
    expect(notices).toContain('unknown-codec-version');
  });

  it('unknown params dropped with notice', () => {
    const encoded = encodeScenarios([makeScenario()]) + '&bogus=1&0.unknownField=x';
    const { notices } = decodeScenarios(encoded);
    expect(notices.some((x) => x.startsWith('unknown-param-dropped'))).toBe(true);
  });

  it('non-boolean optIn string survives decode for the validator to reject', () => {
    const encoded = encodeScenarios([makeScenario()]).replace(/&[^&]*optIn[^&]*/, '') + '&0.optIn=yes';
    const { scenarios } = decodeScenarios(encoded);
    const raw = scenarios[0] as { customGuaranteeOptIn: unknown };
    expect(raw.customGuaranteeOptIn).toBe('yes');
    expect(validateScenario(raw, NA).ok).toBe(false);
  });
});

describe('ruleset seeds', () => {
  it('shipped seeds pass exact-key validation', () => {
    for (const r of RULESETS) expect(validateRulesetSeed(r).ok).toBe(true);
  });
  it('corrupted seed with from/to keys fails', () => {
    const bad = structuredClone(RULESET_NA_2026_07_04) as unknown as Record<string, any>;
    bad.continuityExceptions = [
      {
        id: 'bad', sourceUrls: [], preservedCounters: ['pity'],
        applicability: { campaignIds: ['c'], event: 'lineup-repeat-same-named', lineupIds: [], requireSameLineupId: true, from: [], to: [] },
      },
    ];
    const r = validateRulesetSeed(bad);
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('unknown-key from'))).toBe(true);
  });
  it('v1 shipped registries are empty', () => {
    expect(() => assertV1EmptyRegistry(RULESETS)).not.toThrow();
  });
});
