import { ninesPart } from './builtInCourses';
import type { BreakDir, MapPin, Round } from './types';

export type { MapPin };

/**
 * Green maps from public data: OpenStreetMap green outlines and USGS 3DEP lidar elevation,
 * built offline into public/greens/<course>.json. Each green sits in its own frame, in metres:
 * u runs left to right across the green as you walk up to it, v runs away from you, so the
 * front of the green is at the bottom. Elevation is a smoothed 1 m grid in centimetres.
 */
export interface GreenGrid {
  u0: number;
  v0: number;
  step: number;
  cols: number;
  rows: number;
  cm: number[];
}

export interface GreenMap {
  par: number;
  outline: [number, number][];
  grid: GreenGrid;
}

export interface GreenSet {
  course: string;
  source: string;
  outlines: string;
  greens: Record<string, GreenMap>;
}

interface CourseFile {
  file: string;
  match: (courseId: string | undefined, name: string) => boolean;
  /** Named nines (Ives Grove): the green key is the nine plus the hole on it. */
  named?: boolean;
  /** A nine-hole course played twice for eighteen. */
  holes?: number;
}

const FILES: CourseFile[] = [
  {
    file: 'ives-grove',
    match: (id, n) => id === 'builtin-ives-grove' || /ives grove/i.test(n),
    named: true,
  },
  { file: 'strawberry-creek', match: (_id, n) => /strawberry creek/i.test(n) },
  {
    file: 'vernon-hills',
    match: (id, n) => id === 'builtin-vernon-hills' || /vernon hills (muni|golf)/i.test(n),
    holes: 9,
  },
];

/** Whether a course has green maps at all, so the scouting link only shows where it works. */
export const hasGreens = (courseId: string | undefined, name: string) => FILES.some((f) => f.match(courseId, name));

function courseFile(round: Pick<Round, 'courseId' | 'course'>): CourseFile | undefined {
  return FILES.find((f) => f.match(round.courseId, round.course ?? ''));
}

/** The key into a course file for one hole of a round: "Red 1" at Ives Grove, "4" elsewhere. */
export function greenKey(
  round: Pick<Round, 'courseId' | 'course' | 'tee' | 'firstNine' | 'secondNine'>,
  hole: number,
): string | null {
  const f = courseFile(round);
  if (!f) return null;
  if (f.named) {
    const [a, b] = round.tee ? ninesPart(round.tee).split('/') : [];
    const nine = hole <= 9 ? (round.firstNine ?? a) : (round.secondNine ?? b);
    return nine ? `${nine.trim()} ${((hole - 1) % 9) + 1}` : null;
  }
  return String(f.holes ? ((hole - 1) % f.holes) + 1 : hole);
}

const cache = new Map<string, Promise<GreenSet | null>>();

