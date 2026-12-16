import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Plan §6: CI asserts >= 7:1 contrast for every token x surface pair actually rendered,
// and grep-bans literal 330/900/0.8% + banned phrases in markup copy (values come
// from ruleset data in lib/, which is exempt).

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = c.map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}
function ratio(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
}

describe('theme tokens', () => {
  const css = readFileSync(new URL('../../styles/global.css', import.meta.url), 'utf8');
  const token = (name: string) => {
    const m = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css);
    if (!m) throw new Error(`token --${name} missing`);
    return m[1];
  };

  it('every rendered token x surface pair meets 7:1', () => {
    for (const fg of ['ink', 'muted', 'gold', 'focus']) {
      for (const bg of ['bg', 'surface']) {
        expect(ratio(token(fg), token(bg)), `${fg} on ${bg}`).toBeGreaterThanOrEqual(7);
      }
    }
  });
});

describe('markup copy guardrails', () => {
  const srcDir = new URL('../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  const markupFiles = walk(srcDir).filter((f) => f.endsWith('.astro') || f.endsWith('.svelte'));

  it('finds the markup files', () => {
    expect(markupFiles.length).toBeGreaterThanOrEqual(2);
  });

  it('no literal 330 / 900 / 0.8% or banned phrases in markup copy', () => {
    const bannedSubstrings = ['330', '900', '0.8%', '—'];
    const bannedPhrases = ['close approximat', 'cheapest', 'optimally priced', 'does not affect ssr odds'];
    for (const file of markupFiles) {
      const text = readFileSync(file, 'utf8');
      for (const b of bannedSubstrings) expect(text, `${file} contains ${b}`).not.toContain(b);
      const lower = text.toLowerCase();
      for (const p of bannedPhrases) expect(lower, `${file} contains "${p}"`).not.toContain(p);
    }
  });

  it('qualifier phrase appears once in the page footer and nowhere else in markup', () => {
    const phrase = 'unofficial FGO summon odds calculator';
    const astro = readFileSync(new URL('../../pages/index.astro', import.meta.url), 'utf8');
    expect(astro.match(new RegExp(phrase, 'g'))).toHaveLength(1);
    for (const file of markupFiles.filter((f) => f.endsWith('.svelte'))) {
      expect(readFileSync(file, 'utf8'), file).not.toContain(phrase);
    }
    // No em dashes in the user-visible copy builders either.
    for (const rel of ['../copy.ts', '../result.ts', '../compare.ts', '../chart.ts']) {
      const text = readFileSync(new URL(rel, import.meta.url), 'utf8');
      expect(text, rel).not.toContain('—');
    }
  });

  it('table confidence labels come from the shared QUANTILE_LABELS, not a local copy', () => {
    const calc = readFileSync(new URL('../../components/Calculator.svelte', import.meta.url), 'utf8');
    expect(calc).toContain('QUANTILE_LABELS');
    expect(calc).not.toContain('(most people aim here)');
  });
});
