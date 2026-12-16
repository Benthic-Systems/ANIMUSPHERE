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
  /** True when that plan's SQ assumes Paid SQ for daily pulls (flag it, never present as firm). */
  dailyA: boolean;
  dailyB: boolean;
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
  /** True when that plan's guarantee SQ assumes Paid SQ for daily pulls. */
  dailyA: boolean;
  dailyB: boolean;
}

export interface ComparisonModel {
  rows: CompareRow[];
  expected: CompareRow;
  guarantee: GuaranteeCompare;
  lines: string[];
}

const fmt = (n: number): string => Math.round(n).toLocaleString('en-US');

function countedOf(r: AssembledResult): number {
  // Single source of truth on the result DTO (wallet forward counted pulls,
  // or the typed manual count); never re-derive it here.
  return r.forwardCountedPulls;
}

type GuaranteeCategory = 'owned' | 'all' | 'first' | 'none';

function guaranteeInfo(r: AssembledResult): { label: string; pulls: number | null; category: GuaranteeCategory; hypothetical: boolean } {
  // k=0 structurally reports certainAt=0 with a first-copy value too; an
  // already-owned plan has no guarantee to compare, never a copy at the cap.
  // Category comes from structural fields, never from label text, so
  // renaming a label can never silently reclassify a guarantee scope.
  if (r.additionalCopies === 0) return { label: 'Already owned', pulls: 0, category: 'owned', hypothetical: false };
  const st = r.structural;
  const hypothetical = r.scenario.rate.source === 'custom' && r.scenario.customGuaranteeOptIn === true;
  if (st.certainAt !== null && st.guaranteeBasis === 'pity') {
    return { label: hypothetical ? 'Pretend guaranteed copy' : 'Guaranteed copy', pulls: st.certainAt, category: 'all', hypothetical };
  }
  if (st.certainAt !== null && st.guaranteeBasis === 'rate-one') {
    return { label: 'Sure thing (every pull works)', pulls: st.certainAt, category: 'all', hypothetical: false };
  }
  if (st.firstCopyPityGuaranteedAt !== null) {
    return {
      label: hypothetical ? 'Pretend first copy guaranteed' : 'First copy guaranteed',
      pulls: st.firstCopyPityGuaranteedAt,
      category: 'first',
      hypothetical,
    };
  }
  return { label: 'No guaranteed copy here', pulls: null, category: 'none', hypothetical: false };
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
const serverName = (rulesetId: string): string =>
  rulesetId.startsWith('na-') ? 'North America' : rulesetId.startsWith('jp-') ? 'Japan' : rulesetId;

const chanceWord = (s: Scenario): string => {
  if (s.rate.source !== 'custom') return 'uses the normal featured chance';
  // toPrecision(12) round-trip kills float artefacts (1.4% must not print as 1.4000000000000001%).
  const pct = parseFloat((s.rate.valuePerPull * 100).toPrecision(12));
  return `uses ${Number.isFinite(pct) ? pct : '?'}% (your own chance)`;
};

const guaranteeModeWord = (mode: string): string =>
  mode === 'specific' ? 'a guaranteed copy is counted' : mode === 'none' ? 'no guaranteed copy is counted' : mode;

const kindWord = (kind: string): string =>
  kind === 'newLineup' ? 'a new banner' : kind === 'currentLineup' || kind === 'valid-same-banner' ? 'this banner' : kind;

const knownWord = (v: number | undefined): string => (v === undefined ? 'not set' : fmt(v));

export function summarizeDifferences(a: Scenario, b: Scenario): string[] {
  const lines: string[] = [];
  if (a.rulesetId !== b.rulesetId) {
    lines.push(`Server: Plan A is ${serverName(a.rulesetId)}, Plan B is ${serverName(b.rulesetId)}`);
  }
  if (a.rate.source !== b.rate.source || a.rate.valuePerPull !== b.rate.valuePerPull) {
    lines.push(`Chance: Plan A ${chanceWord(a)}, Plan B ${chanceWord(b)}`);
  }
  if (a.guaranteeMode !== b.guaranteeMode) {
    lines.push(`Guaranteed copy setting: Plan A ${guaranteeModeWord(a.guaranteeMode)}, Plan B ${guaranteeModeWord(b.guaranteeMode)}`);
  }
  if (a.target.currentNP !== b.target.currentNP) {
    lines.push(`Copies you own now: Plan A ${fmt(a.target.currentNP)}, Plan B ${fmt(b.target.currentNP)}`);
  }
  if (a.target.targetNP !== b.target.targetNP) {
    lines.push(`Copies you want: Plan A ${fmt(a.target.targetNP)}, Plan B ${fmt(b.target.targetNP)}`);
  }
  if ((a.target.extraCopiesBeyondNP5 ?? 0) !== (b.target.extraCopiesBeyondNP5 ?? 0)) {
    lines.push(
      `Extra copies past the max: Plan A ${fmt(a.target.extraCopiesBeyondNP5 ?? 0)}, Plan B ${fmt(b.target.extraCopiesBeyondNP5 ?? 0)}`,
    );
  }
  if (b.counters.pityDone !== a.counters.pityDone) {
    // Only call it a new banner when the scope/kind actually changed; a zero
    // forced by no-guarantee canonicalisation is not a new banner.
    const freshScope = b.kind === 'newLineup' || b.scope.lineupId !== a.scope.lineupId;
    lines.push(
      b.counters.pityDone === 0 && a.counters.pityDone > 0 && freshScope
        ? 'Counts start at zero in Plan B (new banner)'
        : `Pulls done: Plan A ${fmt(a.counters.pityDone)}, Plan B ${fmt(b.counters.pityDone)}`,
    );
  }
  if (b.counters.bonusProgress !== a.counters.bonusProgress) {
    lines.push(`Free pull progress: Plan A ${fmt(a.counters.bonusProgress)}, Plan B ${fmt(b.counters.bonusProgress)}`);
  }
  if (a.counters.guaranteeUsed !== b.counters.guaranteeUsed) {
    lines.push(
      `Guaranteed copy already used: Plan A ${a.counters.guaranteeUsed ? 'yes' : 'no'}, Plan B ${b.counters.guaranteeUsed ? 'yes' : 'no'}`,
    );
  }
  if (a.kind !== b.kind) {
    lines.push(`Banner: Plan A is ${kindWord(a.kind)}, Plan B is ${kindWord(b.kind)}`);
  }
  if (b.wallet.sq !== a.wallet.sq) lines.push(`Saint Quartz you have: Plan A ${fmt(a.wallet.sq)}, Plan B ${fmt(b.wallet.sq)}`);
  if (b.wallet.tickets !== a.wallet.tickets) lines.push(`Tickets you have: Plan A ${fmt(a.wallet.tickets)}, Plan B ${fmt(b.wallet.tickets)}`);
  if (a.wallet.paidSq !== b.wallet.paidSq) {
    lines.push(`Paid stones you have: Plan A ${knownWord(a.wallet.paidSq)}, Plan B ${knownWord(b.wallet.paidSq)}`);
  }
  if (a.wallet.plannedDailyPulls !== b.wallet.plannedDailyPulls) {
    lines.push(
      `Daily cheap pulls still to use: Plan A ${fmt(a.wallet.plannedDailyPulls)}, Plan B ${fmt(b.wallet.plannedDailyPulls)}`,
    );
  }
  if (a.wallet.dailySlotsRemaining !== b.wallet.dailySlotsRemaining) {
    lines.push(
      `Days of daily pulls left: Plan A ${knownWord(a.wallet.dailySlotsRemaining)}, Plan B ${knownWord(b.wallet.dailySlotsRemaining)}`,
    );
  }
  if (a.budget.source !== b.budget.source) {
    const srcWord = (src: string): string => (src === 'manualPulls' ? 'types a pull number' : 'uses what you have');
    lines.push(`Counting: Plan A ${srcWord(a.budget.source)}, Plan B ${srcWord(b.budget.source)}`);
  } else if (a.budget.source === 'manualPulls' && b.budget.source === 'manualPulls' && a.budget.manualPulls !== b.budget.manualPulls) {
    lines.push(`Pulls you can spend: Plan A ${fmt(a.budget.manualPulls)}, Plan B ${fmt(b.budget.manualPulls)}`);
  }
  return lines;
}

export function buildComparison(a: AssembledResult, b: AssembledResult): ComparisonModel {
  // Pulls and SQ both come from inverseByQuantile so compare rows are exact
  // parity with the single-plan table rows (same evaluated.quantile source).
  // Pair by q, never by index, so a future quantile-order change cannot
  // silently pair the wrong levels.
  const bByQ = new Map(b.inverseByQuantile.map((x) => [x.q, x]));
  const rows: CompareRow[] = a.inverseByQuantile.map((ia) => {
    const ib = bByQ.get(ia.q);
    const sqA = ia.breakdown?.sqSpent ?? null;
    const sqB = ib?.breakdown?.sqSpent ?? null;
    return {
      q: ia.q,
      label: QUANTILE_LABELS[ia.q] ?? `${Math.round(ia.q * 100)}%`,
      pullsA: ia.pulls,
      pullsB: ib?.pulls ?? null,
      deltaPulls: ia.pulls !== null && ib?.pulls != null ? ib.pulls - ia.pulls : null,
      sqA,
      sqB,
      deltaSq: sqA !== null && sqB !== null ? sqB - sqA : null,
      dailyA: ia.breakdown?.dailyAssumesPaidSq ?? false,
      dailyB: ib?.breakdown?.dailyAssumesPaidSq ?? false,
    };
  });

  // Expected deltas are differences of the rounded (displayed) values, so the
  // delta always matches the two numbers printed next to it.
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
    dailyA: a.expectedBreakdown?.dailyAssumesPaidSq ?? false,
    dailyB: b.expectedBreakdown?.dailyAssumesPaidSq ?? false,
  };

  const gA = guaranteeInfo(a);
  const gB = guaranteeInfo(b);
  // Deltas only compare like with like: an all-copies guarantee (pity or
  // sure-thing basis), a first-copy-only guarantee, and already-owned are
  // different scopes and never delta against each other.
  const onlyNote = (side: 'A' | 'B', cat: GuaranteeCategory): string =>
    cat === 'first'
      ? `Only Plan ${side} guarantees the first copy here.`
      : cat === 'owned'
        ? `Plan ${side} already has these copies.`
        : `Only Plan ${side} reaches a guarantee here.`;
  let guaranteeNote: string | null = null;
  const pretendMismatch = gA.hypothetical !== gB.hypothetical && (gA.pulls !== null || gB.pulls !== null);
  if (pretendMismatch) {
    guaranteeNote = `Plan ${gA.hypothetical ? 'A' : 'B'} guaranteed copy is pretend (your own chance).`;
  } else if (gA.pulls !== null && gB.pulls === null) guaranteeNote = onlyNote('A', gA.category);
  else if (gB.pulls !== null && gA.pulls === null) guaranteeNote = onlyNote('B', gB.category);
  else if (gA.category === 'none' && gB.category === 'none') guaranteeNote = 'No guaranteed copy in either plan.';
  else if (gA.category !== gB.category) guaranteeNote = `Plan A: ${gA.label}. Plan B: ${gB.label}.`;
  // A pretend guarantee never deltas against a real one, even in one scope.
  const sameCategory = !pretendMismatch && gA.category === gB.category && gA.pulls !== null && gB.pulls !== null;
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
    dailyA: a.guaranteeBreakdown?.dailyAssumesPaidSq ?? false,
    dailyB: b.guaranteeBreakdown?.dailyAssumesPaidSq ?? false,
  };

  const lines: string[] = [];
  if (a.forwardCdf !== null && b.forwardCdf !== null) {
    const pa = formatPercent(a.forwardCdf, a.structural.certainAt, countedOf(a));
    const pb = formatPercent(b.forwardCdf, b.structural.certainAt, countedOf(b));
    const srcWord = (r: AssembledResult, n: number): string =>
      r.scenario.budget.source === 'manualPulls' ? `${n === 1 ? 'pull' : 'pulls'} you typed` : n === 1 ? 'pull' : 'pulls';
    const part = (r: AssembledResult, side: 'A' | 'B', pct: string): string => {
      if (r.additionalCopies === 0) return `Plan ${side}: you already have the copies.`;
      const n = countedOf(r);
      return `Plan ${side} has ${fmt(n)} ${srcWord(r, n)}: ${pct} chance.`;
    };
    lines.push(`${part(a, 'A', pa)} ${part(b, 'B', pb)}`);
    // Points come from the displayed percents, never from raw CDFs rounded
    // independently: the printed difference must match the printed numbers.
    // Both already-owned: the parts above already say everything; no line.
    if (a.additionalCopies > 0 || b.additionalCopies > 0) {
      const plainPct = (s: string): number | null => (/^\d+%$/.test(s) ? parseInt(s, 10) : null);
      const pA = plainPct(pa);
      const pB = plainPct(pb);
      if (pA !== null && pB !== null) {
        const points = pB - pA;
        const word = Math.abs(points) === 1 ? 'point' : 'points';
        if (points > 0) lines.push(`Plan B chance is ${fmt(points)} ${word} higher than Plan A.`);
        else if (points < 0) lines.push(`Plan B chance is ${fmt(-points)} ${word} lower than Plan A.`);
        else lines.push('Plan B chance is the same as Plan A.');
      } else if (pa === '100%' && pb !== '100%') {
        lines.push(
          a.additionalCopies === 0
            ? 'Plan B is not certain to get the copies with those pulls.'
            : 'Plan A gets the copies for sure at that many pulls. Plan B does not.',
        );
      } else if (pb === '100%' && pa !== '100%') {
        lines.push(
          b.additionalCopies === 0
            ? 'Plan A is not certain to get the copies with those pulls.'
            : 'Plan B gets the copies for sure at that many pulls. Plan A does not.',
        );
      }
    }
    // Both non-plain (e.g. >99.9% vs >99.99%): no points claim; the percents
    // printed above carry the information without fake precision.
  }
  const row90 = rows.find((r) => r.q === 0.9);
  if (row90) {
    const neverA = row90.pullsA === null;
    // A missing B quantile (unreachable via buildResult) is not "never".
    const neverB = bByQ.has(0.9) && row90.pullsB === null;
    if (neverA && neverB) {
      lines.push('Neither plan reaches 90% here.');
    } else {
      if (neverA) lines.push('Plan A never reaches 90% here.');
      if (neverB) lines.push('Plan B never reaches 90% here.');
      if (!neverA && !neverB) {
        if (row90.sqA !== null && row90.sqB !== null) {
          const d = row90.sqB - row90.sqA;
          if (d > 0) lines.push(`To reach 90%: Plan B needs ${fmt(d)} more SQ than Plan A.`);
          else if (d < 0) lines.push(`To reach 90%: Plan B needs ${fmt(-d)} fewer SQ than Plan A.`);
          else lines.push('To reach 90%: both plans need the same SQ.');
        } else if (a.scenario.budget.source === 'manualPulls' || b.scenario.budget.source === 'manualPulls') {
          lines.push('SQ to reach 90% is not counted for a plan where you type your pulls.');
        }
      }
    }
  }
  // The guarantee note lives on the guarantee row itself (and in exported
  // text via the row), never duplicated into these lines.

  return { rows, expected, guarantee, lines };
}
