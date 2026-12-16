import { describe, expect, it } from 'vitest';
import { decodeScenarios, encodeScenarios } from '../codec';
import { RULESETS, RULESET_NA_2026_07_04 } from '../rulesets';
import { assertV1EmptyRegistry, validateRulesetSeed } from '../seedValidation';
import { validateScenario } from '../validate';
import type { Ruleset } from '../types';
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

  it('HIGH regression: custom+specific WITHOUT opt-in rejects (both missing and false)', () => {
    const base = { ...makeScenario(), rate: { source: 'custom', valuePerPull: 0.01 } };
    expect(validateScenario(base, NA).errors).toContain('customGuaranteeOptIn-required');
    expect(validateScenario({ ...base, customGuaranteeOptIn: false }, NA).errors).toContain('customGuaranteeOptIn-required');
    expect(validateScenario({ ...base, customGuaranteeOptIn: true }, NA).ok).toBe(true);
  });

  it('optIn present-but-false when not required is canonicalised away with notice', () => {
    const r = validateScenario({ ...makeScenario(), customGuaranteeOptIn: false }, NA);
    expect(r.ok).toBe(true);
    expect(r.scenario?.customGuaranteeOptIn).toBeUndefined();
    expect(r.notices).toContain('customGuaranteeOptIn-canonicalised-away');
  });

  it('malformed pityDone rejects in NONE mode too (no silent zeroing)', () => {
    for (const bad of [-5, 1.5, 'x', null]) {
      const s = { ...makeScenario({ guaranteeMode: 'none' }), counters: { pityDone: bad, bonusProgress: 0, guaranteeUsed: false } };
      expect(validateScenario(s, NA).ok).toBe(false);
    }
  });

  it('unknown fields are whitelist-dropped with notices (additionalCopies cannot survive)', () => {
    const s = { ...makeScenario(), additionalCopies: 99, campaignId: 'forged', target: { ...makeScenario().target, additionalCopies: 9 } };
    const r = validateScenario(s, NA);
    expect(r.ok).toBe(true);
    expect(r.scenario).not.toHaveProperty('additionalCopies');
    expect(r.scenario?.target).not.toHaveProperty('additionalCopies');
    expect(r.scenario).not.toHaveProperty('campaignId');
    expect(r.notices.some((n) => n.includes('unknown-field-dropped'))).toBe(true);
  });

  it('uncloneable extra field does not throw', () => {
    const s = { ...makeScenario(), evil: () => 1 };
    expect(() => validateScenario(s, NA)).not.toThrow();
  });

  it('malformed ruleset object returns errors instead of throwing', () => {
    expect(() => validateScenario(makeScenario(), {} as never)).not.toThrow();
    expect(validateScenario(makeScenario(), {} as never).errors).toContain('ruleset-malformed');
    expect(validateScenario(makeScenario(), { ...NA, supportedGuaranteeModes: 'specific' } as never).ok).toBe(false);
  });

  it('continuityExceptionId shape is enforced (non-string / whitespace reject)', () => {
    expect(validateScenario({ ...makeScenario(), scope: { ...makeScenario().scope, continuityExceptionId: 123 } }, NA).ok).toBe(false);
    const carried = makeScenario({ scope: { transition: 'carried-exception', continuityExceptionId: '   ' } });
    expect(validateScenario(carried, NA).ok).toBe(false);
  });

  it('scope IDs: C1 controls reject, padded IDs stored trimmed', () => {
    const padded = makeScenario();
    padded.scope.pityScopeId = '  abc  ';
    const r = validateScenario(padded, NA);
    expect(r.ok).toBe(true);
    expect(r.scenario?.scope.pityScopeId).toBe('abc');
    const ctrl = makeScenario();
    ctrl.scope.pityScopeId = 'a\u0085b';
    expect(validateScenario(ctrl, NA).ok).toBe(false);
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

describe('codec hostile inputs (audit regressions)', () => {
  const encodedBase = () => encodeScenarios([makeScenario()]);

  it('empty/hex numeric params decode to NaN and reject (never 0)', () => {
    for (const bad of ['0.sq=', '0.sq=0x10', '0.sq=%20%20', '0.tickets=1.5', '0.rate=']) {
      const encoded = encodedBase().replace(/0\.(sq|tickets|rate)=[^&]*/, bad);
      const { scenarios } = decodeScenarios(encoded);
      expect(validateScenario(scenarios[0], NA).ok, encoded).toBe(false);
    }
  });

  it('scenario count cap: n beyond MAX_SCENARIOS refuses construction', () => {
    const { scenarios, notices } = decodeScenarios('v=1&n=200');
    expect(scenarios).toEqual([]);
    expect(notices).toContain('scenario-count-exceeds-cap');
  });

  it('duplicate / leading-zero / out-of-range params are noticed', () => {
    const encoded = encodedBase();
    expect(decodeScenarios(encoded + '&0.kind=newLineup').notices.some((x) => x.startsWith('duplicate-param-dropped'))).toBe(true);
    expect(decodeScenarios(encoded + '&00.kind=x').notices.some((x) => x.startsWith('unknown-param-dropped'))).toBe(true);
    expect(decodeScenarios(encoded + '&5.kind=x').notices.some((x) => x.startsWith('unknown-param-dropped'))).toBe(true);
  });

  it('manualPulls in wallet-mode link is rejected by the validator', () => {
    const encoded = encodedBase().replace('0.budget=wallet', '0.budget=wallet&0.manualPulls=5');
    const { scenarios } = decodeScenarios(encoded);
    expect(validateScenario(scenarios[0], NA).errors).toContain('manualPulls-forbidden-in-wallet-mode');
  });

  it('length-8 indexed state round-trips and validates', () => {
    const list = Array.from({ length: 8 }, (_, i) => makeScenario({ label: `s${i}` }));
    const { scenarios } = decodeScenarios(encodeScenarios(list));
    expect(scenarios).toHaveLength(8);
    for (const raw of scenarios) expect(validateScenario(raw, NA).ok).toBe(true);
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
  it('value-incoherent seeds fail (threshold chain, enums, cost literals)', () => {
    const clone = () => structuredClone(RULESET_NA_2026_07_04) as unknown as Record<string, any>;
    const a = clone();
    a.pity = { threshold: null, repeatPolicy: 'repeatable', scope: 'specific-target' };
    expect(validateRulesetSeed(a).ok).toBe(false);
    const b = clone();
    b.rates.soloSSR = 2;
    expect(validateRulesetSeed(b).ok).toBe(false);
    const c = clone();
    c.supportedGuaranteeModes = 'specific';
    expect(validateRulesetSeed(c).ok).toBe(false);
    const d = clone();
    d.cost.dailyCountsToBonus = true;
    expect(validateRulesetSeed(d).ok).toBe(false);
    const e = clone();
    e.continuityExceptions = [{ id: 'x', sourceUrls: [], preservedCounters: ['bogus'], applicability: { campaignIds: [], event: 'bogus', lineupIds: [], requireSameLineupId: true, fromDisplayPeriodIds: [], toDisplayPeriodIds: [] } }];
    expect(validateRulesetSeed(e).ok).toBe(false);
  });

  it('carried non-preserved pity is NOT rescued by none-mode canonicalisation', () => {
    const ruleset: Ruleset = {
      ...NA,
      id: 'synthetic-bonus-only',
      continuityExceptions: [
        {
          id: 'bonus-only',
          sourceUrls: [],
          preservedCounters: ['bonus'],
          applicability: { campaignIds: ['c'], event: 'lineup-repeat-same-named', lineupIds: [], requireSameLineupId: false, fromDisplayPeriodIds: [], toDisplayPeriodIds: [] },
        },
      ],
    };
    const s = makeScenario({
      rulesetId: 'synthetic-bonus-only',
      guaranteeMode: 'none',
      counters: { pityDone: 100, bonusProgress: 0, guaranteeUsed: false },
      scope: { transition: 'carried-exception', continuityExceptionId: 'bonus-only' },
    });
    expect(validateScenario(s, ruleset).ok).toBe(false);
  });

  it('v1 shipped registries are empty', () => {
    expect(() => assertV1EmptyRegistry(RULESETS)).not.toThrow();
  });
});
