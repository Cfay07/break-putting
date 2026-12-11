import { useState } from 'react';
import { Chevron } from '../components/Chevron';
import { DrillLogger } from '../components/DrillLogger';
import { DrillPreview } from '../components/DrillPreview';
import { Sheet } from '../components/Sheet';
import { TeamWeek } from '../components/TeamWeek';
import { useNow } from '../components/useNow';
import { distanceText, fits, fitToRoom, resolveDrill, type Fitted } from '../lib/drills';
import { fmtDate, today } from '../lib/format';
import { histories } from '../lib/practice';
import { clock, setScoreShort } from '../lib/practiceView';
import { go, replaceRoute } from '../lib/router';
import { liveRound, makeRound } from '../lib/store';
import { startSession, STARTERS } from '../lib/starters';
import { CHECK_AFTER, TARGET_SESSION, useTarget } from '../lib/useTarget';
import { usePractice } from '../lib/usePractice';
import { SURFACE_LABELS, type SessionDef, type Surface } from '../lib/types';
import { loadTestRun, nextTestDay, testDrill } from '../lib/weeklyTest';

const BLOCK_MIN = 4;

const SURFACES: Surface[] = ['indoor', 'green'];

/** Enough to start one without scrolling; the rest are a tap away. */
const SESSIONS_SHOWN = 1;

/** Balls in one run of a drill, counted across its stations. */
const ballsOf = (d: { stations: { balls: number }[] }) => d.stations.reduce((n, st) => n + (st.balls || 0), 0);

export function SessionRow({ id }: { id: string }) {
  const { state, surface } = usePractice();
  const x = state.sessions.find((s) => s.id === id);
  if (!x) return null;
  const blocks = x.blocks.filter((b) => resolveDrill(state, b.drill)?.putting !== false);
  if (!blocks.length) return null;
  const mins = blocks.reduce((n, b) => n + (b.minutes ?? 0), 0);
  const off = blocks.filter((b) => {
    const d = resolveDrill(state, b.drill);
    return d && !fits(d, surface);
  }).length;
  return (
    <a className="nav-row" href={`#/practice/session/${x.id}`}>
      <span className="nav-main">
        <strong>{x.name}</strong>
        <span className="small muted">
          {blocks.length} {blocks.length === 1 ? 'block' : 'blocks'}
          {mins ? ` · ${mins} min` : ''}
          {off ? ` · ${off} need a green` : ''}
        </span>
      </span>
      <Chevron />
    </a>
  );
}

const TOOL_ICONS = {
  flag: 'M5 18V2l10 4-10 4 M2 18h8',
  replay: 'M4 10a6 6 0 1 0 2-4.5 M3 2v4h4',
  list: 'M7 5h10 M7 10h10 M7 15h10 M3 5h.01 M3 10h.01 M3 15h.01',
};

