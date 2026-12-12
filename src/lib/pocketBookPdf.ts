import { SLOPE_BANDS, YD, boxOf, buildField, frontOf, offGreen, relief, yardMarks } from './greenBook';
import { greenNoteKey } from './greenNotes';
import { paintPage, toPx, type Frame, type Ink } from './greenPaint';
import { greenSize, inside, type GreenMap, type GreenSet } from './greens';
import { shortCourse } from './roundSummary';

/**
 * Printable USGA Rule 4.3a / NCAA tournament-legal Pocket Green Book generator.
 *
 * USGA Rule 4.3a / Interpretation 4.3a/1 limits printed green-reading materials to:
 *   1. Physical page size: at most 4.25 in × 7.00 in.
 *      Each 8.5" × 11" letter sheet holds a 2 × 2 grid of 4.00" × 5.20" pocket pages.
 *   2. Map scale: at most 1:480 (5 yards on the green <= 3/8 in = 0.375 in on paper, or 0.075 in/yd).
 *      We target 0.0733 in/yd (1:491, 5 yds = 0.367 in) and shrink further only if a massive green
 *      exceeds the map frame, so every single hole is strictly <= 1:480 even with 1% printer tolerance.
 */

export const PRINT_DPI = 240;
export const SHEET_W_IN = 8.5;
export const SHEET_H_IN = 11;
export const CARD_W_IN = 4.0;
export const CARD_H_IN = 5.2;

/** USGA legal ceiling is 0.075 in/yd (1:480). Target 0.07333 in/yd (~1:491) for printer safety margin. */
export const USGA_MAX_IN_PER_YD = 0.075;
export const TARGET_IN_PER_YD = 17.6 / PRINT_DPI; // 0.07333 in/yd = 17.6 px/yd at 240 DPI

const SHEET_W = Math.round(SHEET_W_IN * PRINT_DPI); // 2040 px
const SHEET_H = Math.round(SHEET_H_IN * PRINT_DPI); // 2640 px
const CARD_W = Math.round(CARD_W_IN * PRINT_DPI); // 960 px
const CARD_H = Math.round(CARD_H_IN * PRINT_DPI); // 1248 px
const MARGIN_X = Math.round(((SHEET_W_IN - CARD_W_IN * 2) / 2) * PRINT_DPI); // 60 px (0.25")
const MARGIN_Y = Math.round(((SHEET_H_IN - CARD_H_IN * 2) / 2) * PRINT_DPI); // 72 px (0.30")

const PAD_SIDE_M = 2.6;
const PAD_BACK_M = 1.5;
const PAD_FRONT_M = 2.3;

const PRINT_INK: Ink = {
  card: '#fdfcf8',
  ink: '#102d22',
  ink2: '#465e52',
  inkRgb: '16 45 34',
  accent: '#b5603a',
};

export type BookMode = 'usga' | 'g11';
export type BookLayout = 'sheet' | 'cards';

/** Single-sheet 18-hole layout: ~1:960 scale (0.0373 in/yd, well inside USGA's 0.075 in/yd 1:480 max). */
export const ONE_SHEET_DPI = 300;
export const ONE_SHEET_IN_PER_YD = 11.2 / ONE_SHEET_DPI; // 0.03733 in/yd (~1:964)

export interface PocketHoleEntry {
  /** Display heading, e.g. "HOLE 1" or "HOLE 10 · WHITE 1". */
  heading: string;
  par?: number;
  map?: GreenMap;
  note?: string;
}

/** Exact pixels-per-metre scale for a green inside a box of `maxW × maxH` pixels, strictly <= 1:480. */
export function scaleForCard(
  map: GreenMap,
  maxW: number,
  maxH: number,
  dpi = PRINT_DPI,
  targetInPerYd = TARGET_IN_PER_YD,
): Frame & { ratio: number } {
  const b = boxOf(map.outline);
  const wideM = b.u1 - b.u0 + 2 * PAD_SIDE_M;
  const tallM = b.v1 - b.v0 + PAD_BACK_M + PAD_FRONT_M;
  const maxLegalPxPerM = (Math.min(targetInPerYd, USGA_MAX_IN_PER_YD) * dpi) / YD;
  const fitPxPerM = Math.min(maxW / wideM, maxH / tallM);
  const scale = Math.min(maxLegalPxPerM, fitPxPerM);
  const inPerYd = (scale * YD) / dpi;
  const ratio = Math.round(36 / inPerYd);
  return {
    cw: Math.round(wideM * scale),
    ch: Math.round(tallM * scale),
    scale,
    uMid: (b.u0 + b.u1) / 2,
    vTop: b.v1 + PAD_BACK_M,
    ratio,
  };
}

