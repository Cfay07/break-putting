import { useEffect, useState } from 'react';
import { HoleScore, fmtVsPar } from '../components/HoleScore';
import { ConfirmButton } from '../components/ConfirmButton';
import { CoursePicker, type CourseChoice } from '../components/CoursePicker';
import { Keypad } from '../components/Keypad';
import { MissGrid } from '../components/MissGrid';
import { ReadBreak } from '../components/ReadBreak';
import { StrokeTags } from '../components/StrokeTags';
import { TrackCard } from '../components/TrackCard';
import { Sheet } from '../components/Sheet';
import { GreenNoteBox } from '../components/GreenNoteBox';
import { GreenOutline, GreenSheet } from '../components/GreenSheet';
import { greenNoteForHole } from '../lib/greenNotes';
import { dirsFromPin, greenKey, loadGreens, type GreenSet } from '../lib/greens';
import { go, replaceRoute } from '../lib/router';
import { ZONE_RANGE } from '../lib/pinpoint';
import { liveRound, useApp } from '../lib/store';
import { syncQuietly } from '../lib/sync';
import {
  breakStory,
  toggleBreak,
  slopeOf,
  SLOPE_LABELS,
  SLOPE_STEPS,
  holeVsPar,
  holedOut,
  type BreakDir,
  type Putt,
  type Round,
} from '../lib/types';
import { dirsWords } from '../components/PuttCard';

export const REVEAL_KEY = 'break.reveal';

const QUICK = [3, 5, 8, 12, 15, 20, 25, 35];

const SIDE_CHIPS: { dir: BreakDir; label: string; path: string }[] = [
  { dir: 'L→R', label: 'Left to right', path: 'M8 17 C 3 13, 3 8, 7 5.5' },
  { dir: 'straight', label: 'Straight', path: 'M8 17 L 8 6' },
  { dir: 'R→L', label: 'Right to left', path: 'M8 17 C 13 13, 13 8, 9 5.5' },
];
const SLOPE_CHIPS: { dir: BreakDir; label: string; path: string }[] = [
  { dir: 'uphill', label: 'Uphill', path: 'M2 12 L20 3 L20 12 Z' },
  { dir: 'downhill', label: 'Downhill', path: 'M2 3 L20 12 L2 12 Z' },
];

/** "high, short", "lipped out": where a missed putt finished, in a couple of words. */
function missWords(p: Putt): string {
  if (p.made) return 'holed';
  if (p.lip) return 'lip-out';
  const side = p.missSide === 'high' ? 'high' : p.missSide === 'low' ? 'low' : p.missSide === 'online' ? 'on line' : '';
  const pace = p.speed === 'short' ? 'short' : p.speed === 'long' ? 'long' : '';
  return [side, pace].filter(Boolean).join(', ') || 'missed';
}

/** Below this a made putt is a tap-in, and asking which way it broke is just friction. */
const BREAK_PROMPT_FROM = 4;

function played(round: Round, hole: number): boolean {
  const h = round.holes.find((x) => x.hole === hole);
  return !!h && (holedOut(h) || h.putts.some((p) => p.made));
}

function nextUnplayed(round: Round, from: number): number {
  for (let h = from + 1; h <= round.holeCount; h++) if (!played(round, h)) return h;
  for (let h = 1; h <= round.holeCount; h++) if (!played(round, h)) return h;
  return from;
}

