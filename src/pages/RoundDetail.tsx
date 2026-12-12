import { Bandaid } from '../components/Bandaid';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { baselineShortName } from '../lib/baselines';
import { bleedMarks, bleedsIn } from '../lib/bleed';
import { MistakeRows } from '../components/MistakeRows';
import { holeSG } from '../lib/sg';
import { modelForPutter, putterRounds } from '../lib/makeability';
import { fitExecModel, xpotStatus, beatSpread, xpOf, makeChanceOf, roundXpRange } from '../lib/xp';
import { roundHighlights } from '../lib/highlights';
import { drawRoundSheet, pngFile, warmCardFonts } from '../lib/shareCard';
import { publishRound, shareUrl } from '../lib/shareLink';
import { currentSession } from '../lib/cloud';
import { ConfirmButton } from '../components/ConfirmButton';
import { SURFACE_LABELS } from '../lib/types';
import { ScoreMark } from '../components/ScoreMark';
import { HoleScore, fmtVsPar } from '../components/HoleScore';
import { RoundPractice } from '../components/RoundPractice';
import { FormTab } from '../components/FormTab';
import { PutterTag } from '../components/PutterTag';
import { PuttCard } from '../components/PuttCard';
import { MoreNumbers } from '../components/MoreNumbers';
import { Reveal } from '../components/Reveal';
import { REVEAL_KEY } from './Track';
import { Mark } from '../components/ScoreMark';
import { teeOf } from '../lib/courses';
import { useCourseRatings } from '../lib/useCourseRatings';
import { loadGreens, roundGreensShape, type GreenSet } from '../lib/greens';
import { SetupPills } from '../components/SetupPills';
import { GreensBook } from '../components/GreensBook';
import { RoundStory } from '../components/RoundTrophies';
import { summaryParts, shortCourse } from '../lib/roundSummary';
import { RoundSummaryCard } from '../components/RoundSummaryCard';
import { DistanceTab, LagTab, PracticeTab, ReadsTab } from '../components/RoundTabs';
import { ReadPanel } from '../components/ReadPanel';
import { PatternPanel } from '../components/PatternPanel';
import { BeatBar } from '../components/BeatBar';
import { formBand, formOf } from '../lib/form';
import { readError } from '../lib/readError';
import { usual } from '../lib/roundRanks';
import { GreenSpeedPick } from '../components/GreenSpeedPick';
import { Conditions } from '../components/Conditions';
import { CoursePicker } from '../components/CoursePicker';
import { PuttEditor } from '../components/PuttEditor';
import { SpeedBars } from '../components/SpeedBars';
import { Sheet } from '../components/Sheet';
import { fmtDateLong, fmtWeekdayLong, pctText, signed, today } from '../lib/format';
import { backLabel, go, previousRouteBut, replaceRoute } from '../lib/router';
import { holesPlayed, ninesOf, pct, roundStats, suspectHoles } from '../lib/stats';
import { findRound, useApp } from '../lib/store';
import { newsFrom } from '../lib/statsLocks';
import { holeVsPar, holedOut, type Hole, type Putt } from '../lib/types';
import { expectedFirstMakes, formVsMakesLine } from '../lib/xMakes';

/**
 * Putting strokes gained on one hole. Half a shot is the line where a hole stops being a bad
 * break and starts being the reason the round went: those get the weight so the eye finds them
 * without reading every number.
 */
/** Rounds with a Form before an average of them is worth calling your usual. */
const USUAL_MIN = 3;

type RoundTab = 'holes' | 'practice' | 'distance' | 'lag' | 'misses' | 'stroke';


function SgCell({ value }: { value: number | null }) {
  if (value === null) return <span className="sg" />;
  const cls = value <= -0.5 ? 'sg down big' : value > 0 ? 'sg up' : 'sg';
  return <span className={cls}>{value > 0 ? `+${value.toFixed(2)}` : value.toFixed(2)}</span>;
}

