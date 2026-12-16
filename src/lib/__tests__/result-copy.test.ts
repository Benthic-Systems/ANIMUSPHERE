import { describe, expect, it } from 'vitest';
import {
  customModeWarning,
  ELEVEN_PULL_CAVEAT,
  scopedConversionSentence,
  ticketEvidenceSentence,
  VALIDITY_CHIP,
} from '../copy';
import { RULESET_NA_2026_07_04 } from '../rulesets';
import { buildResult } from '../result';
import { makeScenario } from './fixtures';

describe('buildResult assumptionsApplied', () => {
  it('carries ruleset/rate/guarantee/ticket-evidence tokens', () => {
    const s = makeScenario({ wallet: { sq: 900, tickets: 10, plannedDailyPulls: 0 } });
    const r = buildResult(s, RULESET_NA_2026_07_04);
    expect(r.assumptionsApplied).toContain('ruleset:na-2026-07-04');
    expect(r.assumptionsApplied).toContain('verified-as-of:2026-12-15');
    expect(r.assumptionsApplied).toContain('rate:preset:solo-ssr:0.008');
    expect(r.assumptionsApplied).toContain('guarantee:specific');
    expect(r.assumptionsApplied).toContain('ticket-advances-bonus:community');
    expect(r.assumptionsApplied).toContain('continuity-exceptions:not-modelled-v1');
    expect(r.forward?.ticketsUsed).toBe(10);
  });

  it('daily-assumes-paid-sq token when Paid SQ is unknown and dailies are used', () => {
    const s = makeScenario({ wallet: { sq: 30, tickets: 0, plannedDailyPulls: 5 } });
    const r = buildResult(s, RULESET_NA_2026_07_04);
    expect(r.assumptionsApplied).toContain('daily-assumes-paid-sq');
  });

  it('passes through carried-exception-asserted validation notices', () => {
    const r = buildResult(makeScenario(), RULESET_NA_2026_07_04, {
      validationNotices: ['carried-exception-asserted:legacy-x'],
    });
    expect(r.assumptionsApplied).toContain('carried-exception-asserted:legacy-x');
  });

  it('manualPulls mode: no solver breakdowns, quantiles still from the engine', () => {
    const s = makeScenario({ budget: { source: 'manualPulls', manualPulls: 100 } });
    const r = buildResult(s, RULESET_NA_2026_07_04);
    expect(r.forward).toBeNull();
    expect(r.inverseByQuantile[0].breakdown).toBeNull();
    expect(r.quantiles[0].pulls).toBe(87);
  });
});

describe('copy builders', () => {
  it('11-pull caveat wording', () => {
    expect(ELEVEN_PULL_CAVEAT).toContain('not exact in-game distributions');
    expect(ELEVEN_PULL_CAVEAT).toContain('direction and size of any difference are not disclosed');
  });

  it('custom-mode warning, plain and hypothetical', () => {
    expect(customModeWarning(false)).toContain('Custom mode: the 330 guarantee is not modelled');
    expect(customModeWarning(false)).not.toContain('Hypothetical guarantee applied');
    expect(customModeWarning(true)).toContain('Hypothetical guarantee applied at your request');
  });

  it('scoped conversion sentence interpolates ruleset values', () => {
    const sentence = scopedConversionSentence(RULESET_NA_2026_07_04);
    expect(sentence).toContain('300 such summons (= 900 SQ) earn 30 +1 bonus summons = 330 counted summons');
  });

  it('validity chip states carry is not modelled', () => {
    expect(VALIDITY_CHIP).toContain('Carry across periods is not modelled here');
  });

  it('ticket evidence sentence only when not official', () => {
    expect(ticketEvidenceSentence(RULESET_NA_2026_07_04)).toContain('community-sourced');
    const official = { ...RULESET_NA_2026_07_04, cost: { ...RULESET_NA_2026_07_04.cost, ticketAdvancesBonusEvidence: 'official' as const } };
    expect(ticketEvidenceSentence(official)).toBeNull();
  });
});
