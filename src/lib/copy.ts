import type { Ruleset } from './types';

// Pure copy builders (plan §2/§3/§6). Numbers are interpolated from ruleset
// values: no literal 330 / 900 / 0.8% in markup copy (grep-tested there).
// Rendering these strings is Phase 1 UI work; the text itself freezes here.

/** §2 approved 11-pull caveat, verbatim. */
export const ELEVEN_PULL_CAVEAT =
  'Assumptions: no disclosed soft-pity ramp before the hard guarantee, so pulls 1–329 of a cycle are treated as independent trials at the featured rate. 11-pull floors are not modelled: official details say the guaranteed ≥3★ Servant distribution differs from the published table and the slot mechanics are undisclosed, so percentages, especially for 11-pull multis, are an independent-per-summon approximation, not exact in-game distributions. The direction and size of any difference are not disclosed.';

/** §6 custom-mode result-block warning (mandatory where results render/export). */
export function customModeWarning(hypothetical: boolean): string {
  const base =
    'Custom mode: the 330 guarantee is not modelled for this target. This estimates chances at your entered rate only. On split or rotating banners there may be no 330 guarantee for the specific Servant you want, and a rotating lineup resets the count. Do not read this as a guaranteed copy.';
  return hypothetical
    ? base + ' Hypothetical guarantee applied at your request: results assume a 330-style hard pity that may not match any current banner\u2019s rules.'
    : base;
}

/** §3 scoped conversion sentence, generated from ruleset values. */
export function scopedConversionSentence(ruleset: Ruleset): string {
  const t = ruleset.pity.threshold;
  // Bought B summons earn B/10 bonuses; B + B/10 = t  ⇒  B = t − t/11 (330 → 300 + 30).
  if (t === null || t % 11 !== 0) {
    throw new Error(`scopedConversionSentence requires a threshold divisible by 11 (got ${t})`);
  }
  const bonuses = t / 11;
  const eligible = t - bonuses;
  return (
    `From a fresh counter on this banner/lineup (pity 0, bonus progress 0, no tickets or daily pulls), ` +
    `spending only on bonus-eligible summons bought with SQ: ${eligible} such summons (= ${eligible * ruleset.cost.singleSQ} SQ) ` +
    `earn ${bonuses} +1 bonus summons = ${t} counted summons, enough to reach the guarantee. ` +
    `Tickets, daily paid summons, existing bonus progress, a different counter scope, or a different rate change the SQ total. Enter them separately.`
  );
}

/** §6 validity chip above the table. */
export const VALIDITY_CHIP =
  'Valid only while this pickup scope is active at this rate. Counters normally reset on lineup change/banner end. Some banners carry pity/+1 across repeated periods; check this banner\u2019s Summon Details. Carry across periods is not modelled here. Enter your current counts for this lineup.';

const fmtInt = (n: number) => Math.round(n).toLocaleString('en-US');

/** Plan §4 percent formatter: "100%" only under structural certainty. */
export function formatPercent(cdf: number, certainAt: number | null, atPulls: number): string {
  if (certainAt !== null && atPulls >= certainAt) return '100%';
  const pct = cdf * 100;
  if (pct >= 99.995) return '>99.99%';
  if (pct >= 99.5) return '>99.9%'; // integer rounding would print a false 100%
  return `${Math.round(pct)}%`;
}

export interface ForwardStripInput {
  counted: number;
  cdf: number;
  certainAt: number | null;
  currentNP: number;
  targetNP: number;
  additionalCopies: number;
  manual: boolean;
}

/** §6 forward strip, generated text. */
export function forwardStripText(input: ForwardStripInput): string {
  if (input.additionalCopies === 0) {
    return 'You already have the copies you are tracking.';
  }
  const pct = formatPercent(input.cdf, input.certainAt, input.counted);
  const source = input.manual ? 'manually-entered pulls' : 'pulls';
  const goal =
    input.currentNP > 0
      ? `reaching NP${input.targetNP} (${input.additionalCopies} ${input.additionalCopies === 1 ? 'copy' : 'copies'} to go)`
      : `getting the ${input.additionalCopies} ${input.additionalCopies === 1 ? 'copy' : 'copies'} you still need`;
  return `With your ${fmtInt(input.counted)} ${source}: ${pct} chance of ${goal}.`;
}

