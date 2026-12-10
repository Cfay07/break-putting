import { Fragment, useMemo, useState } from 'react';
import { CompareRounds } from '../components/CompareRounds';
import { ConfirmButton } from '../components/ConfirmButton';
import { NewRoundSheet } from '../components/NewRoundSheet';
import { CrownHole } from '../components/MomentMark';
import { NoThreeMark } from '../components/NoThreeMark';
import { shortCourse } from '../lib/roundSummary';
import { PutterTag } from '../components/PutterTag';
import { fmtDate, fmtDay, signed } from '../lib/format';
import { go } from '../lib/router';
import { bleedsIn } from '../lib/bleed';
import { formOf } from '../lib/form';
import { roundHighlights, type ChanceOf } from '../lib/highlights';
import { modelForPutter } from '../lib/makeability';
import { makeChanceOf } from '../lib/xp';
import { holesPlayed, roundScale, roundStats } from '../lib/stats';
import { byPlayed, type Round } from '../lib/types';
import { liveRound, useApp } from '../lib/store';

const SORTS = ['recent', 'best', 'worst'] as const;
type Sort = (typeof SORTS)[number];
const SORT_LABELS: Record<Sort, string> = { recent: 'Recent', best: 'Best', worst: 'Worst' };
const BEST_WINDOW = 12;
const LONG_SHOT = 0.05;

export function Rounds() {
  const { state, dispatch } = useApp();
  const live = liveRound(state);
  const [sort, setSort] = useState<Sort>('recent');
  const finished = useMemo(() => {
    const rows = state.rounds
      .filter((r) => r.finished)
      .map((r) => ({
        round: r,
        stats: roundStats(r, state.baseline),
        // Two numbers, because a mistake that cost nothing is not the same as no mistake and
        // the card could not tell them apart when it only counted shots.
        mistakes: bleedsIn(r).length,
        bled: bleedsIn(r).reduce((n, b) => n + b.shots, 0),
        form: formOf(r, state.baseline),
      }));
    rows.sort((a, b) => byPlayed(b.round, a.round));
    if (sort !== 'recent') {
      // Nine-hole rounds double, so a tidy nine cannot outrank a good eighteen on volume alone.
      // The sort is stable, so rounds that tie stay in date order.
      const sg = (x: (typeof rows)[number]) => x.stats.sg * roundScale(x.round);
      const dir = sort === 'best' ? -1 : 1;
      rows.sort((a, b) => (sg(a) - sg(b)) * dir);
    }
    return rows;
  }, [state.rounds, state.baseline, sort]);
  // Copper claims only what it can back up: the best putting in the rounds on screen, not a season best.
  const bestId = useMemo(() => {
    if (sort !== 'recent') return null;
    const recent = finished.slice(0, BEST_WINDOW);
    if (recent.length < 3) return null;
    const sg = (x: (typeof finished)[number]) => x.stats.sg * roundScale(x.round);
    return recent.reduce((a, b) => (sg(b) > sg(a) ? b : a)).round.id;
  }, [finished, sort]);
  const [open, setOpen] = useState(false);
  const currentPutter = state.putters.find((p) => p.active && !p.retired)?.id;
  const [showAll, setShowAll] = useState(false);
  const marks = useMemo(() => roundMarks(state.rounds, state.baseline), [state.rounds, state.baseline]);
  const putterName = (id?: string) => state.putters.find((p) => p.id === id)?.name ?? 'Unknown putter';
  const shown = showAll ? finished : finished.slice(0, 20);
  // Where the putter changed, a line in the list says so. Only in date order, where above and below mean newer and older.
  const switchAt = (i: number): { above: string; below: string; first: boolean } | null => {
    if (sort !== 'recent') return null;
    const below = shown[i].round.putterId;
    const above = i === 0 ? currentPutter : shown[i - 1].round.putterId;
    if (!above || !below || above === below) return null;
    return { above: putterName(above), below: putterName(below), first: i === 0 };
  };
  return (
    <>
      {live && (
        <div className="card card-live">
          <span className="tiny">Round in progress</span>
          <h3 style={{ marginTop: 4 }}>
            {live.practice ? 'Practice round' : live.course || fmtDate(live.date)} · hole {state.track.hole}
            {state.track.phase === 'tags'
              ? ', tagging a miss'
              : `, putt ${(live.holes.find((h) => h.hole === state.track.hole)?.putts.length ?? 0) + 1}`}
          </h3>
          <div className="btn-row" style={{ marginTop: 10 }}>
            <button className="btn btn-primary" onClick={() => go('/track')}>
              Continue
            </button>
            <ConfirmButton
              className="btn btn-ghost btn-danger"
              style={{ flex: '0 0 auto' }}
              label="Discard"
              confirmLabel="Tap again to discard"
              onConfirm={() => dispatch({ t: 'deleteRound', id: live.id })}
            />
          </div>
        </div>
      )}

      {!live && (
        <button className="btn btn-primary btn-wide btn-start" onClick={() => setOpen(true)}>
          Start a round
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 12h15M13 6l6 6-6 6" />
          </svg>
        </button>
      )}

      <div className="list-head">
        <h2>Rounds{finished.length > 0 && <span className="list-count">{finished.length}</span>}</h2>
        {finished.length >= 3 && (
          <div className="list-head-right">
            <div className="sort-pick">
              {SORTS.map((o) => (
                <button key={o} type="button" aria-pressed={sort === o} onClick={() => setSort(o)}>
                  {SORT_LABELS[o]}
                </button>
              ))}
            </div>
            <a href="#/history" className="rounds-history-top">
              History ›
            </a>
          </div>
        )}
      </div>

      {finished.length === 0 && (
        <div className="empty">
          <p style={{ margin: 0 }}>
            Nothing here yet. Tap Start a round, pick your course, then log the distance of every putt as you go. One
            round turns on your make rates and strokes gained; a handful turns on the rest.
          </p>
        </div>
      )}

      <div className="round-list">
        {shown.map(({ round: r, stats: s, mistakes, bled, form }, i) => {
          const best = r.id === bestId;
          const sw = switchAt(i);
          const mark = marks.get(r.id);
          return (
            <Fragment key={r.id}>
              {sw && (
                <a className="putter-switch" href="#/stats/t/putter">
                  <span>
                    <small>Putter switch</small>
                    {sw.first ? (
                      <>
                        <b>{sw.above}</b> from your next round, <b>{sw.below}</b> below
                      </>
                    ) : (
                      <>
                        <b>{sw.above}</b> above, <b>{sw.below}</b> below
                      </>
                    )}
                  </span>
                  <em>By putter ›</em>
                </a>
              )}
            <button className={best ? 'round-card best' : 'round-card'} onClick={() => go(`/round/${r.id}`)}>
              <span className="score-badge">
                <span className="score-badge-n num">{r.score ?? '--'}</span>
                <span className="score-badge-holes">{holesPlayed(r) || r.holes.length} holes</span>
              </span>
              <span className="round-card-body">
                <span className="round-card-course">
                  <span className="round-card-name">{shortCourse(r.course) || 'Course not named'}</span>
                  {mark === 'crown' && <CrownHole size={18} />}
                  {mark === 'clean' && <NoThreeMark />}
                  {r.competitive && <TrophyMark />}
                  {sort !== 'recent' && r.putterId !== currentPutter && <PutterTag putterId={r.putterId} />}
                </span>
                <span className="round-card-meta">
                  {fmtDay(r.date)}
                  {best ? ` · best of last ${BEST_WINDOW}` : ` · ${s.totalPutts} putts`}
                </span>
              </span>
              <span className="round-card-right">
                <span className={`round-card-sg num ${s.sg >= 0 ? 'pos' : 'neg'}`}>{signed(s.sg, 2)}</span>
                {/* Form when the putts were judged. Until then, what putting mistakes put on the card. */}
                {form ? (
                  <span className="round-card-form num">
                    Form <b>{form.score.toFixed(1)}</b>
                  </span>
                ) : (
                  mistakes > 0 && (
                    <span
                      className={bled > 0 ? 'bleed-tag' : 'bleed-tag clean'}
                      aria-label={bled > 0 ? `putting mistakes put ${bled} on the card` : 'a putting mistake'}
                    >
                      <DropMark />
                      {bled > 0 ? `${bled} bled` : 'no cost'}
                    </span>
                  )
                )}
              </span>
            </button>
            </Fragment>
          );
        })}
      </div>

      {finished.length > 20 && !showAll && (
        <button className="btn btn-ghost btn-wide" onClick={() => setShowAll(true)}>
          Show all {finished.length} rounds
        </button>
      )}

      <CompareRounds
        rounds={finished.map((x) => x.round).sort((a, b) => byPlayed(b, a))}
        baseline={state.baseline}
      />

      {open && <NewRoundSheet onClose={() => setOpen(false)} />}
    </>
  );
}

