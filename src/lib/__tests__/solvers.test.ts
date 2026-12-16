import { describe, expect, it } from 'vitest';
import { RULESET_NA_2026_07_04 } from '../rulesets';
import { solveForward, solveInverse, type WalletLike } from '../solvers';
import type { Ruleset } from '../types';

const R = RULESET_NA_2026_07_04;
const NO_TICKET_ADVANCE: Ruleset = {
  ...R,
  cost: { ...R.cost, ticketAdvancesBonus: false },
};
const wallet = (o: Partial<WalletLike>): WalletLike => ({
  sq: 0,
  tickets: 0,
  plannedDailyPulls: 0,
  ...o,
});

describe('inverse goldens (tickets advance bonus = NA/JP ruleset)', () => {
  it('fresh SQ-only vectors', () => {
    expect(solveInverse(87, wallet({ sq: 99999 }), R)).toMatchObject({ sqSpent: 240, countedObtained: 88, overshoot: 1 });
    expect(solveInverse(11, wallet({ sq: 99999 }), R)).toMatchObject({ sqSpent: 30, countedObtained: 11 });
    expect(solveInverse(330, wallet({ sq: 99999 }), R)).toMatchObject({ sqSpent: 900, countedObtained: 330 });
  });
  it('tickets advance: R=330,T=300 → 0 SQ; R=22,T=10 → 30 SQ', () => {
    expect(solveInverse(330, wallet({ tickets: 300 }), R)).toMatchObject({ sqSpent: 0, countedObtained: 330, ticketsUsed: 300 });
    expect(solveInverse(22, wallet({ tickets: 10 }), R)).toMatchObject({ sqSpent: 30, ticketsUsed: 10, sqSinglesUsed: 10, bonusPulls: 2 });
  });
  it('tickets do NOT advance branch', () => {
    expect(solveInverse(22, wallet({ tickets: 10 }), NO_TICKET_ADVANCE)).toMatchObject({ sqSpent: 33 });
    expect(solveInverse(330, wallet({ tickets: 300 }), NO_TICKET_ADVANCE)).toMatchObject({
      sqSpent: 84, ticketsUsed: 300, sqSinglesUsed: 28, bonusPulls: 2, countedObtained: 330,
    });
  });
  it('tie-break: R=1,T=10,D=10 least overshoot wins (t=1)', () => {
    const b = solveInverse(1, wallet({ tickets: 10, plannedDailyPulls: 10 }), R);
    expect(b).toMatchObject({ ticketsUsed: 1, dailyPullsUsed: 0, sqSpent: 0, countedObtained: 1 });
  });
});

