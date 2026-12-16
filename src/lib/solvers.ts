import { WorkBudgetError } from './engine';
import type { Ruleset } from './types';

// Action-level cost solvers (plan §3). Pure: no clock/Date anywhere in this module.
export interface SpendBreakdown {
  countedObtained: number;
  bonusPulls: number;
  ticketsUsed: number;
  dailyPullsUsed: number;
  sqSinglesUsed: number;
  sqSpent: number; // 3*sqSinglesUsed + dailyPullsUsed
  paidSqRequired: number; // = dailyPullsUsed
  overshoot: number; // inverse only; 0 forward
  dailyAssumesPaidSq: boolean; // paidSq unknown and dailies used ⇒ never labelled feasible
}

export interface WalletLike {
  sq: number;
  paidSq?: number;
  tickets: number;
  plannedDailyPulls: number;
  dailySlotsRemaining?: number;
}

export function countedPulls(
  t: number,
  e: number,
  d: number,
  b0: number,
  ruleset: Ruleset,
): { counted: number; bonusPulls: number } {
  const eligible = e + (ruleset.cost.ticketAdvancesBonus ? t : 0);
  const bonusPulls = Math.floor((b0 + eligible) / 10);
  return { counted: t + e + d + bonusPulls, bonusPulls };
}

function dailyCap(wallet: WalletLike): number {
  return Math.min(
    wallet.plannedDailyPulls,
    wallet.dailySlotsRemaining ?? Number.POSITIVE_INFINITY,
    wallet.paidSq ?? Number.POSITIVE_INFINITY,
  );
}

function makeBreakdown(
  t: number,
  e: number,
  d: number,
  b0: number,
  ruleset: Ruleset,
  wallet: WalletLike,
  overshoot: number,
): SpendBreakdown {
  const { counted, bonusPulls } = countedPulls(t, e, d, b0, ruleset);
  return {
    countedObtained: counted,
    bonusPulls,
    ticketsUsed: t,
    dailyPullsUsed: d,
    sqSinglesUsed: e,
    sqSpent: 3 * e + d,
    paidSqRequired: d,
    overshoot,
    dailyAssumesPaidSq: wallet.paidSq == null && d > 0,
  };
}

const SEARCH_BUDGET = 5_000_000;

/** Minimum SQ to reach at least R counted summons. Tie-breaks per plan §3. */
export function solveInverse(
  R: number,
  wallet: WalletLike,
  ruleset: Ruleset,
  b0 = 0,
): SpendBreakdown {
  // d > R can never win (the feasible d=R candidate costs R SQ), so bound the
  // daily loop by R: this also makes an infinite daily cap finite and safe.
  const dCap = Math.min(dailyCap(wallet), Math.max(R, 0));
  const tMax = wallet.tickets;
  const eMax = Math.max(R, 0); // R SQ singles alone always reach R counted
  const combos = (tMax + 1) * (dCap + 1) * (eMax + 1);
  if (!Number.isFinite(combos) || combos > SEARCH_BUDGET) {
    throw new WorkBudgetError(`inverse solver search space too large (${combos})`);
  }
  let best: SpendBreakdown | null = null;
  const better = (a: SpendBreakdown, b: SpendBreakdown | null): boolean => {
    if (!b) return true;
    if (a.sqSpent !== b.sqSpent) return a.sqSpent < b.sqSpent;
    if (a.countedObtained !== b.countedObtained) return a.countedObtained < b.countedObtained;
    if (a.ticketsUsed !== b.ticketsUsed) return a.ticketsUsed > b.ticketsUsed;
    if (a.dailyPullsUsed !== b.dailyPullsUsed) return a.dailyPullsUsed < b.dailyPullsUsed;
    if (a.sqSinglesUsed !== b.sqSinglesUsed) return a.sqSinglesUsed < b.sqSinglesUsed;
    if (a.ticketsUsed !== b.ticketsUsed) return a.ticketsUsed < b.ticketsUsed;
    if (a.dailyPullsUsed !== b.dailyPullsUsed) return a.dailyPullsUsed < b.dailyPullsUsed;
    return a.sqSinglesUsed < b.sqSinglesUsed;
  };
  for (let t = 0; t <= tMax; t++) {
    for (let d = 0; d <= dCap; d++) {
      for (let e = 0; e <= eMax; e++) {
        const { counted } = countedPulls(t, e, d, b0, ruleset);
        if (counted < R) continue;
        const cand = makeBreakdown(t, e, d, b0, ruleset, wallet, counted - R);
        if (better(cand, best)) best = cand;
      }
    }
  }
  if (!best) throw new WorkBudgetError(`inverse solver found no solution for R=${R}`);
  return best;
}

/** Maximum counted summons a wallet buys. Tie-breaks per plan §3. */
export function solveForward(wallet: WalletLike, ruleset: Ruleset, b0 = 0): SpendBreakdown {
  const tMax = wallet.tickets;
  // Budget estimate from the ACTUAL loop bounds (d is also capped by wallet SQ).
  const dBound = Math.min(dailyCap(wallet), wallet.sq);
  const eBound = Math.floor(wallet.sq / 3);
  const combos = (tMax + 1) * (dBound + 1) * (eBound + 1);
  if (!Number.isFinite(combos) || combos > SEARCH_BUDGET) {
    throw new WorkBudgetError(`forward solver search space too large (${combos})`);
  }
  let best: SpendBreakdown | null = null;
  const better = (a: SpendBreakdown, b: SpendBreakdown | null): boolean => {
    if (!b) return true;
    if (a.countedObtained !== b.countedObtained) return a.countedObtained > b.countedObtained;
    if (a.sqSpent !== b.sqSpent) return a.sqSpent < b.sqSpent;
    if (a.ticketsUsed !== b.ticketsUsed) return a.ticketsUsed > b.ticketsUsed;
    if (a.dailyPullsUsed !== b.dailyPullsUsed) return a.dailyPullsUsed < b.dailyPullsUsed;
    if (a.sqSinglesUsed !== b.sqSinglesUsed) return a.sqSinglesUsed < b.sqSinglesUsed;
    if (a.ticketsUsed !== b.ticketsUsed) return a.ticketsUsed < b.ticketsUsed;
    if (a.dailyPullsUsed !== b.dailyPullsUsed) return a.dailyPullsUsed < b.dailyPullsUsed;
    return a.sqSinglesUsed < b.sqSinglesUsed;
  };
  const dLimit = Math.min(dailyCap(wallet), wallet.sq);
  for (let t = 0; t <= tMax; t++) {
    for (let d = 0; d <= dLimit; d++) {
      const eLimit = Math.floor((wallet.sq - d) / 3);
      for (let e = 0; e <= eLimit; e++) {
        const cand = makeBreakdown(t, e, d, b0, ruleset, wallet, 0);
        if (better(cand, best)) best = cand;
      }
    }
  }
  if (!best) throw new WorkBudgetError('forward solver found no solution');
  return best;
}
