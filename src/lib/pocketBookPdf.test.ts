import { describe, expect, it } from 'vitest';
import {
  CARD_H_IN,
  CARD_W_IN,
  ONE_SHEET_DPI,
  ONE_SHEET_IN_PER_YD,
  PRINT_DPI,
  USGA_MAX_IN_PER_YD,
  buildPocketEntries,
  imagesToLetterPdf,
  scaleForCard,
} from './pocketBookPdf';
import { YD } from './greenBook';
import type { GreenMap } from './greens';

function rectGreen(wideYd: number, deepYd: number): GreenMap {
  const w = wideYd * YD;
  const d = deepYd * YD;
  return {
    par: 4,
    outline: [
      [-w / 2, 0],
      [w / 2, 0],
      [w / 2, d],
      [-w / 2, d],
      [-w / 2, 0],
    ],
    grid: { u0: -w, v0: -5, step: 2, cols: 30, rows: 30, cm: new Array(900).fill(0) },
  };
}

describe('USGA Rule 4.3a Pocket Green Book', () => {
  it('keeps pocket card dimensions strictly inside the 4.25 × 7.00 in USGA limit', () => {
    expect(CARD_W_IN).toBeLessThanOrEqual(4.25);
    expect(CARD_H_IN).toBeLessThanOrEqual(7.0);
  });

  it('never exceeds 1:480 scale (5 yards <= 3/8 inch) on small or oversized greens', () => {
    for (const [w, d] of [
      [16, 20],
      [28, 34],
      [52, 58],
    ]) {
      const f = scaleForCard(rectGreen(w, d), 888, 816, PRINT_DPI);
      const fiveYardsIn = (5 * f.scale * YD) / PRINT_DPI;
      expect(fiveYardsIn).toBeLessThanOrEqual(5 * USGA_MAX_IN_PER_YD); // <= 0.375 in (3/8")
      expect(f.ratio).toBeGreaterThanOrEqual(480);

      const one = scaleForCard(rectGreen(w, d), 454, 406, ONE_SHEET_DPI, ONE_SHEET_IN_PER_YD);
      const oneFiveYardsIn = (5 * one.scale * YD) / ONE_SHEET_DPI;
      expect(oneFiveYardsIn).toBeLessThanOrEqual(5 * USGA_MAX_IN_PER_YD);
      expect(one.ratio).toBeGreaterThanOrEqual(480);
    }
  });

  it('collects all 18 holes and attaches saved scouting notes in one batch', () => {
    const entries = buildPocketEntries({
      courseId: 'builtin-strawberry',
      courseName: 'The Club at Strawberry Creek',
      set: null,
      holeCount: 18,
      pars: new Array(18).fill(4),
      greenNotes: { 'strawberry-creek::1': 'False front, stay below the hole' },
    });
    expect(entries).toHaveLength(18);
    expect(entries[0].heading).toBe('HOLE 1');
    expect(entries[0].note).toBe('False front, stay below the hole');
    expect(entries[17].heading).toBe('HOLE 18');
  });

  it('writes a valid PDF 1.4 binary with 8.5×11 Letter MediaBox [0 0 612 792]', () => {
    const pdf = imagesToLetterPdf([{ jpeg: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), width: 100, height: 100 }]);
    const text = new TextDecoder().decode(pdf);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('/MediaBox [0 0 612 792]');
    expect(text).toContain('/Count 1');
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
  });
});
