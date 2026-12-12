import { describe, expect, it } from 'vitest';
import { slopeAt, type GreenMap } from './greens';
import {
  CONTOUR_M,
  SLOPE_BANDS,
  YD,
  bandOf,
  buildField,
  contours,
  edgeDistance,
  frontOf,
  offGreen,
  rampAt,
  relief,
  rgbOf,
  smoothGrid,
  spanAt,
  surfaceAt,
  yardMarks,
} from './greenBook';

/** A 30 m square green on a grid whose height (metres) is whatever `z` says, u across, v away from you. */
function green(z: (u: number, v: number) => number): GreenMap {
  const cols = 41;
  const rows = 41;
  const u0 = -20;
  const v0 = -20;
  const cm: number[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cm.push(Math.round(z(u0 + c, v0 + r) * 100 + 1000));
  return {
    par: 4,
    // Closed the way OpenStreetMap rings come: the first point again at the end.
    outline: [
      [-15, -15],
      [15, -15],
      [15, 15],
      [-15, 15],
      [-15, -15],
    ],
    grid: { u0, v0, step: 1, cols, rows, cm },
  };
}

const plane = (a: number, b: number) => green((u, v) => a * u + b * v);

describe('surfaceAt', () => {
  it('reads a plane as its own slope everywhere, on and between grid points', () => {
    const g = plane(-0.03, 0.02);
    for (const [u, v] of [
      [0, 0],
      [3.4, -7.25],
      [-11.9, 12.6],
    ]) {
      const s = surfaceAt(g.grid, u, v);
      expect(s.gu).toBeCloseTo(-0.03, 4);
      expect(s.gv).toBeCloseTo(0.02, 4);
      expect(s.h).toBeCloseTo(10 - 0.03 * u + 0.02 * v, 3);
    }
  });

  it('agrees with slopeAt on a grid point of a rolling green', () => {
    const g = green((u, v) => 0.3 * Math.sin(u / 4) + 0.2 * Math.cos(v / 5));
    const s = surfaceAt(g.grid, 3, -6);
    const [gu, gv] = slopeAt(g, 3, -6);
    expect(s.gu).toBeCloseTo(gu, 6);
    expect(s.gv).toBeCloseTo(gv, 6);
  });
});

describe('smoothGrid', () => {
  it('leaves a tilted green tilted the same', () => {
    const g = plane(0.02, -0.04);
    const s = surfaceAt(smoothGrid(g.grid), 2.5, 1.5);
    expect(s.gu).toBeCloseTo(0.02, 4);
    expect(s.gv).toBeCloseTo(-0.04, 4);
  });

  it('takes most of a one-point spike out', () => {
    const g = green((u, v) => (u === 0 && v === 0 ? 0.05 : 0));
    const raw = Math.hypot(...slopeAt(g, 1, 0));
    const s = surfaceAt(smoothGrid(g.grid), 1, 0);
    expect(Math.hypot(s.gu, s.gv)).toBeLessThan(raw / 3);
  });
});

describe('contours', () => {
  it('draws level lines across a green that only falls toward the front, 3 inches apart', () => {
    const g = plane(0, 0.03);
    const lines = contours(buildField(g));
    const levels = new Set<string>();
    for (let i = 0; i < lines.length; i += 4) {
      // Each piece runs across: both ends the same distance from the front.
      expect(lines[i + 1]).toBeCloseTo(lines[i + 3], 2);
      levels.add(lines[i + 1].toFixed(2));
    }
    const depths = [...levels].map(Number).sort((a, b) => a - b);
    expect(depths.length).toBeGreaterThan(10);
    // 3 inches of height on a 3% slope is 2.54 m of ground.
    expect(depths[5] - depths[4]).toBeCloseTo(CONTOUR_M / 0.03, 1);
  });

  it('draws nothing on a dead flat green', () => {
    expect(contours(buildField(plane(0, 0))).length).toBe(0);
  });
});

describe('the front and the yards from it', () => {
  const { outline } = plane(0, 0);

  it('puts the front where the middle line meets the near edge', () => {
    expect(frontOf(outline)).toEqual([0, -15]);
  });

  it('marks every five yards back with the edge on each side', () => {
    const marks = yardMarks(outline);
    // 30 m is 32.8 yards deep: marks at 5 to 30.
    expect(marks.map((m) => m.yards)).toEqual([5, 10, 15, 20, 25, 30]);
    expect(marks[1].v).toBeCloseTo(-15 + 10 * YD, 6);
    expect(marks[1].left).toBeCloseTo(-15, 6);
    expect(marks[1].right).toBeCloseTo(15, 6);
  });

  it('has no edges past the back of the green', () => {
    expect(spanAt(outline, 15.5)).toBeNull();
    expect(spanAt(outline, 0)).toEqual([-15, 15]);
  });

  it('measures to the nearest edge and knows which way is off the green', () => {
    expect(edgeDistance(outline, 0, -18)).toBeCloseTo(3, 6);
    expect(edgeDistance(outline, 14, 0)).toBeCloseTo(1, 6);
    const front = offGreen(outline, 0, -15);
    expect(front[0]).toBeCloseTo(0, 9);
    expect(front[1]).toBeCloseTo(-1, 9);
    const right = offGreen(outline, 15, 2);
    expect(right[0]).toBeCloseTo(1, 9);
    expect(right[1]).toBeCloseTo(0, 9);
  });
});

describe('relief', () => {
  it('is the fall from the back edge to the front edge on a plane', () => {
    const g = plane(0, 0.02);
    const { low, high } = relief(buildField(g), g.outline);
    expect(high - low).toBeCloseTo(0.02 * 30, 1);
  });
});

describe('colours', () => {
  it('bands slope by the percent, flattest first', () => {
    expect(bandOf(0.4).label).toBe('0–1');
    expect(bandOf(3).label).toBe('3–4');
    expect(bandOf(12).label).toBe('8+');
    expect(SLOPE_BANDS).toHaveLength(9);
  });

  it('runs the height ramp from its low colour to its high colour', () => {
    expect(rampAt(-1)).toEqual(rgbOf('#6c63c9'));
    expect(rampAt(2)).toEqual(rgbOf('#2f9340'));
  });
});