export function Track() {
  const { state, dispatch } = useApp();
  const round = liveRound(state);
  const [finishing, setFinishing] = useState(false);
  const [courseOpen, setCourseOpen] = useState(false);
  const [choice, setChoice] = useState<CourseChoice>({ name: '' });
  const [score, setScore] = useState('');
  const [moreFor, setMoreFor] = useState<string | null>(null);
  const [allOpen, setAllOpen] = useState(false);
  const [greenOpen, setGreenOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [scoreForHole, setScoreForHole] = useState<number | null>(null);
  // Green maps are a casual-round extra: tournament rounds never load them (Rules of Golf 4.3).
  const [greens, setGreens] = useState<GreenSet | null>(null);
  const mapsAllowed = !!round && !round.competitive && !round.practice;
  useEffect(() => {
    if (!round || !mapsAllowed) return setGreens(null);
    let live = true;
    loadGreens(round).then((set) => live && setGreens(set));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round?.courseId, round?.course, mapsAllowed]);

  // Every step lands in the same place. The window kept the last putt's scroll, so the next one
  // opened partway down with the keypad shifted and the hole header gone.
  const step = round
    ? `${state.track.phase}:${state.track.hole}:${round.holes.find((h) => h.hole === state.track.hole)?.putts.length ?? 0}`
    : '';
  useEffect(() => {
    if (!step) return;
    const head = step.startsWith('tags') ? document.querySelector('.trk-tag-head') : null;
    if (head) head.scrollIntoView({ block: 'start' });
    else window.scrollTo(0, 0);
  }, [step]);

  if (!round) {
    return (
      <div className="empty">
        <p>No round in progress.</p>
        <button className="btn btn-primary" onClick={() => go('/')}>
          Go start one
        </button>
      </div>
    );
  }

  const { track } = state;
  const hole = round.holes.find((h) => h.hole === track.hole) ?? { hole: track.hole, putts: [] };
  const greenName = greens ? greenKey(round, track.hole) : null;
  const greenMap = greenName && greens ? greens.greens[greenName] : undefined;
  // Pinned on the map: the putt keeps the spots and opens with the map's break already picked.
  const pinned = track.pin ? { map: track.pin, breakDirs: dirsFromPin(track.pin) } : {};
  const complete = holedOut(hole) || (hole.putts.length > 0 && hole.putts[hole.putts.length - 1].made);
  const roundComplete = round.holes.every((h) => holedOut(h) || h.putts.some((p) => p.made));
  const backNineCatchUp =
    round.holeCount === 18 &&
    hole.hole === 18 &&
    round.holes.slice(9, 18).every((h) => holedOut(h) || h.putts.some((p) => p.made)) &&
    round.holes.slice(0, 9).every((h) => !holedOut(h) && h.putts.length === 0);
  const holesPlayed = round.holes.filter((h) => h.putts.length > 0 || holedOut(h)).length;
  // Every per-round number is quoted on an eighteen-hole footing, so a short round is multiplied
  // up. Nine keeps that at double; one hole was being counted eighteen times.
  const MIN_FINISH = 9;
  const canFinish = holesPlayed >= MIN_FINISH;
  const shortBy = MIN_FINISH - holesPlayed;
  const scored = round.holes.filter((h) => holeVsPar(h) !== undefined);
  const runningScore = scored.reduce((sum, h) => sum + (holeVsPar(h) ?? 0), 0);
  const totalStrokes = round.holes.reduce((sum, h) => sum + (h.strokes ?? 0), 0);
  // Competitive rounds hide the score without anyone remembering a setting.
  const quiet = (state.quietTrack ?? false) || !!round.competitive;
  const d = Number(track.distanceInput);
  const canSubmit = track.distanceInput !== '' && d >= 1;
  const draft = track.draft ?? {};
  // A putt from your target's distance is the one that answers whether practice is working.
  const [targetType, targetZone] = (state.target && !state.target.fixedOn ? state.target.key : '').split(':');
  const targetRange =
    targetType === 'slice' || targetType === 'zone' ? ZONE_RANGE[targetZone as keyof typeof ZONE_RANGE] : null;
  const onTarget =
    !!draft.d && !!targetRange && !round?.practice && draft.d >= targetRange[0] && draft.d <= targetRange[1];
  const hasPars = round.holes.some((h) => h.par !== undefined);
  // Quick logging keeps the tag screen to where a miss finished. A putt from your target's distance
  // still asks for everything, because that putt is the one the target is checked on.
  const inTarget = (ft: number) => !!targetRange && !round.practice && ft >= targetRange[0] && ft <= targetRange[1];
  const quick = !!state.quickTags && !onTarget;
  const puttKey = `${track.hole}:${hole.putts.length}`;
  const showMore = !quick || moreFor === puttKey;
  // A practice round is only putts: no course, no par, no score on the hole.
  const practice = !!round.practice;

  const setDraft = (patch: Record<string, unknown>) =>
    dispatch({ t: 'setTrack', patch: { draft: { ...draft, ...patch } } });

  const finish = () => {
    if (practice) {
      dispatch({ t: 'finishRound' });
      go(`/round/${round.id}`);
      void syncQuietly(state, dispatch);
      return;
    }
    dispatch({
      t: 'updateRound',
      id: round.id,
      patch: { score: score ? Number(score) : totalStrokes || undefined },
    });
    dispatch({ t: 'finishRound' });
    // The round page plays the reveal once, straight after this.
    sessionStorage.setItem(REVEAL_KEY, round.id);
    setFinishing(false);
    setScore('');
    go(`/round/${round.id}`);
    void syncQuietly(state, dispatch);
  };

  const back = () => dispatch({ t: 'setTrack', patch: { phase: 'distance', distanceInput: '', draft: null, pin: undefined } });
  const goHole = (n: number) =>
    dispatch({ t: 'setTrack', patch: { hole: n, phase: 'distance', distanceInput: '', draft: null, pin: undefined } });
  const tapIn = () => dispatch({ t: 'addPutt', putt: { d: 1, made: true } });
  const saveDraft = () => dispatch({ t: 'addPutt', putt: { ...draft, d: draft.d!, made: !!draft.made } });
  const puttNo = hole.putts.length + 1;
  const prevHole = track.hole > 1 ? track.hole - 1 : null;
  const nextHole = track.hole < round.holeCount ? track.hole + 1 : null;
  const dirs = draft.breakDirs ?? [];
  const hasSide = dirs.some((x) => x === 'L→R' || x === 'R→L' || x === 'straight');
  const next = nextUnplayed(round, hole.hole);
  const nextPar = round.holes.find((h) => h.hole === next)?.par;
  const puttsSoFar = round.holes.reduce((n, h) => n + h.putts.length, 0);
  // Pinned under the thumb: a fully tagged miss runs past the bottom of a phone, and scrolling to
  // save every putt adds up over a round. A miss ends two ways: tapped in, or a next putt.
  const saveBar = (
    <div className="tag-save trk-save">
      {draft.made ? (
        <button className="btn btn-primary btn-wide" onClick={saveDraft}>
          Done
        </button>
      ) : (
        <div className="btn-row">
          <button
            className="btn trk-tapin"
            onClick={() => {
              saveDraft();
              tapIn();
            }}
          >
            <svg width="22" height="20" viewBox="0 0 26 24" aria-hidden="true">
              <circle cx="15" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="2.2" />
              <circle cx="15" cy="12" r="3.4" fill="currentColor" />
              <path d="M1.5 12 H5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
            <span>
              Tap-in
              <small>1 ft, holed</small>
            </span>
          </button>
          <button className="btn btn-primary trk-nextputt" onClick={saveDraft}>
            Next putt
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 12h15M13 6l6 6-6 6" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <>
      <div className="trk-band">
        <div className="trk-top">
          <button type="button" className="trk-nav-btn" aria-label="Back to rounds, the round keeps going" onClick={() => go('/')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
          <span className="trk-course">
            <i aria-hidden="true" />
            {practice ? 'Practice round' : round.course || 'Round in progress'}
          </span>
          <button
            type="button"
            className="trk-undo-btn"
            disabled={
              state.track.phase !== 'tags' &&
              !state.track.distanceInput &&
              !round.holes.some((h) => h.putts.length || h.holedOut)
            }
            onClick={() => dispatch({ t: 'undoLast' })}
          >
            Undo
          </button>
        </div>

        <div className="trk-head">
          <div className="trk-hole-pick">
            <button type="button" className="trk-step" disabled={!prevHole} aria-label="Previous hole" onClick={() => prevHole && goHole(prevHole)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
            <button type="button" className="trk-hole-name" aria-label="All holes" onClick={() => setAllOpen(true)}>
              <b className="num">{track.hole}</b>
              <span className="trk-hole-meta">
                <small>Hole</small>
                {hole.par ? <em>Par {hole.par}</em> : null}
              </span>
            </button>
            <button type="button" className="trk-step" disabled={!nextHole} aria-label="Next hole" onClick={() => nextHole && goHole(nextHole)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
          <div className="trk-meta-right">
            {!quiet && scored.length > 0 && (
              <span className={runningScore <= 0 ? 'trk-thru good' : 'trk-thru'}>
                <b className="num">{fmtVsPar(runningScore)}</b> thru {scored.length}
              </span>
            )}
            <div className="trk-nums">
              <span>
                <b className="num">{puttsSoFar}</b> putts
              </span>
            </div>
          </div>
        </div>
        {!complete && (
          <div className="trk-strip" aria-hidden="true">
            {round.holes.map((h) => (
              <i
                key={h.hole}
                className={h.hole === track.hole ? 'now' : holedOut(h) || h.putts.some((p) => p.made) ? 'done' : undefined}
              />
            ))}
          </div>
        )}
      </div>

      {!practice && (() => {
        const nk = greenNoteForHole(round, track.hole, round.holeCount === 9);
        const saved = nk ? state.greenNotes?.[nk] : undefined;
        return saved ? (
          <button type="button" className="trk-note-bar" onClick={() => setNoteOpen(true)}>
            <b>Note</b>
            <span>{saved}</span>
          </button>
        ) : null;
      })()}

      {!hasPars && !practice && (
        <button className="btn btn-ghost btn-wide" style={{ marginTop: 12 }} onClick={() => setCourseOpen(true)}>
          Add the course to fill in pars
        </button>
      )}

      {complete ? (
        <div className="trk-close">
          {holedOut(hole) && <p className="trk-close-note">Chipped in. No putts on this hole.</p>}
          {hole.putts.length > 0 && (
            <div className="trk-putt-sec">
              <div className="hs-head">
                <span>Putts on this hole</span>
                <span className="trk-putt-count">{hole.putts.length === 1 ? '1 putt' : `${hole.putts.length} putts`}</span>
              </div>
              <div className="trk-close-putts">
                {hole.putts.map((p, i) => (
                  <div key={i} className={p.made ? 'trk-putt-row made' : 'trk-putt-row'}>
                    <i className="trk-putt-dot" aria-hidden="true" />
                    <b className="num">{p.d} ft</b>
                    <small>{p.made ? (p.d <= 1 && i > 0 ? 'Tap-in, holed' : 'Holed') : missWords(p)}</small>
                    <button
                      type="button"
                      aria-label={`remove putt ${i + 1}`}
                      onClick={() => dispatch({ t: 'removePutt', roundId: round.id, hole: hole.hole, index: i })}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
            {!practice &&
              (!state.puttsOnly || scoreForHole === hole.hole || hole.strokes !== undefined ? (
                <div className="trk-close-score">
                  <HoleScore
                    hole={hole}
                    quiet
                    onChange={(patch) => dispatch({ t: 'setHoleScore', roundId: round.id, hole: hole.hole, patch })}
                  />
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-ghost btn-wide"
                  style={{ marginBottom: 10 }}
                  onClick={() => setScoreForHole(hole.hole)}
                >
                  Add hole score
                </button>
              ))}
          <TrackCard
            round={round}
            now={hole.hole}
            next={roundComplete || backNineCatchUp ? undefined : next}
            showScore={!quiet && !practice && !state.puttsOnly}
            onPick={goHole}
          />
          {roundComplete || backNineCatchUp ? (
            <button
              className="btn btn-primary btn-wide trk-next"
              disabled={!canFinish}
              onClick={() => (practice ? finish() : setFinishing(true))}
            >
              {practice ? 'Finish practice round' : backNineCatchUp ? 'Finish back 9' : 'Finish round'}
            </button>
          ) : (
            <button className="btn btn-primary btn-wide trk-next" onClick={() => goHole(next)}>
              <span>
                <small>Next</small> Hole {next}
                {nextPar ? ` · Par ${nextPar}` : ''}
              </span>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 12h15M13 6l6 6-6 6" />
              </svg>
            </button>
          )}
        </div>
      ) : track.phase === 'distance' ? (
        <>
          <div className="trk-ask">
            <span className="trk-putt-tag">Putt {puttNo}</span>
            <span>{hole.putts.length ? 'How far is it now?' : 'How far?'}</span>
            {hole.putts.length === 0 && !practice && (
              <button
                type="button"
                className="trk-chip"
                onClick={() => dispatch({ t: 'setHoleScore', roundId: round.id, hole: hole.hole, patch: { holedOut: true } })}
              >
                Chipped in
              </button>
            )}
            {round.holeCount === 18 && holesPlayed === 0 && track.hole === 1 && hole.putts.length === 0 && (
              <button type="button" className="trk-chip" onClick={() => goHole(10)}>
                Start on 10
              </button>
            )}
            {greenMap && (
              <button type="button" className={track.pin ? 'trk-chip trk-green on' : 'trk-chip trk-green'} onClick={() => setGreenOpen(true)}>
                <GreenOutline map={greenMap} size={20} />
                Green
              </button>
            )}
            {!practice && greenNoteForHole(round, track.hole, round.holeCount === 9) && (
              <button
                type="button"
                className={
                  state.greenNotes?.[greenNoteForHole(round, track.hole, round.holeCount === 9)!]
                    ? 'trk-chip on'
                    : 'trk-chip'
                }
                onClick={() => setNoteOpen(true)}
              >
                Note
              </button>
            )}
          </div>
          {hole.putts.length > 0 && (
            <div className="putt-log">
              {hole.putts.map((p, i) => (
                <span key={i} className="putt-pill">
                  {p.d} ft, {missWords(p)}
                  <button aria-label={`remove putt ${i + 1}`} onClick={() => dispatch({ t: 'removePutt', roundId: round.id, hole: hole.hole, index: i })}>
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
          <div className="readout">
            <button
              type="button"
              className="readout-step"
              aria-label="One foot shorter"
              disabled={!d || d <= 1}
              onClick={() => dispatch({ t: 'setTrack', patch: { distanceInput: String(Math.max(1, d - 1)) } })}
            >
              −1
            </button>
            <span className={track.distanceInput ? 'd num' : 'd num dim'}>{track.distanceInput || '0'}</span>
            <span className="unit">ft</span>
            <button
              type="button"
              className="readout-step"
              aria-label="One foot longer"
              onClick={() => dispatch({ t: 'setTrack', patch: { distanceInput: String(Math.min(120, (d || 0) + 1)) } })}
            >
              +1
            </button>
          </div>
          <div className="trk-quick">
            {QUICK.map((q) => (
              <button
                key={q}
                type="button"
                className={track.distanceInput === String(q) ? 'on' : undefined}
                onClick={() => dispatch({ t: 'setTrack', patch: { distanceInput: String(q) } })}
              >
                {q}
              </button>
            ))}
          </div>
          <Keypad
            value={track.distanceInput}
            onChange={(v) => dispatch({ t: 'setTrack', patch: { distanceInput: v } })}
            onTapIn={tapIn}
          />
          <div className="trk-made-missed">
            <button
              className="btn trk-missed"
              disabled={!canSubmit}
              onClick={() =>
                dispatch({
                  t: 'setTrack',
                  patch: {
                    phase: 'tags',
                    draft: {
                      d,
                      made: false,
                      ...(state.quickTags && d > 2
                        ? { executionAssessed: true, strike: 'centre' as const, uncommitted: false }
                        : {}),
                      ...pinned,
                    },
                  },
                })
              }
            >
              <svg width="26" height="16" viewBox="0 0 26 16" aria-hidden="true">
                <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
                <circle cx="21" cy="8" r="3" fill="currentColor" />
              </svg>
              Missed
            </button>
            {state.quickTags && hole.putts.length === 0 && !inTarget(d || 0) && (
              <button
                className="btn trk-twoputt"
                disabled={!canSubmit}
                onClick={() => {
                  const cleanDefaults =
                    d > 2 ? { executionAssessed: true, strike: 'centre' as const, uncommitted: false } : {};
                  if (d > 15) {
                    dispatch({ t: 'addPutt', putt: { d, made: false, ...cleanDefaults, ...pinned } });
                    tapIn();
                  } else {
                    dispatch({
                      t: 'setTrack',
                      patch: { phase: 'tags', draft: { d, made: false, ...cleanDefaults, ...pinned } },
                    });
                  }
                }}
              >
                2-putt
              </button>
            )}
            <button
              className="btn btn-primary trk-made"
              disabled={!canSubmit}
              onClick={() =>
                d >= BREAK_PROMPT_FROM && (!state.quickTags || inTarget(d))
                  ? dispatch({ t: 'setTrack', patch: { phase: 'tags', draft: { d, made: true, ...pinned } } })
                  : dispatch({
                      t: 'addPutt',
                      putt: {
                        d,
                        made: true,
                        ...(state.quickTags && d > 2
                          ? { executionAssessed: true, strike: 'centre' as const, uncommitted: false }
                          : {}),
                        ...pinned,
                      },
                    })
              }
            >
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.2" />
                <circle cx="12" cy="12" r="4" fill="var(--accent)" />
              </svg>
              Made
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="trk-tag-head">
            <button type="button" className="pill-btn icon" aria-label="Back to distance" onClick={back}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
            <span className="trk-putt-tag">Putt {puttNo}</span>
            <b className="num">{draft.d} ft</b>
            <span className={draft.made ? 'trk-result made' : 'trk-result'}>{draft.made ? 'Holed' : 'Missed'}</span>
          </div>

          {/* The break comes first: it decides which side of the finish grid is high. */}
          {showMore && (
            <>
              <div className="field-label">
                How it broke
                {!breakStory(dirs) && dirsWords(dirs) ? <span className="muted"> · {dirsWords(dirs)}</span> : null}
              </div>
              <div className="trk-break">
                {SIDE_CHIPS.map((c) => (
                  <button
                    key={c.dir}
                    type="button"
                    className={dirs.includes(c.dir) ? 'on' : undefined}
                    aria-pressed={dirs.includes(c.dir)}
                    onClick={() => setDraft({ breakDirs: toggleBreak(dirs, c.dir) })}
                  >
                    <svg width="16" height="22" viewBox="0 0 16 22" aria-hidden="true">
                      <circle cx="8" cy="3.5" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
                      <path d={c.path} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                      <circle cx="8" cy="19" r="2.2" fill="currentColor" />
                    </svg>
                    {c.label}
                  </button>
                ))}
              </div>
              <div className="trk-break slope">
                {SLOPE_CHIPS.map((c) => (
                  <button
                    key={c.dir}
                    type="button"
                    className={dirs.includes(c.dir) ? 'on' : undefined}
                    aria-pressed={dirs.includes(c.dir)}
                    onClick={() => setDraft({ breakDirs: toggleBreak(dirs, c.dir) })}
                  >
                    <svg width="22" height="14" viewBox="0 0 22 14" aria-hidden="true">
                      <path d={c.path} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                    </svg>
                    {c.label}
                  </button>
                ))}
              </div>
              {breakStory(dirs) && <p className="small brk-story">{breakStory(dirs)}</p>}
              {slopeOf(dirs) && (
                <>
                  <div className="field-label">{slopeOf(dirs) === 'uphill' ? 'Uphill' : 'Downhill'}, how much</div>
                  <div className="chips chips-sm">
                    {SLOPE_STEPS.map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={draft.slopeAs === n ? 'chip chip-on' : 'chip'}
                        aria-pressed={draft.slopeAs === n}
                        onClick={() => setDraft({ slopeAs: draft.slopeAs === n ? undefined : n })}
                      >
                        {SLOPE_LABELS[n]}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
          {!showMore && !draft.made && (
            <>
              {(draft.d ?? 0) >= 3 && (draft.d ?? 0) <= 15 && (
                <>
                  <div className="field-label">
                    Break <span className="muted">· optional</span>
                  </div>
                  <div className="trk-break">
                    {SIDE_CHIPS.map((c) => (
                      <button
                        key={c.dir}
                        type="button"
                        className={dirs.includes(c.dir) ? 'on' : undefined}
                        aria-pressed={dirs.includes(c.dir)}
                        onClick={() => setDraft({ breakDirs: toggleBreak(dirs, c.dir) })}
                      >
                        <svg width="16" height="22" viewBox="0 0 16 22" aria-hidden="true">
                          <circle cx="8" cy="3.5" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
                          <path d={c.path} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                          <circle cx="8" cy="19" r="2.2" fill="currentColor" />
                        </svg>
                        {c.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <div className="field-label">
                Why it missed <span className="muted">· 1 tap, optional</span>
              </div>
              <div className="chips chips-sm trk-why-chips">
                <button
                  type="button"
                  className={draft.lip ? 'chip chip-on' : 'chip'}
                  aria-pressed={!!draft.lip}
                  onClick={() => {
                    const nextLip = !draft.lip;
                    setDraft({
                      lip: nextLip || undefined,
                      ...(nextLip ? { missSide: 'online', speed: 'good' } : {}),
                    });
                  }}
                >
                  Lip-out
                </button>
                <button
                  type="button"
                  className={draft.wrongWay ? 'chip chip-on' : 'chip'}
                  aria-pressed={!!draft.wrongWay}
                  onClick={() => setDraft({ wrongWay: draft.wrongWay ? undefined : true })}
                >
                  Misread
                </button>
                <button
                  type="button"
                  className={draft.decel ? 'chip chip-on' : 'chip'}
                  aria-pressed={!!draft.decel}
                  onClick={() =>
                    setDraft({
                      decel: draft.decel ? undefined : true,
                      executionAssessed: true,
                      strike: draft.strike ?? 'centre',
                      uncommitted: draft.uncommitted ?? false,
                    })
                  }
                >
                  Bad pace
                </button>
                <button
                  type="button"
                  className={draft.pull ? 'chip chip-on' : 'chip'}
                  aria-pressed={!!draft.pull}
                  onClick={() =>
                    setDraft({
                      pull: draft.pull ? undefined : true,
                      executionAssessed: true,
                      strike: draft.strike ?? 'centre',
                      uncommitted: draft.uncommitted ?? false,
                    })
                  }
                >
                  Pulled / pushed
                </button>
                <button
                  type="button"
                  className={draft.uncommitted ? 'chip chip-on' : 'chip'}
                  aria-pressed={!!draft.uncommitted}
                  onClick={() =>
                    setDraft({
                      uncommitted: !draft.uncommitted,
                      executionAssessed: true,
                      strike: draft.strike ?? 'centre',
                    })
                  }
                >
                  Not committed
                </button>
              </div>
            </>
          )}
          {!draft.made && (
            <>
              <div className="field-label">Where it finished</div>
              <MissGrid
                side={draft.missSide}
                dirs={dirs}
                speed={draft.speed}
                onPick={(missSide, speed) => {
                  const wasLipCell = draft.missSide === 'online' && draft.speed === 'good';
                  const isLipCell = missSide === 'online' && speed === 'good';
                  setDraft({
                    missSide,
                    speed,
                    ...(isLipCell ? { lip: true } : wasLipCell ? { lip: false } : {}),
                  });
                }}
              />
            </>
          )}

          {onTarget && (
            <p className="target-flag">
              Your target distance. Tag how it broke{targetType === 'slice' ? ' and the read' : ''}, and this putt counts
              toward the check.
            </p>
          )}
          {!showMore ? (
            <button type="button" className="trk-more" onClick={() => setMoreFor(puttKey)}>
              <span>
                How it broke, the read and the stroke <small>optional</small>
              </span>
              <span aria-hidden="true">›</span>
            </button>
          ) : (
            <>
              {/* Same screen, no second step: the stroke gets tagged on nearly every putt, and a page
              change per putt is what made logging slower than before the redesign. */}
              {hasSide && (
                <>
                  <div className="field-label">The read</div>
                  <ReadBreak
                    dirs={dirs}
                    readAs={draft.readAs}
                    brokeAs={draft.brokeAs}
                    wrongWay={!!draft.wrongWay}
                    onPick={(readAs, brokeAs, wrongWay) => setDraft({ readAs, brokeAs, wrongWay: wrongWay || undefined })}
                  />
                </>
              )}
              <StrokeTags putt={draft} onPatch={setDraft} />
            </>
          )}
          {saveBar}
        </>
      )}

      {!complete && !canFinish && (
        <p className="small muted trk-short">
          {holesPlayed === 0
            ? 'Log a hole before finishing. Nine is the minimum a round can be saved at.'
            : `Finish opens after nine holes. ${shortBy} to go.`}
        </p>
      )}

      {!complete && (
        <div className="btn-row trk-end">
          <button className="btn" disabled={!canFinish} onClick={() => (practice ? finish() : setFinishing(true))}>
            {practice ? 'Finish practice round' : 'Finish round'}
          </button>
          <ConfirmButton
            style={{ flex: '0 0 auto' }}
            label="Discard"
            confirmLabel="Tap again to discard"
            onConfirm={() => {
              dispatch({ t: 'deleteRound', id: round.id });
              replaceRoute(practice ? '/practice' : '/');
            }}
          />
        </div>
      )}

      {greenOpen && greenMap && greens && (
        <GreenSheet
          map={greenMap}
          title={`Hole ${track.hole}${greenName && /\D/.test(greenName) ? ` · ${greenName}` : ''}`}
          source={greens.source}
          noteKey={greenNoteForHole(round, track.hole, round.holeCount === 9)}
          onUse={
            track.phase === 'distance'
              ? (pin, feet) => {
                  dispatch({ t: 'setTrack', patch: { distanceInput: String(feet), pin } });
                  setGreenOpen(false);
                }
              : undefined
          }
          onClose={() => setGreenOpen(false)}
        />
      )}

      {noteOpen && !practice && (
        <Sheet title={`Hole ${track.hole} note`} onClose={() => setNoteOpen(false)}>
          <GreenNoteBox noteKey={greenNoteForHole(round, track.hole, round.holeCount === 9)} autoFocus />
        </Sheet>
      )}

      {allOpen && (
        <Sheet title="All holes" onClose={() => setAllOpen(false)}>
          <p className="small muted" style={{ margin: '0 0 12px' }}>
            Jump anywhere. A blank hole is one to come back to.
          </p>
          <div className="all-holes">
            {round.holes.map((h) => {
              const done = holedOut(h) || h.putts.some((p) => p.made);
              const now = h.hole === track.hole;
              return (
                <button
                  key={h.hole}
                  type="button"
                  className={now ? 'now' : done ? 'done' : 'todo'}
                  onClick={() => {
                    goHole(h.hole);
                    setAllOpen(false);
                  }}
                >
                  <b className="num">{h.hole}</b>
                  <small>
                    {now && !done
                      ? `Now · putt ${h.putts.length + 1}`
                      : done
                        ? holedOut(h)
                          ? 'chipped in'
                          : `${h.putts.length} ${h.putts.length === 1 ? 'putt' : 'putts'}`
                        : ''}
                  </small>
                </button>
              );
            })}
          </div>
        </Sheet>
      )}

      {courseOpen && (
        <Sheet title="Course" onClose={() => setCourseOpen(false)}>
          <CoursePicker
            holeCount={round.holeCount}
            value={choice}
            onChange={(c) => {
              setChoice(c);
              if (!c.pars?.length) return;
              dispatch({
                t: 'applyCourse',
                roundId: round.id,
                course: c.name,
                courseId: c.courseId,
                tee: c.tee,
                pars: round.holeCount === 9 && c.pars.length > 9 ? c.pars.slice(0, 9) : c.pars,
              });
              setCourseOpen(false);
            }}
          />
        </Sheet>
      )}

      {finishing && (
        <Sheet title="Finish round" onClose={() => setFinishing(false)}>
          <div className="field-label" style={{ marginTop: 0 }}>
            Score (optional)
          </div>
          <input
            type="number"
            inputMode="numeric"
            value={score}
            placeholder={totalStrokes ? String(totalStrokes) : undefined}
            onChange={(e) => setScore(e.target.value)}
          />
          <p className="small muted">
            {totalStrokes
              ? `Your hole scores add up to ${totalStrokes}. Leave this blank to use that.`
              : 'Greens in regulation come from the hole scores, so there is nothing else to fill in.'}
          </p>
          <button className="btn btn-primary btn-wide" style={{ marginTop: 12 }} onClick={finish}>
            Save round
          </button>
        </Sheet>
      )}
    </>
  );
}
