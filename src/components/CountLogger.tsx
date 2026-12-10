import { useEffect, useMemo, useState } from 'react';
import type { FittedStation } from '../lib/drills';
import { MODE_WORDS, tallyStations } from '../lib/practiceView';
import type { BallMode, Hand, MissDir } from '../lib/types';
import { clearTestRun, loadTestRun, saveTestRun, TEST_ID } from '../lib/weeklyTest';
import { MissWhich } from './MissWhich';
import type { LoggerProps } from './DrillLogger';

interface Row {
  d: number;
  mode: BallMode;
  zoneFt?: number;
  hand?: Hand;
  label?: string;
  balls: number;
  movedFrom?: number;
}

/** The sheet's rows, with repeats of the same distance and label folded into one stepper. */
function rowsOf(stations: FittedStation[]): Row[] {
  const rows: Row[] = [];
  for (const s of stations) {
    const mode = s.mode ?? 'make';
    const same = rows.find((r) => r.d === s.d && r.mode === mode && r.zoneFt === s.zoneFt && r.label === s.label && r.hand === s.hand);
    if (same) same.balls += s.balls;
    else rows.push({ d: s.d, mode, zoneFt: s.zoneFt, hand: s.hand, label: s.label, balls: s.balls, movedFrom: s.movedFrom });
  }
  return rows;
}

export function stationName(s: { d: number; label?: string; hand?: Hand; movedFrom?: number }): string {
  const where = s.d > 0 ? `${s.d} ft` : '';
  const moved = s.movedFrom ? ` (was ${s.movedFrom})` : '';
  const hand = s.hand && !s.label ? `${s.hand === 'left' ? 'left' : 'right'} hand` : '';
  return [where + moved, s.label ?? hand].filter(Boolean).join(' · ');
}

/**
 * Made out of N. Ball by ball for a single station, steppers for a sheet row of several, and
 * either one a tap away from the other.
 */
