import { FACTORS, type Putt } from '../lib/types';

type Opt = { label: string; on: boolean; patch: () => Partial<Putt> };

/**
 * How the putt was hit, one row per part of it: where on the face, the start line, the pace of
 * the stroke, and whether you were committed. Each row is one answer with the good one in the
 * middle. Clean says outright that nothing was wrong, so an untagged putt still means nobody
 * looked rather than a perfect stroke.
 */
export function StrokeTags({ putt, onPatch }: { putt: Partial<Putt>; onPatch: (patch: Partial<Putt>) => void; selClass?: string }) {
  const offCentre = putt.strike === 'toe' || putt.strike === 'heel';
  const looked = !!putt.executionAssessed;
  const clean = looked && !FACTORS.some((f) => putt[f]) && !offCentre;
  const pair = (bad: 'push' | 'pull' | 'decel' | 'accel', other: 'push' | 'pull' | 'decel' | 'accel'): Opt => ({
    label: '',
    on: !!putt[bad],
    patch: () => ({ [bad]: !putt[bad], [other]: false, executionAssessed: true }),
  });
  const middle = (a: 'push' | 'decel', b: 'pull' | 'accel'): Opt => ({
    label: '',
    on: looked && putt[a] === false && putt[b] === false,
    patch: () => ({ [a]: false, [b]: false, executionAssessed: true }),
  });

  const rows: { k: string; opts: Opt[] }[] = [
    {
      k: 'Face',
      opts: (['toe', 'centre', 'heel'] as const).map((s) => ({
        label: s === 'centre' ? 'Middle' : s === 'toe' ? 'Toe' : 'Heel',
        on: putt.strike === s,
        patch: () => ({ strike: putt.strike === s ? undefined : s, executionAssessed: true }),
      })),
    },
    {
      k: 'Line',
      opts: [
        { ...pair('pull', 'push'), label: 'Pulled' },
        { ...middle('push', 'pull'), label: 'On line' },
        { ...pair('push', 'pull'), label: 'Pushed' },
      ],
    },
    {
      k: 'Pace',
      opts: [
        { ...pair('decel', 'accel'), label: 'Decel' },
        { ...middle('decel', 'accel'), label: 'Smooth' },
        { ...pair('accel', 'decel'), label: 'Accel' },
      ],
    },
    {
      k: 'Mind',
      opts: [
        {
          label: 'Committed',
          on: putt.uncommitted === false,
          patch: () => ({ uncommitted: putt.uncommitted === false ? undefined : false, executionAssessed: true }),
        },
        {
          label: 'Not committed',
          on: putt.uncommitted === true,
          patch: () => ({ uncommitted: putt.uncommitted === true ? undefined : true, executionAssessed: true }),
        },
      ],
    },
  ];

  return (
    <div className="stk">
      <div className="stk-head">
        <span>The stroke</span>
        <button
          type="button"
          className={clean ? 'stk-clean on' : 'stk-clean'}
          aria-pressed={clean}
          onClick={() =>
            onPatch(
              clean
                ? { executionAssessed: undefined }
                : {
                    ...Object.fromEntries(FACTORS.map((f) => [f, false])),
                    ...(offCentre ? { strike: undefined } : {}),
                    executionAssessed: true,
                  },
            )
          }
        >
          <svg width="12" height="10" viewBox="0 0 12 10" aria-hidden="true">
            <path d="M1 5l3.5 3.5L11 1.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Clean, nothing wrong
        </button>
      </div>
      {rows.map((row) => (
        <div className="stk-row" key={row.k}>
          <span className="stk-k">{row.k}</span>
          <div className="stk-seg" role="group" aria-label={row.k}>
            {row.opts.map((o) => (
              <button key={o.label} type="button" aria-pressed={o.on} onClick={() => onPatch(o.patch())}>
                {o.label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
