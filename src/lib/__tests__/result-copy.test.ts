import { describe, expect, it } from 'vitest';
import {
  buildShareText,
  customModeWarning,
  ELEVEN_PULL_CAVEAT,
  formatPercent,
  forwardStripText,
  scopedConversionSentence,
  ticketEvidenceSentence,
  VALIDITY_CHIP,
  walletReadoutText,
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

  it('percent formatter obeys structural certainty', () => {
    expect(formatPercent(1, 330, 330)).toBe('100%');
    expect(formatPercent(0.999999, null, 4661)).not.toBe('100%');
    expect(formatPercent(0.996, null, 700)).toBe('>99.9%'); // integer rounding must not print 100%
    expect(formatPercent(0.78, 330, 73)).toBe('78%');
  });

  it('forward strip text, wallet and manual variants', () => {
    expect(
      forwardStripText({ counted: 73, cdf: 0.78, certainAt: 330, currentNP: 0, targetNP: 2, additionalCopies: 2, manual: false }),
    ).toBe('With your 73 pulls: 78% chance of getting the 2 copies you still need.');
    expect(
      forwardStripText({ counted: 100, cdf: 0.5, certainAt: null, currentNP: 1, targetNP: 3, additionalCopies: 2, manual: true }),
    ).toContain('manually-entered pulls');
    expect(
      forwardStripText({ counted: 100, cdf: 0.5, certainAt: null, currentNP: 1, targetNP: 3, additionalCopies: 2, manual: true }),
    ).toContain('reaching NP3 (2 copies to go)');
  });

  it('wallet readout from breakdown', () => {
    expect(walletReadoutText({ manual: false, ticketsUsed: 23, sqSpent: 900, countedObtained: 353, bonusPulls: 30 })).toBe(
      '23 tickets + 900 SQ → 353 pulls (incl. 30 bonus pulls).',
    );
    expect(walletReadoutText({ manual: true, manualPulls: 42 })).toBe('42 pulls (manual count).');
  });

  it('share text carries title line 1 and guarantee row', () => {
    const r = buildResult(makeScenario(), RULESET_NA_2026_07_04);
    const text = buildShareText(r);
    expect(text.split('\n')[0]).toBe('ANIMUSPHERE');
    expect(text).toContain('Guarantee: by 330 pulls (900 SQ) (hard pity)');
    expect(text).toContain('Expected average: 116 pulls - 318 SQ');
    expect(text).toContain('90% ★ planning point, where many players aim: 287 pulls - 783 SQ');
    expect(text.match(/unofficial FGO summon odds calculator/g)).toHaveLength(1); // once, at the end
    expect(r.guaranteeBreakdown?.sqSpent).toBe(900);
    expect(r.expectedBreakdown?.countedObtained).toBeGreaterThanOrEqual(116);
    expect(r.assumptionsApplied).toContain('bundle-pricing:canonical');
  });

  it('share text includes the mandatory custom-mode warning for custom rates', () => {
    const s = makeScenario({ rate: { source: 'custom', valuePerPull: 0.016 } });
    const r = buildResult(s, RULESET_NA_2026_07_04);
    const text = buildShareText(r);
    expect(text).toContain('Custom mode: the 330 guarantee is not modelled for this target.');
  });

  it('manual mode drops wallet-packaging assumption tokens', () => {
    const s = makeScenario({ budget: { source: 'manualPulls', manualPulls: 50 } });
    const r = buildResult(s, RULESET_NA_2026_07_04);
    expect(r.assumptionsApplied).not.toContain('spend:ticketsFirst');
    expect(r.assumptionsApplied).not.toContain('bundle-pricing:canonical');
  });

  it('ticket evidence sentence only when not official', () => {
    expect(ticketEvidenceSentence(RULESET_NA_2026_07_04)).toContain('community-sourced');
    const official = { ...RULESET_NA_2026_07_04, cost: { ...RULESET_NA_2026_07_04.cost, ticketAdvancesBonusEvidence: 'official' as const } };
    expect(ticketEvidenceSentence(official)).toBeNull();
  });
});
