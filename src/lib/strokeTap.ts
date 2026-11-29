import type { Putt } from './types';

export type Fault = 'toe' | 'heel' | 'pull' | 'push' | 'decel' | 'accel' | 'uncommitted';

/** Every part of the stroke said to be fine, the face included. */
const GOOD: Partial<Putt> = {
  strike: 'centre',
  push: false,
  pull: false,
  decel: false,
  accel: false,
  uncommitted: false,
  executionAssessed: true,
};
const UNCHECKED: Partial<Putt> = {
  strike: undefined,
  push: undefined,
  pull: undefined,
  decel: undefined,
  accel: undefined,
  uncommitted: undefined,
  executionAssessed: undefined,
};

const OPPOSITE: Partial<Record<Fault, Fault>> = { pull: 'push', push: 'pull', decel: 'accel', accel: 'decel', toe: 'heel', heel: 'toe' };

export const onOf = (p: Partial<Putt>, f: Fault) => (f === 'toe' || f === 'heel' ? p.strike === f : !!p[f]);

export function isClean(p: Partial<Putt>): boolean {
  return !!p.executionAssessed && !(['toe', 'heel', 'pull', 'push', 'decel', 'accel', 'uncommitted'] as const).some((f) => onOf(p, f));
}

/** Clean says every part was fine. Tapping it again takes the stroke back to not checked. */
export function tapClean(p: Partial<Putt>): Partial<Putt> {
  return isClean(p) ? UNCHECKED : GOOD;
}

/**
 * The first fault on a putt marks the whole stroke checked, with every part not tapped saved as
 * fine, middle of the face included. "Clean" used to leave the strike blank, so a clean stroke
 * never counted toward struck in the middle.
 */
export function tapFault(p: Partial<Putt>, f: Fault): Partial<Putt> {
  const start = p.executionAssessed ? {} : GOOD;
  const on = !!p.executionAssessed && onOf(p, f);
  if (f === 'toe' || f === 'heel') return { ...start, strike: on ? 'centre' : f };
  const other = OPPOSITE[f];
  return { ...start, [f]: !on, ...(other ? { [other]: false } : {}) };
}

/** "Saved: pushed. Middle of the face, smooth pace, committed." Nothing when it was not checked. */
export function strokeSaved(p: Partial<Putt>): string | null {
  if (!p.executionAssessed) return null;
  const bad: string[] = [];
  const good: string[] = [];
  if (p.strike === 'toe' || p.strike === 'heel') bad.push(p.strike);
  else if (p.strike === 'centre') good.push('middle of the face');
  if (p.pull) bad.push('pulled');
  else if (p.push) bad.push('pushed');
  else good.push('on line');
  if (p.decel) bad.push('decel');
  else if (p.accel) bad.push('accel');
  else good.push('smooth pace');
  if (p.uncommitted) bad.push('not committed');
  else good.push('committed');
  const rest = good.join(', ');
  const cap = rest.charAt(0).toUpperCase() + rest.slice(1);
  return `Saved: ${bad.length ? bad.join(', ') : 'clean'}.${rest ? ` ${cap}.` : ''}`;
}
