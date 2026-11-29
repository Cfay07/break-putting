import { describe, expect, it } from 'vitest';
import { strokeFaults, strokeJudged } from './form';
import { isClean, strokeSaved, tapClean, tapFault } from './strokeTap';
import type { Putt } from './types';

const apply = (p: Partial<Putt>, patch: Partial<Putt>) => ({ ...p, ...patch });

describe('tagging the stroke', () => {
  it('saves every part as fine on Clean, middle of the face included', () => {
    const p = apply({ d: 12 }, tapClean({ d: 12 }));
    expect(p).toMatchObject({ strike: 'centre', push: false, pull: false, decel: false, accel: false, uncommitted: false, executionAssessed: true });
    expect(isClean(p)).toBe(true);
    expect(strokeSaved(p)).toBe('Saved: clean. Middle of the face, on line, smooth pace, committed.');
  });

  it('takes Clean back to not checked on a second tap', () => {
    const p = apply(apply({ d: 12 }, tapClean({ d: 12 })), tapClean(apply({ d: 12 }, tapClean({ d: 12 }))));
    expect(p.executionAssessed).toBeUndefined();
    expect(p.strike).toBeUndefined();
    expect(strokeSaved(p)).toBeNull();
  });

  it('saves one fault in one tap with the rest as fine, and Form reads it the same way', () => {
    const p = apply({ d: 12 }, tapFault({ d: 12 }, 'push')) as Putt;
    expect(p).toMatchObject({ push: true, pull: false, strike: 'centre', uncommitted: false, executionAssessed: true });
    expect(strokeJudged(p)).toBe(true);
    expect(strokeFaults(p)).toEqual(['pushed']);
    expect(strokeSaved(p)).toBe('Saved: pushed. Middle of the face, smooth pace, committed.');
  });

  it('keeps earlier faults when another is tapped, and swaps opposites', () => {
    let p: Partial<Putt> = { d: 9 };
    p = apply(p, tapFault(p, 'toe'));
    p = apply(p, tapFault(p, 'decel'));
    p = apply(p, tapFault(p, 'accel'));
    expect(p).toMatchObject({ strike: 'toe', decel: false, accel: true });
    expect(strokeFaults(p as Putt)).toEqual(['accel', 'toe']);
    p = apply(p, tapFault(p, 'heel'));
    expect(p.strike).toBe('heel');
  });

  it('untaps a fault back to fine, which leaves a clean, checked stroke', () => {
    let p: Partial<Putt> = { d: 9 };
    p = apply(p, tapFault(p, 'uncommitted'));
    p = apply(p, tapFault(p, 'uncommitted'));
    expect(p.uncommitted).toBe(false);
    expect(isClean(p)).toBe(true);
  });
});
