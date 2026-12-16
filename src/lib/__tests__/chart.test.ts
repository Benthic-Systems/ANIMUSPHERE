import { describe, expect, it } from 'vitest';
import { buildChartModel, escapeXmlAttr, escapeXmlText, renderChartSvg, type ChartSeriesInput } from '../chart';
import { RULESET_NA_2026_07_04 } from '../rulesets';
import { buildResult } from '../result';
import { makeScenario, ONCE_RULESET, TOY_RULESET } from './fixtures';

const NA = RULESET_NA_2026_07_04;

function inputFor(scenario: ReturnType<typeof makeScenario>, ruleset = NA): ChartSeriesInput {
  const r = buildResult(scenario, ruleset);
  return {
    label: scenario.label,
    cdfSeries: r.cdfSeries,
    quantiles: r.quantiles,
    expectedPulls: r.expectedPulls,
    certainAt: r.structural.certainAt,
    guaranteeBasis: r.structural.guaranteeBasis,
    firstCopyPityGuaranteedAt: r.structural.firstCopyPityGuaranteedAt,
    additionalCopies: r.additionalCopies,
    youPulls: r.forwardCountedPulls,
  };
}

describe('chart model vs table agreement', () => {
  it('NP1 preset: 90% marker and annotation match the table row exactly', () => {
    const r = buildResult(makeScenario(), NA);
    const model = buildChartModel([inputFor(makeScenario())]);
    const table90 = r.inverseByQuantile.find((x) => x.q === 0.9)!.pulls;
    const marker90 = model.series[0].markers.find((m) => m.kind === 'quantile' && m.q === 0.9)!;
    expect(marker90.pulls).toBe(table90);
    expect(marker90.pulls).toBe(287);
    expect(model.annotations).toContain('90% (most people aim here): 287 pulls');
    expect(model.annotations).toContain('50% (half the time): 87 pulls');
    expect(model.annotations).toContain('Guaranteed copy: by 330 pulls. Chance hits 100% here.');
    expect(r.cdfSeries).toHaveLength(331); // CDF(0)..CDF(330) from the same evaluate()
    expect(model.series[0].tail).toBe('certain');
    expect(model.series[0].points[model.series[0].points.length - 1]).toEqual({ x: 330, y: 1 });
  });

  it('you and guarantee markers sit on the curve at the wallet values', () => {
    const model = buildChartModel([inputFor(makeScenario())]);
    // No Average marker on the chart any more: it lives in the table only.
    expect(model.series[0].markers.some((m) => m.shortLabel === 'Average')).toBe(false);
    const you = model.series[0].markers.find((m) => m.kind === 'you')!;
    expect(you.pulls).toBe(330); // default 900 SQ wallet buys the guarantee count
    expect(you.shortLabel).toBe('You: 330 pulls, 100%');
    const guarantee = model.series[0].markers.find((m) => m.kind === 'guarantee')!;
    expect(guarantee.pulls).toBe(330);
    expect(guarantee.cdf).toBe(1);
    expect(guarantee.shortLabel).toBe('Guaranteed copy');
  });

  it('you marker beyond the domain clamps its dot but keeps the true count', () => {
    const input = { ...inputFor(makeScenario()), youPulls: 100000 };
    const model = buildChartModel([input]);
    expect(model.xMax).toBe(330);
    const you = model.series[0].markers.find((m) => m.kind === 'you')!;
    expect(you.pulls).toBe(330);
    expect(you.shortLabel).toBe('You: 100,000 pulls, 100%');
    expect(model.annotations).toContain('You: 100,000 pulls, 100%.');
  });

  it('negative youPulls hides the marker entirely', () => {
    const model = buildChartModel([{ ...inputFor(makeScenario()), youPulls: -5 }]);
    expect(model.series[0].markers.some((m) => m.kind === 'you')).toBe(false);
    expect(model.annotations.some((a) => a.startsWith('You:'))).toBe(false);
  });

  it('labelSeries labels a lone compare series (never anonymous)', () => {
    const input = { ...inputFor(makeScenario()), label: 'Plan B' };
    const model = buildChartModel([input], { labelSeries: true });
    expect(model.annotations.some((a) => a.startsWith('Plan B: 90%'))).toBe(true);
    expect(model.series[0].markers.find((m) => m.kind === 'you')!.shortLabel).toContain('Plan B: You: 330 pulls');
  });

  it('downsampling keeps the exact endpoint and marker positions (NP5)', () => {
    const s = makeScenario({ target: { kind: 'ssr-servant', currentNP: 0, targetNP: 5 } });
    const model = buildChartModel([inputFor(s)]);
    expect(model.series[0].points.length).toBeLessThanOrEqual(400);
    const xs = new Set(model.series[0].points.map((p) => p.x));
    expect(xs.has(1650)).toBe(true);
    for (const m of model.series[0].markers) expect(xs.has(m.pulls)).toBe(true);
    expect(model.xMax).toBe(1650);
  });

  it('x ticks stay sparse at any size', () => {
    for (const targetNP of [1, 5]) {
      const s = makeScenario({ target: { kind: 'ssr-servant', currentNP: 0, targetNP } });
      const model = buildChartModel([inputFor(s)]);
      expect(model.xTicks.length).toBeLessThanOrEqual(6);
      expect(model.xTicks[0]).toBe(0);
      expect(model.xTicks[model.xTicks.length - 1]).toBe(model.xMax);
    }
  });
});

