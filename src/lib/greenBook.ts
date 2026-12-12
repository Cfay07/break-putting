import { inside, type GreenGrid, type GreenMap } from './greens';

/**
 * What the green pages are drawn from, laid out like a printed green book: slope in colour bands
 * with arrows running downhill, height from low to high, and slope numbers on a grid. Everything
 * here is geometry; the canvas work is in components/greenPaint.ts.
 */

export const YD = 0.9144;
/** Height between two contour lines: 3 inches. */
export const CONTOUR_M = 0.0762;

export type GreenView = 'slope' | 'height' | 'numbers';

export interface SlopeBand {
  /** Upper edge of the band in percent. */
  to: number;
  color: string;
  label: string;
}

/**
 * One colour per percent of slope, blue where it is flattest. The printed books jump from red to
 * orange to pink and back to red; this ramp walks one way round the colour wheel and only ever
 * gets hotter, so a colour reads the same on every green.
 */
export const SLOPE_BANDS: SlopeBand[] = [
  { to: 1, color: '#2c6ed0', label: '0–1' },
  { to: 2, color: '#1ea3b4', label: '1–2' },
  { to: 3, color: '#4fae57', label: '2–3' },
  { to: 4, color: '#27843f', label: '3–4' },
  { to: 5, color: '#ea8427', label: '4–5' },
  { to: 6, color: '#e2542d', label: '5–6' },
  { to: 7, color: '#cf2a3d', label: '6–7' },
  { to: 8, color: '#bf2a87', label: '7–8' },
  { to: Infinity, color: '#86309b', label: '8+' },
];

/** Low to high, the way the books print it: violet at the bottom of the green, green at the top. */
export const HEIGHT_RAMP: [number, string][] = [
  [0, '#6c63c9'],
  [0.22, '#4a84d4'],
  [0.48, '#2fa5a2'],
  [0.74, '#4cb45a'],
  [1, '#2f9340'],
];

export type Rgb = [number, number, number];

export const rgbOf = (hex: string): Rgb => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

export function bandOf(pct: number): SlopeBand {
  return SLOPE_BANDS.find((b) => pct < b.to) ?? SLOPE_BANDS[SLOPE_BANDS.length - 1];
}

export function rampAt(t: number): Rgb {
  const x = Math.min(1, Math.max(0, t));
  let i = 1;
  while (i < HEIGHT_RAMP.length - 1 && x > HEIGHT_RAMP[i][0]) i++;
  const [t0, c0] = HEIGHT_RAMP[i - 1];
  const [t1, c1] = HEIGHT_RAMP[i];
  const k = (x - t0) / (t1 - t0);
  const a = rgbOf(c0);
  const b = rgbOf(c1);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

/** Catmull-Rom weights across four grid points, and how fast each changes, for a spot between the middle two. */
function cubic(t: number): [number[], number[]] {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    [(-t3 + 2 * t2 - t) / 2, (3 * t3 - 5 * t2 + 2) / 2, (-3 * t3 + 4 * t2 + t) / 2, (t3 - t2) / 2],
    [(-3 * t2 + 4 * t - 1) / 2, (9 * t2 - 10 * t) / 2, (-9 * t2 + 8 * t + 1) / 2, (3 * t2 - 2 * t) / 2],
  ];
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/**
 * The lidar grid with its speckle taken out: each pass averages a point with its neighbours
 * ([1 2 1] across, then away). The points sit a metre apart and wobble by a centimetre or two,
 * which reads as a percent of slope that is not there and turns the colour bands into camouflage.
 * Two passes blend over about a metre each way, less ground than a putt rolls across.
 */
export function smoothGrid(grid: GreenGrid, passes = 2): GreenGrid {
  const { cols, rows } = grid;
  let cm = Float64Array.from(grid.cm);
  for (let n = 0; n < passes; n++) {
    const across = new Float64Array(cm.length);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const k = r * cols + c;
        across[k] = (cm[k - (c > 0 ? 1 : 0)] + 2 * cm[k] + cm[k + (c < cols - 1 ? 1 : 0)]) / 4;
      }
    const away = new Float64Array(cm.length);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const k = r * cols + c;
        away[k] = (across[k - (r > 0 ? cols : 0)] + 2 * across[k] + across[k + (r < rows - 1 ? cols : 0)]) / 4;
      }
    cm = away;
  }
  return { ...grid, cm: Array.from(cm) };
}

