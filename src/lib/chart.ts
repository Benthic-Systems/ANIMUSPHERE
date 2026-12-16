// Pure CDF chart builder (plan §6/§7). Builds a model from evaluate() output
// and renders SVG markup with context-correct escaping: scenario labels are
// hostile input, so text nodes escape &, <, > and attribute values also
// escape quotes. Numbers are clamped finite before formatting; the builder
// never receives raw form strings. Multi-series from the start (Phase 3
// comparison will pass two series); Phase 2 renders one.

import { formatPercent, QUANTILE_LABELS } from './copy';

export interface ChartQuantile {
  q: number;
  pulls: number | null;
}

export interface ChartSeriesInput {
  label?: string;
  cdfSeries: readonly number[];
  quantiles: readonly ChartQuantile[];
  expectedPulls: number | null;
  certainAt: number | null;
  guaranteeBasis: 'pity' | 'rate-one' | null;
  firstCopyPityGuaranteedAt: number | null;
  additionalCopies: number;
  /** Counted pulls the person already has (the "you are here" point); null hides it. */
  youPulls?: number | null;
}

export type ChartTail = 'certain' | 'asymptote' | 'never';

export interface ChartPoint {
  x: number;
  y: number;
}

export interface ChartMarker {
  kind: 'quantile' | 'you' | 'guarantee' | 'asymptote';
  q?: number;
  pulls: number;
  cdf: number;
  shortLabel: string;
}

export interface ChartSeriesModel {
  label: string;
  points: ChartPoint[];
  markers: ChartMarker[];
  certainAt: number | null;
  tail: ChartTail;
  xMax: number;
}

export interface ChartModel {
  series: ChartSeriesModel[];
  xMax: number;
  xTicks: number[];
  yTicks: { y: number; label: string }[];
  annotations: string[];
  ariaLabel: string;
}

/** Plot ceiling when there is no finite guarantee (plan §4 tail rules). */
export const PLOT_MAX_CDF = 1 - 2 ** -53;

const MAX_POINTS = 400;

const fmt = (n: number): string => (Number.isFinite(n) ? Math.round(n).toLocaleString('en-US') : '0');
const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
const finitePulls = (v: number | null | undefined): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.round(v)) : null;

/** Builder contract (plan §7): only finite, clamped numbers reach output. */
function sanitizeInput(input: ChartSeriesInput): ChartSeriesInput {
  return {
    ...input,
    label:
      typeof input.label === 'string'
        ? input.label.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, '')
        : '',
    additionalCopies: finitePulls(input.additionalCopies) ?? 0,
    quantiles: input.quantiles.map((t) => ({
      q: typeof t.q === 'number' && Number.isFinite(t.q) ? t.q : NaN,
      pulls: finitePulls(t.pulls),
    })),
    expectedPulls: finitePulls(input.expectedPulls),
    certainAt: finitePulls(input.certainAt),
    firstCopyPityGuaranteedAt: finitePulls(input.firstCopyPityGuaranteedAt),
  };
}
const quantileLabel = (q: number): string =>
  Number.isFinite(q) ? (QUANTILE_LABELS[q] ?? `${Math.round(q * 100)}%`) : '?%';

export function escapeXmlText(v: string): string {
  // Strip C0/C1 controls other than tab/newline/return (invalid in XML), then
  // escape the markup characters for a text node.
  return v
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function escapeXmlAttr(v: string): string {
  return escapeXmlText(v)
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/\n/g, '&#10;')
    .replace(/\r/g, '&#13;')
    .replace(/\t/g, '&#9;');
}

function niceTicks(xMax: number): number[] {
  if (!(xMax > 0)) return [0];
  const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000, 20000];
  const step = steps.find((s) => Math.ceil(xMax / s) <= 5) ?? Math.ceil(xMax / 5);
  const ticks: number[] = [];
  for (let x = 0; x < xMax; x += step) ticks.push(x);
  if (ticks[ticks.length - 1] !== xMax) {
    // Avoid a crowded final interval: fold a too-close tick into xMax.
    if (ticks.length > 1 && xMax - ticks[ticks.length - 1] < step / 3) ticks.pop();
    ticks.push(xMax);
  }
  return ticks;
}

