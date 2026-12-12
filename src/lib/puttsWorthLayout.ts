export interface WorthPointInput {
  key: 'stroke' | 'tour' | 'took';
  v: number;
  label: string;
}

export interface LaidWorthPoint extends WorthPointInput {
  /** Dot position on [0, 100], nudged slightly only when dots nearly stack so every dot stays visible. */
  dotPct: number;
  /** Label center on [4, 96], guaranteed at least minLabelGap apart from neighbors. */
  labelPct: number;
  /** True when the label shifted far enough from its dot to draw a leader tick. */
  shifted: boolean;
}

function relax1D(positions: number[], minGap: number, minBound: number, maxBound: number): number[] {
  const xs = [...positions];
  if (xs.length <= 1) {
    if (xs.length === 1) xs[0] = Math.min(maxBound, Math.max(minBound, xs[0]));
    return xs;
  }
  const effectiveGap = Math.min(minGap, (maxBound - minBound) / (xs.length - 1));
  for (let pass = 0; pass < 16; pass++) {
    for (let i = 0; i < xs.length - 1; i++) {
      const gap = xs[i + 1] - xs[i];
      if (gap < effectiveGap) {
        const push = (effectiveGap - gap) / 2;
        xs[i] -= push;
        xs[i + 1] += push;
      }
    }
    if (xs[0] < minBound) xs[0] = minBound;
    for (let i = 1; i < xs.length; i++) {
      if (xs[i] < xs[i - 1] + effectiveGap) xs[i] = xs[i - 1] + effectiveGap;
    }
    const last = xs.length - 1;
    if (xs[last] > maxBound) xs[last] = maxBound;
    for (let i = last - 1; i >= 0; i--) {
      if (xs[i] > xs[i + 1] - effectiveGap) xs[i] = xs[i + 1] - effectiveGap;
    }
  }
  return xs;
}

/**
 * Keeps every dot on the "What your putts were worth" line visible and spreads top labels apart
 * so close numbers (like 13.7 and 13.9 inside a 12..16 tour band) never collide.
 */
export function layoutPuttsWorthPoints(
  points: WorthPointInput[],
  lo: number,
  hi: number,
  minLabelGap = 19,
  minDotGap = 4.4,
): LaidWorthPoint[] {
  const span = Math.max(0.001, hi - lo);
  const at = (v: number) => ((v - lo) / span) * 100;
  const sorted = points
    .map((p, idx) => ({ ...p, idx, rawPct: at(p.v) }))
    .sort((a, b) => a.rawPct - b.rawPct || a.idx - b.idx);

  const dots = relax1D(
    sorted.map((p) => p.rawPct),
    minDotGap,
    2,
    98,
  );
  const labels = relax1D(dots, minLabelGap, 5, 95);

  return sorted.map((p, i) => ({
    key: p.key,
    v: p.v,
    label: p.label,
    dotPct: dots[i],
    labelPct: labels[i],
    shifted: Math.abs(labels[i] - dots[i]) > 1.6,
  }));
}

/** Prevents low/high tour range bounds below the axis from overlapping on short rounds. */
export function layoutRangeBounds(lowPct: number, highPct: number, minGap = 10): [number, number] {
  const [a, b] = relax1D([lowPct, highPct], minGap, 2, 98);
  return [a, b];
}