export function CountLogger({ drill, history, onSave }: LoggerProps) {
  const rows = useMemo(() => rowsOf(drill.stations), [drill]);
  // A mixed drill hands out its distances in a new order each set, the way a round does.
  const queue = useMemo(() => {
    const q = drill.stations.flatMap((s) => Array.from({ length: s.balls }, () => s));
    if (!drill.shuffle) return q;
    for (let i = q.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [q[i], q[j]] = [q[j], q[i]];
    }
    return q;
  }, [drill]);
  // Several distances: a counter per distance, tapped at the end. Ball by ball stays one tap away.
  const [steppers, setSteppers] = useState(() => rows.length > 1 && drill.id !== TEST_ID);
  const isTest = drill.id === TEST_ID;
  // One distance: putt them all with the phone down, then tap the score. Ball by ball is the option.
  const [atEnd, setAtEnd] = useState(() => !isTest && rows.length === 1 && rows[0].balls > 1);
  const [score, setScore] = useState<number | null>(null);
  const [missDirs, setMissDirs] = useState<Partial<Record<MissDir, number>>>({});
  const [resumed] = useState(() => (isTest ? loadTestRun(queue) : null));
  const [balls, setBalls] = useState<boolean[]>(resumed?.balls ?? []);
  const [dirs, setDirs] = useState<(MissDir | undefined)[]>(resumed?.dirs ?? []);
  const [counts, setCounts] = useState<number[]>(() => rows.map(() => 0));

  useEffect(() => {
    if (!isTest) return;
    if (balls.length && balls.length < queue.length) saveTestRun(queue, balls, dirs);
    else clearTestRun();
  }, [isTest, queue, balls, dirs]);

  if (atEnd) {
    const r = rows[0];
    const words = MODE_WORDS[r.mode];
    const missed = score === null ? 0 : r.balls - score;
    const tagged = Object.values(missDirs).reduce((n, v) => n + (v ?? 0), 0);
    const save = () => {
      if (score === null) return;
      const misses = Object.fromEntries(Object.entries(missDirs).filter(([, v]) => v));
      onSave({
        made: score,
        attempts: r.balls,
        stations: [
          {
            d: r.d,
            mode: r.mode,
            ...(r.zoneFt ? { zoneFt: r.zoneFt } : {}),
            ...(r.hand ? { hand: r.hand } : {}),
            made: score,
            attempts: r.balls,
            ...(Object.keys(misses).length ? { misses } : {}),
          },
        ],
      });
    };
    return (
      <div className="runner-body">
        <p className="small muted">{drill.how}</p>
        <p className="score-ask">
          Putt all {r.balls}, then tap how many {r.mode === 'make' ? 'went in' : words.noun}.
        </p>
        <div className="score-grid">
          {Array.from({ length: r.balls + 1 }, (_, v) => (
            <button
              key={v}
              aria-pressed={score === v}
              onClick={() => {
                setScore(v);
                setMissDirs({});
              }}
            >
              {v}
            </button>
          ))}
        </div>
        {missed > 0 && (
          <div className="score-dirs" role="group" aria-label="Where the misses went, optional">
            <span className="tiny">Where did the misses go? Optional</span>
            {(['left', 'right', 'short', 'long'] as MissDir[]).map((d) => (
              <button
                key={d}
                aria-pressed={!!missDirs[d]}
                disabled={!missDirs[d] && tagged >= missed}
                onClick={() => setMissDirs({ ...missDirs, [d]: tagged < missed ? (missDirs[d] ?? 0) + 1 : 0 })}
              >
                {d[0].toUpperCase() + d.slice(1)}
                {missDirs[d] ? ` ${missDirs[d]}` : ''}
              </button>
            ))}
            {tagged > 0 && (
              <button className="linkish small muted" onClick={() => setMissDirs({})}>
                Clear
              </button>
            )}
          </div>
        )}
        <div className="runner-actions">
          <button className="btn btn-primary btn-wide" disabled={score === null} onClick={save}>
            {score === null ? 'Tap your score' : `Save ${score} of ${r.balls}`}
          </button>
          <button className="linkish small muted" onClick={() => setAtEnd(false)}>
            Count ball by ball instead
          </button>
        </div>
      </div>
    );
  }

  if (steppers) {
    const made = counts.reduce((a, b) => a + b, 0);
    const of = rows.reduce((a, r) => a + r.balls, 0);
    const save = () => {
      if (isTest) clearTestRun();
      onSave({
        made,
        attempts: of,
        stations: rows
          .map((r, i) => ({
            d: r.d,
            mode: r.mode,
            ...(r.zoneFt ? { zoneFt: r.zoneFt } : {}),
            ...(r.hand ? { hand: r.hand } : {}),
            made: counts[i],
            attempts: r.balls,
          }))
          .filter((s) => s.d > 0),
      });
    };
    return (
      <div className="runner-body">
        <p className="small muted">{drill.how}</p>
        {drill.shuffle && (
          <div className="mix-order" aria-label="Putt them in this order">
            <span className="tiny">Putt them in this order, one ball each</span>
            <ol>
              {queue.map((s, i) => (
                <li key={i} className="num">
                  {s.d}
                </li>
              ))}
            </ol>
          </div>
        )}
        <div className="step-rows">
          {rows.map((r, i) => (
            <div key={i} className="step-row">
              <span className="step-k">
                <strong>{stationName(r)}</strong>
                {r.mode !== 'make' && <span className="small muted">{MODE_WORDS[r.mode].noun}</span>}
              </span>
              <button
                className="step-btn"
                aria-label={`One fewer at ${stationName(r)}`}
                disabled={!counts[i]}
                onClick={() => setCounts(counts.map((c, j) => (j === i ? c - 1 : c)))}
              >
                −
              </button>
              <span className="step-v num">
                {counts[i]}
                <span className="muted">/{r.balls}</span>
              </span>
              <button
                className="step-btn on"
                aria-label={`One more at ${stationName(r)}`}
                disabled={counts[i] >= r.balls}
                onClick={() => setCounts(counts.map((c, j) => (j === i ? c + 1 : c)))}
              >
                +
              </button>
            </div>
          ))}
        </div>
        <div className="step-total">
          <span className="muted">Total</span>
          <strong className="num">
            {made} of {of}
          </strong>
        </div>
        <div className="runner-actions">
          <button className="btn btn-primary btn-wide" onClick={save}>
            Save set
          </button>
          <button className="linkish small muted" onClick={() => setSteppers(false)}>
            Count it ball by ball instead
          </button>
        </div>
      </div>
    );
  }

  const station = queue[Math.min(balls.length, queue.length - 1)];
  const mode = station.mode ?? 'make';
  const made = balls.filter(Boolean).length;
  // A drill that mixes holing out with lag, like the weekly test, counts both in one number.
  const mixed = new Set(queue.map((s) => s.mode ?? 'make')).size > 1;

  const tap = (hit: boolean) => {
    const next = [...balls, hit];
    setBalls(next);
    setDirs([...dirs.slice(0, balls.length), undefined]);
    if (next.length === queue.length) {
      // Saving closes this counter before its effect could run, so it has to happen here.
      if (isTest) clearTestRun();
      onSave(
        {
          made: next.filter(Boolean).length,
          attempts: next.length,
          stations: tallyStations(
            queue.map((s, i) => ({ d: s.d, mode: s.mode ?? 'make', zoneFt: s.zoneFt, hand: s.hand, made: next[i], dir: dirs[i] })),
          ),
        },
        next,
      );
    }
  };
  const lastMissed = balls.length > 0 && !balls[balls.length - 1];
  const now = Math.min(balls.length, queue.length - 1);
  const coming = queue.slice(now + 1, now + 5).map((s) => s.d);
  const varied = new Set(queue.map((s) => s.d)).size > 1;
  // Only a set of the same length is a fair number to put next to this one.
  const fair = (x?: { made: number; attempts: number }) => (x && x.attempts === queue.length ? x : null);
  const last = fair(history?.last);
  const best = fair(history?.best);
  const past = [last && `last ${last.made} of ${last.attempts}`, best && `best ${best.made}`].filter(Boolean).join(' · ');

  return (
    <div className="runner-body cl">
      <p className="cl-ball">
        <span>
          Ball {now + 1} of {queue.length}
        </span>
        {station.d > 0 && 'this one from'}
      </p>
      {station.d > 0 && (
        <div className="cl-d num">
          {station.d}
          <small>ft</small>
        </div>
      )}
      {(station.label || station.hand || station.d === 0) && <p className="cl-label">{stationName({ ...station, d: 0 })}</p>}
      {varied && coming.length > 0 && <p className="cl-next">then {coming.map((d) => `${d} ft`).join(' · ')}</p>}
      <div className="cl-dots" aria-hidden="true">
        {queue.map((_, i) => (
          <i key={i} className={i < balls.length ? (balls[i] ? 'in' : 'out') : i === balls.length ? 'now' : undefined} />
        ))}
      </div>
      <div className="cl-score">
        <b className="num">{made}</b>
        <span>{mixed ? 'counted' : MODE_WORDS[mode].noun}</span>
        <small>of {balls.length} so far</small>
        {past && <em>{past}</em>}
      </div>
      {lastMissed && (
        <MissWhich
          value={dirs[balls.length - 1]}
          onPick={(d) => setDirs(dirs.map((x, i) => (i === balls.length - 1 ? d : x)))}
        />
      )}
      <div className="runner-foot">
        <button
          className="linkish"
          disabled={!balls.length}
          onClick={() => {
            setBalls(balls.slice(0, -1));
            setDirs(dirs.slice(0, -1));
          }}
        >
          Undo last ball
        </button>
        <button className="linkish cl-type" onClick={() => setSteppers(true)}>
          Type the score instead
        </button>
      </div>
      <div className="runner-btns">
        <button className="runner-no" onClick={() => tap(false)}>
          {mode === 'make' && (
            <svg width="26" height="14" viewBox="0 0 26 14" aria-hidden="true">
              <circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="2" />
              <circle cx="20" cy="7" r="3.5" fill="currentColor" />
            </svg>
          )}
          {MODE_WORDS[mode].no}
        </button>
        <button className="runner-yes" onClick={() => tap(true)}>
          {mode === 'make' && (
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="2" />
              <circle cx="10" cy="10" r="4" fill="var(--accent)" />
            </svg>
          )}
          {MODE_WORDS[mode].yes}
        </button>
      </div>
    </div>
  );
}
