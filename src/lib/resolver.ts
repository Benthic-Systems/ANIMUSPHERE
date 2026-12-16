import type { Ruleset, Scenario } from './types';

// Continuity-exception resolver (plan §5/§7). UI-action only: it has both
// scenarios plus transient picker campaign selections. Campaign identity is an
// explicit input — never read from prev/next (Scenario has no campaign field),
// never derived from lineupId/displayPeriodId, never inferred from component state.
// Shipped v1 registries are empty, so in v1 this always rejects unknown exceptionIds;
// it is exercised against synthetic fixture exceptions in tests.

export interface ResolverContext {
  prevCampaignId: string | null;
  nextCampaignId: string | null;
  mintId?: () => string;
}

export type ResolveResult =
  | { ok: true; scenario: Scenario }
  | { ok: false; reason: string };

let mintCounter = 0;
const defaultMint = () => `minted-${++mintCounter}`;

export function resolveCarriedException(
  prev: Scenario,
  next: Scenario,
  ctx: ResolverContext,
  exceptionId: string,
  getRuleset: (id: string) => Ruleset | undefined,
): ResolveResult {
  const reject = (reason: string): ResolveResult => ({ ok: false, reason });
  const { prevCampaignId, nextCampaignId } = ctx;
  const mintId = ctx.mintId ?? defaultMint;

  // Both null is NOT a match; an imported prev has no picker selection ⇒ null ⇒ reject.
  if (!prevCampaignId || !nextCampaignId) return reject('campaign-not-selected');
  if (prevCampaignId !== nextCampaignId) return reject('campaign-mismatch');
  if (next.rulesetId !== prev.rulesetId) return reject('ruleset-mismatch');
  const ruleset = getRuleset(prev.rulesetId);
  if (!ruleset) return reject('unknown-ruleset');
  const exception = ruleset.continuityExceptions.find((e) => e.id === exceptionId);
  if (!exception) return reject('unknown-exception');
  if (!exception.applicability.campaignIds.includes(prevCampaignId)) return reject('campaign-not-in-exception');

  const { applicability } = exception;
  if (applicability.requireSameLineupId && prev.scope.lineupId !== next.scope.lineupId) {
    return reject('lineup-mismatch');
  }
  if (applicability.lineupIds.length > 0) {
    if (!applicability.lineupIds.includes(prev.scope.lineupId)) return reject('prev-lineup-not-enumerated');
    if (!applicability.lineupIds.includes(next.scope.lineupId)) return reject('next-lineup-not-enumerated');
  }
  if (applicability.fromDisplayPeriodIds.length > 0 && !applicability.fromDisplayPeriodIds.includes(prev.scope.displayPeriodId)) {
    return reject('prev-period-not-allowed');
  }
  if (applicability.toDisplayPeriodIds.length > 0 && !applicability.toDisplayPeriodIds.includes(next.scope.displayPeriodId)) {
    return reject('next-period-not-allowed');
  }
  if (applicability.event === 'story-gate-mid-period' && next.scope.displayPeriodId !== prev.scope.displayPeriodId) {
    return reject('story-gate-period-changed');
  }

  const preserved = new Set(exception.preservedCounters);
  const out: Scenario = structuredClone(next);
  out.scope.transition = 'carried-exception';
  out.scope.continuityExceptionId = exceptionId;

  // Preserved counters: inherit scope IDs and counter values from prev.
  // Non-preserved: mint new scope IDs and canonicalise counters to 0/false.
  if (preserved.has('pity')) {
    out.scope.pityScopeId = prev.scope.pityScopeId;
    out.counters.pityDone = prev.counters.pityDone;
    out.counters.guaranteeUsed = prev.counters.guaranteeUsed;
  } else {
    out.scope.pityScopeId = mintId();
    out.counters.pityDone = 0;
    out.counters.guaranteeUsed = false;
  }
  if (preserved.has('bonus')) {
    out.scope.bonusScopeId = prev.scope.bonusScopeId;
    out.counters.bonusProgress = prev.counters.bonusProgress;
  } else {
    out.scope.bonusScopeId = mintId();
    out.counters.bonusProgress = 0;
  }
  out.scope.dailyScopeId = preserved.has('daily') ? prev.scope.dailyScopeId : mintId();

  return { ok: true, scenario: out };
}
