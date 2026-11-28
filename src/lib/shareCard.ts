import { fmtWeekdayLong, signed } from './format';
import { shotLine, type Moment } from './highlights';
import { holeSG } from './sg';
import { courseLabel, holesPlayed, type Stats } from './stats';
import { bleedsIn } from './bleed';
import { holeVsPar, holedOut, type Round } from './types';

/**
 * The round as one picture to send: who, where, the three numbers, and the whole card hole by
 * hole, so nobody gets "holes 1 to 15". It looks like the round page in the app. The link that
 * goes with it opens everything else.
 */
const W = 1080;
const PAD = 64;
const RIGHT = W - PAD;

const INK = '#14392b';
const INK2 = '#4d6558';
const INK3 = '#8c9a92';
const PAPER = '#f2efe6';
const LINE = 'rgba(20, 57, 43, 0.14)';
const RED = '#a52a1f';
const GOOD = '#1f7a4d';
const COPPER = '#b5603a';

const DISPLAY = '"Barlow Condensed", "Arial Narrow", sans-serif';
const LABEL = '"Barlow Semi Condensed", "Arial Narrow", sans-serif';
const BODY = 'Barlow, system-ui, sans-serif';

const HOLE_ROW = 52;
const BAND_ROW = 56;

/** The faces the card draws with. Loaded on the round page, so they are ready before Share is tapped. */
export function warmCardFonts() {
  if (!document.fonts?.load) return;
  for (const f of [`900 64px ${DISPLAY}`, `800 30px ${DISPLAY}`, `700 30px ${DISPLAY}`, `700 22px ${LABEL}`, `500 26px ${BODY}`, `600 26px ${BODY}`])
    void document.fonts.load(f);
}

interface Pen {
  c: CanvasRenderingContext2D;
  y: number;
}

function text(p: Pen, s: string, x: number, font: string, color: string, align: CanvasTextAlign = 'left', track = 0) {
  const { c } = p;
  c.fillStyle = color;
  c.font = font;
  c.textBaseline = 'alphabetic';
  if (!track) {
    c.textAlign = align;
    c.fillText(s, x, p.y);
    return c.measureText(s).width;
  }
  // Canvas letter-spacing is not everywhere yet, so tracked labels go a glyph at a time.
  c.textAlign = 'left';
  const chars = [...s];
  const width = chars.reduce((n, ch) => n + c.measureText(ch).width + track, -track);
  let cx = align === 'right' ? x - width : align === 'center' ? x - width / 2 : x;
  for (const ch of chars) {
    c.fillText(ch, cx, p.y);
    cx += c.measureText(ch).width + track;
  }
  return width;
}

function rule(p: Pen, color: string, weight: number) {
  p.c.strokeStyle = color;
  p.c.lineWidth = weight;
  p.c.beginPath();
  p.c.moveTo(PAD, p.y);
  p.c.lineTo(RIGHT, p.y);
  p.c.stroke();
}

const label = (p: Pen, s: string, x: number, align: CanvasTextAlign = 'left', color = INK2) =>
  text(p, s.toUpperCase(), x, `700 20px ${LABEL}`, color, align, 2);

const toPar = (n: number) => (n === 0 ? 'E' : n > 0 ? `+${n}` : String(n));

/** Red only once a hole lost half a stroke, the same line the round page draws. */
const holeTone = (v: number) => (v >= 0.005 ? GOOD : v <= -0.5 ? RED : INK);
const sumTone = (v: number) => (v >= 0.005 ? GOOD : v <= -0.005 ? RED : INK);

/** Circles under par, boxes over, one ring per stroke up to three, around the score. */
function scoreMark(p: Pen, strokes: number, vs: number | undefined, cx: number) {
  const { c } = p;
  text(p, String(strokes), cx, `800 30px ${DISPLAY}`, INK, 'center');
  if (vs === undefined || vs === 0) return;
  const rings = Math.min(Math.abs(vs), 3);
  const cy = p.y - 11;
  c.strokeStyle = INK;
  c.lineWidth = 2.5;
  for (let i = 0; i < rings; i++) {
    const r = 19 + i * 6;
    c.beginPath();
    if (vs < 0) c.arc(cx, cy, r, 0, Math.PI * 2);
    else c.rect(cx - r, cy - r, r * 2, r * 2);
    c.stroke();
  }
}