/** Order all holes for the course: selected 18 on a 27-hole course, or every green in order. */
export function buildPocketEntries({
  courseId,
  courseName,
  set,
  holeCount = 18,
  pars,
  firstNine,
  secondNine,
  nineOnly,
  greenNotes,
}: {
  courseId?: string;
  courseName: string;
  set: GreenSet | null;
  holeCount?: number;
  pars?: number[];
  firstNine?: string;
  secondNine?: string;
  nineOnly?: boolean;
  greenNotes?: Record<string, string>;
}): PocketHoleEntry[] {
  const noteOf = (target: string | number) => {
    const k = greenNoteKey(courseId, courseName, target);
    return k ? greenNotes?.[k]?.trim() : undefined;
  };

  if (set) {
    const keys = Object.keys(set.greens);
    const hasNamed = keys.some((k) => /\D/.test(k));
    if (hasNamed && firstNine) {
      const nines = holeCount === 9 ? [firstNine] : [firstNine, secondNine].filter((x): x is string => !!x);
      const picked: PocketHoleEntry[] = [];
      nines.forEach((nine, ni) => {
        for (let i = 1; i <= 9; i++) {
          const key = `${nine} ${i}`;
          const map = set.greens[key];
          if (!map) continue;
          const holeNo = ni * 9 + i;
          picked.push({
            heading: `HOLE ${holeNo} · ${key.toUpperCase()}`,
            par: map.par,
            map,
            note: noteOf(key),
          });
        }
      });
      if (picked.length) return picked;
    }

    if (nineOnly && holeCount === 18 && keys.length === 9) {
      return Array.from({ length: 18 }, (_, idx) => {
        const base = (idx % 9) + 1;
        const key = String(base);
        const map = set.greens[key];
        return {
          heading: idx >= 9 ? `HOLE ${idx + 1} (GREEN ${base})` : `HOLE ${idx + 1}`,
          par: pars?.[idx] ?? map?.par,
          map,
          note: noteOf(key),
        };
      });
    }

    return keys.map((key) => {
      const map = set.greens[key];
      return {
        heading: /\D/.test(key) ? key.toUpperCase() : `HOLE ${key}`,
        par: map.par,
        map,
        note: noteOf(key),
      };
    });
  }

  return Array.from({ length: holeCount }, (_, i) => {
    const h = i + 1;
    const target = nineOnly ? ((h - 1) % 9) + 1 : h;
    return {
      heading: `HOLE ${h}`,
      par: pars?.[i],
      note: noteOf(target),
    };
  });
}

function howMuchIn(inches: number): string {
  const n = Math.round(Math.abs(inches));
  if (n < 12) return `${n} in`;
  const halves = Math.round(n / 6);
  const whole = Math.floor(halves / 2);
  return `${whole}${halves % 2 ? '½' : ''} ft`;
}

/** Strict G-11 green outline: 1-yd & 5-yd yardage grid + smooth perimeter + yardage ticks, zero slope data. */
function paintG11Outline(ctx: CanvasRenderingContext2D, map: GreenMap, f: Frame) {
  const front = frontOf(map.outline);
  const yd = f.scale * YD;
  const [fx, fy] = toPx(f, front[0], front[1]);

  ctx.fillStyle = PRINT_INK.card;
  ctx.fillRect(0, 0, f.cw, f.ch);

  for (const [alpha, every, width] of [
    [0.09, 1, 0.8],
    [0.22, 5, 1.15],
  ] as const) {
    const gap = yd * every;
    ctx.strokeStyle = `rgb(${PRINT_INK.inkRgb} / ${alpha})`;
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

  const ring = map.outline;
  const last = ring[ring.length - 1];
  const open = ring[0][0] === last[0] && ring[0][1] === last[1] ? ring.slice(0, -1) : ring;
  const pts = open.map(([u, v]) => toPx(f, u, v));
  const n = pts.length;
  const edge = new Path2D();
  edge.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n];
    const b = pts[i];
    const c = pts[(i + 1) % n];
    const d = pts[(i + 2) % n];
    edge.bezierCurveTo(
      b[0] + (c[0] - a[0]) / 6,
      b[1] + (c[1] - a[1]) / 6,
      c[0] - (d[0] - b[0]) / 6,
      c[1] - (d[1] - b[1]) / 6,
      c[0],
      c[1],
    );
  }
  edge.closePath();

  ctx.fillStyle = '#ffffff';
  ctx.fill(edge);
  ctx.strokeStyle = PRINT_INK.ink;
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.stroke(edge);

  ctx.font = '700 13px "Barlow Condensed", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  for (const m of yardMarks(map.outline)) {
    for (const side of [-1, 1] as const) {
      const [x, y] = toPx(f, side < 0 ? m.left : m.right, m.v);
      const tx = x + side * 10;
      const [gu, gv] = [f.uMid + (tx - f.cw / 2) / f.scale, f.vTop - y / f.scale];
      if (inside(map.outline, gu, gv)) continue;
      ctx.textAlign = side < 0 ? 'right' : 'left';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = PRINT_INK.card;
      ctx.strokeText(String(m.yards), tx, y);
      ctx.fillStyle = PRINT_INK.ink;
      ctx.fillText(String(m.yards), tx, y);
    }
  }

  ctx.beginPath();
  ctx.arc(fx, fy, 4.4, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = PRINT_INK.ink;
  ctx.lineWidth = 2;
  ctx.stroke();

  const out = offGreen(map.outline, front[0], front[1]);
  const reach = 10 + 16 * Math.abs(out[0]) + 5 * Math.abs(out[1]);
  ctx.font = '700 11px "Barlow Semi Condensed", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = PRINT_INK.ink2;
  ctx.fillText('FRONT', fx + out[0] * reach, fy - out[1] * reach);
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\n+/)) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    let cur = '';
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(next).width <= maxW || !cur) {
        cur = next;
      } else {
        out.push(cur);
        cur = w;
        if (out.length >= maxLines) break;
      }
    }
    if (cur && out.length < maxLines) out.push(cur);
    if (out.length >= maxLines) break;
  }
  return out.slice(0, maxLines);
}

function paintCoverCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  courseName: string,
  count: number,
  mode: BookMode,
  hasMaps: boolean,
  source?: string,
) {
  const pad = 44;
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = PRINT_INK.card;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.strokeStyle = `rgb(${PRINT_INK.inkRgb} / 0.24)`;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, CARD_W - 2, CARD_H - 2);

  // Top brand eyebrow
  ctx.fillStyle = PRINT_INK.accent;
  ctx.font = '700 22px "Barlow Semi Condensed", system-ui, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText('BREAK! · POCKET GREEN BOOK', pad, 42);

  // Course title (wrapped up to 2 lines)
  const title = (shortCourse(courseName) || courseName || 'Course Green Book').toUpperCase();
  ctx.fillStyle = PRINT_INK.ink;
  ctx.font = '800 58px "Barlow Condensed", system-ui, sans-serif';
  const titleLines = wrapLines(ctx, title, CARD_W - pad * 2, 2);
  titleLines.forEach((line, i) => ctx.fillText(line, pad, 82 + i * 60));

  const metaY = 82 + titleLines.length * 60 + 14;
  ctx.fillStyle = PRINT_INK.ink2;
  ctx.font = '700 24px "Barlow Semi Condensed", system-ui, sans-serif';
  const modeText = !hasMaps
    ? `${count} HOLES · SCOUTING NOTES`
    : mode === 'usga'
      ? `${count} GREENS · NCAA / USGA RULE 4.3a`
      : `${count} GREENS · USGA MLR G-11 OUTLINE`;
  ctx.fillText(modeText, pad, metaY);

  // Rule divider
  const divY = metaY + 46;
  ctx.strokeStyle = PRINT_INK.ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(pad, divY);
  ctx.lineTo(CARD_W - pad, divY);
  ctx.stroke();

  // USGA 1:480 Physical Scale Verification Gauge
  const gaugeY = divY + 34;
  ctx.fillStyle = PRINT_INK.ink;
  ctx.font = '700 22px "Barlow Semi Condensed", system-ui, sans-serif';
  ctx.fillText('USGA RULE 4.3a SCALE CHECK (PRINT AT 100%)', pad, gaugeY);

  const barY = gaugeY + 44;
  const fiveYdPx = Math.round(5 * TARGET_IN_PER_YD * PRINT_DPI); // 88 px = 0.367" <= 0.375" (3/8")
  const maxLegalPx = Math.round(5 * USGA_MAX_IN_PER_YD * PRINT_DPI); // 90 px = 0.375" (3/8")

  ctx.strokeStyle = PRINT_INK.ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(pad, barY - 10);
  ctx.lineTo(pad, barY + 10);
  ctx.moveTo(pad, barY);
  ctx.lineTo(pad + fiveYdPx, barY);
  ctx.moveTo(pad + fiveYdPx, barY - 10);
  ctx.lineTo(pad + fiveYdPx, barY + 10);
  ctx.stroke();

  ctx.fillStyle = PRINT_INK.ink;
  ctx.font = '700 22px "Barlow", system-ui, sans-serif';
  ctx.fillText('5 yds on map  ≤  3/8 in (1:480 max)', pad + maxLegalPx + 22, barY - 12);

  ctx.fillStyle = PRINT_INK.ink2;
  ctx.font = '500 20px "Barlow", system-ui, sans-serif';
  ctx.fillText('Card size: 4.00 × 5.20 in (under 4.25 × 7.00 in limit)', pad, barY + 26);

  // Slope legend (USGA Rule 4.3 mode)
  let nextY = barY + 76;
  if (hasMaps && mode === 'usga') {
    ctx.fillStyle = PRINT_INK.ink;
    ctx.font = '700 21px "Barlow Semi Condensed", system-ui, sans-serif';
    ctx.fillText('SLOPE, PERCENT (ARROWS RUN DOWNHILL)', pad, nextY);
    const stripY = nextY + 32;
    const sw = (CARD_W - pad * 2) / SLOPE_BANDS.length;
    SLOPE_BANDS.forEach((b, i) => {
      ctx.fillStyle = b.color;
      ctx.fillRect(pad + i * sw, stripY, sw - 2, 24);
      ctx.fillStyle = PRINT_INK.ink;
      ctx.font = '700 18px "Barlow Condensed", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.label, pad + i * sw + (sw - 2) / 2, stripY + 32);
    });
    ctx.textAlign = 'left';
    ctx.fillStyle = PRINT_INK.ink2;
    ctx.font = '500 19px "Barlow", system-ui, sans-serif';
    ctx.fillText('Grid lines = 1 yard (bold every 5). White lines = 3 in height.', pad, stripY + 64);
    nextY = stripY + 114;
  } else {
    ctx.fillStyle = PRINT_INK.ink2;
    ctx.font = '500 20px "Barlow", system-ui, sans-serif';
    const note =
      mode === 'g11'
        ? 'Blank 1-yard grid outlines with your own scouting notes — ready for handwritten reads under Model Local Rule G-11.'
        : 'Ruled pocket yardage cards with your pre-round green notes.';
    wrapLines(ctx, note, CARD_W - pad * 2, 3).forEach((l, i) => ctx.fillText(l, pad, nextY + i * 28));
    nextY += 104;
  }

  // Footer assembly instructions
  ctx.fillStyle = PRINT_INK.ink2;
  ctx.font = '600 19px "Barlow", system-ui, sans-serif';
  ctx.fillText('Print Actual Size (100%). Cut or fold along center ticks.', pad, CARD_H - 86);
  if (source && hasMaps) {
    ctx.font = '500 17px "Barlow", system-ui, sans-serif';
    ctx.fillText(`Elevation: ${source} & OpenStreetMap.`, pad, CARD_H - 54);
  }

  ctx.restore();
}

