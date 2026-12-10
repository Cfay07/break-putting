import { useState } from 'react';
import { Mark } from './ScoreMark';
import { holeVsPar, type Hole } from '../lib/types';

const PARS = [3, 4, 5];

export function fmtVsPar(n: number): string {
  if (n === 0) return 'E';
  return n > 0 ? `+${n}` : String(n);
}

/** Eagle through triple covers every hole anyone actually plays; the last cell climbs past it. */
function scoreRange(par: number): number[] {
  const from = Math.max(1, par - 2);
  return Array.from({ length: 7 }, (_, i) => from + i);
}

export function HoleScore({
  hole,
  note,
  onChange,
}: {
  hole: Hole;
  note?: string;
  onChange: (patch: { par?: number; strokes?: number }) => void;
}) {
  const [editPar, setEditPar] = useState(false);
  const [more, setMore] = useState(false);
  const vsPar = holeVsPar(hole);
  const par = hole.par;
  const needsPar = par === undefined || editPar;
  const options = scoreRange(par ?? 4);
  const beyond = hole.strokes !== undefined && !options.includes(hole.strokes);

  return (
    <>
      {needsPar ? (
        <>
          <div className="field-label" style={{ marginTop: 0 }}>
            Par
          </div>
          <div className="seg">
            {PARS.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={par === p}
                onClick={() => {
                  onChange({ par: p });
                  setEditPar(false);
                }}
              >
                {p}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="hs-head">
            <span>Score on the hole</span>
            <button type="button" onClick={() => setEditPar(true)}>
              par {par} · <u>change</u>
            </button>
          </div>
          <div className="hs-tiles">
            {[-1, 0, 1].map((off) => {
              const n = (par ?? 4) + off;
              return (
                <button
                  key={off}
                  type="button"
                  aria-pressed={hole.strokes === n}
                  onClick={() => onChange({ strokes: hole.strokes === n ? undefined : n })}
                >
                  <Mark strokes={n} vsPar={off} />
                  <small>{off === -1 ? 'Birdie' : off === 0 ? 'Par' : 'Bogey'}</small>
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={more || (hole.strokes !== undefined && Math.abs(hole.strokes - (par ?? 4)) > 1)}
              onClick={() => setMore(!more)}
            >
              {hole.strokes !== undefined && Math.abs(hole.strokes - (par ?? 4)) > 1 ? (
                <Mark strokes={hole.strokes} vsPar={hole.strokes - (par ?? 4)} />
              ) : (
                <b className="num">{(par ?? 4) + 2}+</b>
              )}
              <small>More</small>
            </button>
          </div>
          {more && (
            <div className="score-pick hs-more">
              {options
                .filter((n) => Math.abs(n - (par ?? 4)) > 1)
                .map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={String(n)}
                    aria-pressed={hole.strokes === n}
                    onClick={() => {
                      onChange({ strokes: hole.strokes === n ? undefined : n });
                      setMore(false);
                    }}
                  >
                    <Mark strokes={n} vsPar={n - (par ?? n)} />
                  </button>
                ))}
              <button
                type="button"
                aria-pressed={beyond}
                aria-label="higher score"
                onClick={() => onChange({ strokes: Math.max(hole.strokes ?? 0, options[options.length - 1]) + 1 })}
              >
                {beyond ? <Mark strokes={hole.strokes!} vsPar={hole.strokes! - (par ?? 0)} /> : '+'}
              </button>
            </div>
          )}
        </>
      )}
      {(vsPar !== undefined || note) && (
        <p className="hs-note">
          {vsPar !== undefined && (
            <span>{hole.putts.length - vsPar >= 2 ? 'Green in regulation' : 'Missed green'}</span>
          )}
          {vsPar !== undefined && note && ' · '}
          {note && <strong>{note}</strong>}
        </p>
      )}
    </>
  );
}