function buildSeries(input: ChartSeriesInput): ChartSeriesModel {
  const label = input.label ?? '';
  const k = input.additionalCopies;
  const series = input.cdfSeries.length > 0 ? input.cdfSeries : [0];
  const certainAt = input.certainAt;
  const allZero = series.every((v) => clamp01(v) === 0);

  let tail: ChartTail;
  if (k === 0 || certainAt !== null) tail = 'certain';
  else if (allZero) tail = 'never';
  else tail = 'asymptote';

  const clampY = (v: number, x: number): number => {
    const y = clamp01(v);
    // Snap to 1 only at/after the structural guarantee (plan §4): before it
    // the float CDF may already read 1.0, so cap at the plot ceiling instead.
    if (tail === 'certain' && certainAt !== null && x >= certainAt) return 1;
    return Math.min(y, PLOT_MAX_CDF);
  };
  const cdfAtPulls = (pulls: number): number =>
    clampY(series[Math.min(Math.max(0, pulls), series.length - 1)] ?? 0, pulls);

  const markers: ChartMarker[] = [];
  if (k > 0) {
    for (const q of [0.5, 0.9] as const) {
      const item = input.quantiles.find((t) => t.q === q);
      if (item && item.pulls !== null) {
        markers.push({ kind: 'quantile', q, pulls: item.pulls, cdf: cdfAtPulls(item.pulls), shortLabel: `${Math.round(q * 100)}%` });
      }
    }
    // The person's own point ("You: 110 pulls, 59%") ties the curve to their
    // wallet; the Average stays table-only so in-chart labels stop piling up.
    // The label always states the true count; the dot position is clamped to
    // the display domain below, since a wallet can exceed the guarantee.
    const youRaw = input.youPulls ?? null;
    const youPulls =
      typeof youRaw === 'number' && Number.isFinite(youRaw) && youRaw >= 0 ? Math.round(youRaw) : null;
    if (youPulls !== null) {
      const youCdf = cdfAtPulls(youPulls);
      markers.push({
        kind: 'you',
        pulls: youPulls,
        cdf: youCdf,
        shortLabel: `You: ${fmt(youPulls)} pulls, ${formatPercent(youCdf, certainAt, youPulls)}`,
      });
    }
    if (certainAt !== null) {
      markers.push({
        kind: 'guarantee',
        pulls: certainAt,
        cdf: 1,
        shortLabel: input.guaranteeBasis === 'rate-one' ? 'Sure thing' : 'Guaranteed copy',
      });
    } else if (input.firstCopyPityGuaranteedAt !== null) {
      markers.push({
        kind: 'guarantee',
        pulls: input.firstCopyPityGuaranteedAt,
        cdf: cdfAtPulls(input.firstCopyPityGuaranteedAt),
        shortLabel: 'First copy guaranteed',
      });
    }
  }

  // Display domain. A certain tail runs to its guarantee point. An asymptote
  // tail stops shortly past the 99% point (the engine series otherwise runs
  // to float saturation, thousands of pulls past every marker); the open
  // endpoint plus annotations state that the chance keeps rising from there.
  const seriesEnd = series.length - 1;
  // The You marker never stretches the domain (a huge typed pull count must
  // not compress the curve); its dot clamps to the domain edge instead.
  const domainMarkers = markers.filter((m) => m.kind !== 'you');
  let xMax: number;
  if (tail === 'asymptote') {
    const q99 = input.quantiles.find((t) => t.q === 0.99)?.pulls ?? null;
    const anchor = Math.max(q99 ?? 0, ...domainMarkers.map((m) => m.pulls), 0);
    const capped = anchor > 0 ? Math.min(seriesEnd, Math.max(anchor, Math.ceil(anchor * 1.1))) : seriesEnd;
    // Never let the cap push an included marker off-canvas (for example a
    // first-copy guarantee past a float-saturated series end).
    xMax = Math.max(capped, ...domainMarkers.map((m) => m.pulls), 0);
    if (k > 0) {
      markers.push({ kind: 'asymptote', pulls: xMax, cdf: cdfAtPulls(xMax), shortLabel: 'Never quite 100%' });
    }
  } else if (tail === 'never') {
    xMax = Math.max(seriesEnd, ...domainMarkers.map((m) => m.pulls), 10);
  } else {
    xMax = Math.max(seriesEnd, certainAt ?? 0, ...domainMarkers.map((m) => m.pulls), 0);
  }
  for (const m of markers) {
    if (m.kind === 'you' && m.pulls > xMax) m.pulls = xMax;
  }

  // Downsample for rendering while always keeping marker positions (and the
  // pull just before each), the cliff entry, and the exact endpoint, so
  // chart markers agree with the table to the pull within the point budget.
  const limit = Math.min(seriesEnd, xMax);
  const mandatory = new Set<number>();
  const keepIdx = (x: number) => {
    if (x >= 0 && x <= limit) mandatory.add(x);
  };
  keepIdx(0);
  keepIdx(limit);
  for (const m of markers) {
    keepIdx(m.pulls);
    keepIdx(m.pulls - 1);
  }
  if (certainAt !== null) {
    keepIdx(certainAt);
    keepIdx(certainAt - 1);
  }
  const keep = new Set<number>(mandatory);
  if (limit + 1 <= MAX_POINTS) {
    for (let i = 0; i <= limit; i++) keep.add(i);
  } else {
    const budget = Math.max(1, MAX_POINTS - mandatory.size - (tail === 'never' && xMax > limit ? 1 : 0));
    const stride = Math.ceil((limit + 1) / budget);
    for (let i = 0; i <= limit; i += stride) keep.add(i);
  }

  const points: ChartPoint[] = [...keep]
    .sort((a, b) => a - b)
    .map((x) => ({ x, y: clampY(series[x] ?? 0, x) }));
  if (tail === 'never' && (points.length === 0 || points[points.length - 1].x !== xMax)) {
    points.push({ x: xMax, y: 0 });
  }
  // Domain extended past the series end only to keep a marker on-canvas:
  // beyond float saturation the true CDF is indistinguishable from the
  // plot ceiling, so extend flat at the clamp (still never a filled 100%).
  if (tail === 'asymptote' && xMax > limit && (points.length === 0 || points[points.length - 1].x !== xMax)) {
    points.push({ x: xMax, y: PLOT_MAX_CDF });
  }

  return { label, points, markers, certainAt, tail, xMax };
}

