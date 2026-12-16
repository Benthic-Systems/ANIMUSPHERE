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

const defaultMint = () => globalThis.crypto.randomUUID();

/** Mint an ID guaranteed distinct from every scope ID already in play. */
function mintFresh(used: Set<string>, mintId: () => string): string | null {
  for (let attempt = 0; attempt < 5; attempt++) {
    const id = mintId();
    if (typeof id === 'string' && id.trim().length >= 1 && id.trim().length <= 64 && !used.has(id)) {
      used.add(id);
      return id;
    }
  }
  return null;
}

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

  const used = new Set([
    prev.scope.pityScopeId, prev.scope.bonusScopeId, prev.scope.dailyScopeId,
    next.scope.pityScopeId, next.scope.bonusScopeId, next.scope.dailyScopeId,
  ]);

  // Preserved counters: inherit scope IDs and counter values from prev.
  // Non-preserved: mint new scope IDs and canonicalise counters to 0/false.
  if (preserved.has('pity')) {
    out.scope.pityScopeId = prev.scope.pityScopeId;
    out.counters.pityDone = prev.counters.pityDone;
    out.counters.guaranteeUsed = prev.counters.guaranteeUsed;
  } else {
    const id = mintFresh(used, mintId);
    if (id === null) return reject('mint-collision');
    out.scope.pityScopeId = id;
    out.counters.pityDone = 0;
    out.counters.guaranteeUsed = false;
  }
  if (preserved.has('bonus')) {
    out.scope.bonusScopeId = prev.scope.bonusScopeId;
    out.counters.bonusProgress = prev.counters.bonusProgress;
  } else {
    const id = mintFresh(used, mintId);
    if (id === null) return reject('mint-collision');
    out.scope.bonusScopeId = id;
    out.counters.bonusProgress = 0;
  }
  if (preserved.has('daily')) {
    out.scope.dailyScopeId = prev.scope.dailyScopeId;
  } else {
    const id = mintFresh(used, mintId);
    if (id === null) return reject('mint-collision');
    out.scope.dailyScopeId = id;
  }

  return { ok: true, scenario: out };
}

/**
 * Badge [Reset counters to a new scope] action (plan §5): preserve `kind`,
 * set transition='reset-new-scope', mint new pity/bonus/daily scope IDs,
 * zero pityDone/bonusProgress, guaranteeUsed=false, clear the exception ID.
 * `plannedDailyPulls` is never auto-locked and is left untouched. The caller
 * strips any `carried-exception-asserted:*` assumption when re-deriving results
 * from the reset scenario (validation of the reset snapshot emits none).
 */
export function resetToNewScope(
  scenario: Scenario,
  opts?: { mintId?: () => string },
): { ok: true; scenario: Scenario } | { ok: false; reason: string } {
  const mintId = opts?.mintId ?? defaultMint;
  const out: Scenario = structuredClone(scenario);
  const used = new Set([scenario.scope.pityScopeId, scenario.scope.bonusScopeId, scenario.scope.dailyScopeId]);
  const pity = mintFresh(used, mintId);
  const bonus = mintFresh(used, mintId);
  const daily = mintFresh(used, mintId);
  if (pity === null || bonus === null || daily === null) return { ok: false, reason: 'mint-collision' };
  out.scope.transition = 'reset-new-scope';
  out.scope.pityScopeId = pity;
  out.scope.bonusScopeId = bonus;
  out.scope.dailyScopeId = daily;
  delete out.scope.continuityExceptionId;
  out.counters.pityDone = 0;
  out.counters.bonusProgress = 0;
  out.counters.guaranteeUsed = false;
  return { ok: true, scenario: out };
}