/**
 * One mark per round at most, and only for putting: the crown when the shot of the round was a
 * putt under a 5% chance, else the no-three-putt mark for a full nine or more without one. Every
 * round has a shot of the round, so the list only crowns the long ones or the crown means nothing.
 */
function roundMarks(rounds: Round[], baseline: [number, number][]): Map<string, 'crown' | 'clean'> {
  const chances = new Map<string, ChanceOf>();
  const out = new Map<string, 'crown' | 'clean'>();
  for (const r of rounds) {
    if (!r.finished || r.practice) continue;
    let chanceOf = chances.get(r.putterId);
    if (!chanceOf) {
      const model = modelForPutter(rounds, r.putterId);
      chanceOf = (p) => makeChanceOf(model, p);
      chances.set(r.putterId, chanceOf);
    }
    const { shot } = roundHighlights(r, rounds, baseline, chanceOf);
    if (shot && shot.kind !== 'chipin' && shot.chance !== null && shot.chance < LONG_SHOT) out.set(r.id, 'crown');
    else if (holesPlayed(r) >= 9 && r.holes.every((h) => h.putts.length < 3)) out.set(r.id, 'clean');
  }
  return out;
}

/** A putting mistake. Drawn, so it reads the same on every phone, unlike the emoji it replaces. */
function DropMark() {
  return (
    <svg width="9" height="12" viewBox="0 0 9 12" aria-hidden="true">
      <path d="M4.5 0.5C4.5 0.5 0.8 5 0.8 7.6a3.7 3.7 0 0 0 7.4 0C8.2 5 4.5 0.5 4.5 0.5Z" fill="currentColor" />
    </svg>
  );
}

/** A tournament round. The trophy from the design board, drawn so it matches the drop beside it. */
function TrophyMark() {
  return (
    <svg className="round-trophy" width="15" height="15" viewBox="0 0 16 16" role="img" aria-label="Tournament">
      <path
        d="M4.5 2h7v3.5a3.5 3.5 0 0 1-7 0V2ZM4.5 3H2.2c0 2 .9 3.3 2.6 3.6M11.5 3h2.3c0 2-.9 3.3-2.6 3.6M8 9v3M5.5 14h5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