function paintHoleCard(ctx: CanvasRenderingContext2D, x: number, y: number, entry: PocketHoleEntry, mode: BookMode) {
  const pad = 36;
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = PRINT_INK.card;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.strokeStyle = `rgb(${PRINT_INK.inkRgb} / 0.22)`;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, CARD_W - 2, CARD_H - 2);

  // Header
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = PRINT_INK.ink;
  ctx.font = '800 44px "Barlow Condensed", system-ui, sans-serif';
  ctx.fillText(entry.heading, pad, 62);

  if (entry.par) {
    const hw = ctx.measureText(entry.heading).width;
    ctx.fillStyle = PRINT_INK.ink2;
    ctx.font = '700 25px "Barlow Semi Condensed", system-ui, sans-serif';
    ctx.fillText(`PAR ${entry.par}`, pad + hw + 16, 60);
  }

  if (entry.map) {
    const size = greenSize(entry.map);
    const field = buildField(entry.map);
    const { low, high } = relief(field, entry.map.outline);
    const fallIn = (high - low) / 0.0254;

    ctx.textAlign = 'right';
    ctx.fillStyle = PRINT_INK.ink2;
    ctx.font = '700 21px "Barlow Semi Condensed", system-ui, sans-serif';
    ctx.fillText(
      `${Math.round(size.deep)}×${Math.round(size.wide)} YD${mode === 'usga' ? ` · ${howMuchIn(fallIn)} FALL` : ''}`,
      CARD_W - pad,
      58,
    );

    ctx.strokeStyle = PRINT_INK.ink;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(pad, 78);
    ctx.lineTo(CARD_W - pad, 78);
    ctx.stroke();

    // Map box: 888 × 816 px (up to ~50 yds × 46 yds at 1:491 physical scale).
    // Paint in greenPaint's native ~11 px/yd coordinate space at 2× Retina resolution so arrows,
    // outlines, and yard numbers keep their exact book proportions when placed at 1:491 print size.
    const mapTop = 94;
    const mapMaxW = CARD_W - pad * 2;
    const mapMaxH = 816;
    const physFrame = scaleForCard(entry.map, mapMaxW, mapMaxH, PRINT_DPI);
    const logicalScale = 11 / YD;
    const k = logicalScale / physFrame.scale;
    const logicalFrame: Frame = {
      cw: Math.max(1, Math.round(physFrame.cw * k)),
      ch: Math.max(1, Math.round(physFrame.ch * k)),
      scale: logicalScale,
      uMid: physFrame.uMid,
      vTop: physFrame.vTop,
    };

    const dpr = 2.5;
    const sub = document.createElement('canvas');
    sub.width = Math.round(logicalFrame.cw * dpr);
    sub.height = Math.round(logicalFrame.ch * dpr);
    const subCtx = sub.getContext('2d');
    if (subCtx) {
      subCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (mode === 'g11') paintG11Outline(subCtx, entry.map, logicalFrame);
      else paintPage(subCtx, entry.map, field, logicalFrame, 'slope', PRINT_INK);
      const dx = Math.round((CARD_W - physFrame.cw) / 2);
      const dy = mapTop + Math.round((mapMaxH - physFrame.ch) / 2);
      ctx.drawImage(sub, dx, dy, physFrame.cw, physFrame.ch);
    }

    // Tiny exact scale stamp in bottom-right of map area
    ctx.textAlign = 'right';
    ctx.fillStyle = `rgb(${PRINT_INK.inkRgb} / 0.55)`;
    ctx.font = '600 16px "Barlow Semi Condensed", system-ui, sans-serif';
    ctx.fillText(`1:${physFrame.ratio}`, CARD_W - pad, mapTop + mapMaxH + 4);

    // Notes block at bottom (y = 930 .. 1218)
    paintNotesArea(ctx, pad, 932, CARD_W - pad * 2, 4, entry.note);
  } else {
    // Full-card ruled note sheet when course has no LiDAR outline yet
    ctx.strokeStyle = PRINT_INK.ink;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(pad, 78);
    ctx.lineTo(CARD_W - pad, 78);
    ctx.stroke();
    paintNotesArea(ctx, pad, 114, CARD_W - pad * 2, 14, entry.note);
  }

  ctx.restore();
}

