// ANIMUSPHERE scenario + ruleset schema v1 (plan v7 §5, frozen Phase 0).
// `lib/` is pure: no framework/DOM imports anywhere under src/lib.

export type GuaranteeMode = 'specific' | 'anyRateUp' | 'none';
export type RepeatPolicy = 'repeatable' | 'once-per-lineup' | 'none';
export type PityScope = 'specific-target' | 'any-rate-up' | 'none';
export type Transition = 'fresh' | 'reset-new-scope' | 'carried-exception';
export type ScenarioKind = 'currentLineup' | 'newLineup';
export type CounterName = 'pity' | 'bonus' | 'daily';

export interface ContinuityApplicability {
  campaignIds: string[]; // required, non-empty; maintainer-curated keys
  event: 'lineup-repeat-same-named' | 'story-gate-mid-period';
  lineupIds: string[]; // [] = any lineup in campaign (only where notice is campaign-wide)
  requireSameLineupId: boolean;
  fromDisplayPeriodIds: string[]; // [] = any period within campaign
  toDisplayPeriodIds: string[]; // [] = any period within campaign
}

export interface ContinuityException {
  id: string;
  sourceUrls: string[];
  preservedCounters: CounterName[];
  applicability: ContinuityApplicability;
}

export interface Ruleset {
  id: string;
  region: string;
  effectiveFrom: string; // ISO 8601
  verifiedAsOf: string; // ISO date
  sourceUrls: string[];
  pity: { threshold: number | null; repeatPolicy: RepeatPolicy; scope: PityScope };
  supportedGuaranteeModes: GuaranteeMode[]; // v1: ['specific', 'none']
  rates: { soloSSR: number };
  cost: {
    singleSQ: number;
    multi: { pulls: number; sq: number };
    ticketAdvancesBonus: boolean;
    ticketAdvancesBonusEvidence: 'official' | 'community' | 'assumed';
    dailyCountsToBonus: false;
    dailyCostsPaidSQ: 1;
    dailyCountsToPity: true;
  };
  continuityDefaults: { pity: 'reset-on-new-scope'; bonus: 'reset-on-new-scope'; daily: 'reset-on-new-scope' };
  continuityExceptions: ContinuityException[]; // v1 shipped rulesets: [] (Option B, plan §5/§13)
}

export interface Scenario {
  version: 1;
  kind: ScenarioKind; // display-period relation ONLY; governs nothing numeric
  label?: string; // user/URL-supplied; hostile-input rules apply
  target: {
    kind: 'ssr-servant';
    currentNP: number; // int 0..5 (0 = not owned)
    targetNP: number; // int 1..5, >= currentNP
    extraCopiesBeyondNP5?: number; // int 0..5 (UI cap), default 0; nonzero only if targetNP === 5
    // additionalCopies is DERIVED (plan §4). Never stored.
  };
  rate: { source: 'preset:solo-ssr' | 'custom'; valuePerPull: number }; // finite, 0..1
  guaranteeMode: GuaranteeMode;
  customGuaranteeOptIn?: boolean; // required iff custom rate && guaranteeMode !== 'none'
  counters: {
    pityDone: number; // int 0..threshold-1
    bonusProgress: number; // int 0..9
    guaranteeUsed: boolean; // meaningful only under once-per-lineup
  };
  scope: {
    lineupId: string; // stable named-pickup identity; picker-constrained, never free text in UI
    pityScopeId: string;
    bonusScopeId: string;
    dailyScopeId: string;
    displayPeriodId: string; // UI/banner period; never a counter key by itself
    transition: Transition;
    continuityExceptionId?: string; // required iff transition === 'carried-exception'
  };
  wallet: {
    sq: number; // total SQ (paid + free), safe int >= 0
    paidSq?: number; // optional subcount, safe int >= 0 and <= sq
    tickets: number; // safe int >= 0
    plannedDailyPulls: number; // remaining daily opportunities planned from snapshot forward
    dailySlotsRemaining?: number; // remaining daily opportunities cap; absent = no cap
  };
  budget: { source: 'wallet' } | { source: 'manualPulls'; manualPulls: number };
  spendPolicy: 'ticketsFirst'; // only v1 policy
  rulesetId: string;
  endsOn?: string; // display-only staleness flag for shared links
}

export interface PercentileRow {
  label: string;
  pulls: string;
  sq: string;
  subtext?: string;
  kind?: 'normal' | 'expected' | 'guarantee';
}

export interface ValidationResult {
  ok: boolean;
  scenario?: Scenario;
  notices: string[];
  errors: string[];
}
