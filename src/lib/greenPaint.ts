import { inside, type GreenMap } from './greens';
import {
  SLOPE_BANDS,
  YD,
  boxOf,
  contours,
  edgeDistance,
  frontOf,
  offGreen,
  onField,
  rampAt,
  relief,
  rgbOf,
  surfaceAt,
  yardMarks,
  type Field,
  type GreenView,
} from './greenBook';

/**
 * Draws one green as a page from a green book: graph paper with a line every yard and a heavier
 * one every five, the green filled in colour, arrows running downhill, thin lines of equal height,
 * and yards from the front down both sides. The colours on the green are the same in both themes,
 * so anything drawn on top of them is plain white or one fixed dark ink.
 */

/** Room around the green, in metres. The sides hold the yard numbers, the front holds its label. */
const PAD_SIDE = 2.6;
const PAD_BACK = 1.5;
const PAD_FRONT = 2.3;
/** How far outside the edge the ground is still drawn before it fades out. */
const AROUND_M = 2.5;
const DARK = '#0f2a20';
const WHITE = '#ffffff';

type Ctx = CanvasRenderingContext2D;

export interface Frame {
  cw: number;
  ch: number;
  /** Pixels per metre. */
  scale: number;
  uMid: number;
  vTop: number;
}

/** The whole green on a page as wide as the sheet, front at the bottom. */
export function frameFor(map: GreenMap, width: number, maxH: number): Frame {
  const b = boxOf(map.outline);
  const tall = b.v1 - b.v0 + PAD_BACK + PAD_FRONT;
  const scale = Math.min(width / (b.u1 - b.u0 + 2 * PAD_SIDE), maxH / tall);
  return { cw: width, ch: Math.round(tall * scale), scale, uMid: (b.u0 + b.u1) / 2, vTop: b.v1 + PAD_BACK };
}

export const toPx = (f: Frame, u: number, v: number): [number, number] => [
  f.cw / 2 + (u - f.uMid) * f.scale,
  (f.vTop - v) * f.scale,
];

export const toGreen = (f: Frame, x: number, y: number): [number, number] => [
  f.uMid + (x - f.cw / 2) / f.scale,
  f.vTop - y / f.scale,
];

export interface Ink {
  card: string;
  ink: string;
  ink2: string;
  inkRgb: string;
  accent: string;
}

export function readInk(): Ink {
  const css = getComputedStyle(document.documentElement);
  const get = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    card: get('--card', '#fbf9f3'),
    ink: get('--ink', '#14392b'),
    ink2: get('--ink-2', '#4d6558'),
    inkRgb: get('--ink-rgb', '20 57 43'),
    accent: get('--accent', '#b5603a'),
  };
}

/** The outline as a smooth curve through its points. OpenStreetMap rings repeat the first point at the end. */
function traceOutline(p: Path2D, map: GreenMap, f: Frame) {
  const ring = map.outline;
  const last = ring[ring.length - 1];
  const open = ring[0][0] === last[0] && ring[0][1] === last[1] ? ring.slice(0, -1) : ring;
  const pts = open.map(([u, v]) => toPx(f, u, v));
  const n = pts.length;
  p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n];
    const b = pts[i];
    const c = pts[(i + 1) % n];
    const d = pts[(i + 2) % n];
    p.bezierCurveTo(
      b[0] + (c[0] - a[0]) / 6,
      b[1] + (c[1] - a[1]) / 6,
      c[0] - (d[0] - b[0]) / 6,
      c[1] - (d[1] - b[1]) / 6,
      c[0],
      c[1],
    );
  }
  p.closePath();
}

function gridLines(ctx: Ctx, f: Frame, front: [number, number], fine: string, heavy: string) {
  const yd = f.scale * YD;
  const [fx, fy] = toPx(f, front[0], front[1]);
  for (const [style, every, width] of [
    [fine, 1, 0.75],
    [heavy, 5, 1],
  ] as const) {
    const gap = yd * every;
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let k = Math.ceil(-fx / gap); fx + k * gap <= f.cw; k++) {
      if (every === 1 && k % 5 === 0) continue;
      ctx.moveTo(fx + k * gap, 0);
      ctx.lineTo(fx + k * gap, f.ch);
    }
    for (let k = Math.ceil(-fy / gap); fy + k * gap <= f.ch; k++) {
      if (every === 1 && k % 5 === 0) continue;
      ctx.moveTo(0, fy + k * gap);
      ctx.lineTo(f.cw, fy + k * gap);
    }
    ctx.stroke();
  }
}