export function RoundDetail({ id, openHole }: { id: string; openHole?: number }) {
  const { state, dispatch } = useApp();
  const courses = useCourseRatings();
  const round = findRound(state, id);
  const tee = round ? teeOf(round, courses) : undefined;
  const [greenSet, setGreenSet] = useState<GreenSet | null>(null);
  const [bookOpen, setBookOpen] = useState(false);
  useEffect(() => {
    if (!round || round.practice) return;
    let live = true;
    loadGreens(round).then((g) => live && setGreenSet(g));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round?.courseId, round?.course]);
  const practice = !!round?.practice;
  // Back to wherever the round was opened from: Stats, a moment, a session. A reload has no
  // trail, so it falls back to the list the round lives in.
  const from = previousRouteBut((r) => r.startsWith('/round/'));
  const back = from ?? (practice ? '/stats/practice' : '/');
  // Fitted on every round with this round's putter, not just this one: one round is nowhere near
  // enough break to learn from, and a model across a putter switch would price the wrong putter.
  const makeModel = useMemo(() => modelForPutter(state.rounds, round?.putterId), [state.rounds, round?.putterId]);
  const chanceOf = useMemo(() => (p: Putt) => makeChanceOf(makeModel, p), [makeModel]);
  const highlights = useMemo(
    () =>
      round && !round.practice
        ? roundHighlights(round, state.rounds, state.baseline, chanceOf)
        : { moments: [], shot: null },
    [round, state.rounds, state.baseline, chanceOf],
  );
  const exec = useMemo(
    () => fitExecModel(makeModel, putterRounds(state.rounds, round?.putterId)),
    [makeModel, state.rounds, round?.putterId],
  );
  // Each hole counted once, from its first putt: xP already holds the putts that follow it. It
  // reads the break, so it is not putts plus strokes gained and is not meant to be.
  const roundXp = useMemo(() => {
    if (!round || !makeModel.ready) return null;
    let sum = 0;
    for (const h of round.holes) {
      if (!h.putts.length) continue;
      const v = xpOf(makeModel, state.baseline, h.putts[0]);
      if (v === null) return null;
      sum += v;
    }
    return sum;
  }, [makeModel, state.baseline, round]);
  const roundXpRangeVal = useMemo(() => {
    if (!round || roundXp === null) return null;
    return roundXpRange(round.holes, makeModel, state.baseline);
  }, [round, roundXp, makeModel, state.baseline]);
  const roundXpot = useMemo(() => {
    if (!round || !makeModel.ready) return null;
    let sum = 0;
    for (const h of round.holes) {
      if (!h.putts.length) continue;
      const st = xpotStatus(makeModel, exec, state.baseline, h.putts[0]);
      if (!st.ok) return null;
      sum += st.xpot;
    }
    return sum;
  }, [makeModel, exec, state.baseline, round]);
  // Opened straight from a stat that names a hole, so the link lands where it is pointing.
  const [editHole, setEditHole] = useState<number | null>(openHole ?? null);
  const [editPutt, setEditPutt] = useState<number | null>(null);
  const [shareNote, setShareNote] = useState('');
  const [sharing, setSharing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [speedSheet, setSpeedSheet] = useState(false);
  const [courseOpen, setCourseOpen] = useState(false);
  const [whyXp, setWhyXp] = useState(false);
  const [scoreOpen, setScoreOpen] = useState(false);
  const [reveal, setReveal] = useState(() => sessionStorage.getItem(REVEAL_KEY) === id);
  useEffect(warmCardFonts, []);
  useEffect(() => {
    if (reveal) sessionStorage.removeItem(REVEAL_KEY);
  }, [reveal]);
  // One breakdown at a time under the numbers. Holes first: it is the round itself.
  const [tab, setTab] = useState<RoundTab>('holes');
  // Only the latest round can say what it changed on Stats. An old one would announce stale news.
  const news = useMemo(() => {
    if (!round || !round.finished || round.practice) return null;
    const latest = state.rounds
      .filter((r) => r.finished && !r.practice)
      .reduce<typeof round | null>((m, r) => (!m || r.date > m.date ? r : m), null);
    return latest?.id === round.id ? newsFrom(round, state.rounds, state.putters, state.baseline) : null;
  }, [round, state.rounds, state.putters, state.baseline]);

  if (!round) {
    return (
      <div className="empty">
        <p>That round is gone.</p>
        <button className="btn btn-primary" onClick={() => go('/')}>
          Back to rounds
        </button>
      </div>
    );
  }

  const s = roundStats(round, state.baseline);
  const mismatch = round.recordedPutts && round.recordedPutts !== s.totalPutts;
  const scoringPct = pct(s.scoring);
  // The old "The numbers" card, in the recap's tile grid. Rows of four: the count, how the
  // putts went, then what only some rounds have (a score, a fitted model).
  // Your usual sits under the counts, so every number says whether today was good for you.
  const usualOf = (key: string, fmt: (v: number) => string, whole = false) => {
    const u = round.practice ? null : usual(round, state.rounds, state.baseline, key);
    if (u === null) return undefined;
    return whole ? fmt(u) : `usual ${fmt(u)}`;
  };
  const better = (mine: number, key: string, lowBetter: boolean) => {
    const u = round.practice ? null : usual(round, state.rounds, state.baseline, key);
    if (u === null || mine === u) return undefined;
    return (lowBetter ? mine < u : mine > u) ? 'pos' : 'neg';
  };
  const numberTiles: { k: string; v: string; cls?: string; sub?: string }[] = [
    {
      k: 'Putts',
      v: String(s.totalPutts),
      sub: usualOf('putts', (v) => String(Math.round(v))),
      cls: better(s.totalPutts, 'putts', true),
    },
    ...(roundXp !== null ? [{ k: 'Expected', v: roundXp.toFixed(1), sub: 'with break' }] : []),
    ...(practice ? [{ k: 'Gained', v: signed(s.sg), cls: s.sg >= 0 ? 'pos' : 'neg' }] : []),
    {
      k: '1-putts',
      v: String(s.onePutts),
      sub: usualOf('ones', (v) => String(Math.round(v))),
      cls: better(s.onePutts, 'ones', false),
    },
    {
      k: '3-putts',
      v: String(s.threePlus),
      sub: usualOf('threes', (v) => String(Math.round(v))),
      cls: better(s.threePlus, 'threes', true),
    },
    {
      k: '3 to 10 ft',
      v: pctText(scoringPct),
      sub:
        usualOf('scoring', (v) => `${Math.round(v * 100)}%`) ??
        (s.scoring.attempts ? `${s.scoring.makes} of ${s.scoring.attempts}` : undefined),
      cls: scoringPct === null ? undefined : better(scoringPct / 100, 'scoring', false),
    },
    {
      k: 'Holed',
      v: String(s.makesTotalFeet),
      sub: usualOf('feet', (v) => `feet, usual ${Math.round(v)}`, true) ?? 'feet',
      cls: better(s.makesTotalFeet, 'feet', false),
    },
  ];
  const longest = Math.max(0, ...round.holes.flatMap((h) => h.putts.filter((p) => p.made).map((p) => p.d)));
  if (longest)
    numberTiles.push({
      k: 'Longest',
      v: String(longest),
      sub: usualOf('longest', (v) => `feet, usual ${Math.round(v)}`, true) ?? 'feet holed',
      cls: better(longest, 'longest', false),
    });
  if (practice && round.score !== undefined) numberTiles.push({ k: 'Score', v: String(round.score) });
  if (s.scoredHoles > 0)
    numberTiles.push({
      k: 'Greens',
      v: String(s.gir),
      sub: usualOf('greens', (v) => String(Math.round(v))) ?? `of ${s.scoredHoles}`,
      cls: better(s.gir, 'greens', false),
    });
  // Fewer than eight rounds to compare with: the usual lines are missing for that reason, not by design.
  const noUsualYet = !practice && usual(round, state.rounds, state.baseline, 'putts') === null;
  if (roundXpot !== null) numberTiles.push({ k: 'After stroke', v: roundXpot.toFixed(1), sub: 'putts' });
  const hole = editHole !== null ? round.holes.find((h) => h.hole === editHole) : undefined;

  const sgOf = (h: { putts: { d: number }[] }) =>
    h.putts.length
      ? holeSG(
          state.baseline,
          h.putts.map((p) => p.d),
          h.putts.length,
        )
      : null;
  const marks = bleedMarks(round);
  const bleeds = bleedsIn(round);
  const bledShots = bleeds.reduce((n, b) => n + b.shots, 0);
  const suspect = suspectHoles(round);
  const read = readError([round]);
  const summary = practice ? null : summaryParts(round, state.baseline);
  // Rating and slope for the tee played, scaled to nine holes when a nine came off an eighteen.
  const holesCount = holesPlayed(round) || round.holeCount;
  const rated =
    tee?.rating && tee.slope
      ? {
          rating: tee.pars.length === holesCount ? tee.rating : (tee.rating * holesCount) / tee.pars.length,
          slope: tee.slope,
        }
      : null;
  const greensShape = greenSet ? roundGreensShape(round, greenSet) : null;
  const form = round.practice ? null : formOf(round, state.baseline);
  const usualForm = (() => {
    const others = state.rounds
      .filter((r) => r.id !== round.id && r.finished && !r.practice && !(r as { deleted?: boolean }).deleted)
      .map((r) => formOf(r, state.baseline))
      .filter((f) => f !== null);
    return others.length >= USUAL_MIN
      ? { score: others.reduce((a, f) => a + f.score, 0) / others.length, rounds: others.length }
      : null;
  })();
  const beats = beatSpread(state.baseline, [round as never]);
  const xMakes = practice ? null : expectedFirstMakes(round, state.baseline, chanceOf);
  const quadLine = form ? formVsMakesLine(form.score, xMakes) : null;
  const baseWord = baselineShortName(state.baseline);
  const tabs: { key: RoundTab; label: string }[] = [
    { key: 'holes', label: 'Scorecard' },
    { key: 'stroke', label: 'Form' },
    { key: 'distance', label: 'Distance' },
    { key: 'lag', label: 'Lag' },
    { key: 'misses', label: 'Reads' },
    { key: 'practice', label: 'Drills' },
  ];
  const nines = ninesOf(round);
  const share = () => {
    if (!currentSession()) {
      setShareNote('Sign in first so the link has somewhere to live.');
      return;
    }
    setSharing(true);
    setShareNote('Making a link…');
    const card = pngFile(
      drawRoundSheet({
        round,
        stats: s,
        baseline: state.baseline,
        putter: state.putters.find((p) => p.id === round.putterId)?.name,
        shot: highlights.shot,
      }),
      `break-${round.date}.png`,
    );
    void publishRound(round, state.baseline)
      .then(async (token) => {
        const url = shareUrl(token);
        const title = `${fmtDateLong(round.date)}${round.course ? ` · ${round.course}` : ''}`;
        // The picture is the hook, the link is the whole round. Send both where the
        // sheet takes them, and the link alone where it will not.
        const withCard = { title, text: title, url, files: [card] };
        if (navigator.canShare?.(withCard)) {
          await navigator.share(withCard);
        } else if (navigator.canShare?.({ title, text: title, url })) {
          await navigator.share({ title, text: title, url });
        } else {
          await navigator.clipboard.writeText(url);
          setShareNote('Link copied. Anyone with it sees the whole round.');
          return;
        }
        setShareNote('');
      })
      .catch((e) => {
        const err = e as Error;
        setShareNote(err.name === 'AbortError' ? '' : err.message);
      })
      .finally(() => setSharing(false));
  };

  // The relative column runs as a total through the round, the way a leaderboard reads, since
  // par and score already sit side by side to show what each hole cost.
  const running = new Map<number, number>();
  let carried = 0;
  for (const h of round.holes) {
    const vs = holeVsPar(h);
    if (vs === undefined) continue;
    carried += vs;
    running.set(h.hole, carried);
  }

  // A nine logged on an eighteen-hole card used to draw nine rows of dashes under it.
  // Trimmed to the first and last hole with anything on it, so a skipped hole in the middle
  // stays tappable.
  const played = (h: (typeof round.holes)[number]) =>
    h.putts.length > 0 || h.strokes !== undefined || h.vsPar !== undefined || !!h.holedOut;
  const firstPlayed = round.holes.findIndex(played);
  const lastPlayed = round.holes.length - 1 - [...round.holes].reverse().findIndex(played);
  const playedHoles = firstPlayed < 0 ? round.holes : round.holes.slice(firstPlayed, lastPlayed + 1);

  const numbersBlock = (
    <>
      <div className="round-numbers">
        {numberTiles.map((t) => (
          <div key={t.k}>
            <span>{t.k}</span>
            <strong className="num">{t.v}</strong>
            {/* Every tile keeps the line, filled or not, so the rows stay the same height. */}
            <small>{t.sub ?? ''}</small>
          </div>
        ))}
      </div>
      {s.threePuttHoles.length > 0 && (
        <p className="small muted" style={{ margin: '8px 0 0' }}>
          Three-putts on {s.threePuttHoles.length === 1 ? 'hole' : 'holes'} {s.threePuttHoles.join(', ')}.
        </p>
      )}
      {!practice && (
        <p className="small muted tiles-note">
          {noUsualYet
            ? 'Usual shows once you have eight rounds of this length to compare with.'
            : 'Usual is the middle of your other rounds of this length.'}
          {roundXp !== null &&
            ' Expected is what a tour player would take from your first putts, with the break on each one priced from your own putting. It has no usual, because it depends on the putts you faced.'}
        </p>
      )}
    </>
  );

  return (
    <>
      <div className="rd-nav">
        <button className="pill-btn" onClick={() => go(back)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
          {practice && back === '/stats/practice' ? 'Practice stats' : backLabel(back)}
        </button>
        <div className="rd-actions">
          {!practice && (
            <button className="pill-btn" disabled={sharing} onClick={share}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
              </svg>
              {sharing ? 'Sharing…' : 'Share'}
            </button>
          )}
          <button className="pill-btn icon" aria-label="Edit round" onClick={() => setEditing(true)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" />
            </svg>
          </button>
        </div>
      </div>
      <p className="rd-date">{fmtWeekdayLong(round.date)}</p>
      <h2 className="rd-course">
        {shortCourse(round.course) || (practice ? 'Practice round' : 'Course not named')}
      </h2>
      {nines && <p className="rd-nines">{nines}</p>}
      {practice && (
        <p className="small muted" style={{ margin: '2px 0 0' }}>
          Practice round · {SURFACE_LABELS[round.practice!.surface]}. Never counted in your round stats.
        </p>
      )}
      <div className="status-tags">
        {round.putterId && <PutterTag putterId={round.putterId} />}
        <span className="status-tag static">{holesPlayed(round) || round.holeCount} holes</span>
        {round.competitive && <span className="status-tag static on">Tournament</span>}
        {!practice && (
          <SetupPills round={round} rated={rated} shape={greensShape} onScout={() => setBookOpen(true)} />
        )}
      </div>
      {bookOpen && round.course && (
        <GreensBook
          courseId={round.courseId}
          name={round.course}
          holeCount={round.holeCount}
          pars={round.holes.map((h) => h.par ?? 4)}
          firstNine={round.firstNine}
          secondNine={round.secondNine}
          onClose={() => setBookOpen(false)}
        />
      )}

      {!practice && (
        <>
          <div className="rd-big">
            <div className="rd-score">
              <strong className="num">{round.score ?? '--'}</strong>
              <span>Score{running.size ? ` · ${fmtVsPar(carried)}` : ''}</span>
            </div>
            <div>
              <strong className="num">{s.totalPutts}</strong>
              <span>Putts</span>
            </div>
            <div>
              <strong className={`num ${s.sg >= 0 ? 'pos' : 'neg'}`}>{signed(s.sg)}</strong>
              <span>Gained vs {baseWord}</span>
            </div>
            {form && (
              <div className="rd-form">
                <strong className="num">
                  <i style={{ background: formBand(form.score).ink }} aria-hidden="true" />
                  {form.score.toFixed(1)}
                </strong>
                <span>Form</span>
              </div>
            )}
          </div>
          <div className="rd-marks">
            <span>
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
                <circle cx="12" cy="12" r="4" fill="currentColor" />
              </svg>
              <strong className="num">{s.onePutts}</strong>
              <small>One-putts</small>
            </span>
            <span>
              <svg width="30" height="22" viewBox="0 0 30 22" aria-hidden="true">
                <circle cx="4" cy="11" r="2.4" fill="currentColor" />
                <circle cx="11" cy="11" r="2.4" fill="currentColor" />
                <circle cx="18" cy="11" r="2.4" fill="currentColor" />
                <circle cx="25" cy="11" r="3.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
              </svg>
              <strong className="num">{s.threePlus}</strong>
              <small>Three-putts</small>
            </span>
            <span className={bledShots ? 'bled' : undefined}>
              <svg width="16" height="20" viewBox="0 0 16 18" aria-hidden="true">
                <path d="M8 1c3.2 3.9 5.5 6.7 5.5 9.7a5.5 5.5 0 0 1-11 0C2.5 7.7 4.8 4.9 8 1z" fill="currentColor" />
              </svg>
              <strong className="num">{bledShots}</strong>
              <small>Bled</small>
            </span>
          </div>
          {xMakes && (
            <p className="small muted" style={{ margin: '8px 0 0' }}>
              First putts: <b className="num">{xMakes.made} of {xMakes.attempts}</b> made · expected{' '}
              <b className="num">{xMakes.expected.toFixed(1)}</b>
              {quadLine ? ` — ${quadLine}` : ''}
            </p>
          )}
          {summary && <RoundSummaryCard parts={summary} />}
        </>
      )}

      {speedSheet && (
        <Sheet title="Greens, by stimp" onClose={() => setSpeedSheet(false)}>
          <GreenSpeedPick
            value={round.greenSpeed}
            onPick={(greenSpeed) => {
              dispatch({ t: 'updateRound', id: round.id, patch: { greenSpeed } });
              setSpeedSheet(false);
            }}
          />
          <p className="small muted" style={{ marginTop: 10 }}>
            How the greens rolled that day. Stats can be split by this, so a fast-green round is not averaged in with a
            slow one.
          </p>

          <Conditions
            aerated={round.aerated}
            bumpy={round.bumpy}
            onChange={(patch) => dispatch({ t: 'updateRound', id: round.id, patch })}
          />
        </Sheet>
      )}

      {shareNote && (
        <p className="small muted" style={{ margin: '8px 0 0' }}>
          {shareNote}
        </p>
      )}

      {!practice && (
        <RoundStory
          round={round}
          rounds={state.rounds}
          stats={s}
          baseline={state.baseline}
          numbers={false}
          highlights={highlights}
        />
      )}

      {practice && numbersBlock}
      {mismatch && (
        <p className="small neg" style={{ margin: '6px 0 0' }}>
          The card says {round.recordedPutts} putts; {s.totalPutts} are logged here.
        </p>
      )}

      <div className="round-tabs" role="tablist" aria-label="Round breakdowns">
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            className={tab === t.key ? 'rd-tab on' : 'rd-tab'}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'distance' && <DistanceTab stats={s} />}
      {tab === 'lag' && <LagTab round={round} baseline={state.baseline} />}
      {tab === 'misses' && (
        <>
          <ReadsTab round={round} baseline={state.baseline} />
          {read.judged > 0 && (
            <details className="more-numbers rt-more">
              <summary>
                <span>All the read numbers</span>
                <span className="muted">By amount, by side, bias</span>
              </summary>
              <ReadPanel read={read} />
              <PatternPanel stats={s} stroke={false} />
            </details>
          )}
        </>
      )}
      {tab === 'stroke' && (
        <FormTab round={round} baseline={state.baseline} form={form} usual={usualForm} chanceOf={chanceOf} />
      )}
      {tab === 'practice' && (
        <>
          <PracticeTab round={round} stats={s} baseline={state.baseline} />
          <details className="more-numbers rt-more">
            <summary>
              <span>More from this round</span>
              <span className="muted">Conversion, target, replays</span>
            </summary>
            <RoundPractice round={round} stats={s} baseline={state.baseline} />
          </details>
        </>
      )}

      {tab === 'holes' && (
        <>
          {suspect.length > 0 && (
            <p className="small neg" style={{ margin: '0 0 8px' }}>
              Worth a look: {suspect.map((x) => `hole ${x.hole} (${x.from} ft then ${x.to} ft)`).join(', ')}. Running a
              putt well past is normal, but a leave that much longer than the putt is usually a mistyped distance. Tap
              the hole if it needs fixing.
            </p>
          )}
          {/* Eighteen rows tighten so the whole card fits one phone screenshot, the thing people send. */}
          <div className={playedHoles.length > 9 ? 'sc-wrap full' : 'sc-wrap'}>
            <div className="sc-row sc-head" aria-hidden="true">
              <span className="h">#</span>
              <span className="par-cell">Par</span>
              <span className="seq">Putts, ft</span>
              <span className="drop-cell" />
              <span className="sc">Score</span>
              <span className="n">Putts</span>
              <span className="sg">Gained</span>
              <span className="rel">Total</span>
            </div>
            {(() => {
              const splitNine = playedHoles.some((h) => h.hole <= 9) && playedHoles.some((h) => h.hole >= 10);
              const lastFront = splitNine ? playedHoles.filter((h) => h.hole <= 9).slice(-1)[0]?.hole : null;
              const bandRow = (label: string, from: number, to: number, extra = '') => {
                const inBand = round.holes.filter((h) => h.hole >= from && h.hole <= to);
                const par = inBand.reduce((n, h) => n + (h.strokes !== undefined ? (h.par ?? 0) : 0), 0);
                const strokes = inBand.reduce((n, h) => n + (h.strokes ?? 0), 0);
                const putts = inBand.reduce((n, h) => n + h.putts.length, 0);
                const rel = inBand.reduce((n, h) => n + (holeVsPar(h) ?? 0), 0);
                const scored = inBand.some((h) => h.strokes !== undefined);
                return (
                  <div key={label} className={`sc-row sc-total${extra ? ` ${extra}` : ''}`}>
                    <span className="h" />
                    <span className="par-cell">{par || ''}</span>
                    <span className="seq band">{label}</span>
                    <span className="drop-cell" />
                    <span className="sc num">{scored ? strokes : ''}</span>
                    <span className="n num">{putts || ''}</span>
                    <SgCell
                      value={inBand.some((h) => h.putts.length) ? inBand.reduce((n, h) => n + (sgOf(h) ?? 0), 0) : null}
                    />
                    <span className="rel num">{scored ? fmtVsPar(rel) : ''}</span>
                  </div>
                );
              };
              return (
                <>
                  {playedHoles.map((h) => (
                    <Fragment key={h.hole}>
                      <button
                        className={h.putts.length >= 3 ? 'sc-row three' : 'sc-row'}
                        onClick={() => {
                          setEditPutt(null);
                          setScoreOpen(false);
                          setEditHole(h.hole);
                        }}
                      >
                        <span className="h">{h.hole}</span>
                        <span className="par-cell">{h.par ?? ''}</span>
                        <span className="seq">
                          <span className="seq-t">
                            {h.putts.length ? h.putts.map((p) => p.d).join(' · ') : holedOut(h) ? 'chipped in' : '--'}
                          </span>
                        </span>
                        <span className="drop-cell">
                          {marks.triggers.has(h.hole) ? (
                            <svg className="drop-mark" width="10" height="12" viewBox="0 0 16 18" aria-label="a putting mistake">
                              <path d="M8 1c3.2 3.9 5.5 6.7 5.5 9.7a5.5 5.5 0 0 1-11 0C2.5 7.7 4.8 4.9 8 1z" fill="currentColor" />
                            </svg>
                          ) : marks.ended.has(h.hole) ? (
                            <Bandaid label="the par that ended it" />
                          ) : marks.bled.has(h.hole) ? (
                            <span className="bled-dot" aria-label="over par after a mistake" />
                          ) : (
                            ''
                          )}
                        </span>
                        <ScoreMark strokes={h.strokes} vsPar={holeVsPar(h)} />
                        <span className="n num">{h.putts.length || ''}</span>
                        <SgCell value={sgOf(h)} />
                        <span className="rel num">{running.has(h.hole) ? fmtVsPar(running.get(h.hole)!) : ''}</span>
                      </button>
                      {h.hole === lastFront && bandRow('Out', 1, 9, 'sc-out')}
                    </Fragment>
                  ))}
                  {splitNine && bandRow('In', 10, 18)}
                  {bandRow('Total', 1, round.holeCount, 'sc-grand')}
                </>
              );
            })()}
          </div>

          <p className="sc-note">
            Gained is strokes against what tour takes from your first putt. Red holes lost half a stroke or more.
          </p>

          {beats.n >= 6 && <BeatBar spread={beats} compact />}

          {bleeds.length > 0 && <MistakeRows bleeds={bleeds} />}

          {!practice && (
            <details className="sc-more">
              <summary>More numbers from this round</summary>
              <MoreNumbers
                round={round}
                rounds={state.rounds}
                baseline={state.baseline}
                stats={s}
                xp={roundXp}
                xpRange={roundXpRangeVal}
                xpot={roundXpot}
                nineHoles={holesPlayed(round) <= 9}
              />
            </details>
          )}

          {news && (
            <button className="card news-line" onClick={() => go(`/stats/t/${news.topic}`)}>
              <span>
                <b>{news.title}</b>
                <small>{news.sub}</small>
              </span>
              <span className="chev">›</span>
            </button>
          )}
        </>
      )}

      {reveal && !practice && (
        <Reveal
          round={round}
          rounds={state.rounds}
          baseline={state.baseline}
          shot={highlights.shot}
          onOpen={() => setReveal(false)}
          onShare={() => {
            setReveal(false);
            share();
          }}
        />
      )}

      {hole && (
        <Sheet
          title={editPutt === null ? `Hole ${hole.hole}` : `Hole ${hole.hole} · Putt ${editPutt + 1}`}
          onClose={() => (editPutt === null ? setEditHole(null) : setEditPutt(null))}
          head={editPutt === null ? <HoleHead hole={hole} sg={sgOf(hole)} /> : undefined}
        >
          {/* Two levels. All the putts on a hole opened at once put three miss grids and three
              break pickers on one screen, and finding the putt you meant was a scroll. */}
          {editPutt === null || !hole.putts[editPutt] ? (
            <div className="hole-sheet">
              {hole.putts.length === 0 && <p className="small muted">No putts logged on this hole.</p>}
              {hole.putts.map((_, i) => (
                <PuttCard
                  key={i}
                  putts={hole.putts}
                  i={i}
                  model={makeModel}
                  exec={exec}
                  baseline={state.baseline}
                  whyXp={whyXp}
                  onWhyXp={() => setWhyXp(!whyXp)}
                  onEdit={() => setEditPutt(i)}
                />
              ))}

              {scoreOpen || hole.strokes === undefined ? (
                <div className="hole-score-edit">
                  <HoleScore
                    hole={hole}
                    onChange={(patch) => dispatch({ t: 'setHoleScore', roundId: round.id, hole: hole.hole, patch })}
                  />
                </div>
              ) : (
                <button type="button" className="hole-score-row" onClick={() => setScoreOpen(true)}>
                  <span>
                    <b>Score on the hole</b>
                    <small>{holeScoreLine(hole)}</small>
                  </span>
                  <u>Change</u>
                </button>
              )}

              <div className="btn-row hole-sheet-btns">
                <button
                  className="btn"
                  onClick={() => {
                    // The new putt lands on the end, so that is the one to open.
                    const at = hole.putts.length;
                    dispatch({ t: 'insertPutt', roundId: round.id, hole: hole.hole, putt: { d: 2, made: true } });
                    setEditPutt(at);
                  }}
                >
                  Add a putt
                </button>
                <button className="btn btn-primary" onClick={() => setEditHole(null)}>
                  Done
                </button>
              </div>
            </div>
          ) : (
            <>
              <PuttEditor
                putt={hole.putts[editPutt]}
                n={editPutt + 1}
                onPatch={(patch) =>
                  dispatch({
                    t: 'updatePutt',
                    roundId: round.id,
                    hole: hole.hole,
                    index: editPutt,
                    patch,
                  })
                }
                onRemove={() => {
                  dispatch({
                    t: 'removePutt',
                    roundId: round.id,
                    hole: hole.hole,
                    index: editPutt,
                  });
                  setEditPutt(null);
                }}
              />
              <button className="btn btn-primary btn-wide" onClick={() => setEditPutt(null)}>
                Done
              </button>
            </>
          )}
        </Sheet>
      )}

      {editing && (
        <Sheet title="Edit round" onClose={() => setEditing(false)}>
          <div className="field-label">Date</div>
          <input
            type="date"
            value={round.date}
            max={today()}
            onChange={(e) =>
              dispatch({
                t: 'updateRound',
                id: round.id,
                patch: { date: e.target.value > today() ? today() : e.target.value },
              })
            }
          />
          {/* Typing a name here used to be all you could do, which left the pars blank for good
              on a round saved before its course had tees. Picking the tee fills them in. */}
          <div className="field-label">Course</div>
          <button className="btn btn-ghost btn-wide" onClick={() => setCourseOpen(true)}>
            {round.course
              ? `${round.course}${round.tee ? ` · ${round.tee}` : ''}${tee?.rating && tee.slope ? ` · ${tee.rating.toFixed(1)}/${tee.slope}` : ''}`
              : 'Pick a course'}
          </button>
          {round.course && !round.tee && (
            <p className="small muted" style={{ margin: '6px 0 0' }}>
              No tee on this round, so the holes have no par. Pick one to fill them in.
            </p>
          )}
          {!practice && (
            <>
              <div className="field-label">Greens</div>
              <button className="btn btn-ghost btn-wide" onClick={() => setSpeedSheet(true)}>
                {round.greenSpeed ? <SpeedBars speed={round.greenSpeed} label /> : 'Set green speed'}
              </button>
              <div className="field-label">Round</div>
              <div className="seg" role="group" aria-label="Round type">
                <button
                  aria-pressed={!round.competitive}
                  onClick={() => dispatch({ t: 'updateRound', id: round.id, patch: { competitive: false } })}
                >
                  Casual
                </button>
                <button
                  aria-pressed={!!round.competitive}
                  onClick={() => dispatch({ t: 'updateRound', id: round.id, patch: { competitive: true } })}
                >
                  Tournament
                </button>
              </div>
            </>
          )}
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 1 }}>
              <div className="field-label">First nine</div>
              <input
                type="text"
                value={round.firstNine ?? ''}
                onChange={(e) =>
                  dispatch({
                    t: 'updateRound',
                    id: round.id,
                    patch: { firstNine: e.target.value || undefined },
                  })
                }
              />
            </div>
            <div style={{ flex: 1 }}>
              <div className="field-label">Second nine</div>
              <input
                type="text"
                value={round.secondNine ?? ''}
                onChange={(e) =>
                  dispatch({
                    t: 'updateRound',
                    id: round.id,
                    patch: { secondNine: e.target.value || undefined },
                  })
                }
              />
            </div>
          </div>

          <div className="field-label">Putter</div>
          <div className="chips">
            {state.putters.map((p) => (
              <button
                key={p.id}
                className={p.id === round.putterId ? 'chip chip-sel' : 'chip'}
                onClick={() => dispatch({ t: 'updateRound', id: round.id, patch: { putterId: p.id } })}
              >
                {p.name}
              </button>
            ))}
          </div>
          <div className="field-label">Score</div>
          <input
            type="number"
            inputMode="numeric"
            value={round.score ?? ''}
            onChange={(e) =>
              dispatch({
                t: 'updateRound',
                id: round.id,
                patch: { score: e.target.value ? Number(e.target.value) : undefined },
              })
            }
          />
          <div className="field-label">Putts written on the card</div>
          <input
            type="number"
            inputMode="numeric"
            value={round.recordedPutts ?? ''}
            onChange={(e) =>
              dispatch({
                t: 'updateRound',
                id: round.id,
                patch: { recordedPutts: e.target.value ? Number(e.target.value) : undefined },
              })
            }
          />
          <p className="small muted">
            Only fill this in if the card disagrees with what you logged. The tally is what every stat uses.
          </p>
          <ConfirmButton
            className="btn btn-danger btn-wide"
            style={{ marginTop: 16 }}
            label="Delete round"
            confirmLabel="Tap again to delete"
            onConfirm={() => {
              dispatch({ t: 'deleteRound', id: round.id });
              replaceRoute(practice ? '/stats/practice' : '/');
            }}
          />
        </Sheet>
      )}
      {courseOpen && (
        <Sheet title="Course" onClose={() => setCourseOpen(false)}>
          <CoursePicker
            holeCount={round.holeCount}
            value={{ name: round.course ?? '', courseId: round.courseId, tee: round.tee }}
            onChange={(c) => {
              dispatch({
                t: 'applyCourse',
                roundId: round.id,
                course: c.name,
                courseId: c.courseId,
                tee: c.tee,
                pars: c.pars,
              });
              if (c.pars?.length) setCourseOpen(false);
            }}
          />
        </Sheet>
      )}
    </>
  );
}