function ToolIcon({ name }: { name: 'metronome' | keyof typeof TOOL_ICONS }) {
  if (name === 'metronome') {
    return (
      <svg className="tool-ic" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
        <path
          d="M6.8 2.5h6.4L16.8 17.5H3.2L6.8 2.5Z M4.6 13.8h10.8 M10 13.8 15.6 4.4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="13.6" cy="7.8" r="1.9" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg className="tool-ic" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      <path d={TOOL_ICONS[name]} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function RoundSheet({ onClose }: { onClose: () => void }) {
  const { dispatch, surface, putterId } = usePractice();
  // Anywhere from nine to eighteen: short enough to fit a session, long enough to mean something.
  const [holeCount, setHoleCount] = useState(9);
  const start = () => {
    if (!putterId) return;
    const round = makeRound({ date: today(), putterId, holeCount });
    dispatch({ t: 'newRound', round: { ...round, label: 'Practice round', practice: { surface } } });
    go('/track');
  };
  return (
    <Sheet title="Practice round" onClose={onClose}>
      <p className="small muted" style={{ marginTop: 0 }}>
        Every putt logged like a round, with no score. It never counts toward your round stats.
      </p>
      <div className="round-start">
        <span className="mini-step">
          <button aria-label="One hole fewer" disabled={holeCount <= 9} onClick={() => setHoleCount(holeCount - 1)}>
            −
          </button>
          <span className="num">
            {holeCount}
            <span className="muted"> holes</span>
          </span>
          <button aria-label="One hole more" disabled={holeCount >= 18} onClick={() => setHoleCount(holeCount + 1)}>
            +
          </button>
        </span>
        <button className="btn btn-primary" disabled={!putterId} onClick={start}>
          Start
        </button>
      </div>
    </Sheet>
  );
}

function QuickRow({
  name,
  sub,
  onOpen,
  onStart,
  going,
}: {
  name: string;
  sub: string;
  onOpen: () => void;
  onStart?: () => void;
  going?: boolean;
}) {
  return (
    <div className="quick-row">
      <button className="quick-main" onClick={onOpen}>
        <strong>{name}</strong>
        <span className="small muted">{sub}</span>
      </button>
      {onStart && (
        <button className="quick-start" onClick={onStart}>
          {going ? 'Back to it' : 'Start'}
        </button>
      )}
    </div>
  );
}

/** `openTest` opens straight onto the weekly test, for links that say "take the test". */
export function Practice({ openTest = false }: { openTest?: boolean } = {}) {
  const target = useTarget();
  const { state, dispatch, surface, room, family } = target.plan;
  const [rolling, setRolling] = useState<{ drill: Fitted; once?: boolean } | null>(null);
  // A tap shows what the drill is; only Start opens the counter.
  const [preview, setPreview] = useState<{ drill: Fitted; once?: boolean } | null>(null);
  const setRoom = (feet: number) => dispatch({ t: 'setRoom', surface, feet: Math.max(3, Math.min(90, feet)) });
  const [roundOpen, setRoundOpen] = useState(false);
  const now = useNow(!!state.run, 1000);

  const date = today();
  const sets = state.practice;
  const list = histories(sets, family);
  const lastOf = (id: string) => {
    const h = list.find((x) => x.drill === family(id));
    return h ? `Last ${setScoreShort(resolveDrill(state, id), h.last)}` : null;
  };
  const live = liveRound(state);

  const test = target.test;
  const testRun = fitToRoom(testDrill(room, surface, date), room);
  const lastTest = test.weeks.filter((s) => s !== test.thisWeek).at(-1) ?? null;
  const testGoing = loadTestRun(testRun.stations);
  const [opened, setOpened] = useState(false);
  if (openTest && !opened) {
    setOpened(true);
    setRolling({ drill: testRun, once: true });
    queueMicrotask(() => replaceRoute('/practice'));
  }

  const { title, lines, picks, check, beat, variety, testIsTarget, hasWhy, setOn, progress, markFixed } = target;
  const dedupe = (ds: (Fitted | null | undefined)[]) =>
    ds.filter((d, i, all): d is Fitted => !!d && all.findIndex((x) => x?.id === d.id) === i);
  const reps = testIsTarget ? [] : beat ? dedupe([picks[0], beat, check ?? picks[1]]) : dedupe([...picks, check]);
  // The same target, played like a round: mixed distances and a ladder instead of one spot.
  const roundStyle = testIsTarget ? [] : dedupe([check?.shuffle ? check : null, variety, beat, picks[0]]).slice(0, 3);
  const canChoose = roundStyle.length >= 2 && roundStyle.map((d) => d.id).join() !== reps.map((d) => d.id).join();
  const [style, setStyle] = useState<'reps' | 'round'>(() => {
    try {
      return localStorage.getItem('break.planStyle') === 'round' ? 'round' : 'reps';
    } catch {
      return 'reps';
    }
  });
  const pickStyle = (s: 'reps' | 'round') => {
    setStyle(s);
    try {
      localStorage.setItem('break.planStyle', s);
    } catch {
      // Private mode: the choice just does not stick.
    }
  };
  const plan = canChoose && style === 'round' ? roundStyle : reps;
  const startPlan = () => {
    if (state.run?.session !== TARGET_SESSION) {
      const session: SessionDef = {
        id: TARGET_SESSION,
        name: title,
        source: 'mine',
        blocks: plan.map((d) => ({ drill: d.id, minutes: BLOCK_MIN })),
      };
      dispatch({ t: 'saveSession', session });
      dispatch({ t: 'startRun', session: TARGET_SESSION, surface });
    }
    go(`/practice/session/${TARGET_SESSION}`);
  };

  const runSession = state.run ? state.sessions.find((x) => x.id === state.run!.session) : undefined;
  // Sessions you have rolled lately first, then the rest in the order they came in.
  const lastRolled = new Map<string, string>();
  for (const x of sets) if (x.session && (lastRolled.get(x.session) ?? '') < x.date) lastRolled.set(x.session, x.date);
  const mySessions = state.sessions.filter((x) => x.id !== TARGET_SESSION);
  const recentSessions = [...mySessions].sort((a, b) =>
    (lastRolled.get(b.id) ?? '').localeCompare(lastRolled.get(a.id) ?? ''),
  );
  // Yours first, by last rolled; the starters fill in so a new player always has something to start.
  const shown = [...recentSessions, ...STARTERS.filter((x) => !mySessions.some((m) => m.id === x.id))].slice(
    0,
    SESSIONS_SHOWN,
  );
  const sessionSub = (x: SessionDef) => {
    const blocks = x.blocks.filter((b) => resolveDrill(state, b.drill)?.putting !== false);
    const mins = blocks.reduce((n, b) => n + (b.minutes ?? 0), 0);
    const off = blocks.filter((b) => {
      const d = resolveDrill(state, b.drill);
      return d && !fits(d, surface);
    }).length;
    const names = blocks
      .map((b) => resolveDrill(state, b.drill)?.name)
      .filter(Boolean)
      .join(', ');
    return [mins ? `${mins} min` : '', off ? `${off} need a green` : names].filter(Boolean).join(' · ');
  };
  const drillCount = target.plan.drills.length;

  return (
    <div>
      <div className="stats-head">
        <h1>Practice</h1>
        <div className="stats-switch" role="group" aria-label="Where you are putting">
          {SURFACES.map((s) => (
            <button key={s} aria-pressed={surface === s} onClick={() => dispatch({ t: 'setSurface', surface: s })}>
              {SURFACE_LABELS[s]}
            </button>
          ))}
        </div>
      </div>
      <div className="room-step">
        <span>Room for putts up to</span>
        <button type="button" aria-label="Shorter" onClick={() => setRoom(room - 1)}>
          −
        </button>
        <b className="num">
          {room}
          <small>ft</small>
        </b>
        <button type="button" aria-label="Longer" onClick={() => setRoom(room + 1)}>
          +
        </button>
      </div>
      {canChoose && (
        <div className="style-line">
          <span>How you practice</span>
          <div className="seg seg-quiet style-seg" role="group" aria-label="How you practice">
            <button aria-pressed={style === 'reps'} onClick={() => pickStyle('reps')}>
              Same putt
            </button>
            <button aria-pressed={style === 'round'} onClick={() => pickStyle('round')}>
              Mixed
            </button>
          </div>
        </div>
      )}

      {runSession && (
        <a className="card run-banner" href={`#/practice/session/${runSession.id}`}>
          <span>
            <strong>{runSession.name}</strong>
            <span className="small muted"> · going now</span>
          </span>
          <span className="num">{clock((now - Date.parse(state.run!.startedAt)) / 1000)}</span>
        </a>
      )}

      <TeamWeek />

      <section className="today-card">
        <div className="today-top">
          <span className="today-tag">{testIsTarget ? 'Target' : 'Today'}</span>
          <span className="today-from">{testIsTarget ? '' : 'from your rounds'}</span>
          {hasWhy && (
            <a className="target-why" href="#/practice/why">
              Why this
            </a>
          )}
        </div>
        <h3>{title}</h3>
        {progress?.fixed ? (
          <>
            <p>
              Fixed. Since {fmtDate(setOn!)}: {progress.after.made} of {progress.after.attempts} on the course, against{' '}
              {progress.before.made} of {progress.before.attempts} before. That gap is past chance. It does not prove
              the drills did it.
            </p>
            <button className="today-start" onClick={markFixed}>
              Next target
            </button>
          </>
        ) : (
          <>
            {lines[0] && <p>{lines[0]}</p>}
            {plan.length > 0 && (
              <>
                <ol className="today-plan">
                  {plan.map((d, i) => (
                    <li key={d.id}>
                      <span className="plan-n num">{i + 1}</span>
                      <button className="plan-main" onClick={() => setPreview({ drill: d })}>
                        <strong>{d.name}</strong>
                        <span>
                          {[
                            distanceText(d),
                            ballsOf(d) ? `${ballsOf(d)} balls` : '',
                            d.beat ? 'with the beat' : '',
                            lastOf(d.id),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </button>
                      <span className="today-min">{BLOCK_MIN} min</span>
                    </li>
                  ))}
                </ol>
                <button className="today-start" onClick={startPlan}>
                  {runSession?.id === TARGET_SESSION ? 'Back to it' : `Start · ${plan.length * BLOCK_MIN} min`}
                  <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true">
                    <path d="M1 7h15M11 1.5 16.5 7 11 12.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                {progress && (
                  <div className="today-check">
                    {progress.after.attempts < CHECK_AFTER ? (
                      <>
                        <span className="today-bar" aria-hidden="true">
                          <i style={{ width: `${(progress.after.attempts / CHECK_AFTER) * 100}%` }} />
                        </span>
                        <small>
                          {progress.after.attempts} of {CHECK_AFTER} course putts to a check
                        </small>
                      </>
                    ) : (
                      <small>
                        Since {fmtDate(setOn!)}: {progress.after.made} of {progress.after.attempts} on the course,{' '}
                        {progress.before.made} of {progress.before.attempts} before. Too close to call yet.
                      </small>
                    )}
                  </div>
                )}
              </>
            )}
            {testIsTarget &&
              (test.thisWeek ? (
                <p className="target-progress">
                  This week: {test.thisWeek.made} of {test.thisWeek.attempts}. The next one opens{' '}
                  {fmtDate(nextTestDay(date))}.
                </p>
              ) : (
                <button className="today-start" onClick={() => setRolling({ drill: testRun, once: true })}>
                  {testGoing ? `Pick up at ball ${testGoing.balls.length + 1}` : 'Start the test'}
                </button>
              ))}
          </>
        )}
      </section>

      <div className="prac-h2">
        <h2>Run it again</h2>
        <a href="#/practice/sessions">All sessions</a>
      </div>
      <div className="quick-list">
        {!testIsTarget && (
          <QuickRow
            name="Weekly test"
            sub={
              test.thisWeek
                ? `This week: ${test.thisWeek.made} of ${test.thisWeek.attempts}. Next one ${fmtDate(nextTestDay(date))}.`
                : testGoing
                  ? `Stopped at ball ${testGoing.balls.length + 1}. It picks up from there.`
                  : lastTest && test.best
                    ? `18 putts · 6 min · ${lastTest.made} last time, best ${test.best.made}`
                    : '18 putts · 6 min · sets the number to beat'
            }
            onOpen={() => setPreview({ drill: testRun, once: true })}
            onStart={test.thisWeek ? undefined : () => setRolling({ drill: testRun, once: true })}
          />
        )}
        {shown.map((x) => (
          <QuickRow
            key={x.id}
            name={x.name}
            sub={sessionSub(x)}
            onOpen={() => go(`/practice/session/${x.id}`)}
            onStart={() => startSession(state, dispatch, x, surface)}
            going={runSession?.id === x.id}
          />
        ))}
      </div>

      <div className="prac-h2">
        <h2>Tools</h2>
      </div>
      <div className="tool-grid">
        <a className="tool" href="#/practice/tempo">
          <ToolIcon name="metronome" />
          <strong>Metronome</strong>
          <span>Your tempo</span>
        </a>
        {live && !live.practice ? (
          <span className="tool" aria-disabled="true">
            <ToolIcon name="flag" />
            <strong>Play a round</strong>
            <span>Finish your round first</span>
          </span>
        ) : live ? (
          <a className="tool" href="#/track">
            <ToolIcon name="flag" />
            <strong>Back to it</strong>
            <span>{live.holes.filter((h) => h.putts.length).length} holes logged</span>
          </a>
        ) : (
          <button className="tool" onClick={() => setRoundOpen(true)}>
            <ToolIcon name="flag" />
            <strong>Play a round</strong>
            <span>9 to 18 holes</span>
          </button>
        )}
        <a className="tool" href="#/practice/replay">
          <ToolIcon name="replay" />
          <strong>Replay your misses</strong>
          <span>Putts you missed, again</span>
        </a>
        <a className="tool" href="#/practice/drills">
          <ToolIcon name="list" />
          <strong>Every drill</strong>
          <span>{drillCount} to pick from</span>
        </a>
      </div>

      {roundOpen && <RoundSheet onClose={() => setRoundOpen(false)} />}
      {preview && (
        <DrillPreview
          drill={preview.drill}
          onClose={() => setPreview(null)}
          onStart={() => {
            setRolling(preview);
            setPreview(null);
          }}
        />
      )}
      {rolling && (
        <DrillLogger
          key={rolling.drill.id}
          drill={rolling.drill}
          surface={surface}
          once={rolling.once}
          onClose={() => setRolling(null)}
        />
      )}
    </div>
  );
}