/** §6 wallet readout, generated from the engine breakdown (never hand-computed in UI). */
export function walletReadoutText(args: {
  manual: boolean;
  manualPulls?: number;
  ticketsUsed?: number;
  sqSpent?: number;
  countedObtained?: number;
  bonusPulls?: number;
}): string {
  if (args.manual) return `${fmtInt(args.manualPulls ?? 0)} pulls (manual count).`;
  const bonus = (args.bonusPulls ?? 0) > 0 ? ` (incl. ${args.bonusPulls} bonus pull${args.bonusPulls === 1 ? '' : 's'})` : '';
  return `${fmtInt(args.ticketsUsed ?? 0)} tickets + ${fmtInt(args.sqSpent ?? 0)} SQ → ${fmtInt(args.countedObtained ?? 0)} pulls${bonus}.`;
}

/** Human-readable assumption lines from `assumptionsApplied[]` tokens (§6 layering). */
export function assumptionLines(
  tokens: readonly string[],
  ruleset: Ruleset,
): string[] {
  return tokens.map((token) => {
    if (token.startsWith('ruleset:')) return `Ruleset ${token.slice('ruleset:'.length)}`;
    if (token.startsWith('verified-as-of:')) return `Rules verified as of ${token.slice('verified-as-of:'.length)}`;
    if (token.startsWith('rate:preset:solo-ssr:')) return 'Rate: Featured SSR, solo rate-up (preset)';
    if (token.startsWith('rate:custom:')) {
      const pct = Number(token.slice('rate:custom:'.length)) * 100;
      return `Rate: custom ${Number.isFinite(pct) ? pct : token.slice('rate:custom:'.length)}% per pull`;
    }
    if (token === 'guarantee:specific') return `Guarantee: ${ruleset.pity.threshold}-summon target pity modelled`;
    if (token === 'guarantee:none') return 'Guarantee: none modelled here';
    if (token === 'spend:ticketsFirst') return 'Tickets are spent first';
    if (token === 'bundle-pricing:canonical') return 'SQ cost assumes tickets and daily pulls first, then summons at the standard SQ price';
    if (token.startsWith('pityDone-canonicalised')) return 'Pulls done is not used without a guarantee here, so it was set to 0';
    if (token.startsWith('guaranteeUsed-canonicalised')) return 'Guarantee-used flag was cleared: it only applies to once-per-banner rules';
    if (token === 'continuity-exceptions:not-modelled-v1') return 'Carry across periods is not modelled in this version';
    if (token.startsWith('ticket-advances-bonus:')) return ticketEvidenceSentence(ruleset) ?? 'Tickets advance bonus progress';
    if (token === 'daily-assumes-paid-sq') return 'Daily pulls include an assumed amount of Paid SQ (split not entered)';
    if (token === 'custom-guarantee-opt-in:hypothetical') return 'Hypothetical guarantee applied at your request';
    if (token.startsWith('budget:manualPulls:')) return 'Pull count entered manually';
    if (token.startsWith('carried-exception-asserted:')) return 'Carried-exception continuation asserted by the shared link (not verified)';
    return token;
  });
}

/**
 * Copy-as-text sharing (Phase 1 interim; Phase 2 adds share URLs).
 * Line 1 is the travelling title qualifier (plan §11).
 */
