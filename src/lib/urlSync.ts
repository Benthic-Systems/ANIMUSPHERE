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

/**
 * Protected-import write decision (pure core of the island writer): while
 * the address bar still shows a protected incoming link and the on-screen
 * plan still encodes to the untouched snapshot, never write. Outside that
 * state this is exactly replacementQuery (including the equality
 * short-circuit). Unit-tested here; the island only supplies the snapshot.
 */
/**
 * Encoding equality tolerant of 1-ulp custom-rate drift: a link rate parsed
 * directly (0.007) and the same rate rebuilt from the typed percent
 * (0.7/100) can differ by one ulp and must not fake a genuine edit.
 */
function encodingsEquivalent(a: string, b: string): boolean {
  const ea = entriesOf(a);
  const eb = entriesOf(b);
  if (ea.length !== eb.length) return false;
  for (let i = 0; i < ea.length; i++) {
    const [ka, va] = ea[i];
    const [kb, vb] = eb[i];
    if (ka !== kb) return false;
    if (ka.endsWith('.rate')) {
      const x = Number(va);
      const y = Number(vb);
      if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x - y) > 1e-12) return false;
    } else if (va !== vb) return false;
  }
  return true;
}

export function guardedReplacementQuery(
  currentSearch: string,
  scenarios: readonly Scenario[],
  protectedQuery: string | null,
  protectedEncoding: string | null,
): string | null {
  if (protectedQuery !== null && queriesEqual(currentSearch, protectedQuery)) {
    // A null snapshot means the on-screen plan was invalid when protection
    // began; no untouched snapshot exists to compare against, and any valid
    // scenario now showing is by construction a genuine edit. Never lock.
    if (protectedEncoding !== null && encodingsEquivalent(encodeScenarios(scenarios), protectedEncoding)) return null;
  }
  return replacementQuery(currentSearch, scenarios);
}

/** Full shareable URL for already-validated scenarios (path/fragment kept). */
export function urlWithScenarios(href: string, scenarios: readonly Scenario[]): string {
  checkScenarioCount(scenarios);
  const u = new URL(href);
  u.search = encodeScenarios(scenarios);
  return u.toString();
}