function paintNotesArea(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  lineCount: number,
  note?: string,
) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PRINT_INK.accent;
  ctx.font = '700 18px "Barlow Semi Condensed", system-ui, sans-serif';
  ctx.fillText('NOTES', x, y + 14);

  const firstLineY = y + 60;
  const lineGap = 58;

  for (let i = 0; i < lineCount; i++) {
    const ly = firstLineY + i * lineGap;
    ctx.strokeStyle = `rgb(${PRINT_INK.inkRgb} / 0.18)`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, ly + 10);
    ctx.lineTo(x + w, ly + 10);
    ctx.stroke();
  }

  if (note?.trim()) {
    ctx.fillStyle = PRINT_INK.ink;
    ctx.font = '600 24px "Barlow", system-ui, sans-serif';
    const wrapped = wrapLines(ctx, note.trim(), w - 6, lineCount);
    wrapped.forEach((line, i) => {
      ctx.fillText(line, x + 2, firstLineY + i * lineGap);
    });
  }
}

function paintTrimMarks(ctx: CanvasRenderingContext2D) {
  const cx = SHEET_W / 2;
  const cy = SHEET_H / 2;
  ctx.save();
  ctx.strokeStyle = 'rgba(16, 45, 34, 0.32)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([10, 10]);
  ctx.beginPath();
  ctx.moveTo(cx, 16);
  ctx.lineTo(cx, SHEET_H - 16);
  ctx.moveTo(16, cy);
  ctx.lineTo(SHEET_W - 16, cy);
  ctx.stroke();
  ctx.restore();
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] ?? '';
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/**
 * Minimal, dependency-free PDF 1.4 writer that embeds full-sheet JPEG images at exact 8.5" × 11"
 * (612 × 792 PostScript points) so printers output true 1:1 physical dimensions.
 */