/**
 * Height (metres) and uphill slope (fraction, across and away) from a smooth surface through a
 * grid. On a grid point the slope is the plain difference of its neighbours; between points it
 * curves instead of kinking, which keeps colour bands and contour lines from stair-stepping.
 */
export function surfaceAt(grid: GreenGrid, u: number, v: number): { h: number; gu: number; gv: number } {
  const { u0, v0, step, cols, rows, cm } = grid;
  const x = clamp((u - u0) / step, 0, cols - 1);
  const y = clamp((v - v0) / step, 0, rows - 1);
  const c = Math.min(cols - 2, Math.floor(x));
  const r = Math.min(rows - 2, Math.floor(y));
  const [wx, dx] = cubic(x - c);
  const [wy, dy] = cubic(y - r);
  let h = 0;
  let gu = 0;
  let gv = 0;
  for (let j = 0; j < 4; j++) {
    const rr = clamp(r - 1 + j, 0, rows - 1);
    let row = 0;
    let rowD = 0;
    for (let i = 0; i < 4; i++) {
      const z = cm[rr * cols + clamp(c - 1 + i, 0, cols - 1)];
      row += wx[i] * z;
      rowD += dx[i] * z;
    }
    h += wy[j] * row;
    gu += wy[j] * rowD;
    gv += dy[j] * row;
  }
  return { h: h / 100, gu: gu / 100 / step, gv: gv / 100 / step };
}

/** The smoothed surface, and the same surface sampled four times a metre so a page can be coloured pixel by pixel. */
export interface Field {
  /** The smoothed grid every page is drawn from, so arrows, colours, lines and numbers agree. */
  grid: GreenGrid;
  u0: number;
  v0: number;
  step: number;
  cols: number;
  rows: number;
  h: Float32Array;
  gu: Float32Array;
  gv: Float32Array;
}

export function buildField(g: GreenMap, perMetre = 4): Field {
  const grid = smoothGrid(g.grid);
  const step = grid.step / perMetre;
  const cols = (grid.cols - 1) * perMetre + 1;
  const rows = (grid.rows - 1) * perMetre + 1;
  const f: Field = {
    grid,
    u0: grid.u0,
    v0: grid.v0,
    step,
    cols,
    rows,
    h: new Float32Array(cols * rows),
    gu: new Float32Array(cols * rows),
    gv: new Float32Array(cols * rows),
  };
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const s = surfaceAt(grid, f.u0 + c * step, f.v0 + r * step);
      const k = r * cols + c;
      f.h[k] = s.h;
      f.gu[k] = s.gu;
      f.gv[k] = s.gv;
    }
  return f;
}

/** Whether a spot has lidar under it, with a little room so nothing is drawn off the edge of the data. */
export function onField(f: Field, u: number, v: number, room = 0): boolean {
  return (
    u >= f.u0 + room &&
    v >= f.v0 + room &&
    u <= f.u0 + (f.cols - 1) * f.step - room &&
    v <= f.v0 + (f.rows - 1) * f.step - room
  );
}

/**
 * Lines of equal height as [u0, v0, u1, v1] runs, one line every `every` metres. Marching squares
 * over the fine field; a saddle is split by the height at the middle of the cell.
 */
export function contours(f: Field, every = CONTOUR_M): Float32Array {
  const out: number[] = [];
  const { cols, rows, step, u0, v0, h } = f;
  for (let r = 0; r < rows - 1; r++)
    for (let c = 0; c < cols - 1; c++) {
      const z00 = h[r * cols + c];
      const z10 = h[r * cols + c + 1];
      const z01 = h[(r + 1) * cols + c];
      const z11 = h[(r + 1) * cols + c + 1];
      const lo = Math.min(z00, z10, z01, z11);
      const hi = Math.max(z00, z10, z01, z11);
      for (let k = Math.floor(lo / every) + 1; k * every <= hi; k++) {
        const L = k * every;
        // Where the level crosses the bottom, right, top and left edge of the cell.
        const hit: ([number, number] | null)[] = [
          z00 >= L !== z10 >= L ? [(L - z00) / (z10 - z00), 0] : null,
          z10 >= L !== z11 >= L ? [1, (L - z10) / (z11 - z10)] : null,
          z01 >= L !== z11 >= L ? [(L - z01) / (z11 - z01), 1] : null,
          z00 >= L !== z01 >= L ? [0, (L - z00) / (z01 - z00)] : null,
        ];
        const on = hit.map((p, i) => (p ? i : -1)).filter((i) => i >= 0);
        const join = (a: number, b: number) => {
          const [ax, ay] = hit[a]!;
          const [bx, by] = hit[b]!;
          out.push(u0 + (c + ax) * step, v0 + (r + ay) * step, u0 + (c + bx) * step, v0 + (r + by) * step);
        };
        if (on.length === 2) join(on[0], on[1]);
        else if (on.length === 4) {
          const midUp = (z00 + z10 + z01 + z11) / 4 >= L;
          if (midUp === z00 >= L) {
            join(0, 1);
            join(2, 3);
          } else {
            join(0, 3);
            join(1, 2);
          }
        }
      }
    }
  return Float32Array.from(out);
}

