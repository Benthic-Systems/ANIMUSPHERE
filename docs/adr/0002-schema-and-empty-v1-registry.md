# ADR 0002 — Scenario schema v1; continuityExceptions empty in v1

Decided: plan v7 §5/§13 (Option B, round-5 audit). Shipped v1 rulesets carry
`continuityExceptions: []`: notice-specific carry exceptions are not modelled in v1,
no carry UI is offered, and site copy says so. The resolver is implemented and tested
against synthetic fixture exceptions; campaign identity is an explicit typed resolver
input (`{prevCampaignId, nextCampaignId}`), transient picker state that is never
persisted in a scenario or URL. Imported carried-exception scenarios whose exception
is absent from the ruleset validate as asserted-only (`carried-exception-asserted:<id>`,
never upgraded to verified). Rationale: JP 2025 activation needs a 184-entry picker
catalogue (contradicts the no-datasets constraint); all seeded-candidate campaigns had
ended before launch; `evaluate()` ignores identity fields so core numbers are unaffected.
Activation later is a data-only ruleset addition once enumeration is count-asserted.
