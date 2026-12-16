import type { Ruleset } from './types';

// Ruleset constants live only in versioned data modules (plan §10).
// Source URLs are pinned literals, not illustrative (plan §5).

const repeatablePity = {
  threshold: 330,
  repeatPolicy: 'repeatable',
  scope: 'specific-target',
} as const;

const costDefaults = {
  singleSQ: 3,
  multi: { pulls: 11, sq: 30 },
  // Ticket → bonus advancement: community consensus + official-exclusion inference,
  // no explicit official EN/JP sentence found (plan §2/§3). Evidence level travels
  // into results whenever tickets are used.
  ticketAdvancesBonus: true,
  ticketAdvancesBonusEvidence: 'community',
  dailyCountsToBonus: false,
  dailyCostsPaidSQ: 1,
  dailyCountsToPity: true,
} as const;

const continuityDefaults = {
  pity: 'reset-on-new-scope',
  bonus: 'reset-on-new-scope',
  daily: 'reset-on-new-scope',
} as const;

export const RULESET_NA_2026_07_04: Ruleset = {
  id: 'na-2026-07-04',
  region: 'NA',
  effectiveFrom: '2026-07-04T18:00:00-07:00',
  verifiedAsOf: '2026-12-15',
  sourceUrls: [
    'https://fate-go.us/9th_anniversary/campaign/',
    'https://faq.fate-go.us/faq/show/44?site_domain=default',
    'https://faq.fate-go.us/faq/show/48?site_domain=default',
  ],
  pity: { ...repeatablePity },
  supportedGuaranteeModes: ['specific', 'none'],
  rates: { soloSSR: 0.008 },
  cost: { ...costDefaults, multi: { ...costDefaults.multi } },
  continuityDefaults: { ...continuityDefaults },
  continuityExceptions: [], // Option B: no exceptions seeded in v1 (plan §5/§13)
};

export const RULESET_JP_2024_08_04: Ruleset = {
  id: 'jp-2024-08-04',
  region: 'JP',
  effectiveFrom: '2024-08-04T18:00:00+09:00',
  verifiedAsOf: '2026-12-15',
  sourceUrls: [
    'https://news.fate-go.jp/2024/9th_anniversary/',
    'https://faq.fate-go.jp/faq/show/1457?site_domain=default',
  ],
  pity: { ...repeatablePity },
  supportedGuaranteeModes: ['specific', 'none'],
  rates: { soloSSR: 0.008 },
  cost: { ...costDefaults, multi: { ...costDefaults.multi } },
  continuityDefaults: { ...continuityDefaults },
  continuityExceptions: [],
};

export const RULESETS: readonly Ruleset[] = [RULESET_NA_2026_07_04, RULESET_JP_2024_08_04];

export function getRuleset(id: string): Ruleset | undefined {
  return RULESETS.find((r) => r.id === id);
}
