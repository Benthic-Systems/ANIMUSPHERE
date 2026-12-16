import { describe, expect, it } from 'vitest';
import { resetToNewScope, resolveCarriedException } from '../resolver';
import { RULESET_NA_2026_07_04 } from '../rulesets';
import type { Ruleset, Scenario } from '../types';
import { makeScenario, type ScenarioOverrides } from './fixtures';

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

function scenario(over: ScenarioOverrides = {}): Scenario {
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

describe('resolver matrix subcases (synthetic ruleset)', () => {
  const EXTRA: Ruleset = {
    ...SYNTHETIC,
    continuityExceptions: [
      {
        id: 'wildcard',
        sourceUrls: [],
        preservedCounters: ['pity'],
        applicability: { campaignIds: ['camp-w'], event: 'lineup-repeat-same-named', lineupIds: [], requireSameLineupId: false, fromDisplayPeriodIds: [], toDisplayPeriodIds: [] },
      },
      {
        id: 'periods',
        sourceUrls: [],
        preservedCounters: ['pity'],
        applicability: { campaignIds: ['camp-p'], event: 'lineup-repeat-same-named', lineupIds: ['L1', 'L2'], requireSameLineupId: false, fromDisplayPeriodIds: ['per-1'], toDisplayPeriodIds: ['per-2'] },
      },
    ],
  };
  const getExtra = (id: string) => (id === 'synthetic' ? EXTRA : undefined);

  it('wildcard [] + requireSame=false accepts different lineupIds in same campaign', () => {
    const n = next();
    n.scope.lineupId = 'anything';
    const r = resolveCarriedException(prev(), n, { prevCampaignId: 'camp-w', nextCampaignId: 'camp-w', mintId }, 'wildcard', getExtra);
    expect(r.ok).toBe(true);
  });

  it('requireSame=false still enforces a non-empty lineupIds membership', () => {
    const p = prev(); // L1, per-1
    const n = next(); // per-2
    n.scope.lineupId = 'L2';
    expect(resolveCarriedException(p, n, { prevCampaignId: 'camp-p', nextCampaignId: 'camp-p', mintId }, 'periods', getExtra).ok).toBe(true);
    const bad = next();
    bad.scope.lineupId = 'unlisted';
    expect(resolveCarriedException(p, bad, { prevCampaignId: 'camp-p', nextCampaignId: 'camp-p', mintId }, 'periods', getExtra)).toMatchObject({
      ok: false,
      reason: 'next-lineup-not-enumerated',
    });
  });

  it('non-empty from/to period lists reject out-of-list periods', () => {
    const p = prev();
    p.scope.displayPeriodId = 'per-other';
    const n = next(); // per-2, L1
    expect(resolveCarriedException(p, n, { prevCampaignId: 'camp-p', nextCampaignId: 'camp-p' }, 'periods', getExtra)).toMatchObject({
      ok: false,
      reason: 'prev-period-not-allowed',
    });
    const p2 = prev();
    const n2 = next();
    n2.scope.displayPeriodId = 'per-other';
    expect(resolveCarriedException(p2, n2, { prevCampaignId: 'camp-p', nextCampaignId: 'camp-p' }, 'periods', getExtra)).toMatchObject({
      ok: false,
      reason: 'next-period-not-allowed',
    });
  });

  it('mint collision with an existing scope ID is retried, not accepted', () => {
    const candidates = ['prev-pity', 'fresh-pity', 'fresh-bonus', 'fresh-daily'];
    let i = 0;
    const collidingMint = () => candidates[Math.min(i++, candidates.length - 1)];
    const r = resolveCarriedException(prev(), next(), { prevCampaignId: 'camp-w', nextCampaignId: 'camp-w', mintId: collidingMint }, 'wildcard', getExtra);
    // wildcard preserves pity (prev-pity inherited); bonus/daily minted fresh:
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.scenario.scope.pityScopeId).toBe('prev-pity');
      expect(r.scenario.scope.bonusScopeId).not.toBe('prev-pity');
      expect(r.scenario.scope.dailyScopeId).not.toBe(r.scenario.scope.bonusScopeId);
    }
  });
});

describe('resetToNewScope (badge reset action, plan §5)', () => {
  it.each(['currentLineup', 'newLineup'] as const)('preserves kind=%s and zeroes counters with fresh scope IDs', (kind) => {
    const original = scenario({
      kind,
      counters: { pityDone: 200, bonusProgress: 5, guaranteeUsed: true },
      scope: { transition: 'carried-exception', continuityExceptionId: 'jp-style-repeat', pityScopeId: 'old-pity', bonusScopeId: 'old-bonus', dailyScopeId: 'old-daily' },
      wallet: { sq: 100, tickets: 3, plannedDailyPulls: 7 },
    });
    let seq = 0;
    const r = resetToNewScope(original, { mintId: () => `fresh-${++seq}` });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.scenario.kind).toBe(kind);
    expect(r.scenario.scope.transition).toBe('reset-new-scope');
    expect(r.scenario.scope.continuityExceptionId).toBeUndefined();
    expect(r.scenario.counters).toEqual({ pityDone: 0, bonusProgress: 0, guaranteeUsed: false });
    expect(r.scenario.wallet.plannedDailyPulls).toBe(7); // never auto-locked
    const ids = [r.scenario.scope.pityScopeId, r.scenario.scope.bonusScopeId, r.scenario.scope.dailyScopeId];
    expect(new Set(ids).size).toBe(3);
    for (const id of ids) expect(['old-pity', 'old-bonus', 'old-daily']).not.toContain(id);
    // Input unmutated
    expect(original.counters.pityDone).toBe(200);
    expect(original.scope.transition).toBe('carried-exception');
  });
});
