import { formatPercent, QUANTILE_LABELS } from './copy';
import type { AssembledResult } from './result';
import type { Scenario } from './types';

// Pure comparison model (plan §9 Phase 3, §6 Comparison UI). Two assembled
// results in, labelled deltas out: every divergence is text, never colour
// alone. Plans are mutually exclusive alternatives (spend here or there,
// not both); counters never carry between plans in v1.

export interface CompareRow {
  q: number;
  label: string;
  pullsA: number | null;
  pullsB: number | null;
  deltaPulls: number | null;
  sqA: number | null;
  sqB: number | null;
  deltaSq: number | null;
}

export interface GuaranteeCompare {
  labelA: string;
  pullsA: number | null;
  sqA: number | null;
  labelB: string;
  pullsB: number | null;
  sqB: number | null;
  deltaPulls: number | null;
  deltaSq: number | null;
  note: string | null;
}

export interface ComparisonModel {
  rows: CompareRow[];
  expected: CompareRow;
  guarantee: GuaranteeCompare;
  lines: string[];
}

const fmt = (n: number): string => Math.round(n).toLocaleString('en-US');

function countedOf(r: AssembledResult): number {
  return r.scenario.budget.source === 'manualPulls' ? r.scenario.budget.manualPulls : (r.forward?.countedObtained ?? 0);
}

function guaranteeInfo(r: AssembledResult): { label: string; pulls: number | null } {
  // k=0 structurally reports certainAt=0 with a first-copy value too; an
  // already-owned plan has no guarantee to compare, never a copy at the cap.
  if (r.additionalCopies === 0) return { label: 'Already owned', pulls: 0 };
  const st = r.structural;
  if (st.certainAt !== null && st.guaranteeBasis === 'pity') return { label: 'Guaranteed copy', pulls: st.certainAt };
  if (st.certainAt !== null && st.guaranteeBasis === 'rate-one') return { label: 'Sure thing (every pull works)', pulls: st.certainAt };
  if (st.firstCopyPityGuaranteedAt !== null) return { label: 'First copy guaranteed', pulls: st.firstCopyPityGuaranteedAt };
  return { label: 'No guaranteed copy here', pulls: null };
}

/**
 * Plain signed delta words for one unit ("12 more pulls", "3 fewer SQ").
 * Convention: delta is always Plan B minus Plan A.
 */
export function deltaText(delta: number | null, unit: 'pulls' | 'SQ'): string {
  if (delta === null) return 'Cannot compare';
  if (delta === 0) return 'No difference';
  const word = unit === 'pulls' && Math.abs(delta) === 1 ? 'pull' : unit;
  return delta > 0 ? `${fmt(delta)} more ${word}` : `${fmt(-delta)} fewer ${word}`;
}

/**
 * Field-level divergence summary between two validated plans (the compare
 * editor's diff chips), in plain words with values. Counters of a new
 * banner start at zero by explicit action; nothing here carries pity,
 * bonus, or guarantee state between plans (v1).
 */
export function summarizeDifferences(a: Scenario, b: Scenario): string[] {
  const lines: string[] = [];
  if (a.rulesetId !== b.rulesetId) lines.push('server differs');
  if (a.rate.source !== b.rate.source || a.rate.valuePerPull !== b.rate.valuePerPull || a.guaranteeMode !== b.guaranteeMode) {
    lines.push('chance differs');
  }
  if (
    a.target.currentNP !== b.target.currentNP ||
    a.target.targetNP !== b.target.targetNP ||
    (a.target.extraCopiesBeyondNP5 ?? 0) !== (b.target.extraCopiesBeyondNP5 ?? 0)
  ) {
    lines.push('copies differ');
  }
  if (b.counters.pityDone !== a.counters.pityDone) {
    lines.push(
      b.counters.pityDone === 0 && a.counters.pityDone > 0
        ? 'counts start at zero (new banner)'
        : `pulls done is ${fmt(b.counters.pityDone)}, not ${fmt(a.counters.pityDone)}`,
    );
  }
  if (b.counters.bonusProgress !== a.counters.bonusProgress) {
    lines.push(`free pull progress is ${fmt(b.counters.bonusProgress)}, not ${fmt(a.counters.bonusProgress)}`);
  }
  if (b.wallet.sq !== a.wallet.sq) lines.push(`Saint Quartz you have is ${fmt(b.wallet.sq)}, not ${fmt(a.wallet.sq)}`);
  if (b.wallet.tickets !== a.wallet.tickets) lines.push(`tickets you have is ${fmt(b.wallet.tickets)}, not ${fmt(a.wallet.tickets)}`);
  const walletRest = (s: Scenario) =>
    JSON.stringify([
      s.wallet.paidSq ?? null,
      s.wallet.plannedDailyPulls,
      s.wallet.dailySlotsRemaining ?? null,
      s.budget,
    ]);
  if (walletRest(a) !== walletRest(b)) lines.push('daily pulls or counting differs');
  return lines;
}