export function buildChartModel(
  inputs: readonly ChartSeriesInput[],
  opts?: { labelSeries?: boolean },
): ChartModel {
  const clean = inputs.map(sanitizeInput);
  const series = clean.map(buildSeries);
  // Compare mode always labels its series, even when only one plan has a
  // curve to draw (the other already owns its copies): a lone line must
  // never sit there anonymous.
  const labelSeries = opts?.labelSeries === true || clean.length > 1;
  if (labelSeries) {
    series.forEach((s, i) => {
      const rawLabel = clean[i].label ?? '';
      const prefix = rawLabel ? `${rawLabel}: ` : '';
      s.markers = s.markers.map((m) => ({ ...m, shortLabel: `${prefix}${m.shortLabel}` }));
    });
  }
  const xMax = series.reduce((acc, s) => Math.max(acc, s.xMax), 0);
  const yTicks = [
    { y: 0, label: '0%' },
    { y: 0.5, label: '50%' },
    { y: 0.9, label: '90%' },
    { y: 1, label: '100%' },
  ];

  const annotations: string[] = [];
  clean.forEach((input, i) => {
    const prefix = labelSeries && input.label ? `${input.label}: ` : '';
    const model = series[i];
    if (input.additionalCopies === 0) {
      annotations.push(`${prefix}You already have these copies.`);
      return;
    }
    for (const item of input.quantiles) {
      if (item.pulls !== null) annotations.push(`${prefix}${quantileLabel(item.q)}: ${fmt(item.pulls)} pulls`);
    }
    const youRaw = input.youPulls ?? null;
    if (typeof youRaw === 'number' && Number.isFinite(youRaw) && youRaw >= 0) {
      const yp = Math.round(youRaw);
      const cdf = clamp01(input.cdfSeries[Math.min(yp, Math.max(0, input.cdfSeries.length - 1))] ?? 0);
      annotations.push(`${prefix}You: ${fmt(yp)} pulls, ${formatPercent(cdf, input.certainAt, yp)}.`);
    }
    if (input.expectedPulls !== null) {
      annotations.push(`${prefix}Average over many games: ${fmt(input.expectedPulls)} pulls (not a typical banner).`);
    }
    if (input.certainAt !== null && input.guaranteeBasis === 'rate-one') {
      annotations.push(`${prefix}Sure thing: every pull works. Chance hits 100% at ${fmt(input.certainAt)} pulls.`);
    } else if (input.certainAt !== null) {
      annotations.push(`${prefix}Guaranteed copy: by ${fmt(input.certainAt)} pulls. Chance hits 100% here.`);
    } else if (input.firstCopyPityGuaranteedAt !== null) {
      annotations.push(
        `${prefix}First copy guaranteed at ${fmt(input.firstCopyPityGuaranteedAt)} pulls. Later copies never quite reach 100%.`,
      );
    } else if (model.tail === 'never') {
      annotations.push(`${prefix}Never happens here. The chance stays at 0%.`);
    } else if (model.tail === 'asymptote') {
      annotations.push(`${prefix}No end guarantee. The chance gets close to 100% but never reaches it.`);
    }
  });

  const tailNote =
    series.length === 1 && series[0].tail === 'asymptote'
      ? ' Gets close to 100% but never reaches it.'
      : series.length === 1 && series[0].tail === 'never'
        ? ' Stays at 0%.'
        : '';
  const ariaLabel =
    series.length === 1
      ? `Line chart: chance of getting the copies you need, as pulls grow.${tailNote}`
      : `Line chart comparing ${series.length} plans: chance against pulls.`;

  return { series, xMax, xTicks: niceTicks(xMax), yTicks, annotations, ariaLabel };
}

