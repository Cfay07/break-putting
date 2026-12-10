import { describe, expect, it } from 'vitest';
import { dirsFromPin, greenKey, greenShape, greenTilt, readLine, type GreenMap } from './greens';
import { howMuch } from '../components/GreenSheet';

/** A square green on a plane: z (metres) = a * u + b * v, u across, v away from you. */
function plane(a: number, b: number): GreenMap {
  const step = 1;
  const cols = 41;
  const rows = 41;
  const u0 = -20;
  const v0 = -20;
  const cm: number[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cm.push(Math.round((a * (u0 + c) + b * (v0 + r)) * 100 + 1000));
  return {
    par: 4,
    outline: [
      [-15, -15],
      [15, -15],
      [15, 15],
      [-15, 15],
    ],
    grid: { u0, v0, step, cols, rows, cm },
  };
}

describe('readLine', () => {
  it('reads a straight uphill putt toward the back', () => {
    const r = readLine(plane(0, 0.02), [0, 6], [0, -6]);
    expect(r.feet).toBeCloseTo(12 / 0.3048, 1);
    expect(r.risePct).toBeCloseTo(2, 1);
    expect(Math.abs(r.sidePct)).toBeLessThan(0.1);
  });

  it('calls a green falling to the right a left-to-right putt', () => {
    // Lower as u grows: the ground falls to your right looking from ball to hole.
    const r = readLine(plane(-0.03, 0), [0, 6], [0, -6]);
    expect(r.sidePct).toBeCloseTo(3, 1);
    expect(dirsFromPin({ flag: [0, 6], ball: [0, -6], rise: r.risePct, side: r.sidePct })).toEqual(['L→R']);
  });

  it('flips the break for the same slope when you putt the other way', () => {
    const r = readLine(plane(-0.03, 0), [0, -6], [0, 6]);
    expect(r.sidePct).toBeCloseTo(-3, 1);
  });
});

describe('dirsFromPin', () => {
  it('reads straight under half a percent and leaves small climbs off', () => {
    expect(dirsFromPin({ flag: [0, 0], ball: [0, 0], rise: 0.5, side: 0.2 })).toEqual(['straight']);
    expect(dirsFromPin({ flag: [0, 0], ball: [0, 0], rise: -2, side: -1.2 })).toEqual(['R→L', 'downhill']);
  });
});

describe('greenTilt', () => {
  it('words a back-to-front green and its percent', () => {
    const t = greenTilt(plane(0, 0.025));
    expect(t.words).toBe('back to front');
    expect(t.pct).toBeCloseTo(2.5, 1);
  });
});

describe('greenKey', () => {
  it('uses the nines at Ives Grove and wraps a nine-hole course played twice', () => {
    const ives = { courseId: 'builtin-ives-grove', course: 'Ives Grove Golf Links', tee: 'Red/White · Blue' };
    expect(greenKey(ives, 3)).toBe('Red 3');
    expect(greenKey(ives, 12)).toBe('White 3');
    expect(greenKey({ courseId: 'builtin-vernon-hills', course: 'Vernon Hills Muni' }, 13)).toBe('4');
    expect(greenKey({ courseId: 'x', course: 'Somewhere Else' }, 1)).toBeNull();
  });
});

describe('howMuch', () => {
  it('says inches under a foot and feet to the half after', () => {
    expect(howMuch(1)).toBe('1 inch');
    expect(howMuch(-7)).toBe('7 inches');
    expect(howMuch(12)).toBe('1 foot');
    expect(howMuch(19)).toBe('1½ feet');
    expect(howMuch(31)).toBe('2½ feet');
  });
});

describe('greenShape', () => {
  it('separates a green that leans from one that only rolls', () => {
    const leaning = greenShape(plane(0, 0.025));
    expect(leaning.lean).toBeCloseTo(2.5, 1);
    expect(leaning.typical).toBeCloseTo(2.5, 1);
    expect(leaning.humps).toBeLessThan(1);
  });
});
