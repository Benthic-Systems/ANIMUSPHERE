import type { Ruleset } from './types';

// Pure copy builders (plan §2/§3/§6). Numbers are interpolated from ruleset
// values — no literal 330 / 900 / 0.8% in markup copy (grep-tested there).
// Rendering these strings is Phase 1 UI work; the text itself freezes here.

/** §2 approved 11-pull caveat, verbatim. */
export const ELEVEN_PULL_CAVEAT =
  'Assumptions: no disclosed soft-pity ramp before the hard guarantee, so pulls 1–329 of a cycle are treated as independent trials at the featured rate. 11-pull floors are not modelled: official details say the guaranteed ≥3★ Servant distribution differs from the published table and the slot mechanics are undisclosed, so percentages — especially for 11-pull multis — are an independent-per-summon approximation, not exact in-game distributions. The direction and size of any difference are not disclosed.';

/** §6 custom-mode result-block warning (mandatory where results render/export). */
export function customModeWarning(hypothetical: boolean): string {
  const base =
    'Custom mode: the 330 guarantee is not modelled for this target. This estimates chances at your entered rate only. On split or rotating banners there may be no 330 guarantee for the specific Servant you want, and a rotating lineup resets the count — do not read this as a guaranteed copy.';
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
    `earn ${bonuses} +1 bonus summons = ${t} counted summons — enough to reach the guarantee. ` +
    `Tickets, daily paid summons, existing bonus progress, a different counter scope, or a different rate change the SQ total — enter them separately.`
  );
}

/** §6 validity chip above the table. */
export const VALIDITY_CHIP =
  'Valid only while this pickup scope is active at this rate. Counters normally reset on lineup change/banner end — some banners carry pity/+1 across repeated periods; check this banner\u2019s Summon Details. Carry across periods is not modelled here — enter your current counts for this lineup.';

/** §3 ticket-evidence appendage (only when evidence is not official). */
export function ticketEvidenceSentence(ruleset: Ruleset): string | null {
  if (ruleset.cost.ticketAdvancesBonusEvidence === 'official') return null;
  return `Assumes tickets advance +1 bonus progress for this server (${ruleset.cost.ticketAdvancesBonusEvidence}-sourced; not stated in official EN material).`;
}
