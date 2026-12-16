import { encodeScenarios, MAX_SCENARIOS } from './codec';
import type { Scenario } from './types';

// Pure share-URL sync decisions (plan §5/§7). The Calculator island owns the
// single replaceState writer; these helpers decide when a write is needed so
// the equality short-circuit and whitelist rebuild stay unit-testable and the
// history entry is never churned by equivalent spellings of the same query.

function checkScenarioCount(scenarios: readonly Scenario[]): void {
  if (scenarios.length > MAX_SCENARIOS) {
    throw new Error(`refusing to mint a link with ${scenarios.length} scenarios (cap ${MAX_SCENARIOS})`);
  }
}

function entriesOf(search: string): [string, string][] {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const entries: [string, string][] = [...params.entries()];
  entries.sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) : a[0] < b[0] ? -1 : 1));
  return entries;
}

/** Order-insensitive query equality (duplicate keys kept, sorted). */
export function queriesEqual(a: string, b: string): boolean {
  return JSON.stringify(entriesOf(a)) === JSON.stringify(entriesOf(b));
}

/**
 * Next query string to write for already-validated scenarios, or null when
 * the current query already encodes them (equality short-circuit). The
 * result is always the whitelist-rebuilt canonical encoding, so unknown
 * params in the current URL are dropped on the next accepted write.
 */
export function replacementQuery(currentSearch: string, scenarios: readonly Scenario[]): string | null {
  checkScenarioCount(scenarios);
  const next = encodeScenarios(scenarios);
  return queriesEqual(currentSearch, next) ? null : next;
}

/** Full shareable URL for already-validated scenarios (path/fragment kept). */
export function urlWithScenarios(href: string, scenarios: readonly Scenario[]): string {
  checkScenarioCount(scenarios);
  const u = new URL(href);
  u.search = encodeScenarios(scenarios);
  return u.toString();
}