describe('structural tails', () => {
  it('no finite guarantee: open endpoint and dashed asymptote, never a filled 100%', () => {
    const s = makeScenario({ guaranteeMode: 'none' });
    const model = buildChartModel([inputFor(s)]);
    expect(model.series[0].tail).toBe('asymptote');
    expect(model.series[0].certainAt).toBeNull();
    // Display domain stops shortly past the 99% point (574 pulls), not at
    // float saturation thousands of pulls later.
    expect(model.xMax).toBe(632); // ceil(1.1 * 574)
    const capY = model.series[0].points[model.series[0].points.length - 1].y;
    expect(capY).toBeGreaterThan(0.99);
    expect(capY).toBeLessThan(1);
    const last = model.series[0].points[model.series[0].points.length - 1];
    expect(last.y).toBeLessThan(1);
    expect(model.annotations.some((a) => a.includes('never reaches it'))).toBe(true);
    const svg = renderChartSvg(model);
    expect(svg).toContain('chart-asymptote-line');
    expect(svg).toContain('chart-marker-open-dot');
    expect(svg).toContain('Never quite 100%');
    // The only filled dots are the 50%/90%/You markers below the top edge;
    // the endpoint at the top is the open circle checked above.
    expect(svg.match(/chart-marker-dot"/g)).toHaveLength(3);
  });

  it('float saturation before the guarantee never plots at 100%', () => {
    const s = makeScenario({ rate: { source: 'custom', valuePerPull: 0.99 }, customGuaranteeOptIn: true });
    const model = buildChartModel([inputFor(s)]);
    expect(model.series[0].tail).toBe('certain');
    expect(model.series[0].certainAt).toBe(330);
    for (const p of model.series[0].points) {
      if (p.x < 330) expect(p.y).toBeLessThan(1);
    }
    expect(model.series[0].points[model.series[0].points.length - 1]).toEqual({ x: 330, y: 1 });
  });

  it('non-finite pulls are sanitized out of the model', () => {
    const model = buildChartModel([
      {
        label: 'x',
        cdfSeries: [0, NaN, Infinity],
        quantiles: [
          { q: 0.5, pulls: Infinity },
          { q: 0.99, pulls: NaN },
          { q: NaN, pulls: 1 },
        ],
        expectedPulls: Infinity,
        certainAt: Infinity,
        guaranteeBasis: null,
        firstCopyPityGuaranteedAt: NaN,
        additionalCopies: 1,
      },
    ]);
    expect(Number.isFinite(model.xMax)).toBe(true);
    expect(model.annotations.join(' ')).not.toContain('NaN');
    expect(model.annotations.join(' ')).not.toContain('∞');
    expect(renderChartSvg(model)).not.toContain('NaN');
  });

  it('asymptote cap never pushes the first-copy marker off-canvas', () => {
    const s = makeScenario({
      rulesetId: 'toy-once-per-lineup',
      rate: { source: 'custom', valuePerPull: 0.99 },
      guaranteeMode: 'specific',
      customGuaranteeOptIn: true,
      target: { kind: 'ssr-servant', currentNP: 0, targetNP: 2 },
    });
    const model = buildChartModel([inputFor(s, ONCE_RULESET)]);
    expect(model.series[0].tail).toBe('asymptote');
    expect(model.xMax).toBeGreaterThanOrEqual(330);
    for (const m of model.series[0].markers) expect(m.pulls).toBeLessThanOrEqual(model.xMax);
    const last = model.series[0].points[model.series[0].points.length - 1];
    expect(last.x).toBe(model.xMax);
    expect(last.y).toBeLessThan(1);
  });

  it('first copy only guaranteed (once-per-lineup, NP2): marker plus asymptote tail', () => {
    const s = makeScenario({
      rulesetId: 'toy-once-per-lineup',
      target: { kind: 'ssr-servant', currentNP: 0, targetNP: 2 },
    });
    const model = buildChartModel([inputFor(s, ONCE_RULESET)]);
    expect(model.series[0].tail).toBe('asymptote');
    const first = model.series[0].markers.find((m) => m.kind === 'guarantee')!;
    expect(first.pulls).toBe(330);
    expect(first.cdf).toBeLessThan(1);
    expect(model.annotations.some((a) => a.includes('First copy guaranteed at 330 pulls'))).toBe(true);
    const svg = renderChartSvg(model);
    expect(svg).toContain('chart-marker-open-dot'); // open end point past the first-copy marker
  });

  it('0% chance with no guarantee: flat never tail', () => {
    const s = makeScenario({
      rate: { source: 'custom', valuePerPull: 0 },
      guaranteeMode: 'none',
    });
    const model = buildChartModel([inputFor(s)]);
    expect(model.series[0].tail).toBe('never');
    expect(model.series[0].points.every((p) => p.y === 0)).toBe(true);
    expect(model.annotations).toContain('Never happens here. The chance stays at 0%.');
  });

  it('100% rate: sure-thing marker at exactly k pulls', () => {
    const s = makeScenario({
      rate: { source: 'custom', valuePerPull: 1 },
      guaranteeMode: 'none',
      target: { kind: 'ssr-servant', currentNP: 0, targetNP: 2 },
    });
    const model = buildChartModel([inputFor(s)]);
    expect(model.series[0].tail).toBe('certain');
    const g = model.series[0].markers.find((m) => m.kind === 'guarantee')!;
    expect(g.pulls).toBe(2);
    expect(g.shortLabel).toBe('Sure thing');
    expect(model.annotations.some((a) => a.includes('every pull works'))).toBe(true);
  });

  it('already owned (k=0): no markers, already-have annotation', () => {
    const s = makeScenario({ target: { kind: 'ssr-servant', currentNP: 1, targetNP: 1 } });
    const model = buildChartModel([inputFor(s)]);
    expect(model.series[0].markers).toEqual([]);
    expect(model.annotations).toEqual(['You already have these copies.']);
  });
});

describe('hostile labels', () => {
  it('escapes text-node and attribute contexts separately', () => {
    expect(escapeXmlText('a & <b> "q"')).toBe('a &amp; &lt;b&gt; "q"');
    expect(escapeXmlAttr('a & <b> "q"')).toBe('a &amp; &lt;b&gt; &quot;q&quot;');
    expect(escapeXmlAttr("it's")).toBe('it&apos;s');
    expect(escapeXmlText('a\u0001b')).toBe('ab'); // invalid XML controls stripped
    expect(escapeXmlAttr('a\nb')).toBe('a&#10;b');
  });

  it('a script-breakout label cannot escape into the SVG', () => {
    const hostile = '"><script>alert(1)</script>';
    const s = makeScenario({ label: hostile, rate: { source: 'preset:solo-ssr', valuePerPull: 0.5 } });
    const model = buildChartModel([inputFor(s, TOY_RULESET)]);
    const svg = renderChartSvg(model);
    expect(svg).not.toContain('<script>');
    expect(svg).not.toContain('"><script>');
    expect(svg).toContain('&quot;&gt;&lt;script&gt;');
  });

  it('multi-series shape: two series share one axis and prefixed annotations', () => {
    const a = inputFor(makeScenario({ label: 'Plan A' }));
    const b = inputFor(makeScenario({ label: 'Plan B', target: { kind: 'ssr-servant', currentNP: 0, targetNP: 5 } }));
    const model = buildChartModel([a, b]);
    expect(model.series).toHaveLength(2);
    expect(model.xMax).toBe(1650);
    expect(model.annotations.some((x) => x.startsWith('Plan B: '))).toBe(true);
    const svg = renderChartSvg(model);
    expect(svg).toContain('data-series-index="1"');
    expect(svg).toContain('chart-line-alt');
  });

  it('series line classes cycle instead of running out', () => {
    const inputs = ['A', 'B', 'C', 'D'].map((label) => inputFor(makeScenario({ label })));
    const svg = renderChartSvg(buildChartModel(inputs));
    expect(svg).toContain('chart-line-alt1');
    expect(svg).toContain('chart-line-alt2');
    expect(svg).not.toContain('chart-line-alt3');
    expect(svg).not.toContain('chart-line-alt4');
  });
});