/** Loads a course's greens once; null when the course has none or the phone is offline. */
export function loadGreens(round: Pick<Round, 'courseId' | 'course'>): Promise<GreenSet | null> {
  const f = courseFile(round);
  if (!f) return Promise.resolve(null);
  let p = cache.get(f.file);
  if (!p) {
    p = fetch(`greens/${f.file}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<GreenSet>) : null))
      .catch(() => null);
    p.then((set) => {
      if (!set) cache.delete(f.file);
    });
    cache.set(f.file, p);
  }
  return p;
}

/** Elevation in metres at a point, bilinear on the grid. */
export function heightAt(g: GreenMap, u: number, v: number): number {
  const { u0, v0, step, cols, rows, cm } = g.grid;
  const x = Math.min(cols - 1.001, Math.max(0, (u - u0) / step));
  const y = Math.min(rows - 1.001, Math.max(0, (v - v0) / step));
  const c = Math.floor(x);
  const r = Math.floor(y);
  const fx = x - c;
  const fy = y - r;
  const at = (rr: number, cc: number) => cm[rr * cols + cc];
  const top = at(r, c) * (1 - fx) + at(r, c + 1) * fx;
  const bottom = at(r + 1, c) * (1 - fx) + at(r + 1, c + 1) * fx;
  return (top * (1 - fy) + bottom * fy) / 100;
}

/** Uphill slope at a point as a fraction per metre, across (u) and away from you (v). */
export function slopeAt(g: GreenMap, u: number, v: number): [number, number] {
  const h = 0.5;
  return [
    (heightAt(g, u + h, v) - heightAt(g, u - h, v)) / (2 * h),
    (heightAt(g, u, v + h) - heightAt(g, u, v - h)) / (2 * h),
  ];
}

export function inside(outline: [number, number][], u: number, v: number): boolean {
  let hit = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ui, vi] = outline[i];
    const [uj, vj] = outline[j];
    if (vi > v !== vj > v && u < ((uj - ui) * (v - vi)) / (vj - vi) + ui) hit = !hit;
  }
  return hit;
}

export interface Read {
  feet: number;
  /** Inches the hole sits above the ball; negative means below. */
  riseIn: number;
  risePct: number;
  sidePct: number;
}

/** The read from ball to flag: how far, how much up or down, and which way it falls across the line. */
export function readLine(g: GreenMap, flag: [number, number], ball: [number, number]): Read {
  const du = flag[0] - ball[0];
  const dv = flag[1] - ball[1];
  const dist = Math.max(0.01, Math.hypot(du, dv));
  const rise = heightAt(g, flag[0], flag[1]) - heightAt(g, ball[0], ball[1]);
  const [ru, rv] = [dv / dist, -du / dist];
  let side = 0;
  const n = 9;
  for (let k = 1; k <= n; k++) {
    const t = k / (n + 1);
    const [gu, gv] = slopeAt(g, ball[0] + du * t, ball[1] + dv * t);
    side += -(gu * ru + gv * rv);
  }
  return {
    feet: dist / 0.3048,
    riseIn: rise / 0.0254,
    risePct: (rise / dist) * 100,
    sidePct: (side / n) * 100,
  };
}

/** Whole-green tilt from a plane through every grid point on the green: how steep and which way it falls. */
export function greenTilt(g: GreenMap): { pct: number; words: string } {
  const { u0, v0, step, cols, rows } = g.grid;
  let n = 0;
  let su = 0,
    sv = 0,
    sz = 0,
    suu = 0,
    svv = 0,
    suv = 0,
    suz = 0,
    svz = 0;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const u = u0 + c * step;
      const v = v0 + r * step;
      if (!inside(g.outline, u, v)) continue;
      const z = g.grid.cm[r * cols + c] / 100;
      n++;
      su += u;
      sv += v;
      sz += z;
      suu += u * u;
      svv += v * v;
      suv += u * v;
      suz += u * z;
      svz += v * z;
    }
  if (n < 3) return { pct: 0, words: 'flat' };
  const mu = su / n,
    mv = sv / n,
    mz = sz / n;
  const cuu = suu / n - mu * mu,
    cvv = svv / n - mv * mv,
    cuv = suv / n - mu * mv;
  const cuz = suz / n - mu * mz,
    cvz = svz / n - mv * mz;
  const det = cuu * cvv - cuv * cuv || 1;
  const a = (cuz * cvv - cvz * cuv) / det;
  const b = (cvz * cuu - cuz * cuv) / det;
  const pct = Math.hypot(a, b) * 100;
  // Downhill direction, in degrees from "toward the front" with right positive.
  const ang = (Math.atan2(-a, b) * 180) / Math.PI;
  const abs = Math.abs(ang);
  const words =
    pct < 0.8
      ? 'nearly flat'
      : abs < 25
        ? 'back to front'
        : abs > 155
          ? 'front to back'
          : abs < 65
            ? ang > 0
              ? 'back left to front right'
              : 'back right to front left'
            : abs > 115
              ? ang > 0
                ? 'front left to back right'
                : 'front right to back left'
              : ang > 0
                ? 'left to right'
                : 'right to left';
  return { pct, words };
}

/** Yards deep (toward you and away) and wide, from the outline. */
export function greenSize(g: GreenMap): { deep: number; wide: number } {
  const us = g.outline.map((p) => p[0]);
  const vs = g.outline.map((p) => p[1]);
  return {
    deep: (Math.max(...vs) - Math.min(...vs)) / 0.9144,
    wide: (Math.max(...us) - Math.min(...us)) / 0.9144,
  };
}

/**
 * How the map says the putt breaks, in the logging screen's own words, so a putt pinned on the map
 * opens with its break already picked. Side slope under half a percent reads straight; a climb or
 * drop under one percent is left off.
 */
export function dirsFromPin(pin: MapPin): BreakDir[] {
  const dirs: BreakDir[] = [Math.abs(pin.side) < 0.5 ? 'straight' : pin.side > 0 ? 'L→R' : 'R→L'];
  if (pin.rise >= 1) dirs.push('uphill');
  else if (pin.rise <= -1) dirs.push('downhill');
  return dirs;
}

/**
 * What a green is like to putt on. Its lean (one plane through the whole green) says which way it
 * falls overall; the typical slope (the median slope under a putt, anywhere on it) says how much
 * every putt moves; humps (how far the surface sits off that plane, in cm) says how much it rolls.
 * A green can barely lean and still break everywhere, so the words come from typical slope, not lean.
 */
export interface GreenShape {
  lean: number;
  leanWords: string;
  typical: number;
  humps: number;
}

export function greenShape(g: GreenMap): GreenShape {
  const t = greenTilt(g);
  const { u0, v0, step, cols, rows } = g.grid;
  const slopes: number[] = [];
  const pts: [number, number, number][] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const u = u0 + c * step;
      const v = v0 + r * step;
      if (!inside(g.outline, u, v)) continue;
      const [gu, gv] = slopeAt(g, u, v);
      slopes.push(Math.hypot(gu, gv) * 100);
      pts.push([u, v, g.grid.cm[r * cols + c]]);
    }
  if (!slopes.length) return { lean: 0, leanWords: 'flat', typical: 0, humps: 0 };
  slopes.sort((a, b) => a - b);
  const typical = slopes[Math.floor(slopes.length / 2)];
  // Off-plane spread in cm, using the same plane the lean came from.
  const n = pts.length;
  const mu = pts.reduce((a, p) => a + p[0], 0) / n;
  const mv = pts.reduce((a, p) => a + p[1], 0) / n;
  const mz = pts.reduce((a, p) => a + p[2], 0) / n;
  let cuu = 0, cvv = 0, cuv = 0, cuz = 0, cvz = 0;
  for (const [u, v, z] of pts) {
    cuu += (u - mu) ** 2; cvv += (v - mv) ** 2; cuv += (u - mu) * (v - mv);
    cuz += (u - mu) * (z - mz); cvz += (v - mv) * (z - mz);
  }
  const det = cuu * cvv - cuv * cuv || 1;
  const a = (cuz * cvv - cvz * cuv) / det;
  const b = (cvz * cuu - cuz * cuv) / det;
  const res = pts.map(([u, v, z]) => z - (mz + a * (u - mu) + b * (v - mv)));
  const humps = Math.sqrt(res.reduce((s2, x) => s2 + x * x, 0) / n);
  return { lean: t.pct, leanWords: t.words, typical, humps };
}

/** Typical slope in words. Rolling is added for greens that sit 8 cm or more off flat on average. */
export function greensLevel(typical: number): 'Gentle' | 'Moderate' | 'Steep' | 'Severe' {
  return typical < 2.2 ? 'Gentle' : typical < 3 ? 'Moderate' : typical < 3.5 ? 'Steep' : 'Severe';
}
export const ROLLING_CM = 8;

/** The greens of the holes a round played, averaged: typical slope and humps. */
export function roundGreensShape(round: Round, set: GreenSet): { typical: number; humps: number } | null {
  const keys = round.holes
    .filter((h) => h.putts.length > 0 || (h.strokes ?? 0) > 0)
    .map((h) => greenKey(round, h.hole))
    .filter((k): k is string => !!k && !!set.greens[k]);
  if (!keys.length) return null;
  const shapes = keys.map((k) => greenShape(set.greens[k]));
  return {
    typical: shapes.reduce((a, x) => a + x.typical, 0) / shapes.length,
    humps: shapes.reduce((a, x) => a + x.humps, 0) / shapes.length,
  };
}
