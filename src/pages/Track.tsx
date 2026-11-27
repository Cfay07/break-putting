import { useState } from 'react';
import { HoleScore, fmtVsPar } from '../components/HoleScore';
import { ConfirmButton } from '../components/ConfirmButton';
import { CoursePicker, type CourseChoice } from '../components/CoursePicker';
import { Keypad } from '../components/Keypad';
import { MissGrid } from '../components/MissGrid';
import { ReadBreak } from '../components/ReadBreak';
import { StrokeTags } from '../components/StrokeTags';
import { Sheet } from '../components/Sheet';
import { go, replaceRoute } from '../lib/router';
import { bleedMarks, liveBleed } from '../lib/bleed';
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
import { holeSG } from '../lib/sg';
import { dirsWords } from '../components/PuttCard';
import { signed } from '../lib/format';

export const REVEAL_KEY = 'break.reveal';

const QUICK = [10, 15, 20, 25, 30, 40, 50];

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
  const [detailFor, setDetailFor] = useState<string | null>(null);
  const [allOpen, setAllOpen] = useState(false);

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
  const complete = holedOut(hole) || (hole.putts.length > 0 && hole.putts[hole.putts.length - 1].made);
  const roundComplete = round.holes.every((h) => holedOut(h) || h.putts.some((p) => p.made));
  const holesPlayed = round.holes.filter((h) => h.putts.length > 0 || holedOut(h)).length;
  // Every per-round number is quoted on an eighteen-hole footing, so a short round is multiplied
  // up. Nine keeps that at double; one hole was being counted eighteen times.
  const MIN_FINISH = 9;
  const canFinish = holesPlayed >= MIN_FINISH;
  const shortBy = MIN_FINISH - holesPlayed;
  const scored = round.holes.filter((h) => holeVsPar(h) !== undefined);
  const runningScore = scored.reduce((sum, h) => sum + (holeVsPar(h) ?? 0), 0);
  const totalStrokes = round.holes.reduce((sum, h) => sum + (h.strokes ?? 0), 0);
  const bleed = liveBleed(round);
  // Only the first par or better after a mistake, the same hole the scorecard ticks.
  const ended = bleedMarks(round).ended.has(hole.hole) && (holeVsPar(hole) ?? 1) <= 0;
  // Competitive rounds hide the score and the bleed drop without anyone remembering a setting.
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

  const back = () => dispatch({ t: 'setTrack', patch: { phase: 'distance', distanceInput: '', draft: null } });
  const goHole = (n: number) => dispatch({ t: 'setTrack', patch: { hole: n, phase: 'distance', distanceInput: '', draft: null } });
  const tapIn = () => dispatch({ t: 'addPutt', putt: { d: 1, made: true } });
  const saveDraft = () => dispatch({ t: 'addPutt', putt: { ...draft, d: draft.d!, made: !!draft.made } });
  const puttNo = hole.putts.length + 1;
  const prevHole = track.hole > 1 ? track.hole - 1 : null;
  const nextHole = track.hole < round.holeCount ? track.hole + 1 : null;
  const dirs = draft.breakDirs ?? [];
  const hasSide = dirs.some((x) => x === 'L→R' || x === 'R→L' || x === 'straight');
  const sg = hole.putts.length ? holeSG(state.baseline, hole.putts.map((p) => p.d), hole.putts.length) : null;
  const next = nextUnplayed(round, hole.hole);
  const nextPar = round.holes.find((h) => h.hole === next)?.par;
  const puttsSoFar = round.holes.reduce((n, h) => n + h.putts.length, 0);
  // Pinned above the tab bar: a fully tagged miss runs past the bottom of a phone, and scrolling
  // to save every putt adds up over a round. A miss saves two ways: tapped in, or a next putt.
  const saveBar = (
    <div className="tag-save trk-save">
      <span className="trk-save-label">
        Save putt {puttNo}
        {!draft.made && <small>Tap-in saves both and closes the hole</small>}
      </span>
      {draft.made ? (
        <button className="btn btn-primary btn-wide" onClick={saveDraft}>
          Save putt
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
      <div className="trk-top">
        <button type="button" className="pill-btn icon" aria-label="Back to rounds, the round keeps going" onClick={() => go('/')}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
        <span className="trk-course">
          <i aria-hidden="true" />
          {practice ? 'Practice round' : round.course || 'Round in progress'}
        </span>
        <button type="button" className="pill-btn" onClick={() => dispatch({ t: 'undoLast' })}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 14L4 9l5-5" />
            <path d="M4 9h11a5 5 0 0 1 0 10h-3" />
          </svg>
          Undo
        </button>
      </div>

      <div className="trk-hole">
        <button type="button" className="trk-arrow" disabled={!prevHole} aria-label="Previous hole" onClick={() => prevHole && goHole(prevHole)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <button type="button" className="trk-hole-name" aria-label="All holes" onClick={() => setAllOpen(true)}>
          <small>Hole</small>
          <b className="num">{track.hole}</b>
          {hole.par ? <em>Par {hole.par}</em> : null}
        </button>
        <button type="button" className="trk-arrow" disabled={!nextHole} aria-label="Next hole" onClick={() => nextHole && goHole(nextHole)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>
      <div className="trk-strip" aria-hidden="true">
        {round.holes.map((h) => (
          <i
            key={h.hole}
            className={h.hole === track.hole ? 'now' : holedOut(h) || h.putts.some((p) => p.made) ? 'done' : undefined}
          />
        ))}
      </div>
      <div className="trk-stats">
        {!quiet && scored.length > 0 && (
          <span>
            <b className="num">{fmtVsPar(runningScore)}</b> thru {scored.length}
          </span>
        )}
        <span>
          <b className="num">{puttsSoFar}</b> putts
        </span>
        {!quiet && (
          <span className={bleed.strokes > 0 ? 'bled' : undefined}>
            <svg width="10" height="12" viewBox="0 0 16 18" aria-hidden="true">
              <path d="M8 1c3.2 3.9 5.5 6.7 5.5 9.7a5.5 5.5 0 0 1-11 0C2.5 7.7 4.8 4.9 8 1z" fill="currentColor" />
            </svg>
            <b className="num">{bleed.strokes}</b> bled
          </span>
        )}
      </div>

      {!hasPars && !practice && (
        <button className="btn btn-ghost btn-wide" style={{ marginTop: 12 }} onClick={() => setCourseOpen(true)}>
          Add the course to fill in pars
        </button>
      )}

      {complete ? (
        <div className="trk-close">
          <div className="trk-close-head">
            <span>
              <b className="num">{holedOut(hole) ? 0 : hole.putts.length}</b>
              {holedOut(hole) ? 'chipped in' : hole.putts.length === 1 ? 'putt' : 'putts'}
            </span>
            {sg !== null && (
              <span className="trk-close-sg">
                <b className={`num ${sg <= -0.5 ? 'neg' : sg > 0 ? 'pos' : ''}`}>{signed(sg)}</b>
                <small>Strokes gained</small>
              </span>
            )}
          </div>
          {hole.putts.length > 0 && (
            <div className="trk-close-putts">
              {hole.putts.map((p, i) => (
                <span key={i} className={p.made ? 'made' : undefined}>
                  <b className="num">{p.d} ft</b>
                  <small>{p.made ? (p.d <= 1 && i > 0 ? 'tap-in, holed' : 'holed') : missWords(p)}</small>
                  <button
                    type="button"
                    aria-label={`remove putt ${i + 1}`}
                    onClick={() => dispatch({ t: 'removePutt', roundId: round.id, hole: hole.hole, index: i })}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
          {!practice && (
            <div className="trk-close-score">
              <HoleScore
                hole={hole}
                onChange={(patch) => dispatch({ t: 'setHoleScore', roundId: round.id, hole: hole.hole, patch })}
              />
            </div>
          )}
          {!quiet && ended && <p className="trk-close-note">Bleeding stopped. That par ended it.</p>}
          {roundComplete ? (
            <button
              className="btn btn-primary btn-wide trk-next"
              disabled={!canFinish}
              onClick={() => (practice ? finish() : setFinishing(true))}
            >
              {practice ? 'Finish practice round' : 'Finish round'}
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
            <span className={track.distanceInput ? 'd num' : 'd num dim'}>{track.distanceInput || '0'}</span>
            <span className="unit">ft</span>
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
              onClick={() => dispatch({ t: 'setTrack', patch: { phase: 'tags', draft: { d, made: false } } })}
            >
              <svg width="26" height="16" viewBox="0 0 26 16" aria-hidden="true">
                <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
                <circle cx="21" cy="8" r="3" fill="currentColor" />
              </svg>
              Missed
            </button>
            <button
              className="btn btn-primary trk-made"
              disabled={!canSubmit}
              onClick={() =>
                d >= BREAK_PROMPT_FROM && (!state.quickTags || inTarget(d))
                  ? dispatch({ t: 'setTrack', patch: { phase: 'tags', draft: { d, made: true } } })
                  : dispatch({ t: 'addPutt', putt: { d, made: true } })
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
      ) : detailFor === puttKey ? (
        <>
          <div className="trk-tag-head">
            <button type="button" className="pill-btn icon" aria-label="Back to the miss" onClick={() => setDetailFor(null)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
            <span className="trk-putt-tag">Putt {puttNo}</span>
            <b className="num">{draft.d} ft</b>
            <span className={draft.made ? 'trk-result made' : 'trk-result'}>{draft.made ? 'Holed' : 'Missed'}</span>
          </div>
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
          {saveBar}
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

          {!draft.made && (
            <>
              <div className="field-label">Where it finished</div>
              <MissGrid
                side={draft.missSide}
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
              <button type="button" className="trk-more" onClick={() => setDetailFor(puttKey)}>
                <span>
                  The read and the stroke <small>optional</small>
                </span>
                <span aria-hidden="true">›</span>
              </button>
            </>
          )}
          {saveBar}
        </>
      )}

      {!canFinish && (
        <p className="small muted trk-short">
          {holesPlayed === 0
            ? 'Log a hole before finishing. Nine is the minimum a round can be saved at.'
            : `${holesPlayed} ${holesPlayed === 1 ? 'hole' : 'holes'} in. A round needs nine before it can be saved, because every stat is quoted per eighteen and a shorter round gets multiplied up. ${shortBy} to go, or discard it.`}
        </p>
      )}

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