export function buildShareText(result: {
  ruleset: Ruleset;
  additionalCopies: number;
  expectedPulls: number | null;
  quantiles: { q: number; pulls: number | null }[];
  inverseByQuantile: { q: number; pulls: number | null; breakdown: { sqSpent: number; countedObtained: number } | null }[];
  structural: { certainAt: number | null; guaranteeBasis: string | null; firstCopyPityGuaranteedAt: number | null };
  assumptionsApplied: string[];
  expectedBreakdown?: { sqSpent: number } | null;
  guaranteeBreakdown?: { sqSpent: number } | null;
  scenario: {
    target: { currentNP: number; targetNP: number; extraCopiesBeyondNP5?: number };
    counters: { pityDone: number; bonusProgress: number };
    rate: { source: string };
    customGuaranteeOptIn?: boolean;
  };
}): string {
  const extra = result.scenario.target.extraCopiesBeyondNP5 ?? 0;
  const lines: string[] = [
    'ANIMUSPHERE',
    '',
    `Target: ${result.additionalCopies} additional ${result.additionalCopies === 1 ? 'copy' : 'copies'} (NP${result.scenario.target.currentNP} → NP${result.scenario.target.targetNP}${extra > 0 ? `, +${extra} beyond NP5` : ''}), pity ${result.scenario.counters.pityDone}, bonus progress ${result.scenario.counters.bonusProgress}.`,
    `Ruleset: ${result.ruleset.id} (verified as of ${result.ruleset.verifiedAsOf}).`,
    '',
  ];
  const labels: Record<number, string> = { 0.5: 'Median - 50%', 0.75: '75%', 0.9: '90% ★ planning point, where many players aim', 0.95: '95%', 0.99: '99%' };
  for (const item of result.inverseByQuantile) {
    const pulls = item.pulls === null ? '-' : fmtInt(item.pulls);
    const sq = item.breakdown === null ? '-' : `${fmtInt(item.breakdown.sqSpent)} SQ`;
    lines.push(`${labels[item.q] ?? item.q}: ${pulls} pulls - ${sq}`);
  }
  if (result.expectedPulls !== null) {
    const expSq = result.expectedBreakdown ? ` - ${fmtInt(result.expectedBreakdown.sqSpent)} SQ` : '';
    lines.push(`Expected average: ${fmtInt(result.expectedPulls)} pulls${expSq} (long-run average, not a typical banner).`);
  }
  const gSq = result.guaranteeBreakdown ? ` (${fmtInt(result.guaranteeBreakdown.sqSpent)} SQ)` : '';
  if (result.structural.certainAt !== null) {
    lines.push(`Guarantee: by ${fmtInt(result.structural.certainAt)} pulls${gSq} (${result.structural.guaranteeBasis === 'rate-one' ? 'rate certainty' : 'hard pity'}).`);
  } else if (result.structural.firstCopyPityGuaranteedAt !== null) {
    lines.push(`First copy guaranteed by pity at ${fmtInt(result.structural.firstCopyPityGuaranteedAt)} pulls${gSq}; later copies have no finite guarantee.`);
  } else {
    lines.push('Guarantee: no finite guarantee in this mode.');
  }
  if (result.scenario.rate.source === 'custom') {
    lines.push('', customModeWarning(result.scenario.customGuaranteeOptIn === true));
  }
  lines.push('', 'Assumptions:');
  for (const line of assumptionLines(result.assumptionsApplied, result.ruleset)) lines.push(`- ${line}`);
  lines.push(
    '',
    'ANIMUSPHERE is an unofficial FGO summon odds calculator (fan tool).',
    'Rates and guarantee rules are paraphrased summaries. Verify them in your in-game Summon Details, which differ by server, banner, and date.',
  );
  return lines.join('\n');
}

/** §3 ticket-evidence appendage (only when evidence is not official). */
export function ticketEvidenceSentence(ruleset: Ruleset): string | null {
  if (ruleset.cost.ticketAdvancesBonusEvidence === 'official') return null;
  return `Assumes tickets advance +1 bonus progress for this server (${ruleset.cost.ticketAdvancesBonusEvidence}-sourced; not stated in official EN material).`;
}
