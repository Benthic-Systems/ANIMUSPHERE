# ADR 0001 — DP kernel; certainty is structural

Decided: plan v7 §4. The engine is a small DP over (copies, pity counter, spent-flag)
with a sink at ≥k copies. `certainAt`/`pityGuaranteedAt`/`guaranteeBasis` are derived
from mode + ruleset structure via the named `specificFirstCopyApplies` predicate —
never from float-CDF equality, because binary64 CDFs saturate to 1.0 while the true
tail is still positive (fixtures: p=0.008 saturates at N=4661; p=0.99,k=5 at N=14).
Once-per-lineup `guaranteeUsed` is start-of-evaluation state; the spent transition
lives inside the kernel and is never persisted. Oversize work throws
`WorkBudgetError` — never a silent cap.
