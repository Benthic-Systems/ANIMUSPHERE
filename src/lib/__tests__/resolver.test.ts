import { describe, expect, it } from 'vitest';
import { resolveCarriedException } from '../resolver';
import { RULESET_NA_2026_07_04 } from '../rulesets';
import type { Ruleset, Scenario } from '../types';
import { makeScenario } from './fixtures';

// Synthetic fixture exceptions only — shipped v1 registries are empty (plan §5 Option B).
const SYNTHETIC: Ruleset = {
  ...RULESET_NA_2026_07_04,
  id: 'synthetic',
  continuityExceptions: [
    {
      id: 'jp-style-repeat',
      sourceUrls: ['https://example.invalid/jp-style'],
      preservedCounters: ['pity', 'bonus'],
      applicability: {
        campaignIds: ['camp-a'],
        event: 'lineup-repeat-same-named',
        lineupIds: ['L1', 'L2'],
        requireSameLineupId: true,
        fromDisplayPeriodIds: [],
        toDisplayPeriodIds: [],
      },
    },
    {
      id: 'en-style-story-gate',
      sourceUrls: ['https://example.invalid/en-style'],
      preservedCounters: ['pity', 'bonus', 'daily'],
      applicability: {
        campaignIds: ['camp-b'],
        event: 'story-gate-mid-period',
        lineupIds: ['L9'],
        requireSameLineupId: true,
        fromDisplayPeriodIds: [],
        toDisplayPeriodIds: [],
      },
    },
  ],
};
const getSynthetic = (id: string) => (id === 'synthetic' ? SYNTHETIC : undefined);

function scenario(over: Partial<Scenario> = {}): Scenario {
  const s = makeScenario({ rulesetId: 'synthetic', ...over });
  return s;
}
const prev = () =>
  scenario({
    counters: { pityDone: 200, bonusProgress: 5, guaranteeUsed: false },
    scope: { lineupId: 'L1', pityScopeId: 'prev-pity', bonusScopeId: 'prev-bonus', dailyScopeId: 'prev-daily', displayPeriodId: 'per-1', transition: 'fresh' },
  });
const next = () =>
  scenario({
    scope: { lineupId: 'L1', pityScopeId: 'next-pity', bonusScopeId: 'next-bonus', dailyScopeId: 'next-daily', displayPeriodId: 'per-2', transition: 'fresh' },
  });
let mint = 0;
const mintId = () => `minted-${++mint}`;

describe('resolveCarriedException (synthetic JP-style repeat)', () => {
  it('accepts same campaign + same listed lineup; preserves pity+bonus, mints daily', () => {
    mint = 0;
    const r = resolveCarriedException(prev(), next(), { prevCampaignId: 'camp-a', nextCampaignId: 'camp-a', mintId }, 'jp-style-repeat', getSynthetic);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.scenario.scope.transition).toBe('carried-exception');
    expect(r.scenario.scope.pityScopeId).toBe('prev-pity');
    expect(r.scenario.scope.bonusScopeId).toBe('prev-bonus');
    expect(r.scenario.scope.dailyScopeId).toBe('minted-1');
    expect(r.scenario.counters).toEqual({ pityDone: 200, bonusProgress: 5, guaranteeUsed: false });
  });

  it('rejects different campaigns even with same lineupId', () => {
    const r = resolveCarriedException(prev(), next(), { prevCampaignId: 'camp-a', nextCampaignId: 'camp-b' }, 'jp-style-repeat', getSynthetic);
    expect(r).toMatchObject({ ok: false, reason: 'campaign-mismatch' });
  });

  it('rejects null campaign selections, including both-null', () => {
    expect(resolveCarriedException(prev(), next(), { prevCampaignId: null, nextCampaignId: null }, 'jp-style-repeat', getSynthetic).ok).toBe(false);
    expect(resolveCarriedException(prev(), next(), { prevCampaignId: null, nextCampaignId: 'camp-a' }, 'jp-style-repeat', getSynthetic).ok).toBe(false);
    expect(resolveCarriedException(prev(), next(), { prevCampaignId: '', nextCampaignId: '' }, 'jp-style-repeat', getSynthetic).ok).toBe(false);
  });

  it('rejects equal valid campaign that is not in this exception', () => {
    const r = resolveCarriedException(prev(), next(), { prevCampaignId: 'camp-b', nextCampaignId: 'camp-b' }, 'jp-style-repeat', getSynthetic);
    expect(r).toMatchObject({ ok: false, reason: 'campaign-not-in-exception' });
  });

  it('rejects different lineupId under requireSameLineupId', () => {
    const n = next();
    n.scope.lineupId = 'L2';
    const r = resolveCarriedException(prev(), n, { prevCampaignId: 'camp-a', nextCampaignId: 'camp-a' }, 'jp-style-repeat', getSynthetic);
    expect(r).toMatchObject({ ok: false, reason: 'lineup-mismatch' });
  });

  it('rejects lineupId absent from a non-empty enumeration', () => {
    const n = next();
    n.scope.lineupId = 'L-other';
    const p = prev();
    p.scope.lineupId = 'L-other';
    const r = resolveCarriedException(p, n, { prevCampaignId: 'camp-a', nextCampaignId: 'camp-a' }, 'jp-style-repeat', getSynthetic);
    expect(r.ok).toBe(false);
  });

  it('rejects unknown exceptionId (incl. every v1 shipped ruleset)', () => {
    expect(resolveCarriedException(prev(), next(), { prevCampaignId: 'camp-a', nextCampaignId: 'camp-a' }, 'nope', getSynthetic).ok).toBe(false);
    const naPrev = makeScenario();
    const naNext = makeScenario();
    expect(
      resolveCarriedException(naPrev, naNext, { prevCampaignId: 'camp-a', nextCampaignId: 'camp-a' }, 'jp-style-repeat', (id) =>
        id === RULESET_NA_2026_07_04.id ? RULESET_NA_2026_07_04 : undefined,
      ).ok,
    ).toBe(false);
  });

  it('rejects ruleset mismatch between prev and next', () => {
    const n = next();
    n.rulesetId = 'na-2026-07-04';
    expect(resolveCarriedException(prev(), n, { prevCampaignId: 'camp-a', nextCampaignId: 'camp-a' }, 'jp-style-repeat', getSynthetic).ok).toBe(false);
  });
});

describe('story-gate synthetic exception', () => {
  it('requires unchanged displayPeriodId and preserves daily', () => {
    const p = prev();
    p.scope.lineupId = 'L9';
    const n = next();
    n.scope.lineupId = 'L9';
    n.scope.displayPeriodId = 'per-1';
    const r = resolveCarriedException(p, n, { prevCampaignId: 'camp-b', nextCampaignId: 'camp-b', mintId }, 'en-style-story-gate', getSynthetic);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.scenario.scope.dailyScopeId).toBe('prev-daily');

    const n2 = next();
    n2.scope.lineupId = 'L9'; // displayPeriodId per-2 ≠ prev per-1
    expect(resolveCarriedException(p, n2, { prevCampaignId: 'camp-b', nextCampaignId: 'camp-b' }, 'en-style-story-gate', getSynthetic)).toMatchObject({
      ok: false,
      reason: 'story-gate-period-changed',
    });
  });
});
