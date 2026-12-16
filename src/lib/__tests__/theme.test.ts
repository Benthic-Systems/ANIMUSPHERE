import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Plan §6: CI asserts >= 7:1 contrast for every token x surface pair actually rendered.

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = c.map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}
function ratio(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

describe('theme tokens', () => {
  const css = readFileSync(new URL('../../styles/global.css', import.meta.url), 'utf8');
  const token = (name: string) => {
    const m = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css);
    if (!m) throw new Error(`token --${name} missing`);
    return m[1];
  };

  it('every rendered text token pair meets 7:1', () => {
    const surfaces = [token('bg'), token('surface')];
    for (const fg of ['ink', 'muted']) {
      for (const bg of surfaces) {
        expect(ratio(token(fg), bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(7);
      }
    }
  });

  it('no literal 330 / 900 in page markup copy (grep discipline, plan §6)', () => {
    const astro = readFileSync(new URL('../../pages/index.astro', import.meta.url), 'utf8');
    // The footer legitimately avoids numerals entirely; the title/description avoid 330/900.
    expect(astro).not.toMatch(/\b330\b/);
    expect(astro).not.toMatch(/\b900\b/);
  });
});
