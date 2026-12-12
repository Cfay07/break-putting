import { describe, expect, it } from 'vitest';
import { layoutPuttsWorthPoints, layoutRangeBounds } from './puttsWorthLayout';

describe('layoutPuttsWorthPoints', () => {
  it('separates close stroke and tour values (13.7 and 13.9 inside 12..16) with zero overlap', () => {
    const pts = layoutPuttsWorthPoints(
      [
        { key: 'stroke', v: 13.7, label: 'What your strokes were worth' },
        { key: 'tour', v: 13.9, label: 'What tour takes from your putts' },
        { key: 'took', v: 15, label: 'What you took' },
      ],
      11.4,
      16.6,
    );
    expect(pts).toHaveLength(3);
    expect(pts[1].labelPct - pts[0].labelPct).toBeGreaterThanOrEqual(18.9);
    expect(pts[2].labelPct - pts[1].labelPct).toBeGreaterThanOrEqual(18.9);
    expect(pts[0].shifted).toBe(true);
    expect(pts[1].shifted).toBe(true);
  });

  it('keeps all three dots and labels separated even on an exact 3-way tie', () => {
    const pts = layoutPuttsWorthPoints(
      [
        { key: 'stroke', v: 32, label: 'Stroke' },
        { key: 'tour', v: 32, label: 'Tour' },
        { key: 'took', v: 32, label: 'Took' },
      ],
      29,
      35,
    );
    expect(pts[1].dotPct - pts[0].dotPct).toBeGreaterThanOrEqual(4.3);
    expect(pts[2].dotPct - pts[1].dotPct).toBeGreaterThanOrEqual(4.3);
    expect(pts[1].labelPct - pts[0].labelPct).toBeGreaterThanOrEqual(18.9);
    expect(pts[2].labelPct - pts[1].labelPct).toBeGreaterThanOrEqual(18.9);
    for (const p of pts) {
      expect(p.labelPct).toBeGreaterThanOrEqual(5);
      expect(p.labelPct).toBeLessThanOrEqual(95);
    }
  });

  it('leaves well-separated labels unshifted', () => {
    const pts = layoutPuttsWorthPoints(
      [
        { key: 'tour', v: 14, label: 'Tour' },
        { key: 'took', v: 18, label: 'Took' },
      ],
      13.4,
      18.6,
    );
    expect(pts[0].shifted).toBe(false);
    expect(pts[1].shifted).toBe(false);
  });

  it('keeps close range bounds separated', () => {
    const [a, b] = layoutRangeBounds(49, 51, 10);
    expect(b - a).toBeGreaterThanOrEqual(9.9);
  });
});