export interface CardInput {
  round: Round;
  stats: Stats;
  baseline: [number, number][];
  putter?: string;
  /** The shot the round page crowns. */
  shot?: Moment | null;
}

export function drawRoundSheet({ round, stats: s, baseline, putter, shot = null }: CardInput): HTMLCanvasElement {
  const holes = round.holes.filter((h) => h.putts.length || h.strokes !== undefined || holedOut(h));
  const sgOf = (h: Round['holes'][number]) =>
    h.putts.length
      ? holeSG(
          baseline,
          h.putts.map((x) => x.d),
          h.putts.length,
        )
      : null;
  const scored = holes.filter((h) => holeVsPar(h) !== undefined);
  const roundToPar = scored.reduce((n, h) => n + holeVsPar(h)!, 0);
  const bled = bleedsIn(round).reduce((n, b) => n + b.shots, 0);
  const star = shot;
  const bands =
    round.holeCount > 9
      ? [
          { label: 'Out', from: 1, to: 9 },
          { label: 'In', from: 10, to: 18 },
          { label: 'Total', from: 1, to: round.holeCount },
        ]
      : [{ label: 'Total', from: 1, to: round.holeCount }];

  // A canvas cannot be resized once anything is on it, so the height is added up first.
  const h = 600 + 70 + holes.length * HOLE_ROW + bands.length * BAND_ROW + (star ? 120 : 0) + 110;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = h;
  const c = canvas.getContext('2d')!;
  const p: Pen = { c, y: 0 };
  c.fillStyle = PAPER;
  c.fillRect(0, 0, W, h);

  p.y = 112;
  const word = text(p, 'BREAK', PAD, `900 64px ${DISPLAY}`, INK);
  text(p, '!', PAD + word + 2, `900 64px ${DISPLAY}`, COPPER);
  label(p, 'Putting scorecard', RIGHT, 'right');
  p.y += 30;
  rule(p, INK, 4);

  p.y += 88;
  const course = (round.course || (round.practice ? 'Practice round' : courseLabel(round)) || 'Your round').toUpperCase();
  c.font = `900 66px ${DISPLAY}`;
  let title = course;
  while (c.measureText(title).width > RIGHT - PAD && title.length > 4) title = `${title.slice(0, -2).trimEnd()}…`;
  text(p, title, PAD, `900 66px ${DISPLAY}`, INK);
  p.y += 46;
  text(
    p,
    [fmtWeekdayLong(round.date), putter, `${holesPlayed(round)} holes`, round.competitive ? 'Tournament' : null]
      .filter(Boolean)
      .join('  ·  '),
    PAD,
    `500 26px ${BODY}`,
    INK2,
  );

  // The three numbers, the same three the round page leads with.
  p.y += 150;
  const cols = [PAD, PAD + 330, PAD + 600];
  const scoreW = text(p, round.score != null ? String(round.score) : '--', cols[0], `900 124px ${DISPLAY}`, INK);
  if (scored.length) text(p, toPar(roundToPar), cols[0] + scoreW + 12, `800 40px ${DISPLAY}`, INK2);
  text(p, String(s.totalPutts), cols[1], `900 124px ${DISPLAY}`, INK);
  text(p, signed(s.sg), cols[2], `900 124px ${DISPLAY}`, sumTone(s.sg));
  p.y += 40;
  label(p, 'Score', cols[0]);
  label(p, 'Putts', cols[1]);
  label(p, 'Gained vs tour', cols[2]);

  p.y += 58;
  text(
    p,
    [`One-putts ${s.onePutts}`, `Three-putts ${s.threePlus}`, bled ? `Bled ${bled}` : null].filter(Boolean).join('   ·   '),
    PAD,
    `600 26px ${BODY}`,
    INK,
  );

  // The card.
  const X = { hole: PAD, par: PAD + 62, seq: PAD + 116, score: RIGHT - 330, n: RIGHT - 225, sg: RIGHT - 92, tot: RIGHT };
  p.y += 74;
  label(p, '#', X.hole);
  label(p, 'Par', X.par);
  label(p, 'Putts, ft', X.seq);
  label(p, 'Score', X.score, 'center');
  label(p, 'Putts', X.n, 'right');
  label(p, 'Gained', X.sg, 'right');
  label(p, 'Total', X.tot, 'right');
  p.y += 18;
  rule(p, INK, 3);

  let carried = 0;
  for (const hole of holes) {
    const vs = holeVsPar(hole);
    if (vs !== undefined) carried += vs;
    const g = sgOf(hole);
    const seq = hole.putts.length ? hole.putts.map((x) => x.d).join(' · ') : holedOut(hole) ? 'chipped in' : '--';
    p.y += HOLE_ROW - 14;
    text(p, String(hole.hole), X.hole, `800 32px ${DISPLAY}`, INK);
    text(p, hole.par != null ? String(hole.par) : '', X.par, `600 24px ${BODY}`, INK2);
    text(p, seq, X.seq, `700 30px ${DISPLAY}`, INK);
    if (hole.strokes != null) scoreMark(p, hole.strokes, vs, X.score);
    text(p, hole.putts.length ? String(hole.putts.length) : '', X.n, `800 30px ${DISPLAY}`, INK, 'right');
    text(p, g === null ? '' : signed(g), X.sg, `700 28px ${DISPLAY}`, g === null ? INK3 : holeTone(g), 'right');
    text(p, vs === undefined ? '' : toPar(carried), X.tot, `600 24px ${DISPLAY}`, INK2, 'right');
    p.y += 14;
    rule(p, LINE, 1.5);
  }

  for (const band of bands) {
    const inBand = holes.filter((x) => x.hole >= band.from && x.hole <= band.to);
    const par = inBand.reduce((n, x) => n + (x.strokes !== undefined ? (x.par ?? 0) : 0), 0);
    const strokes = inBand.reduce((n, x) => n + (x.strokes ?? 0), 0);
    const putts = inBand.reduce((n, x) => n + x.putts.length, 0);
    const rel = inBand.reduce((n, x) => n + (holeVsPar(x) ?? 0), 0);
    const bandSg = inBand.reduce((n, x) => n + (sgOf(x) ?? 0), 0);
    const total = band.label === 'Total';
    if (total) {
      rule(p, INK, 3);
    }
    p.y += BAND_ROW - 16;
    text(p, par ? String(par) : '', X.par, `600 24px ${BODY}`, INK2);
    label(p, band.label, X.seq, 'left', INK);
    text(p, strokes ? String(strokes) : '', X.score, `800 32px ${DISPLAY}`, INK, 'center');
    text(p, String(putts || ''), X.n, `800 32px ${DISPLAY}`, INK, 'right');
    text(p, signed(bandSg), X.sg, `800 30px ${DISPLAY}`, sumTone(bandSg), 'right');
    text(p, rel || strokes ? toPar(rel) : '', X.tot, `700 26px ${DISPLAY}`, INK2, 'right');
    p.y += 16;
    rule(p, total ? INK : LINE, total ? 3 : 1.5);
  }

  if (star) {
    p.y += 70;
    label(p, 'Shot of the round', PAD, 'left', COPPER);
    p.y += 42;
    text(p, shotLine(star).split('. ')[0], PAD, `800 36px ${DISPLAY}`, INK);
    const value = star.kept ? `${star.kept.holes} holes` : star.kind === 'chipin' ? '' : signed(star.gained);
    text(p, value, RIGHT, `800 36px ${DISPLAY}`, star.kept ? COPPER : GOOD, 'right');
  }

  p.y += 74;
  text(p, 'Gained is strokes against what tour takes from your first putt.', PAD, `500 22px ${BODY}`, INK2);
  p.y += 40;
  text(p, 'break.conorfayard.com', PAD, `600 22px ${BODY}`, INK3);

  return canvas;
}

/**
 * Synchronous on purpose. iOS drops the user gesture if anything is awaited before share is
 * called, and canvas.toBlob is a callback, so the PNG is decoded out of a data URL instead.
 */
export function pngFile(canvas: HTMLCanvasElement, name: string): File {
  const url = canvas.toDataURL('image/png');
  const binary = atob(url.slice(url.indexOf(',') + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new File([bytes], name, { type: 'image/png' });
}