const VS_PAR_WORDS: Record<number, string> = { [-3]: 'albatross', [-2]: 'eagle', [-1]: 'birdie', 0: 'par', 1: 'bogey', 2: 'double bogey', 3: 'triple bogey' };

function HoleHead({ hole, sg }: { hole: Hole; sg: number | null }) {
  const vs = holeVsPar(hole);
  const parts = [
    hole.par !== undefined ? `Par ${hole.par}` : null,
    vs !== undefined ? (VS_PAR_WORDS[vs] ?? fmtVsPar(vs)) : null,
    `${hole.putts.length} ${hole.putts.length === 1 ? 'putt' : 'putts'}`,
  ].filter(Boolean);
  return (
    <div className="hole-head">
      {hole.strokes !== undefined && (
        <span className="hole-head-mark num">
          <Mark strokes={hole.strokes} vsPar={vs} />
        </span>
      )}
      <span className="hole-head-text">
        <h3>Hole {hole.hole}</h3>
        <small>
          {parts.join(' · ')}
          {sg !== null && (
            <>
              {' · '}
              <b className={sg <= -0.5 ? 'neg' : sg > 0 ? 'pos' : undefined}>{signed(sg)}</b>
            </>
          )}
        </small>
      </span>
    </div>
  );
}

function holeScoreLine(hole: Hole): string {
  if (hole.strokes === undefined || hole.par === undefined) return 'Not scored yet';
  const gir = hole.strokes - hole.putts.length <= hole.par - 2;
  return `${hole.strokes} on a par ${hole.par}, ${gir ? 'green in regulation' : 'not a green in regulation'}`;
}