export interface Box {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

export function boxOf(outline: [number, number][]): Box {
  const us = outline.map((p) => p[0]);
  const vs = outline.map((p) => p[1]);
  return { u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs) };
}

/**
 * The front of the green: where the line you walk in on (through the middle, u = 0) first meets
 * the edge. The books mark it with a small circle and count yards back from it.
 */
export function frontOf(outline: [number, number][]): [number, number] {
  let v = Infinity;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ui, vi] = outline[i];
    const [uj, vj] = outline[j];
    if (ui > 0 !== uj > 0) v = Math.min(v, vi + ((0 - ui) * (vj - vi)) / (uj - ui));
  }
  return Number.isFinite(v) ? [0, v] : [0, boxOf(outline).v0];
}

/** The green's left and right edge at one depth, or null past the front or back. */
export function spanAt(outline: [number, number][], v: number): [number, number] | null {
  let left = Infinity;
  let right = -Infinity;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ui, vi] = outline[i];
    const [uj, vj] = outline[j];
    if (vi > v === vj > v) continue;
    const u = ui + ((v - vi) * (uj - ui)) / (vj - vi);
    left = Math.min(left, u);
    right = Math.max(right, u);
  }
  return Number.isFinite(left) ? [left, right] : null;
}

export interface YardMark {
  yards: number;
  v: number;
  left: number;
  right: number;
}

/** Every five yards back from the front, with the edges the number sits beside. */
export function yardMarks(outline: [number, number][]): YardMark[] {
  const [, front] = frontOf(outline);
  const marks: YardMark[] = [];
  for (let yards = 5; yards < 80; yards += 5) {
    const v = front + yards * YD;
    const span = spanAt(outline, v);
    if (!span) break;
    marks.push({ yards, v, left: span[0], right: span[1] });
  }
  return marks;
}

/** The nearest point on the edge of the green: how far it is (metres) and the edge it sits on. */
function nearest(outline: [number, number][], u: number, v: number) {
  let best = { d: Infinity, u, v, du: 1, dv: 0 };
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [au, av] = outline[j];
    const du = outline[i][0] - au;
    const dv = outline[i][1] - av;
    const len2 = du * du + dv * dv;
    if (!len2) continue;
    const t = clamp(((u - au) * du + (v - av) * dv) / len2, 0, 1);
    const d = Math.hypot(u - au - du * t, v - av - dv * t);
    if (d < best.d) best = { d, u: au + du * t, v: av + dv * t, du, dv };
  }
  return best;
}

/** Metres from a spot to the nearest edge of the green. */
export const edgeDistance = (outline: [number, number][], u: number, v: number) => nearest(outline, u, v).d;

/** Which way is straight off the green from the edge nearest a spot, as a unit step. */
export function offGreen(outline: [number, number][], u: number, v: number): [number, number] {
  const e = nearest(outline, u, v);
  const len = Math.hypot(e.du, e.dv);
  const n: [number, number] = [e.dv / len, -e.du / len];
  return inside(outline, e.u + n[0] * 0.2, e.v + n[1] * 0.2) ? [-n[0], -n[1]] : n;
}

/** Lowest and highest spot on the putting surface, in metres. */
export function relief(f: Field, outline: [number, number][]): { low: number; high: number } {
  let low = Infinity;
  let high = -Infinity;
  // Every other fine point is plenty: half a metre apart.
  for (let r = 0; r < f.rows; r += 2)
    for (let c = 0; c < f.cols; c += 2) {
      if (!inside(outline, f.u0 + c * f.step, f.v0 + r * f.step)) continue;
      const z = f.h[r * f.cols + c];
      if (z < low) low = z;
      if (z > high) high = z;
    }
  return Number.isFinite(low) ? { low, high } : { low: 0, high: 0 };
}
