import { useState } from 'react';
import { goalTitle, readGoal } from '../lib/goals';
import { newId } from '../lib/storage';
import { FOCUS, startSession, type FocusBand } from '../lib/starters';
import { useApp } from '../lib/store';
import type { Goal, Round } from '../lib/types';
import { Sheet } from './Sheet';

type NewGoal = { [K in Goal['kind']]: Omit<Extract<Goal, { kind: K }>, 'id'> }[Goal['kind']];

const BANDS: [number, number][] = [
  [3, 5],
  [6, 10],
  [11, 20],
  [21, 30],
];
const SUGGESTED: NewGoal[] = [
  { kind: 'make', from: 6, to: 10, target: 0.5 },
  { kind: 'threes', max: 1 },
  { kind: 'gained' },
];

/** The practice that works on a goal: its distance for a make goal, lag for three-putts. */
function focusFor(g: Goal) {
  const band: FocusBand | null =
    g.kind === 'make' ? (g.to <= 5 ? 'short' : g.to <= 10 ? 'mid' : g.to <= 20 ? 'makeable' : 'lag') : g.kind === 'threes' ? 'lag' : null;
  return band ? FOCUS.find((f) => f.band === band) ?? null : null;
}

/** What you are working toward, each read from the rounds in the filter. Nothing here is set for you. */
export function GoalsPanel({ rounds }: { rounds: Round[] }) {
  const { state, dispatch } = useApp();
  const goals = state.goals ?? [];
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<Goal | null>(null);
  const save = (next: Goal[]) => dispatch({ t: 'setGoals', goals: next });
  const add = (g: NewGoal) => save([...goals, { ...g, id: newId() } as Goal]);

  const reads = goals.map((g) => ({ g, r: readGoal(g, rounds, state.baseline) }));
  const firstOpen = reads.find((x) => !x.r.met && x.r.value !== null)?.g.id;

  return (
    <section className="goals">
      <div className="goals-head">
        <span>Your goals</span>
        <button onClick={() => setAdding(true)}>+ Add a goal</button>
      </div>

      {!goals.length && (
        <div className="goals-empty">
          <p>Pick one to chase. Each is read from the same rounds as the rest of this page.</p>
          {SUGGESTED.map((g) => (
            <button key={g.kind} className="goals-suggest" onClick={() => add(g)}>
              <span>{goalTitle({ ...g, id: '' } as Goal)}</span>
              <b>Add</b>
            </button>
          ))}
        </div>
      )}

      {reads.map(({ g, r }) => {
        const focus = !r.met ? focusFor(g) : null;
        return (
          <div key={g.id} className={`goal${g.id === firstOpen ? ' now' : ''}${r.met ? ' met' : ''}`}>
            <button className="goal-main" onClick={() => setOpen(g)}>
              <span className="goal-num">
                <b className="num">{r.value ?? '·'}</b>
                <small>{r.met ? 'Met' : (r.of ?? '')}</small>
              </span>
              <span className="goal-body">
                <strong>{r.title}</strong>
                <span className="goal-bar">
                  <em style={{ width: `${Math.round(r.fill * 100)}%` }} />
                </span>
                <span className="goal-sub">{r.sub}</span>
              </span>
            </button>
            {focus && (
              <button className="goal-go" onClick={() => startSession(state, dispatch, focus, state.surface ?? 'indoor')}>
                Practice it · 15 min
              </button>
            )}
          </div>
        );
      })}

      {adding && <AddGoal onAdd={(g) => (add(g), setAdding(false))} onClose={() => setAdding(false)} />}
      {open && (
        <Sheet title={goalTitle(open)} onClose={() => setOpen(null)}>
          <button
            className="btn btn-ghost btn-danger btn-wide"
            onClick={() => {
              save(goals.filter((g) => g.id !== open.id));
              setOpen(null);
            }}
          >
            Remove this goal
          </button>
        </Sheet>
      )}
    </section>
  );
}

function AddGoal({ onAdd, onClose }: { onAdd: (g: NewGoal) => void; onClose: () => void }) {
  const [band, setBand] = useState(1);
  const [target, setTarget] = useState(50);
  const [max, setMax] = useState(1);
  return (
    <Sheet title="Add a goal" onClose={onClose}>
      <div className="field-label" style={{ marginTop: 0 }}>
        Hole more from a range
      </div>
      <div className="seg" role="group" aria-label="Range">
        {BANDS.map(([a, b], i) => (
          <button key={a} aria-pressed={band === i} onClick={() => setBand(i)}>
            {a}–{b} ft
          </button>
        ))}
      </div>
      <div className="seg" role="group" aria-label="Make rate" style={{ marginTop: 8 }}>
        {[30, 40, 50, 60, 70, 80].map((t) => (
          <button key={t} aria-pressed={target === t} onClick={() => setTarget(t)}>
            {t}%
          </button>
        ))}
      </div>
      <button
        className="btn btn-primary btn-wide"
        style={{ marginTop: 10 }}
        onClick={() => onAdd({ kind: 'make', from: BANDS[band][0], to: BANDS[band][1], target: target / 100 })}
      >
        Add: hole {target}% from {BANDS[band][0]} to {BANDS[band][1]} ft
      </button>

      <div className="field-label">Fewer three-putts</div>
      <div className="seg" role="group" aria-label="Three-putts a round">
        {[0.5, 1, 1.5, 2].map((m) => (
          <button key={m} aria-pressed={max === m} onClick={() => setMax(m)}>
            Under {m}
          </button>
        ))}
      </div>
      <button className="btn btn-wide" style={{ marginTop: 10 }} onClick={() => onAdd({ kind: 'threes', max })}>
        Add: under {max} three-putt{max === 1 ? '' : 's'} a round
      </button>

      <div className="field-label">Beat tour putting</div>
      <button className="btn btn-wide" onClick={() => onAdd({ kind: 'gained' })}>
        Add: gain strokes on tour, last 30 days
      </button>
    </Sheet>
  );
}