const W = 640;
const H = 360;
// Left margin must fit the widest axis label ("100%"), end-anchored 10 units
// inside the axis. Measured in-browser at the phone-boosted 38px size the
// label is ~70 units wide, leaving comfortable clearance at LEFT=104.
const LEFT = 104;
const RIGHT = 20;
const TOP = 24;
const BOTTOM = 46;
const PLOT_W = W - LEFT - RIGHT;
const PLOT_H = H - TOP - BOTTOM;

export function renderChartSvg(model: ChartModel): string {
  const xMax = model.xMax > 0 ? model.xMax : 1;
  const sx = (x: number): number => LEFT + ((Number.isFinite(x) ? x : 0) / xMax) * PLOT_W;
  const sy = (y: number): number => TOP + PLOT_H - clamp01(y) * PLOT_H;
  const c = (n: number): string => (Number.isFinite(n) ? n : 0).toFixed(1);
  const anyAsymptote = model.series.some((s) => s.tail === 'asymptote');

  const parts: string[] = [
    `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">`,
  ];

  for (const t of model.yTicks) {
    const y = sy(t.y);
    const cls = t.y === 1 && anyAsymptote ? 'chart-asymptote-line' : 'chart-grid';
    parts.push(
      `<line class="${cls}" x1="${c(LEFT)}" x2="${c(W - RIGHT)}" y1="${c(y)}" y2="${c(y)}"/>`,
      `<text class="chart-axis-label" x="${c(LEFT - 10)}" y="${c(y + 8)}" text-anchor="end">${escapeXmlText(t.label)}</text>`,
    );
  }

  for (const tick of model.xTicks) {
    const x = sx(tick);
    const anchor = tick === model.xTicks[0] ? 'start' : tick === model.xTicks[model.xTicks.length - 1] ? 'end' : 'middle';
    const tx = tick === model.xTicks[0] ? LEFT : tick === model.xTicks[model.xTicks.length - 1] ? W - RIGHT : x;
    parts.push(
      `<line class="chart-grid" x1="${c(x)}" x2="${c(x)}" y1="${c(TOP + PLOT_H)}" y2="${c(TOP + PLOT_H + 6)}"/>`,
      `<text class="chart-axis-label" x="${c(tx)}" y="${c(H - 14)}" text-anchor="${anchor}">${escapeXmlText(fmt(tick))}</text>`,
    );
  }

  // Label de-collision is shared across series: in compare mode identical
  // plans place markers at identical spots, and later series must stack
  // their labels instead of overprinting the earlier ones.
  const placed: { x: number; y: number }[] = [];
  model.series.forEach((s, i) => {
    const d = s.points.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${c(sx(p.x))},${c(sy(p.y))}`).join(' ');
    parts.push(
      `<g class="chart-series" data-series-index="${i}" data-label="${escapeXmlAttr(s.label)}">`,
      `<title>${escapeXmlText(s.label)}: chance as pulls grow</title>`,
      `<path class="chart-line${i > 0 ? ` chart-line-alt${((i - 1) % 2) + 1}` : ''}" d="${d}"/>`,
    );
    for (const m of s.markers) {
      const cx = sx(m.pulls);
      const cy = sy(m.cdf);
      const open = m.kind === 'asymptote';
      parts.push(
        `<circle class="${open ? 'chart-marker-open-dot' : 'chart-marker-dot'}" cx="${c(cx)}" cy="${c(cy)}" r="7"/>`,
      );
      // Label-aware anchoring: estimate the rendered width (conservative for
      // the phone-boosted 38px bold labels) so long labels such as
      // "Plan B: You: 1,100 pulls, 59%" never spill past the plot edge.
      const estW = m.shortLabel.length * 17;
      const anchor = cx + estW / 2 > W - RIGHT - 6 ? 'end' : cx - estW / 2 < LEFT + 6 ? 'start' : 'middle';
      const tx = anchor === 'end' ? cx - 12 : anchor === 'start' ? cx + 12 : cx;
      let ty = cy < TOP + 34 ? cy + 30 : cy - 14;
      // Stack labels that land on the same spot (coincident markers) apart.
      let guard = 0;
      while (placed.some((p) => Math.abs(p.x - tx) < 130 && Math.abs(p.y - ty) < 34) && guard++ < 8) ty += 34;
      placed.push({ x: tx, y: ty });
      parts.push(
        `<text class="chart-marker-label" x="${c(tx)}" y="${c(ty)}" text-anchor="${anchor}">${escapeXmlText(m.shortLabel)}</text>`,
      );
    }
    // Open endpoint for an asymptote tail with no asymptote marker (for
    // example a first-copy-only guarantee): never a filled dot at 100%.
    if (s.tail === 'asymptote' && !s.markers.some((m) => m.kind === 'asymptote') && s.points.length > 0) {
      const last = s.points[s.points.length - 1];
      parts.push(`<circle class="chart-marker-open-dot" cx="${c(sx(last.x))}" cy="${c(sy(last.y))}" r="7"/>`);
    }
    parts.push('</g>');
  });

  parts.push('</svg>');
  return parts.join('');
}