export function buildComparison(a: AssembledResult, b: AssembledResult): ComparisonModel {
  // Pulls and SQ both come from inverseByQuantile so compare rows are exact
  // parity with the single-plan table rows (same evaluated.quantile source).
  const rows: CompareRow[] = a.inverseByQuantile.map((ia, i) => {
    const ib = b.inverseByQuantile[i];
    const sqA = ia.breakdown?.sqSpent ?? null;
    const sqB = ib?.breakdown?.sqSpent ?? null;
    return {
      q: ia.q,
      label: QUANTILE_LABELS[ia.q] ?? `${Math.round(ia.q * 100)}%`,
      pullsA: ia.pulls,
      pullsB: ib?.pulls ?? null,
      deltaPulls: ia.pulls !== null && ib?.pulls !== null && ib?.pulls !== undefined ? ib.pulls - ia.pulls : null,
      sqA,
      sqB,
      deltaSq: sqA !== null && sqB !== null ? sqB - sqA : null,
    };
  });

  const expA = a.expectedPulls === null ? null : Math.round(a.expectedPulls);
  const expB = b.expectedPulls === null ? null : Math.round(b.expectedPulls);
  const expected: CompareRow = {
    q: 0,
    label: 'Average',
    pullsA: expA,
    pullsB: expB,
    deltaPulls: expA !== null && expB !== null ? expB - expA : null,
    sqA: a.expectedBreakdown?.sqSpent ?? null,
    sqB: b.expectedBreakdown?.sqSpent ?? null,
    deltaSq:
      a.expectedBreakdown && b.expectedBreakdown ? b.expectedBreakdown.sqSpent - a.expectedBreakdown.sqSpent : null,
  };

  const gA = guaranteeInfo(a);
  const gB = guaranteeInfo(b);
  // Deltas only compare like with like: an all-copies guarantee, a
  // first-copy-only guarantee, and already-owned are different scopes.
  const categoryOf = (g: { label: string; pulls: number | null }): string =>
    g.pulls === null ? 'none' : g.label === 'Already owned' ? 'owned' : g.label.startsWith('First copy') ? 'first' : 'all';
  const catA = categoryOf(gA);
  const catB = categoryOf(gB);
  const onlyNote = (side: 'A' | 'B', cat: string): string =>
    cat === 'first'
      ? `Only Plan ${side} guarantees the first copy here.`
      : cat === 'owned'
        ? `Plan ${side} already has these copies.`
        : `Only Plan ${side} reaches a guarantee here.`;
  let guaranteeNote: string | null = null;
  if (gA.pulls !== null && gB.pulls === null) guaranteeNote = onlyNote('A', catA);
  else if (gB.pulls !== null && gA.pulls === null) guaranteeNote = onlyNote('B', catB);
  else if (gA.label !== gB.label) guaranteeNote = `Plan A: ${gA.label}. Plan B: ${gB.label}.`;
  const sameCategory = catA === catB && gA.pulls !== null && gB.pulls !== null;
  const gSqA = a.guaranteeBreakdown?.sqSpent ?? null;
  const gSqB = b.guaranteeBreakdown?.sqSpent ?? null;
  const guarantee: GuaranteeCompare = {
    labelA: gA.label,
    pullsA: gA.pulls,
    sqA: gSqA,
    labelB: gB.label,
    pullsB: gB.pulls,
    sqB: gSqB,
    deltaPulls: sameCategory ? (gB.pulls ?? 0) - (gA.pulls ?? 0) : null,
    deltaSq: sameCategory && gSqA !== null && gSqB !== null ? gSqB - gSqA : null,
    note: guaranteeNote,
  };

  const lines: string[] = [];
  if (a.forwardCdf !== null && b.forwardCdf !== null) {
    const pa = formatPercent(a.forwardCdf, a.structural.certainAt, countedOf(a));
    const pb = formatPercent(b.forwardCdf, b.structural.certainAt, countedOf(b));
    const srcA = a.scenario.budget.source === 'manualPulls' ? 'typed pulls' : 'pulls';
    const srcB = b.scenario.budget.source === 'manualPulls' ? 'typed pulls' : 'pulls';
    lines.push(
      `Plan A has ${fmt(countedOf(a))} ${srcA}: ${pa} chance. Plan B has ${fmt(countedOf(b))} ${srcB}: ${pb} chance.`,
    );
    const points = Math.round((b.forwardCdf - a.forwardCdf) * 100);
    if (points > 0) lines.push(`Plan B chance is ${fmt(points)} points higher than Plan A.`);
    else if (points < 0) lines.push(`Plan B chance is ${fmt(-points)} points lower than Plan A.`);
    else lines.push('Plan B chance is the same as Plan A with your pulls.');
  }
  const row90 = rows.find((r) => r.q === 0.9);
  if (row90 && row90.sqA !== null && row90.sqB !== null) {
    const d = row90.sqB - row90.sqA;
    if (d > 0) lines.push(`To reach 90%: Plan B needs ${fmt(d)} more SQ than Plan A.`);
    else if (d < 0) lines.push(`To reach 90%: Plan B needs ${fmt(-d)} fewer SQ than Plan A.`);
    else lines.push('To reach 90%: both plans need the same SQ.');
  } else if (a.scenario.budget.source === 'manualPulls' || b.scenario.budget.source === 'manualPulls') {
    lines.push('SQ to reach 90% is not counted when you type pulls directly.');
  } else if (row90 && (row90.pullsA === null || row90.pullsB === null)) {
    if (row90.pullsA === null && row90.pullsB === null) lines.push('Neither plan reaches 90% here.');
    else if (row90.pullsA === null) lines.push('Plan A never reaches 90% here.');
    else lines.push('Plan B never reaches 90% here.');
  }
  if (guaranteeNote) lines.push(guaranteeNote);

  return { rows, expected, guarantee, lines };
}