/** The green coloured pixel by pixel, by slope band or by height, as a picture to clip to the outline. */
function fieldImage(map: GreenMap, field: Field, f: Frame, kind: 'slope' | 'height') {
  const b = boxOf(map.outline);
  const [x0, y0] = toPx(f, b.u0, b.v1).map((n) => Math.floor(n) - 2);
  const [x1, y1] = toPx(f, b.u1, b.v0).map((n) => Math.ceil(n) + 2);
  // Two samples a pixel is as sharp as a phone shows and keeps big greens quick.
  const q = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round((x1 - x0) * q));
  const h = Math.max(1, Math.round((y1 - y0) * q));
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const d = img.data;

  const bands = SLOPE_BANDS.map((s) => rgbOf(s.color));
  const top = bands.length - 1;
  // Bands meet over a hair of slope so their edges are smooth, not pixel steps.
  const soft = 0.07;
  const { low, high } = relief(field, map.outline);
  const ramp = Array.from({ length: 256 }, (_, i) => rampAt(i / 255));
  const span = high - low || 1;

  const { cols, rows, step } = field;
  for (let j = 0; j < h; j++) {
    const v = f.vTop - (y0 + (j + 0.5) / q) / f.scale;
    const fy = Math.min(rows - 1.001, Math.max(0, (v - field.v0) / step));
    const r = Math.floor(fy);
    const ty = fy - r;
    for (let i = 0; i < w; i++) {
      const u = f.uMid + (x0 + (i + 0.5) / q - f.cw / 2) / f.scale;
      const fx = Math.min(cols - 1.001, Math.max(0, (u - field.u0) / step));
      const c = Math.floor(fx);
      const tx = fx - c;
      const k = r * cols + c;
      const w00 = (1 - tx) * (1 - ty);
      const w10 = tx * (1 - ty);
      const w01 = (1 - tx) * ty;
      const w11 = tx * ty;
      const mix = (a: Float32Array) => a[k] * w00 + a[k + 1] * w10 + a[k + cols] * w01 + a[k + cols + 1] * w11;
      let rgb: readonly number[];
      if (kind === 'height') {
        rgb = ramp[Math.round(Math.min(1, Math.max(0, (mix(field.h) - low) / span)) * 255)];
      } else {
        const s = Math.hypot(mix(field.gu), mix(field.gv)) * 100;
        const n = Math.min(top, Math.floor(s));
        const into = s - n;
        if (n > 0 && n <= top && into < soft) rgb = blend(bands[n - 1], bands[n], 0.5 + into / (2 * soft));
        else if (n < top && 1 - into < soft) rgb = blend(bands[n], bands[n + 1], 0.5 - (1 - into) / (2 * soft));
        else rgb = bands[n];
      }
      const o = (j * w + i) * 4;
      d[o] = rgb[0];
      d[o + 1] = rgb[1];
      d[o + 2] = rgb[2];
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { cv, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

const blend = (a: readonly number[], b: readonly number[], t: number) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** The first spacing, in yards, that keeps neighbours at least `minPx` apart on this page. */
function spacing(f: Frame, choices: number[], minPx: number): number {
  const yd = f.scale * YD;
  return choices.find((s) => s * yd >= minPx) ?? choices[choices.length - 1];
}

interface Spot {
  x: number;
  y: number;
  /** Downhill, as a unit step on the page. */
  dx: number;
  dy: number;
  pct: number;
  u: number;
  v: number;
}

/** Spots on a lattice counted from the front marker, at the middle of each cell or on its corners. */
function lattice(field: Field, f: Frame, front: [number, number], stepYd: number, corners: boolean): Spot[] {
  const step = stepYd * YD;
  const [u0, v1] = toGreen(f, 0, 0);
  const [u1, v0] = toGreen(f, f.cw, f.ch);
  const off = corners ? 0 : 0.5;
  const spots: Spot[] = [];
  for (let i = Math.floor((u0 - front[0]) / step) - 1; front[0] + (i + off) * step <= u1; i++)
    for (let j = Math.floor((v0 - front[1]) / step) - 1; front[1] + (j + off) * step <= v1; j++) {
      const u = front[0] + (i + off) * step;
      const v = front[1] + (j + off) * step;
      const s = surfaceAt(field.grid, u, v);
      const n = Math.hypot(s.gu, s.gv);
      const [x, y] = toPx(f, u, v);
      spots.push({ x, y, dx: n ? -s.gu / n : 0, dy: n ? s.gv / n : 0, pct: n * 100, u, v });
    }
  return spots;
}

/** Whether an arrow of this length, centred on the spot, sits wholly on the green with `pad` pixels to spare. */
function fits(map: GreenMap, f: Frame, s: Spot, len: number, pad: number): boolean {
  const half = len / 2 / f.scale;
  const ends: [number, number][] = [
    [s.u + s.dx * half, s.v - s.dy * half],
    [s.u - s.dx * half, s.v + s.dy * half],
  ];
  return (
    inside(map.outline, s.u, s.v) &&
    ends.every(([u, v]) => inside(map.outline, u, v) && edgeDistance(map.outline, u, v) * f.scale > pad)
  );
}

/** The solid white arrow of the slope page: a shaft and a wide head, one shape. */
function blockArrow(p: Path2D, s: Spot, len: number, shaft: number, head: number, wide: number) {
  const nx = -s.dy;
  const ny = s.dx;
  const tx = s.x - (s.dx * len) / 2;
  const ty = s.y - (s.dy * len) / 2;
  const kx = s.x + s.dx * (len / 2 - head);
  const ky = s.y + s.dy * (len / 2 - head);
  p.moveTo(tx + (nx * shaft) / 2, ty + (ny * shaft) / 2);
  p.lineTo(kx + (nx * shaft) / 2, ky + (ny * shaft) / 2);
  p.lineTo(kx + (nx * wide) / 2, ky + (ny * wide) / 2);
  p.lineTo(s.x + (s.dx * len) / 2, s.y + (s.dy * len) / 2);
  p.lineTo(kx - (nx * wide) / 2, ky - (ny * wide) / 2);
  p.lineTo(kx - (nx * shaft) / 2, ky - (ny * shaft) / 2);
  p.lineTo(tx - (nx * shaft) / 2, ty - (ny * shaft) / 2);
  p.closePath();
}

/** The fine arrow of the height page: a line with a small filled head. */
function thinArrow(shafts: Path2D, heads: Path2D, s: Spot, len: number, head: number) {
  const tipX = s.x + (s.dx * len) / 2;
  const tipY = s.y + (s.dy * len) / 2;
  const neckX = tipX - s.dx * head;
  const neckY = tipY - s.dy * head;
  shafts.moveTo(s.x - (s.dx * len) / 2, s.y - (s.dy * len) / 2);
  shafts.lineTo(neckX, neckY);
  heads.moveTo(tipX, tipY);
  heads.lineTo(neckX - s.dy * head * 0.55, neckY + s.dx * head * 0.55);
  heads.lineTo(neckX + s.dy * head * 0.55, neckY - s.dx * head * 0.55);
  heads.closePath();
}

const FLAT_PCT = 0.4;

function thinArrows(ctx: Ctx, spots: Spot[], lenOf: (s: Spot) => number, color: string, width: number) {
  const shafts = new Path2D();
  const heads = new Path2D();
  const dots = new Path2D();
  for (const s of spots) {
    if (s.pct < FLAT_PCT) {
      dots.moveTo(s.x + 1.4, s.y);
      dots.arc(s.x, s.y, 1.4, 0, Math.PI * 2);
      continue;
    }
    const len = lenOf(s);
    thinArrow(shafts, heads, s, len, Math.max(3.4, len * 0.36));
  }
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke(shafts);
  ctx.fill(heads);
  ctx.fill(dots);
}

/** The ground just off the green: its contour lines and a few arrows, fading out where the page stops knowing. */
function paintAround(ctx: Ctx, map: GreenMap, field: Field, f: Frame, front: [number, number], lines: Float32Array, ink: Ink) {
  const fade = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
  for (let i = 0; i < lines.length; i += 4) {
    const near = 1 - edgeDistance(map.outline, (lines[i] + lines[i + 2]) / 2, (lines[i + 1] + lines[i + 3]) / 2) / AROUND_M;
    if (near <= 0) continue;
    const p = fade[Math.min(3, Math.floor(near * 4))];
    const [ax, ay] = toPx(f, lines[i], lines[i + 1]);
    const [bx, by] = toPx(f, lines[i + 2], lines[i + 3]);
    p.moveTo(ax, ay);
    p.lineTo(bx, by);
  }
  ctx.lineWidth = 0.8;
  ctx.lineCap = 'round';
  fade.forEach((p, i) => {
    ctx.strokeStyle = `rgb(${ink.inkRgb} / ${(0.46 * (i + 1)) / 4})`;
    ctx.stroke(p);
  });

  const step = spacing(f, [2.5, 3, 4, 5], 26);
  const len = Math.min(13, step * YD * f.scale * 0.42);
  for (const s of lattice(field, f, front, step, false)) {
    if (inside(map.outline, s.u, s.v) || !onField(field, s.u, s.v, 0.4) || s.pct < FLAT_PCT) continue;
    const away = edgeDistance(map.outline, s.u, s.v);
    if (away < 0.8 || away > AROUND_M) continue;
    thinArrows(ctx, [s], () => len, `rgb(${ink.inkRgb} / ${0.55 * (1 - away / (AROUND_M + 0.6))})`, 1.1);
  }
}

/** Yards from the front down both sides, the front marker, and its label. */
function paintMarkers(ctx: Ctx, map: GreenMap, f: Frame, front: [number, number], ink: Ink) {
  const halo = (text: string, x: number, y: number, color: string) => {
    ctx.lineWidth = 4;
    ctx.strokeStyle = ink.card;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  };
  const clear = (x: number, y: number) => {
    const [u, v] = toGreen(f, x, y);
    return !inside(map.outline, u, v) && edgeDistance(map.outline, u, v) * f.scale > 4.5;
  };

  ctx.font = '700 12.5px "Barlow Condensed", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const m of yardMarks(map.outline)) {
    for (const side of [-1, 1] as const) {
      const [x, y] = toPx(f, side < 0 ? m.left : m.right, m.v);
      // Near the back the edge runs almost level, so a number a fixed gap out would sit on the line.
      let gap = 7;
      while (gap < 25 && !(clear(x + side * gap, y - 6.5) && clear(x + side * gap, y + 6.5))) gap += 3;
      ctx.textAlign = side < 0 ? 'right' : 'left';
      halo(String(m.yards), x + side * gap, y, ink.ink);
    }
  }

  const [fx, fy] = toPx(f, front[0], front[1]);
  ctx.beginPath();
  ctx.arc(fx, fy, 4.4, 0, Math.PI * 2);
  ctx.fillStyle = ink.card;
  ctx.fill();
  ctx.strokeStyle = ink.ink;
  ctx.lineWidth = 2;
  ctx.stroke();

  // The label goes straight off the green from the marker, far enough that its near corner clears a slanted edge.
  const out = offGreen(map.outline, front[0], front[1]);
  const reach = 9 + 17 * Math.abs(out[0]) + 5 * Math.abs(out[1]);
  ctx.font = '700 10.5px "Barlow Semi Condensed", system-ui, sans-serif';
  ctx.textAlign = 'center';
  const spaced = ctx as Ctx & { letterSpacing?: string };
  if ('letterSpacing' in ctx) spaced.letterSpacing = '0.7px';
  halo('FRONT', fx + out[0] * reach, fy - out[1] * reach, ink.ink2);
  if ('letterSpacing' in ctx) spaced.letterSpacing = '0px';
}

/** One page, without the flag and ball. Slow enough that the sheet paints it once and keeps it. */
export function paintPage(ctx: Ctx, map: GreenMap, field: Field, f: Frame, view: GreenView, ink: Ink) {
  const front = frontOf(map.outline);
  const yd = f.scale * YD;
  ctx.fillStyle = ink.card;
  ctx.fillRect(0, 0, f.cw, f.ch);
  gridLines(ctx, f, front, `rgb(${ink.inkRgb} / 0.08)`, `rgb(${ink.inkRgb} / 0.2)`);

  const edge = new Path2D();
  traceOutline(edge, map, f);
  const around = new Path2D();
  around.rect(0, 0, f.cw, f.ch);
  traceOutline(around, map, f);
  const lines = contours(field);

  ctx.save();
  ctx.clip(around, 'evenodd');
  paintAround(ctx, map, field, f, front, lines, ink);
  ctx.restore();

  ctx.save();
  ctx.clip(edge);
  const fill = fieldImage(map, field, f, view === 'height' ? 'height' : 'slope');
  // The numbers page stays pale, like the printed one. The slope colour is only a tint, so the eye still finds the steep parts.
  ctx.globalAlpha = view === 'numbers' ? 0.3 : 1;
  ctx.drawImage(fill.cv, fill.x, fill.y, fill.w, fill.h);
  ctx.globalAlpha = 1;
  if (view !== 'numbers') gridLines(ctx, f, front, 'rgb(255 255 255 / 0.17)', 'rgb(255 255 255 / 0.36)');
  if (view === 'slope') {
    const inner = new Path2D();
    for (let i = 0; i < lines.length; i += 4) {
      const [ax, ay] = toPx(f, lines[i], lines[i + 1]);
      const [bx, by] = toPx(f, lines[i + 2], lines[i + 3]);
      inner.moveTo(ax, ay);
      inner.lineTo(bx, by);
    }
    ctx.strokeStyle = 'rgb(255 255 255 / 0.56)';
    ctx.lineWidth = 0.85;
    ctx.lineCap = 'round';
    ctx.stroke(inner);
  }
  ctx.restore();

  if (view === 'slope') {
    const step = spacing(f, [1.5, 2, 2.5, 3, 4], 15.5);
    const gap = step * yd;
    const len = gap * 0.76;
    const wide = Math.max(6, gap * 0.5);
    const arrows = new Path2D();
    const dots = new Path2D();
    for (const s of lattice(field, f, front, step, false)) {
      if (!fits(map, f, s, len, wide / 2 + 1.5)) continue;
      if (s.pct < FLAT_PCT) {
        dots.moveTo(s.x + 2, s.y);
        dots.arc(s.x, s.y, 2, 0, Math.PI * 2);
      } else blockArrow(arrows, s, len, Math.max(2.4, gap * 0.19), len * 0.44, wide);
    }
    // A hair of dark around each arrow: white on the lighter bands washes out in sun without it.
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgb(8 30 22 / 0.4)';
    ctx.lineWidth = 1.1;
    ctx.stroke(arrows);
    ctx.stroke(dots);
    ctx.fillStyle = WHITE;
    ctx.fill(arrows);
    ctx.fill(dots);
  } else if (view === 'height') {
    const step = spacing(f, [1, 1.5, 2, 2.5, 3], 11.5);
    const gap = step * yd;
    // Height is the colour here, so the arrows carry the steepness: longer where it falls harder.
    const lenOf = (s: Spot) => gap * (0.5 + 0.42 * Math.min(1, s.pct / 6));
    const spots = lattice(field, f, front, step, false).filter((s) => fits(map, f, s, lenOf(s), 2.5));
    thinArrows(ctx, spots, lenOf, DARK, Math.max(1.2, gap * 0.1));
  } else {
    const cell = spacing(f, [2, 3, 4], 21);
    const gap = cell * yd;
    const size = Math.max(10.5, Math.min(13.5, gap * 0.52));
    ctx.font = `700 ${size}px "Barlow Condensed", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = ink.ink;
    for (const s of lattice(field, f, front, cell, false)) {
      // Only where the whole number sits on the green, so none run over the edge.
      if (inside(map.outline, s.u, s.v) && edgeDistance(map.outline, s.u, s.v) * f.scale > size * 0.85 + 2.5)
        ctx.fillText(s.pct.toFixed(1), s.x, s.y + 0.5);
    }
  }

  ctx.strokeStyle = ink.ink;
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.stroke(edge);
  paintMarkers(ctx, map, f, front, ink);
}

/**
 * The flag, the ball and the line between them. Each is dark ink inside a white edge, so it reads
 * on every band from the blues to the purples, where a plain rust flag or a bare white ball sinks.
 */
export function paintPutt(ctx: Ctx, f: Frame, flag: [number, number] | null, ball: [number, number] | null, ink: Ink) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (flag && ball) {
    const [fx, fy] = toPx(f, flag[0], flag[1]);
    const [bx, by] = toPx(f, ball[0], ball[1]);
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(fx, fy);
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 6.6;
    ctx.stroke();
    ctx.save();
    ctx.setLineDash([7, 5]);
    ctx.lineCap = 'butt';
    ctx.strokeStyle = DARK;
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.restore();
  }
  if (ball) {
    const [bx, by] = toPx(f, ball[0], ball[1]);
    ctx.beginPath();
    ctx.arc(bx, by, 10.4, 0, Math.PI * 2);
    ctx.fillStyle = WHITE;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(bx, by, 7.6, 0, Math.PI * 2);
    ctx.strokeStyle = DARK;
    ctx.lineWidth = 2.8;
    ctx.stroke();
  }
  if (flag) {
    const [fx, fy] = toPx(f, flag[0], flag[1]);
    const pole = new Path2D();
    pole.moveTo(fx, fy);
    pole.lineTo(fx, fy - 33);
    const cloth = new Path2D();
    cloth.moveTo(fx, fy - 34);
    cloth.lineTo(fx + 21, fy - 26.5);
    cloth.lineTo(fx, fy - 19);
    cloth.closePath();
    const cup = new Path2D();
    cup.arc(fx, fy, 4.6, 0, Math.PI * 2);

    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 6.4;
    ctx.stroke(pole);
    ctx.stroke(cloth);
    ctx.lineWidth = 3.6;
    ctx.stroke(cup);
    ctx.fillStyle = ink.accent;
    ctx.fill(cloth);
    ctx.strokeStyle = DARK;
    ctx.lineWidth = 2;
    ctx.stroke(cloth);
    ctx.fillStyle = DARK;
    ctx.fill(cup);
    ctx.lineWidth = 2.6;
    ctx.stroke(pole);
  }
}