export function imagesToLetterPdf(pages: { jpeg: Uint8Array; width: number; height: number }[]): Uint8Array {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let size = 0;

  const push = (b: Uint8Array) => {
    chunks.push(b);
    size += b.byteLength;
  };
  const pushStr = (s: string) => push(enc.encode(s));

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  // 1: Catalog, 2: Pages
  const pageObjIds = pages.map((_, i) => 3 + i * 3);
  offsets[1] = size;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets[2] = size;
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`);

  pages.forEach((p, i) => {
    const pageId = 3 + i * 3;
    const contentId = pageId + 1;
    const imgId = pageId + 2;

    offsets[pageId] = size;
    pushStr(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`,
    );

    const stream = 'q 612 0 0 792 0 0 cm /Im0 Do Q\n';
    offsets[contentId] = size;
    pushStr(`${contentId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}endstream\nendobj\n`);

    offsets[imgId] = size;
    pushStr(
      `${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.byteLength} >>\nstream\n`,
    );
    push(p.jpeg);
    pushStr('\nendstream\nendobj\n');
  });

  const totalObjs = 3 + pages.length * 3;
  const xrefAt = size;
  pushStr(`xref\n0 ${totalObjs}\n0000000000 65535 f \n`);
  for (let id = 1; id < totalObjs; id++) {
    pushStr(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`);

  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

const FACES = [
  '800 44px "Barlow Condensed"',
  '700 22px "Barlow Semi Condensed"',
  '600 24px "Barlow"',
];

const ONE_W = Math.round(SHEET_W_IN * ONE_SHEET_DPI); // 2550 px
const ONE_H = Math.round(SHEET_H_IN * ONE_SHEET_DPI); // 3300 px

function shortHoleHeading(heading: string): string {
  // "HOLE 1" -> "1", "HOLE 10 · WHITE 1" -> "10 · WHITE 1"
  return heading.replace(/^HOLE\s+/i, '');
}

function paintCompactHoleCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  entry: PocketHoleEntry,
  mode: BookMode,
) {
  const pad = 18;
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = PRINT_INK.card;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = `rgb(${PRINT_INK.inkRgb} / 0.24)`;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(0.8, 0.8, w - 1.6, h - 1.6);

  // Header strip
  const label = shortHoleHeading(entry.heading);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = PRINT_INK.ink;
  ctx.font = '800 32px "Barlow Condensed", system-ui, sans-serif';
  ctx.fillText(label, pad, 36);

  if (entry.par) {
    const lw = ctx.measureText(label).width;
    ctx.fillStyle = PRINT_INK.ink2;
    ctx.font = '700 19px "Barlow Semi Condensed", system-ui, sans-serif';
    ctx.fillText(`PAR ${entry.par}`, pad + lw + 10, 35);
  }

  if (entry.map) {
    const size = greenSize(entry.map);
    const field = buildField(entry.map);
    const { low, high } = relief(field, entry.map.outline);
    const fallIn = (high - low) / 0.0254;

    ctx.textAlign = 'right';
    ctx.fillStyle = PRINT_INK.ink2;
    ctx.font = '700 18px "Barlow Semi Condensed", system-ui, sans-serif';
    ctx.fillText(
      `${Math.round(size.deep)}×${Math.round(size.wide)} YD${mode === 'usga' ? ` · ${howMuchIn(fallIn)}` : ''}`,
      w - pad,
      35,
    );

    ctx.strokeStyle = PRINT_INK.ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(pad, 47);
    ctx.lineTo(w - pad, 47);
    ctx.stroke();

    // Left: Green map (454 × 406 px)
    const mapX = 8;
    const mapY = 54;
    const mapMaxW = 454;
    const mapMaxH = h - 62;
    const physFrame = scaleForCard(entry.map, mapMaxW, mapMaxH, ONE_SHEET_DPI, ONE_SHEET_IN_PER_YD);
    const logicalScale = 9.4 / YD;
    const k = logicalScale / physFrame.scale;
    const logicalFrame: Frame = {
      cw: Math.max(1, Math.round(physFrame.cw * k)),
      ch: Math.max(1, Math.round(physFrame.ch * k)),
      scale: logicalScale,
      uMid: physFrame.uMid,
      vTop: physFrame.vTop,
    };

    const dpr = 2.4;
    const sub = document.createElement('canvas');
    sub.width = Math.round(logicalFrame.cw * dpr);
    sub.height = Math.round(logicalFrame.ch * dpr);
    const subCtx = sub.getContext('2d');
    if (subCtx) {
      subCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (mode === 'g11') paintG11Outline(subCtx, entry.map, logicalFrame);
      else paintPage(subCtx, entry.map, field, logicalFrame, 'slope', PRINT_INK);
      const dx = mapX + Math.round((mapMaxW - physFrame.cw) / 2);
      const dy = mapY + Math.round((mapMaxH - physFrame.ch) / 2);
      ctx.drawImage(sub, dx, dy, physFrame.cw, physFrame.ch);
    }

    // Subtle vertical separator between green and notes
    const noteX = 472;
    const noteW = w - noteX - pad;
    ctx.strokeStyle = `rgb(${PRINT_INK.inkRgb} / 0.12)`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(noteX - 10, 56);
    ctx.lineTo(noteX - 10, h - 12);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = PRINT_INK.accent;
    ctx.font = '700 15px "Barlow Semi Condensed", system-ui, sans-serif';
    ctx.fillText('NOTES', noteX, 72);

    ctx.textAlign = 'right';
    ctx.fillStyle = `rgb(${PRINT_INK.inkRgb} / 0.5)`;
    ctx.font = '600 14px "Barlow Semi Condensed", system-ui, sans-serif';
    ctx.fillText(`1:${physFrame.ratio}`, w - pad, 72);

    const lineCount = 6;
    const firstY = 114;
    const gap = 54;
    for (let i = 0; i < lineCount; i++) {
      const ly = firstY + i * gap;
      ctx.strokeStyle = `rgb(${PRINT_INK.inkRgb} / 0.17)`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(noteX, ly + 8);
      ctx.lineTo(noteX + noteW, ly + 8);
      ctx.stroke();
    }

    if (entry.note?.trim()) {
      ctx.textAlign = 'left';
      ctx.fillStyle = PRINT_INK.ink;
      ctx.font = '600 19.5px "Barlow", system-ui, sans-serif';
      wrapLines(ctx, entry.note.trim(), noteW - 2, lineCount).forEach((line, i) => {
        ctx.fillText(line, noteX, firstY + i * gap);
      });
    }
  } else {
    ctx.strokeStyle = PRINT_INK.ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(pad, 47);
    ctx.lineTo(w - pad, 47);
    ctx.stroke();

    const lineCount = 6;
    const firstY = 104;
    const gap = 56;
    const noteW = w - pad * 2;
    for (let i = 0; i < lineCount; i++) {
      const ly = firstY + i * gap;
      ctx.strokeStyle = `rgb(${PRINT_INK.inkRgb} / 0.17)`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(pad, ly + 8);
      ctx.lineTo(pad + noteW, ly + 8);
      ctx.stroke();
    }
    if (entry.note?.trim()) {
      ctx.textAlign = 'left';
      ctx.fillStyle = PRINT_INK.ink;
      ctx.font = '600 21px "Barlow", system-ui, sans-serif';
      wrapLines(ctx, entry.note.trim(), noteW - 4, lineCount).forEach((line, i) => {
        ctx.fillText(line, pad, firstY + i * gap);
      });
    }
  }

  ctx.restore();
}

function paintOneSheetPage(
  entries: PocketHoleEntry[],
  courseName: string,
  totalCount: number,
  mode: BookMode,
  hasMaps: boolean,
  source?: string,
  pageIndex = 0,
): { jpeg: Uint8Array; width: number; height: number } {
  const sheet = document.createElement('canvas');
  sheet.width = ONE_W;
  sheet.height = ONE_H;
  const ctx = sheet.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, ONE_W, ONE_H);

  const colW = 780;
  const colX = [42, 885, 1728];
  const cellH = 472;

  // Tri-fold & half-fold dashed guide lines (exact 1/3, 2/3 vertical + 1/2 horizontal)
  ctx.save();
  ctx.strokeStyle = 'rgba(16, 45, 34, 0.28)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([10, 10]);
  ctx.beginPath();
  ctx.moveTo(850, 16);
  ctx.lineTo(850, ONE_H - 16);
  ctx.moveTo(1700, 16);
  ctx.lineTo(1700, ONE_H - 16);
  ctx.moveTo(16, 1650);
  ctx.lineTo(ONE_W - 16, 1650);
  ctx.stroke();
  ctx.restore();

  // Top 3-panel header (sits inside the 3 vertical fold panels so folds never crease mid-block)
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = PRINT_INK.accent;
  ctx.font = '700 17px "Barlow Semi Condensed", system-ui, sans-serif';
  ctx.fillText('BREAK! · 1-PAGE POCKET GREEN SHEET', colX[0], 38);

  const rawTitle = (shortCourse(courseName) || courseName || 'Course Green Sheet').toUpperCase();
  ctx.fillStyle = PRINT_INK.ink;
  ctx.font = '800 42px "Barlow Condensed", system-ui, sans-serif';
  const fittedTitle = wrapLines(ctx, rawTitle, colW, 1)[0] ?? rawTitle;
  ctx.fillText(fittedTitle, colX[0], 60);

  ctx.fillStyle = PRINT_INK.ink2;
  ctx.font = '700 18px "Barlow Semi Condensed", system-ui, sans-serif';
  const modeLabel = !hasMaps
    ? `${totalCount} HOLES · SCOUTING NOTES`
    : mode === 'usga'
      ? `${totalCount} GREENS · NCAA / USGA RULE 4.3a`
      : `${totalCount} GREENS · USGA MLR G-11 OUTLINE`;
  ctx.fillText(pageIndex > 0 ? `${modeLabel} (PART ${pageIndex + 1})` : modeLabel, colX[0], 108);

  // Middle header panel: Slope legend
  if (hasMaps && mode === 'usga') {
    ctx.fillStyle = PRINT_INK.ink;
    ctx.font = '700 17px "Barlow Semi Condensed", system-ui, sans-serif';
    ctx.fillText('SLOPE % (ARROWS DOWNHILL · WHITE LINES = 3")', colX[1], 40);
    const sw = colW / SLOPE_BANDS.length;
    SLOPE_BANDS.forEach((b, i) => {
      ctx.fillStyle = b.color;
      ctx.fillRect(colX[1] + i * sw, 68, sw - 3, 22);
      ctx.fillStyle = PRINT_INK.ink;
      ctx.font = '700 16px "Barlow Condensed", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.label, colX[1] + i * sw + (sw - 3) / 2, 95);
    });
    ctx.textAlign = 'left';
    ctx.fillStyle = PRINT_INK.ink2;
    ctx.font = '500 16px "Barlow", system-ui, sans-serif';
    ctx.fillText('Grid = 1 yd (bold every 5 yds) · Front circle = front edge', colX[1], 116);
  } else {
    ctx.fillStyle = PRINT_INK.ink;
    ctx.font = '700 18px "Barlow Semi Condensed", system-ui, sans-serif';
    ctx.fillText(mode === 'g11' ? 'MODEL LOCAL RULE G-11 EDITION' : 'POCKET HOLE NOTES', colX[1], 48);
    ctx.fillStyle = PRINT_INK.ink2;
    ctx.font = '500 17px "Barlow", system-ui, sans-serif';
    ctx.fillText('1-yd & 5-yd grid outlines with your personal notes.', colX[1], 78);
  }

  // Right header panel: USGA Scale Check Bar + Fold guide
  ctx.fillStyle = PRINT_INK.ink;
  ctx.font = '700 17px "Barlow Semi Condensed", system-ui, sans-serif';
  ctx.fillText('USGA RULE 4.3a SCALE CHECK (PRINT 100%)', colX[2], 40);

  const fiveYdPx = Math.round(5 * ONE_SHEET_IN_PER_YD * ONE_SHEET_DPI); // 56 px = 0.187"
  const maxLegalPx = Math.round(5 * USGA_MAX_IN_PER_YD * ONE_SHEET_DPI); // 112.5 px = 0.375" (3/8")
  const barY = 80;
  ctx.strokeStyle = PRINT_INK.ink;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(colX[2], barY - 8);
  ctx.lineTo(colX[2], barY + 8);
  ctx.moveTo(colX[2], barY);
  ctx.lineTo(colX[2] + fiveYdPx, barY);
  ctx.moveTo(colX[2] + fiveYdPx, barY - 8);
  ctx.lineTo(colX[2] + fiveYdPx, barY + 8);
  ctx.stroke();

  ctx.fillStyle = PRINT_INK.ink;
  ctx.font = '700 17px "Barlow", system-ui, sans-serif';
  ctx.fillText('5 yds (≤ 3/8 in max · 1:964 scale)', colX[2] + fiveYdPx + 16, barY - 10);

  // Small tick showing the 3/8" maximum ceiling for official inspection
  ctx.strokeStyle = `rgb(${PRINT_INK.inkRgb} / 0.35)`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(colX[2], barY + 14);
  ctx.lineTo(colX[2] + maxLegalPx, barY + 14);
  ctx.moveTo(colX[2] + maxLegalPx, barY + 9);
  ctx.lineTo(colX[2] + maxLegalPx, barY + 19);
  ctx.stroke();

  ctx.fillStyle = PRINT_INK.ink2;
  ctx.font = '500 16px "Barlow", system-ui, sans-serif';
  ctx.fillText('Fold in half + tri-fold → 2.8 × 5.5 in pocket sheet', colX[2], 112);

  // 18 holes in 6 rows × 3 cols: Rows 0..2 above y=1650 fold (Front 9), Rows 3..5 below y=1650 fold (Back 9)
  const rowY = [156, 640, 1124, 1686, 2170, 2654];
  entries.forEach((entry, idx) => {
    const r = Math.floor(idx / 3);
    const c = idx % 3;
    if (r >= 6) return;
    paintCompactHoleCell(ctx, colX[c], rowY[r], colW, cellH, entry, mode);
  });

  // Footer below row 5
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PRINT_INK.ink2;
  ctx.font = '600 16px "Barlow", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('FRONT 9 TOP HALF · BACK 9 BOTTOM HALF · PRINT AT ACTUAL SIZE (100%)', colX[0], 3206);
  if (source && hasMaps) {
    ctx.textAlign = 'right';
    ctx.fillText(`${source} & OpenStreetMap · Paper sheet legal under USGA Rule 4.3a (< 4.25 × 7 in folded)`, colX[2] + colW, 3206);
  }

  return {
    jpeg: dataUrlToBytes(sheet.toDataURL('image/jpeg', 0.93)),
    width: ONE_W,
    height: ONE_H,
  };
}

/** Render all greens onto 1 single 8.5" × 11" sheet (default) or 2×2 pocket cards and return PDF bytes. */
export async function generatePocketGreenBookPdf({
  courseId,
  courseName,
  set,
  holeCount = 18,
  pars,
  firstNine,
  secondNine,
  nineOnly,
  greenNotes,
  mode = 'usga',
  layout = 'sheet',
}: {
  courseId?: string;
  courseName: string;
  set: GreenSet | null;
  holeCount?: number;
  pars?: number[];
  firstNine?: string;
  secondNine?: string;
  nineOnly?: boolean;
  greenNotes?: Record<string, string>;
  mode?: BookMode;
  layout?: BookLayout;
}): Promise<{ pdf: Uint8Array; filename: string; holeCount: number; sheetCount: number }> {
  if (typeof document !== 'undefined' && document.fonts) {
    await Promise.all(FACES.map((f) => document.fonts.load(f).catch(() => null)));
  }

  const entries = buildPocketEntries({
    courseId,
    courseName,
    set,
    holeCount,
    pars,
    firstNine,
    secondNine,
    nineOnly,
    greenNotes,
  });

  const pages: { jpeg: Uint8Array; width: number; height: number }[] = [];

  if (layout === 'sheet') {
    const pageCount = Math.max(1, Math.ceil(entries.length / 18));
    for (let p = 0; p < pageCount; p++) {
      if (p > 0) await new Promise((r) => setTimeout(r, 0));
      const slice = entries.slice(p * 18, (p + 1) * 18);
      pages.push(paintOneSheetPage(slice, courseName, entries.length, mode, !!set, set?.source, p));
    }
  } else {
    // Card 0 is the Cover + USGA Scale Check; Cards 1..N are all holes in order (4 per sheet).
    const totalCards = 1 + entries.length;
    const sheetCount = Math.ceil(totalCards / 4);
    const slots: [number, number][] = [
      [MARGIN_X, MARGIN_Y],
      [MARGIN_X + CARD_W, MARGIN_Y],
      [MARGIN_X, MARGIN_Y + CARD_H],
      [MARGIN_X + CARD_W, MARGIN_Y + CARD_H],
    ];

    for (let s = 0; s < sheetCount; s++) {
      if (s > 0) await new Promise((r) => setTimeout(r, 0));
      const sheet = document.createElement('canvas');
      sheet.width = SHEET_W;
      sheet.height = SHEET_H;
      const ctx = sheet.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, SHEET_W, SHEET_H);

      for (let slot = 0; slot < 4; slot++) {
        const idx = s * 4 + slot;
        if (idx >= totalCards) break;
        const [sx, sy] = slots[slot];
        if (idx === 0) {
          paintCoverCard(ctx, sx, sy, courseName, entries.length, mode, !!set, set?.source);
        } else {
          paintHoleCard(ctx, sx, sy, entries[idx - 1], mode);
        }
      }

      paintTrimMarks(ctx);
      const jpeg = dataUrlToBytes(sheet.toDataURL('image/jpeg', 0.92));
      pages.push({ jpeg, width: SHEET_W, height: SHEET_H });
    }
  }

  const slug = (shortCourse(courseName) || courseName || 'course')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const kind = layout === 'sheet' ? '1page' : 'book';
  const suffix = !set ? `notes-${kind}` : mode === 'g11' ? `g11-${kind}` : `greens-${kind}`;
  return {
    pdf: imagesToLetterPdf(pages),
    filename: `${slug || 'break'}-${suffix}.pdf`,
    holeCount: entries.length,
    sheetCount: pages.length,
  };
}

export function downloadPdfBytes(pdf: Uint8Array, filename: string) {
  const blob = new Blob([pdf as unknown as BlobPart], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15_000);
}
