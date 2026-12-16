import type { Ruleset } from './types';

// Pure copy builders (plan §2/§3/§6). Numbers are interpolated from ruleset
// values: no literal 330 / 900 / 0.8% in markup copy (grep-tested there).
// Rendering these strings is Phase 1 UI work; the text itself freezes here.

/** §2 11-pull caveat (plain wording; meaning unchanged). */
export const ELEVEN_PULL_CAVEAT =
  'We guess each pull on its own. The real 11-pull rules are secret, so these numbers are guesses, not exact game odds. We do not know if the real odds are higher or lower.';

/** §6 custom-mode result-block warning (mandatory where results render/export). */
export function customModeWarning(hypothetical: boolean): string {
  const base =
    'Custom mode: the 330 guarantee is not modelled for this target. This only estimates odds at your rate. Rotating lineups reset the count in-game. Do not read this as a guaranteed copy.';
  return hypothetical
    ? base + ' You asked us to apply a hypothetical guarantee. It may not match any real banner.'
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
    `From zero, with only SQ: ${eligible} pulls (${eligible * ruleset.cost.singleSQ} SQ) earn ${bonuses} free pulls. ` +
    `Total ${t}. That reaches the guaranteed copy. Tickets, daily pulls, and pulls already done change the total.`
  );
}

/** §6 validity chip above the table. */
export const VALIDITY_CHIP =
  'Only for this banner and chance. Counts reset when the banner changes. We do not carry counts over. Check Summon Details in game.';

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
  const bonus = (args.bonusPulls ?? 0) > 0 ? ` (including ${args.bonusPulls} free pull${args.bonusPulls === 1 ? '' : 's'})` : '';
  return `${fmtInt(args.ticketsUsed ?? 0)} tickets + ${fmtInt(args.sqSpent ?? 0)} SQ → ${fmtInt(args.countedObtained ?? 0)} pulls${bonus}.`;
}

/** Human-readable assumption lines from `assumptionsApplied[]` tokens (§6 layering). */
export function assumptionLines(
  tokens: readonly string[],
  ruleset: Ruleset,
): string[] {
  return tokens.map((token) => {
    if (token.startsWith('ruleset:')) {
      const id = token.slice('ruleset:'.length);
      return id.startsWith('na-') ? 'North America server rules' : id.startsWith('jp-') ? 'Japan server rules' : 'Server rules';
    }
    if (token.startsWith('verified-as-of:')) return `Rules checked on ${token.slice('verified-as-of:'.length)}`;
    if (token.startsWith('rate:preset:solo-ssr:')) return 'Chance: the normal featured chance';
    if (token.startsWith('rate:custom:')) {
      const pct = Number(token.slice('rate:custom:'.length)) * 100;
      return `Chance: your own ${Number.isFinite(pct) ? pct : token.slice('rate:custom:'.length)}%`;
    }
    if (token === 'guarantee:specific') return `Guarantee counted: copy by pull ${ruleset.pity.threshold}`;
    if (token === 'guarantee:none') return 'Guarantee counted: none';
    if (token === 'spend:ticketsFirst') return 'Tickets are used first';
    if (token === 'bundle-pricing:canonical') return 'We count tickets and daily pulls first, then normal pulls';
    if (token.startsWith('pityDone-canonicalised')) return 'Pulls done was set to 0. It is not used here.';
    if (token.startsWith('guaranteeUsed-canonicalised')) return 'An old flag was cleared. It only matters on old banners.';
    if (token === 'continuity-exceptions:not-modelled-v1') return 'Carry-over between banners is not counted';
    if (token.startsWith('ticket-advances-bonus:')) return ticketEvidenceSentence(ruleset) ?? 'Tickets count toward the free pull';
    if (token === 'daily-assumes-paid-sq') return 'Daily pulls may need Paid SQ you have not entered';
    if (token === 'custom-guarantee-opt-in:hypothetical') return 'You asked for a pretend guarantee';
    if (token.startsWith('budget:manualPulls:')) return 'You typed your pull count';
    if (token.startsWith('carried-exception-asserted:')) return 'This link claims a carry-over. It is not checked.';
    return token;
  });
}

/** Shared confidence labels: table, share text, and chart all read these. */
export const QUANTILE_LABELS: Record<number, string> = {
  0.5: '50% (half the time)',
  0.75: '75%',
  0.9: '90% (most people aim here)',
  0.95: '95%',
  0.99: '99%',
};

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
    `Rules checked on ${result.ruleset.verifiedAsOf}.`,
    '',
  ];
  for (const item of result.inverseByQuantile) {
    const pulls = item.pulls === null ? '-' : fmtInt(item.pulls);
    const sq = item.breakdown === null ? '-' : `${fmtInt(item.breakdown.sqSpent)} SQ`;
    lines.push(`${QUANTILE_LABELS[item.q] ?? item.q}: ${pulls} pulls - ${sq}`);
  }
  if (result.expectedPulls !== null) {
    const expSq = result.expectedBreakdown ? ` - ${fmtInt(result.expectedBreakdown.sqSpent)} SQ` : '';
    lines.push(`Average: ${fmtInt(result.expectedPulls)} pulls${expSq} (average over many games, not a typical banner).`);
  }
  const gSq = result.guaranteeBreakdown ? ` (${fmtInt(result.guaranteeBreakdown.sqSpent)} SQ)` : '';
  if (result.structural.certainAt !== null && result.structural.guaranteeBasis === 'rate-one') {
    lines.push(`Sure thing (every pull works): by ${fmtInt(result.structural.certainAt)} pulls${gSq}.`);
  } else if (result.structural.certainAt !== null) {
    lines.push(`Guaranteed copy: by ${fmtInt(result.structural.certainAt)} pulls${gSq}.`);
  } else if (result.structural.firstCopyPityGuaranteedAt !== null) {
    lines.push(`First copy guaranteed at ${fmtInt(result.structural.firstCopyPityGuaranteedAt)} pulls${gSq}. Later copies have no end guarantee.`);
  } else {
    lines.push('Guaranteed copy: none here.');
  }
  if (result.scenario.rate.source === 'custom') {
    lines.push('', customModeWarning(result.scenario.customGuaranteeOptIn === true));
  }
  lines.push('', 'Assumptions:');
  for (const line of assumptionLines(result.assumptionsApplied, result.ruleset)) lines.push(`- ${line}`);
  lines.push(
    '',
    'ANIMUSPHERE is an unofficial FGO summon odds calculator (fan tool).',
    'Rates here are summaries. Check Summon Details in game, as they differ by server, banner, and date.',
  );
  return lines.join('\n');
}

/** §3 ticket-evidence appendage (only when evidence is not official). */
export function ticketEvidenceSentence(ruleset: Ruleset): string | null {
  if (ruleset.cost.ticketAdvancesBonusEvidence === 'official') return null;
  return `We assume tickets count toward the free pull (${ruleset.cost.ticketAdvancesBonusEvidence}). Official sources do not say this.`;
}