describe('daily fixtures F1–F5', () => {
  it('F1 daily-heavy', () => {
    const w = wallet({ sq: 16, paidSq: 10, plannedDailyPulls: 10, dailySlotsRemaining: 10 });
    const f = solveForward(w, R);
    expect(f).toMatchObject({ countedObtained: 12, sqSpent: 16, dailyPullsUsed: 10 });
    expect(solveInverse(12, w, R)).toMatchObject({ countedObtained: 12, sqSpent: 16 });
  });
  it('F2 mixed', () => {
    const w = wallet({ sq: 28, paidSq: 10, plannedDailyPulls: 10, dailySlotsRemaining: 10 });
    expect(solveForward(w, R)).toMatchObject({ countedObtained: 16, sqSpent: 28 });
    expect(solveInverse(16, w, R)).toMatchObject({ countedObtained: 16, sqSpent: 28 });
  });
  it('F3 no paid SQ caps dailies at 0', () => {
    const w = wallet({ sq: 30, paidSq: 0, plannedDailyPulls: 10, dailySlotsRemaining: 10 });
    expect(solveForward(w, R)).toMatchObject({ countedObtained: 11, sqSpent: 30, dailyPullsUsed: 0 });
  });
  it('F4 paid unknown ⇒ assumed, never feasible-labelled', () => {
    const w = wallet({ sq: 13, plannedDailyPulls: 10, dailySlotsRemaining: 10 });
    const f = solveForward(w, R);
    expect(f).toMatchObject({ countedObtained: 11, sqSpent: 13, dailyAssumesPaidSq: true });
    expect(solveInverse(11, w, R).dailyAssumesPaidSq).toBe(true);
  });
  it('F5T advance branch: forward 360 paired by inverse R=360', () => {
    const w = wallet({ sq: 30, paidSq: 30, tickets: 300, plannedDailyPulls: 30, dailySlotsRemaining: 30 });
    expect(solveForward(w, R)).toMatchObject({ countedObtained: 360, sqSpent: 30, ticketsUsed: 300, dailyPullsUsed: 30, bonusPulls: 30 });
    expect(solveInverse(330, w, R)).toMatchObject({ sqSpent: 0, countedObtained: 330 });
    expect(solveInverse(360, w, R)).toMatchObject({
      sqSpent: 30, countedObtained: 360, ticketsUsed: 300, dailyPullsUsed: 30, sqSinglesUsed: 0,
    });
  });
  it('F5F no-advance branch: forward/inverse 330 at 30 SQ', () => {
    const w = wallet({ sq: 30, paidSq: 30, tickets: 300, plannedDailyPulls: 30, dailySlotsRemaining: 30 });
    expect(solveForward(w, NO_TICKET_ADVANCE)).toMatchObject({ countedObtained: 330, sqSpent: 30 });
    expect(solveInverse(330, w, NO_TICKET_ADVANCE)).toMatchObject({ countedObtained: 330, sqSpent: 30 });
  });
  it('JP two-window: slotsRemaining=2 admits both same-date opportunities', () => {
    // At 16 SQ the forward optimum spends both same-date opportunities
    // (fragment + 04:00) when both remain, and exactly one when the
    // fragment was already used (input counts reflect that: 2 vs 1).
    const w = wallet({ sq: 16, paidSq: 16, plannedDailyPulls: 2, dailySlotsRemaining: 2 });
    expect(solveForward(w, R)).toMatchObject({ dailyPullsUsed: 2, countedObtained: 6, sqSpent: 14 });
    const used = wallet({ sq: 16, paidSq: 16, plannedDailyPulls: 1, dailySlotsRemaining: 1 });
    expect(solveForward(used, R)).toMatchObject({ dailyPullsUsed: 1, countedObtained: 6, sqSpent: 16 });
  });
});

describe('solver edges (audit regressions)', () => {
  it('nonzero bonus progress b0=9: one single completes the bonus', () => {
    const b = solveInverse(2, wallet({ sq: 0 }), R, 9);
    expect(b).toMatchObject({ sqSinglesUsed: 1, sqSpent: 3, countedObtained: 2, bonusPulls: 1 });
  });

  it('infinite plannedDailyPulls cannot hang the inverse solver (d bounded by R)', () => {
    const b = solveInverse(11, wallet({ plannedDailyPulls: Number.POSITIVE_INFINITY }), R);
    expect(b).toMatchObject({ dailyPullsUsed: 11, sqSpent: 11, countedObtained: 11 });
  });

  it('huge finite plannedDailyPulls does not falsely trip the forward budget', () => {
    const w = wallet({ sq: 30, paidSq: 30, plannedDailyPulls: 1_000_000 });
    const f = solveForward(w, R);
    expect(f.dailyPullsUsed).toBeLessThanOrEqual(30);
  });
});

describe('forward/inverse agreement', () => {
  it('forward C ⇒ inverse(C) spends ≤ wallet SQ with same ticket usage', () => {
    const w = wallet({ sq: 120, paidSq: 40, tickets: 25, plannedDailyPulls: 10, dailySlotsRemaining: 10 });
    const f = solveForward(w, R);
    const inv = solveInverse(f.countedObtained, w, R);
    expect(inv.sqSpent).toBeLessThanOrEqual(w.sq);
    expect(inv.ticketsUsed).toBe(f.ticketsUsed);
  });
});
