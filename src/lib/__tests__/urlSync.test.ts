import { describe, expect, it } from 'vitest';
import { decodeScenarios, encodeScenarios } from '../codec';
import { RULESET_NA_2026_07_04 } from '../rulesets';
import { guardedReplacementQuery, queriesEqual, replacementQuery, urlWithScenarios } from '../urlSync';
import { validateScenario } from '../validate';
import { makeScenario } from './fixtures';

const NA = RULESET_NA_2026_07_04;

describe('URL sync decisions', () => {
  it('equal queries short-circuit to no write', () => {
    const encoded = encodeScenarios([makeScenario()]);
    expect(replacementQuery(`?${encoded}`, [makeScenario()])).toBeNull();
    expect(replacementQuery(encoded, [makeScenario()])).toBeNull();
  });

  it('equality is order-insensitive', () => {
    const encoded = encodeScenarios([makeScenario()]);
    const reversed = encoded.split('&').reverse().join('&');
    expect(queriesEqual(`?${reversed}`, encoded)).toBe(true);
    expect(replacementQuery(`?${reversed}`, [makeScenario()])).toBeNull();
  });

  it('a changed value produces the canonical replacement query', () => {
    const current = encodeScenarios([makeScenario()]);
    const changed = makeScenario({ wallet: { sq: 100, tickets: 0, plannedDailyPulls: 0 } });
    const next = replacementQuery(`?${current}`, [changed]);
    expect(next).not.toBeNull();
    expect(next).toContain('0.sq=100');
    expect(next!.startsWith('v=1&n=1&')).toBe(true);
  });

  it('unknown params in the current URL are dropped by the rebuild', () => {
    const current = `${encodeScenarios([makeScenario()])}&bogus=1`;
    const next = replacementQuery(`?${current}`, [makeScenario()]);
    expect(next).not.toBeNull();
    expect(next).not.toContain('bogus');
  });

  it('empty current query always writes', () => {
    expect(replacementQuery('', [makeScenario()])).not.toBeNull();
    expect(replacementQuery('?', [makeScenario()])).not.toBeNull();
  });

  it('urlWithScenarios keeps path and fragment, replaces the query', () => {
    const url = urlWithScenarios('https://example.test/ANIMUSPHERE/?old=1#frag', [makeScenario()]);
    const u = new URL(url);
    expect(u.pathname).toBe('/ANIMUSPHERE/');
    expect(u.hash).toBe('#frag');
    expect(u.search).toContain('0.sq=900');
    expect(u.search).not.toContain('old');
  });

  it('round-trip: a synced URL decodes and validates back to the same scenario', () => {
    const s = makeScenario({
      label: 'round trip',
      counters: { pityDone: 187, bonusProgress: 4, guaranteeUsed: false },
      wallet: { sq: 500, paidSq: 100, tickets: 12, plannedDailyPulls: 3, dailySlotsRemaining: 5 },
    });
    const url = urlWithScenarios('https://example.test/ANIMUSPHERE/', [s]);
    const { scenarios, notices } = decodeScenarios(new URL(url).search);
    expect(notices).toEqual([]);
    const v = validateScenario(scenarios[0], NA);
    expect(v.ok).toBe(true);
    expect(v.scenario).toEqual(s);
  });

  it('multi-scenario writes keep every plan (no truncation to the first)', () => {
    const next = replacementQuery('', [makeScenario(), makeScenario({ label: 'second' })]);
    expect(next).toContain('n=2');
    expect(next).toContain('1.label=second');
    expect(decodeScenarios(next!).scenarios).toHaveLength(2);
  });

  it('refuses to mint links beyond the scenario cap', () => {
    const many = Array.from({ length: 9 }, (_, i) => makeScenario({ label: `s${i}` }));
    expect(() => replacementQuery('', many)).toThrow();
    expect(() => urlWithScenarios('https://example.test/', many)).toThrow();
  });
});

describe('guardedReplacementQuery (protected imports)', () => {
  const a = makeScenario();
  const edited = makeScenario({ wallet: { sq: 100, tickets: 0, plannedDailyPulls: 0 } });
  const protectedQuery = `?${encodeScenarios([a])}`;
  const protectedEncoding = encodeScenarios([a]);

  it('untouched protected link is never rewritten', () => {
    expect(guardedReplacementQuery(protectedQuery, [a], protectedQuery, protectedEncoding)).toBeNull();
  });

  it('null protected encoding never locks sync forever', () => {
    // No untouched snapshot exists (plan was invalid when protection began):
    // a valid scenario now showing is a genuine edit and must write.
    const next = guardedReplacementQuery(protectedQuery, [edited], protectedQuery, null);
    expect(next).toContain('0.sq=100');
  });

  it('1-ulp custom-rate drift does not fake a genuine edit', () => {
    const linked = makeScenario({ rate: { source: 'custom', valuePerPull: 0.007 }, guaranteeMode: 'none' });
    const rebuilt = makeScenario({ rate: { source: 'custom', valuePerPull: 0.7 / 100 }, guaranteeMode: 'none' });
    expect(rebuilt.rate.valuePerPull).not.toBe(linked.rate.valuePerPull); // the drift is real
    const pq = `?${encodeScenarios([linked])}`;
    expect(guardedReplacementQuery(pq, [rebuilt], pq, encodeScenarios([linked]))).toBeNull();
  });

  it('first genuine edit ends protection and writes canonically', () => {
    const next = guardedReplacementQuery(protectedQuery, [edited], protectedQuery, protectedEncoding);
    expect(next).toContain('0.sq=100');
  });

  it('a different address-bar query is not protected', () => {
    const next = guardedReplacementQuery('?v=2&n=1', [a], protectedQuery, protectedEncoding);
    expect(next).not.toBeNull();
    expect(next!.startsWith('v=1&')).toBe(true);
  });

  it('no protection behaves exactly like replacementQuery', () => {
    expect(guardedReplacementQuery('', [a], null, null)).toBe(replacementQuery('', [a]));
    expect(guardedReplacementQuery(protectedQuery, [a], null, null)).toBeNull();
  });
});
