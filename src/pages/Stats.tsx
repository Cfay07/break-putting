import { useMemo, useState } from 'react';
import { differentials, fmtIndex, indexHistory, MIN_SCORES, scoreToMove, scoringWindow, TREND_FROM } from '../lib/handicap';
import { courseLabel } from '../lib/stats';
import { backTeeFor } from '../lib/courses';
import type { Round } from '../lib/types';
import { useCourseRatings } from '../lib/useCourseRatings';
import { afterMistake, bleedSummary, MAKEABLE, type AfterMistake, type BleedSummary } from '../lib/bleed';
import { fitMakeModel } from '../lib/makeability';
import { formTrial } from '../lib/formTrial';
import { formBand, formOf, strokeJudged } from '../lib/form';
import { readBias, beatSpread } from '../lib/xp';
import { byDayOfWeek, byStretch, byTimeOfDay, byTrueness, conversion, tournamentVsCasual } from '../lib/situations';
import { CompareRows, CompareTable, RoundSplitRows } from '../components/CompareTable';
import { DistanceTable } from '../components/DistanceTable';
import { InsightList } from '../components/InsightList';
import { LagMap } from '../components/LagMap';
import { LagPanel } from '../components/LagPanel';
import { MissAnatomyPanel } from '../components/MissAnatomyPanel';
import { MissShapesPanel } from '../components/MissShapesPanel';
import { ReadPanel } from '../components/ReadPanel';
import { readError } from '../lib/readError';
import { StrikePanel } from '../components/StrikePanel';
import { SampleTag } from '../components/SampleTag';
import { ShootSplitCard } from '../components/ShootSplitCard';
import { FilterChips } from '../components/FilterChips';
import { FinishGrid } from '../components/FinishGrid';
import { TopicHero, Tiles } from '../components/TopicHero';
import { PutterTag } from '../components/PutterTag';
import { TopicRows, type TopicRow } from '../components/TopicRows';
import { TallyTable, tonePair } from '../components/TallyTable';
import { Dial } from '../components/Dial';
import { HoleCard } from '../components/HoleCard';
import { holeCard } from '../lib/dial';
import { LagStory } from '../components/LagStory';
import { OvercorrectPanel } from '../components/OvercorrectPanel';
import {
  FORM_SPLIT_MIN,
  formAfterBad,
  formByLength,
  formByLengthStory,
  formByNine,
  formByPressure,
} from '../lib/formStats';
import { TargetLine } from '../components/TargetLine';
import { lagTrend, lagTrendStory } from '../lib/lagStory';
import { levelOf } from '../lib/level';
import {
  birdieStory,
  MIN_BIRDIE,
  birdieSub,
  birdieVsPar,
  compareRates,
  greensFor,
  greensStory,
  MIN_COMMITTED_ROUNDS,
  MIN_MISTAKES,
  pressureFor,
  pressureStory,
  PUTTER_BANDS,
  putterPair,
  putterStory,
  speedExtremes,
  timingStory,
  type Tally,
} from '../lib/topicFindings';
import { GREEN_SPEED_LABELS } from '../lib/types';
import { findingsFor, locksFor, TOPIC_ABOUT, type Lock } from '../lib/statsLocks';
import { insights } from '../lib/insights';
import { go } from '../lib/router';
import { GoalsPanel } from '../components/GoalsPanel';
import { MonthGained } from '../components/MonthGained';
import { holesWithoutThree } from '../lib/runs';
import { headline, recentSplit, rowNumber, shootSplit, withinRange, type RowNumber } from '../lib/statsHome';
import { Why } from '../components/Why';
import { BeatBar } from '../components/BeatBar';
import { sample, signedFor } from '../lib/sample';
import { byStrike, strikeByRound } from '../lib/stats';
import { LearnedPanel } from '../components/LearnedPanel';
import { PatternPanel } from '../components/PatternPanel';
import { SpeedPanel } from '../components/SpeedPanel';
import { StatsFilter } from '../components/StatsFilter';
import { PracticeStats, type PracticeTopic } from './PracticeStats';
import { applyFilter, filterLabel, isFiltered, NO_FILTER, type RoundFilter } from '../lib/roundFilter';
import { Trend } from '../components/Trend';
import { LastRoundsBars } from '../components/LastRoundsBars';
import { ShootCard } from '../components/ShootCard';
import { fmtDate, pctText, signed } from '../lib/format';
import {
  byGreenSpeed,
  lagSaves,
  missAnatomy,
  missGrid,
  missShapes,
  volatility,
  overall,
  pct,
  roundScale,
  roundStats,
} from '../lib/stats';
import { useApp } from '../lib/store';

/** Rounds or practice. Two views of the same tab that never share a number. */
function StatsSwitch({ practice }: { practice: boolean }) {
  return (
    <div className="stats-head">
      <h1>Stats</h1>
      <div className="stats-switch" role="group" aria-label="Which stats">
        <a aria-current={!practice} href="#/stats">
          Rounds
        </a>
        <a aria-current={practice} href="#/stats/practice">
          Practice
        </a>
      </div>
    </div>
  );
}

/** One plain line on whether mistakes spiral: only a gap of five points or more counts as one. */
function spiralLine(b: BleedSummary, a: AfterMistake): string {
  const over = (b.afterOver ?? 0) - (b.normalOver ?? 0);
  const run = (b.afterRun ?? 0) - (b.normalRun ?? 0);
  const chain = (a.chainAfter ?? 0) - (a.chainNormal ?? 0);
  const short = a.nextShort.tried ? (a.nextShort.usual - a.nextShort.made) / a.nextShort.tried : 0;
  const greens = chain >= 0.05 || short >= 0.05;
  const score =
    run >= 0.05
      ? 'Mistakes are starting runs of over-par holes'
      : over >= 0.05
        ? 'The next hole goes over par a bit more often, but not in runs'
        : 'On the scorecard, the holes after a mistake go like the rest';
  return `${score}${greens ? '. On the greens it does follow you: the next putts go worse than usual.' : ', and so do the next putts.'}`;
}
/** Each row on the Stats home opens one of these, holding that subject's part of the full page. */
export const TOPICS = {
  distance: 'By distance',
  lag: 'Lag',
  bleed: 'Bleed',
  reads: 'Reads',
  misses: 'Misses',
  strike: 'Strike',
  greens: 'Greens',
  pressure: 'Tournament vs casual',
  timing: 'When in the round',
  putter: 'By putter',
  birdie: 'Birdie vs par',
  progress: 'Progress',
  form: 'Form',
  handicap: 'Handicap',
} as const;
export type Topic = keyof typeof TOPICS;

/** Checked putts each side needs before clean and faulty make rates are compared. */
const CLEAN_MIN = 30;

/** The filter outlives the page, so opening a topic and coming back keeps what you picked. */
let keptFilter: RoundFilter = NO_FILTER;

export function Stats({
  practice = false,
  topic,
  practiceTopic,
}: {
  practice?: boolean;
  topic?: Topic;
  practiceTopic?: PracticeTopic;
}) {
  if (practice) {
    return (
      <div>
        {!practiceTopic && <StatsSwitch practice />}
        <PracticeStats topic={practiceTopic} />
      </div>
    );
  }
  return <RoundStats topic={topic} />;
}

function RoundStats({ topic }: { topic?: Topic }) {
  const { state, dispatch } = useApp();
  const courses = useCourseRatings();
  // Scored rounds that never said which tee, and the tee each would count off.
  const teeless = useMemo(
    () =>
      state.rounds
        .filter((r) => r.finished && !r.practice && !r.tee && r.holes.some((h) => (h.strokes ?? 0) > 0))
        .map((r) => ({ r, pick: backTeeFor(r, courses) }))
        .filter((x): x is { r: Round; pick: NonNullable<ReturnType<typeof backTeeFor>> } => !!x.pick),
    [state.rounds, courses],
  );
  const [filter, setFilterState] = useState<RoundFilter>(keptFilter);
  const setFilter = (f: RoundFilter) => {
    keptFilter = f;
    setFilterState(f);
  };
  const [filterOpen, setFilterOpen] = useState(false);

  const rounds = useMemo(
    () => applyFilter(state.rounds, filter).sort((a, b) => a.date.localeCompare(b.date)),
    [state.rounds, filter],
  );

  // The handicap follows the filter, so a putter or a stretch of dates shows what you scored to with
  // it.
  const filtered = isFiltered(filter);
  const handicap = useMemo(() => {
    const all = indexHistory(filtered ? rounds : state.rounds, courses);
    // Start at the eighth score whenever there are enough; a small filter starts at three.
    const from = all.filter((h) => h.scores >= TREND_FROM).length >= 2 ? TREND_FROM : MIN_SCORES;
    return all.filter((h) => h.scores >= from);
  }, [filtered, rounds, state.rounds, courses]);
  const hcpDiffs = useMemo(() => differentials(filtered ? rounds : state.rounds, courses), [filtered, rounds, state.rounds, courses]);
  const hcpWindow = useMemo(() => scoringWindow(hcpDiffs), [hcpDiffs]);
  const moveAt = useMemo(() => {
    const last = [...(filtered ? rounds : state.rounds)]
      .filter((r) => r.finished && !r.practice && hcpDiffs.some((d) => d.id === r.id && !d.nines))
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    if (!last) return null;
    const score = scoreToMove(hcpDiffs, last, courses);
    return score === null ? null : { score, course: courseLabel(last), tee: last.tee ?? 'same' };
  }, [filtered, rounds, state.rounds, hcpDiffs, courses]);
  const o = useMemo(() => overall(rounds, state.baseline), [rounds, state.baseline]);
  const conv = useMemo(() => conversion(rounds.filter((r) => r.finished && !r.practice)), [rounds]);
  const pressure = useMemo(() => tournamentVsCasual(rounds, state.baseline), [rounds, state.baseline]);
  // Pressure compared within one putter at a time, so a putter switch cannot pass for nerves.
  const pressureByPutter = useMemo(
    () =>
      state.putters
        .map((p) => ({
          p,
          lines: tournamentVsCasual(
            rounds.filter((r) => r.putterId === p.id),
            state.baseline,
          ),
        }))
        .filter((x) => x.lines.length === 2 && x.lines.every((l) => l.rounds >= 3)),
    [rounds, state.putters, state.baseline],
  );
  const trueness = useMemo(
    () => byTrueness(rounds, state.baseline).filter((l) => l.rounds >= 3),
    [rounds, state.baseline],
  );
  const stretches = useMemo(() => byStretch(rounds, state.baseline), [rounds, state.baseline]);
  const byDay = useMemo(() => byDayOfWeek(rounds, state.baseline), [rounds, state.baseline]);
  const byTime = useMemo(() => byTimeOfDay(rounds, state.baseline), [rounds, state.baseline]);
  const taggedRounds = useMemo(
    () => rounds.filter((r) => r.holes.some((h) => h.putts.some((p) => p.missSide))).length,
    [rounds],
  );
  const makeModel = useMemo(() => fitMakeModel(rounds), [rounds]);
  const spread = useMemo(() => beatSpread(state.baseline, rounds), [state.baseline, rounds]);
  const bias = useMemo(() => readBias(rounds), [rounds]);
  const speeds = useMemo(() => byGreenSpeed(rounds, state.baseline), [rounds, state.baseline]);
  // The answer lines and splits on the "When it changes" pages, all one putter at a time.
  const greensSplit = useMemo(() => greensFor(rounds, state.putters), [rounds, state.putters]);
  const pair = useMemo(() => putterPair(rounds, state.putters), [rounds, state.putters]);
  const samePutter = useMemo(
    () => pressureFor(rounds, state.putters, (rs) => tournamentVsCasual(rs, state.baseline)),
    [rounds, state.putters, state.baseline],
  );
  const birdie = useMemo(() => birdieVsPar(rounds), [rounds]);
  const holes = useMemo(() => holeCard(rounds, state.baseline), [rounds, state.baseline]);
  const greensPutter = greensSplit
    ? greensSplit.current
      ? greensSplit.putter.name
      : `${greensSplit.putter.name}, your previous putter`
    : '';
  const level = useMemo(() => levelOf(rounds), [rounds]);
  const locks = useMemo(() => locksFor(rounds, state.baseline), [rounds, state.baseline]);
  const findings = useMemo(
    () => findingsFor(rounds, state.putters, state.baseline),
    [rounds, state.putters, state.baseline],
  );
  const lock: Lock | undefined = topic ? locks[topic] : undefined;
  const lag = useMemo(() => lagSaves(rounds), [rounds]);
  const read = useMemo(() => readError(rounds), [rounds]);
  const strike = useMemo(() => byStrike(rounds), [rounds]);
  const strikeRounds = useMemo(() => strikeByRound(rounds), [rounds]);
  const trial = useMemo(() => formTrial(rounds, state.baseline), [rounds, state.baseline]);
  const noThreeRun = useMemo(() => holesWithoutThree(state.rounds), [state.rounds]);

  /** Season Form. Rounds with too few tagged strokes have none and do not count. */
  const form = useMemo(() => {
    const all = rounds.map((r) => formOf(r, state.baseline)).filter((f) => f !== null);
    if (!all.length) return null;
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    return {
      rounds: all.length,
      avg: mean(all.map((f) => f.score)),
      best: Math.max(...all.map((f) => f.score)),
      worst: Math.min(...all.map((f) => f.score)),
      clean: all.reduce((n, f) => n + f.clean, 0),
      judged: all.reduce((n, f) => n + f.judged, 0),
    };
  }, [rounds, state.baseline]);

  const formRounds = useMemo(
    () =>
      rounds
        .map((r) => ({ r, f: formOf(r, state.baseline) }))
        .filter((x): x is { r: Round; f: NonNullable<ReturnType<typeof formOf>> } => x.f !== null)
        .sort((a, b) => a.r.date.localeCompare(b.r.date)),
    [rounds, state.baseline],
  );
  const formRecent = useMemo(() => {
    if (formRounds.length < 6) return null;
    const last = formRounds.slice(-5);
    return last.reduce((a, x) => a + x.f.score, 0) / last.length;
  }, [formRounds]);
  const strokeParts = useMemo(() => {
    const PARTS = [
      { key: 'line', title: 'Start line', names: ['pushed', 'pulled'], fix: { label: 'Gate at 6 feet', to: '/practice/drill/gate-6', why: 'A gate drill holds the face square through the ball.' } },
      { key: 'pace', title: 'Pace', names: ['decel', 'accel'], fix: { label: 'Metronome · your tempo', to: '/practice/tempo', why: 'The same tempo every stroke fixes both directions.' } },
      { key: 'strike', title: 'Strike', names: ['toe', 'heel'], fix: { label: 'Practice', to: '/practice', why: 'A center strike keeps the pace you meant.' } },
      { key: 'mind', title: 'Committed', names: ['not committed'], fix: { label: 'Practice', to: '/practice', why: 'Pick the line, then trust it.' } },
    ];
    const judged = formRounds.flatMap((x) => x.f.putts.filter((fp) => strokeJudged(fp.p)).map((fp) => ({ fp, round: x.r.id })));
    const parts = PARTS.map((part) => {
      const counts = part.names.map((n) => ({ n, c: judged.filter((j) => j.fp.faults.includes(n)).length }));
      const offPutts = judged.filter((j) => j.fp.faults.some((f) => part.names.includes(f)));
      return {
        ...part,
        off: offPutts.length,
        clean: judged.length - offPutts.length,
        holes: new Set(offPutts.map((j) => `${j.round}:${j.fp.hole}`)).size,
        detail: counts
          .filter((x) => x.c > 0)
          .sort((a, b) => b.c - a.c)
          .map((x) => `${x.c} ${x.n}`)
          .join(', '),
      };
    });
    const worst = [...parts].sort((a, b) => b.off - a.off)[0];
    return { judged: judged.length, parts, leak: worst && worst.off > 0 ? worst : null };
  }, [formRounds]);
  const cleanGoesIn = useMemo(() => {
    const putts = formRounds.flatMap((x) => x.f.putts).filter((fp) => strokeJudged(fp.p) && fp.p.d >= 3 && fp.p.d <= 10);
    const side = (xs: typeof putts) => ({ n: xs.length, made: xs.filter((fp) => fp.p.made).length });
    const clean = side(putts.filter((fp) => !fp.faults.length));
    const off = side(putts.filter((fp) => fp.faults.length > 0));
    return { clean, off, ready: clean.n >= CLEAN_MIN && off.n >= CLEAN_MIN };
  }, [formRounds]);
  const formByPutter = useMemo(() => {
    const by = new Map<string, number[]>();
    for (const x of formRounds) by.set(x.r.putterId, [...(by.get(x.r.putterId) ?? []), x.f.score]);
    return [...by.entries()].map(([id, xs]) => ({
      id,
      name: state.putters.find((p) => p.id === id)?.name ?? 'A putter',
      rounds: xs.length,
      avg: xs.reduce((a, b) => a + b, 0) / xs.length,
    }));
  }, [formRounds, state.putters]);
  const formEnds = useMemo(() => {
    const sorted = [...formRounds].sort((a, b) => b.f.score - a.f.score);
    return { best: sorted[0], worst: sorted[sorted.length - 1] };
  }, [formRounds]);
  const formLengths = useMemo(() => formByLength(rounds), [rounds]);
  const formAfter = useMemo(() => formAfterBad(rounds), [rounds]);
  const formNines = useMemo(() => formByNine(rounds), [rounds]);
  const formPressure = useMemo(() => formByPressure(rounds), [rounds]);
  const formLengthStory = useMemo(() => formByLengthStory(formLengths), [formLengths]);
  const formAfterStory = formAfter.ready
    ? compareRates(
          { made: formAfter.afterFault.clean, tried: formAfter.afterFault.n },
          { made: formAfter.afterClean.clean, tried: formAfter.afterClean.n },
        ).verdict === 'clear' && formAfter.afterFault.rate! < formAfter.afterClean.rate!
      ? 'A bad stroke follows you: the next one is less often clean.'
      : "A bad stroke doesn't follow you to the next putt."
    : null;
  /** Calls a gap only when the test is clear; a small gap the wrong way says so instead of "same". */
  const formSplitStory = (p: typeof formNines, worseA: string, worseB: string, same: string, close: string) => {
    if (!p.ready) return null;
    const cmp = compareRates({ made: p.a.clean, tried: p.a.judged }, { made: p.b.clean, tried: p.b.judged });
    if (cmp.verdict === 'clear') return cmp.better ? worseB : worseA;
    return p.b.score! >= p.a.score! ? same : close;
  };
  const formNineStory = formSplitStory(
    formNines,
    'Your stroke loosens on the front nine and settles in late.',
    'Your stroke loosens on the back nine.',
    'No fade. Your back nine is as clean as your front.',
    'No clear fade yet. The back nine is a touch lower, too little to call.',
  );
  const formPressureStory = formSplitStory(
    formPressure,
    'Your stroke tightens up in tournaments.',
    'Your stroke is cleaner in tournaments than in casual rounds.',
    'Same stroke in tournaments and casual rounds.',
    'Tournaments run a touch cleaner, too little to call.',
  );
  const miss = useMemo(() => missAnatomy(rounds), [rounds]);
  const grid = useMemo(() => missGrid(rounds), [rounds]);
  const shapes = useMemo(() => missShapes(rounds), [rounds]);
  const vol = useMemo(() => volatility(rounds, state.baseline), [rounds, state.baseline]);
  const bleed = useMemo(() => bleedSummary(rounds), [rounds]);
  const after = useMemo(() => afterMistake(rounds), [rounds]);
  const withScore = useMemo(
    () =>
      rounds
        .map((r) => ({ r, s: roundStats(r, state.baseline), k: roundScale(r) }))
        .filter((x) => x.r.score !== undefined),
    [rounds, state.baseline],
  );
  const avgScore = withScore.length ? withScore.reduce((sum, x) => sum + x.r.score! * x.k, 0) / withScore.length : null;
  const avgIfNeutral = withScore.length
    ? withScore.reduce((sum, x) => sum + (x.r.score! + x.s.sg) * x.k, 0) / withScore.length
    : null;
  const anyShort = withScore.some((x) => x.k > 1) || rounds.some((r) => roundScale(r) > 1);

  const scoreSplit = useMemo(() => shootSplit(rounds, state.baseline), [rounds, state.baseline]);
  const head = useMemo(
    () => headline(rounds.filter((r) => r.score !== undefined && !r.practice), state.baseline),
    [rounds, state.baseline],
  );
  const biggest = useMemo(
    () => scoreSplit?.pieces.filter((p) => p.sg < -0.005).sort((a, b) => a.sg - b.sg)[0] ?? null,
    [scoreSplit],
  );
  const within = useMemo(
    () => (biggest ? withinRange(rounds, state.baseline, biggest) : null),
    [biggest, rounds, state.baseline],
  );
  const split = useMemo(() => recentSplit(rounds), [rounds]);
  // Range: the length you still hole half your first putts from, last ten against the rounds before.
  const range = useMemo((): RowNumber | null => {
    if (!split) {
      const all = levelOf(rounds);
      return all ? { now: all.d50, before: null, fresh: false } : null;
    }
    const now = levelOf(split.recent);
    if (!now) return null;
    return { now: now.d50, before: levelOf(split.before)?.d50 ?? null, fresh: false };
  }, [rounds, split]);
  const nums = useMemo(
    () =>
      Object.fromEntries(
        ['short', 'lag', 'bleed', 'reads', 'misses', 'strike', 'form', 'sg'].map((k) => [
          k,
          rowNumber(k, rounds, split, state.baseline),
        ]),
      ),
    [rounds, split, state.baseline],
  );

  if (state.rounds.filter((r) => r.finished).length === 0) {
    return (
      <div className="empty">
        <p>
          Finish a round and this page turns on: strokes gained, your make rate at every distance, where your misses go,
          and what a three-putt costs you over the holes that follow.
        </p>
      </div>
    );
  }

  const pctF = (v: number) => `${Math.round(v * 100)}%`;
  const row = (r: TopicRow) => r;
  /** A row that has not got enough yet. Under a filter it says so, rather than how to unlock it. */
  const locked = (key: string, title: string): TopicRow | false =>
    !!locks[key] &&
    row({
      key,
      title,
      sub: filtered ? 'Not enough in this filter' : locks[key].how,
      locked: filtered ? '' : (locks[key].need ?? ''),
    });
  const where: TopicRow[] = [
    locked('distance', 'By distance') ||
      (range
        ? row({
            key: 'distance',
            title: 'By distance',
            sub: 'You make 50% of first putts from',
            num: range,
            fmt: (v: number) => `${v.toFixed(1)} ft`,
            better: 'up',
          })
        : nums.short &&
          row({
            key: 'distance',
            title: 'By distance',
            sub: '3 to 10 ft holed',
            num: nums.short,
            fmt: pctF,
            better: 'up',
            bar: nums.short.now,
          })),
    locked('lag', 'Lag') ||
      (nums.lag &&
        row({
          key: 'lag',
          title: 'Lag',
          sub: 'Inside 10% of the putt',
          num: nums.lag,
          fmt: pctF,
          better: 'up',
          bar: nums.lag.now,
        })),
    nums.bleed &&
      row({
        key: 'bleed',
        title: 'Bleed',
        sub: 'Strokes a round',
        num: nums.bleed,
        fmt: (v: number) => v.toFixed(1),
        better: 'down',
        bar: nums.bleed.now / 4,
      }),
  ].filter((r): r is TopicRow => !!r);
  const why: TopicRow[] = [
    row({
      key: 'form',
      title: 'Form',
      sub: form ? `Clean strokes out of 10, ${form.rounds} ${form.rounds === 1 ? 'round' : 'rounds'}` : 'Tag the stroke on your putts',
      num: nums.form ?? null,
      fmt: (v: number) => v.toFixed(1),
      better: 'up',
      spark: formRounds.length >= 3 ? formRounds.map((x) => x.f.score) : undefined,
    }),
    locked('reads', 'Reads') ||
      (nums.reads &&
        row({
          key: 'reads',
          title: 'Reads',
          sub: 'Read it right',
          num: nums.reads,
          fmt: pctF,
          better: 'up',
          bar: nums.reads.now,
        })),
    locked('misses', 'Misses') ||
      (nums.misses &&
        row({
          key: 'misses',
          title: 'Misses',
          sub: 'Finished off line',
          num: nums.misses,
          fmt: pctF,
          better: 'down',
          bar: nums.misses.now,
        })),
    locked('strike', 'Strike') ||
      (nums.strike &&
        row({
          key: 'strike',
          title: 'Strike',
          sub: 'Middle of the face',
          num: nums.strike,
          fmt: pctF,
          better: 'up',
          bar: nums.strike.now,
        })),
  ].filter((r): r is TopicRow => !!r);
  const worstSpot = stretches.find((l) => l.label.startsWith('Worst hole'));
  const usedPutters = state.putters.filter((p) => rounds.some((r) => r.putterId === p.id));
  const when: TopicRow[] = [
    locked('greens', 'Greens') ||
      ((speeds.length > 1 || trueness.length > 1) &&
        row({ key: 'greens', title: 'Greens', sub: findings.greens?.text ?? 'Speed and how true' })),
    locked('pressure', 'Tournament vs casual') ||
      (pressure.length === 2 &&
        row({
          key: 'pressure',
          title: 'Tournament vs casual',
          sub: findings.pressure?.text ?? 'Same putter split too',
        })),
    stretches.length > 1 &&
      row({
        key: 'timing',
        title: 'When in the round',
        sub:
          findings.timing?.text ??
          (worstSpot ? worstSpot.label.replace('Worst hole: ', 'Worst: ') : 'First holes, last holes, nines'),
      }),
    usedPutters.length > 0 &&
      row({
        key: 'putter',
        title: 'By putter',
        sub: findings.putter?.text ?? usedPutters.map((p) => p.name).join(' and '),
      }),
    locked('birdie', 'Birdie vs par') || row({ key: 'birdie', title: 'Birdie vs par', sub: birdieSub(birdie) }),
  ].filter((r): r is TopicRow => !!r);
  const cards = insights(o.pooled, { rounds: o.rounds, threePuttsPerRound: o.threePuttsPerRound, taggedRounds });
  const time: TopicRow[] = [
    row({
      key: 'progress',
      title: 'Progress',
      sub: [
        (state.goals ?? []).length
          ? `${(state.goals ?? []).length} ${(state.goals ?? []).length === 1 ? 'goal' : 'goals'}`
          : 'Set a goal',
        cards.length ? `${cards.length} ${cards.length === 1 ? 'thing' : 'things'} to work on` : '',
      ]
        .filter(Boolean)
        .join(', '),
      num: nums.sg ?? null,
      fmt: (v: number) => signed(v, 1),
      better: 'up',
      spark: o.points.length >= 3 ? o.points.map((p) => p.stats.sg * p.scale) : undefined,
    }),
    row({
      key: 'handicap',
      title: 'Handicap',
      sub: handicap.length >= 2 ? 'Rated tees only, the standard way' : 'Needs four scores on rated tees',
      num:
        handicap.length >= 2
          ? { now: handicap[handicap.length - 1].index, before: handicap[0].index, fresh: false }
          : null,
      fmt: fmtIndex,
      better: 'down',
      spark: handicap.length >= 3 ? handicap.map((h) => h.index) : undefined,
    }),
  ];
  const home = (
    <>
      {scoreSplit && <ShootSplitCard split={scoreSplit} within={within} head={head} />}
      {!(scoreSplit && within) && <TargetLine />}
      {where.length > 0 && <p className="topic-group">Where the strokes go</p>}
      {where.length > 0 && <TopicRows rows={where} />}
      {why.length > 0 && <p className="topic-group">Why you miss</p>}
      {why.length > 0 && <TopicRows rows={why} />}
      {when.length > 0 && <p className="topic-group">When it changes</p>}
      {when.length > 0 && <TopicRows rows={when} />}
      <p className="topic-group">Over time</p>
      <TopicRows rows={time} />
      <p className="small muted" style={{ margin: '10px 0 0' }}>
        {split
          ? `The number in each row is your last ${split.recent.length} rounds, and the arrow compares them with the ${split.before.length} before. Change the filter and both follow it.`
          : `Each number covers these ${rounds.length} rounds. Arrows show up once there are 15 to compare.`}
      </p>
    </>
  );

  return (
    <div id="stats-root" className={topic ? 'topic-page' : undefined}>
      {topic ? (
        <>
          <button type="button" className="pill-btn topic-back" onClick={() => go('/stats')}>
            <svg width="9" height="14" viewBox="0 0 9 14" aria-hidden="true">
              <path d="M7.5 1.5 2 7l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Stats
          </button>
          <h1 className={TOPICS[topic].length > 14 ? 'topic-h1 long' : 'topic-h1'}>{TOPICS[topic]}</h1>
        </>
      ) : (
        <StatsSwitch practice={false} />
      )}
      <FilterChips
        filter={filter}
        putters={state.putters}
        rounds={rounds.length}
        onOpen={() => setFilterOpen(true)}
        onChange={setFilter}
      />

      {filterOpen && (
        <StatsFilter
          value={filter}
          rounds={state.rounds}
          putters={state.putters}
          onChange={setFilter}
          onClose={() => setFilterOpen(false)}
        />
      )}
      {o.rounds === 0 ? (
        <div className="empty">
          <p style={{ margin: '0 0 10px' }}>No rounds match {filterLabel(filter, state.putters).toLowerCase()}.</p>
          <button className="btn btn-ghost" onClick={() => setFilter(NO_FILTER)}>
            Show all rounds
          </button>
        </div>
      ) : (
        <>
          {!topic && home}
          {topic && lock && <LockedTopic topic={topic} lock={lock} filtered={filtered} />}

          {!lock && topic === 'progress' && (
            <>
              <GoalsPanel rounds={rounds} />
              <section className="all-numbers">
              {avgScore !== null && avgIfNeutral !== null && avgScore - avgIfNeutral > 0.05 && (
                <p className="topic-answer">
                  A tour pro's putter would save you {(avgScore - avgIfNeutral).toFixed(1)} a round
                  {cards.length > 0 ? ', and these are most of it.' : '.'}
                </p>
              )}

              {cards.length > 0 && <h2>What to work on</h2>}
              <TargetLine />
              <InsightList
                stats={o.pooled}
                rounds={o.rounds}
                threePuttsPerRound={o.threePuttsPerRound}
                taggedRounds={taggedRounds}
              />
              {withScore.length >= 2 && (
                <>
                  <h2>Your last {Math.min(8, withScore.length)} rounds</h2>
                  <LastRoundsBars
                    rounds={withScore
                      .slice()
                      .reverse()
                      .map((x) => ({
                        id: x.r.id,
                        date: x.r.date,
                        shot: x.r.score! * x.k,
                        withTour: (x.r.score! + x.s.sg) * x.k,
                        short: x.k > 1,
                      }))}
                  />
                  {anyShort && <p className="small muted progress-note">Nines are scaled up to eighteen.</p>}
                </>
              )}

                <MonthGained rounds={rounds} />
                {avgScore !== null && avgIfNeutral !== null && (
                  <>
                    <h2>Scores against tour putting</h2>
                    <ShootCard
                      shoot={avgScore}
                      withTour={avgIfNeutral}
                      anyShort={anyShort}
                      rounds={withScore
                        .slice()
                        .reverse()
                        .map((x) => ({
                          id: x.r.id,
                          date: x.r.date,
                          shot: x.r.score! * x.k,
                          withTour: (x.r.score! + x.s.sg) * x.k,
                          short: x.k > 1,
                        }))}
                    />
                  </>
                )}

                <h2>Over time</h2>
                {[
                  {
                    title: 'Putts per round',
                    values: o.points.map((p) => p.stats.totalPutts * p.scale),
                    invert: true,
                    fmt: (v: number) => v.toFixed(0),
                  },
                  {
                    title: '3-putts per round',
                    values: o.points.map((p) => p.stats.threePlus * p.scale),
                    invert: true,
                    fmt: (v: number) => v.toFixed(0),
                  },
                  {
                    title: 'Strokes gained per round',
                    values: o.points.map((p) => p.stats.sg * p.scale),
                    invert: false,
                    fmt: (v: number) => signed(v),
                  },
                  {
                    title: 'Make % from 3 to 10 ft',
                    values: o.points.map((p) => pct(p.stats.scoring) ?? 0),
                    invert: false,
                    fmt: (v: number) => `${v.toFixed(0)}%`,
                  },
                ].map((chart) => (
                  <div className="trend-row" key={chart.title}>
                    <div className="trend-head">
                      <span className="tiny">{chart.title}</span>
                      <span className="trend-now">
                        <span className="num">{chart.fmt(chart.values[chart.values.length - 1])}</span>
                        <span className="tiny muted">
                          avg {chart.fmt(chart.values.reduce((a, b) => a + b, 0) / chart.values.length)}
                        </span>
                      </span>
                    </div>
                    <Trend values={chart.values} invert={chart.invert} />
                  </div>
                ))}
                {anyShort && (
                  <p className="small muted" style={{ marginTop: 10 }}>
                    A short round is scaled up here, so it sits next to an eighteen fairly. Open the round itself to see
                    what it actually was.
                  </p>
                )}

                <h2>Averages</h2>
                <div className="card">
                  {/* Each row says what it stands on. A per-round average over three rounds and one
                over thirty are not the same claim and used to look identical. */}
                  <div className="stat-row">
                    <span className="k">
                      Putts per round <SampleTag s={sample(o.rounds, 5, 'rounds')} />
                    </span>
                    <span className="v num">{o.puttsPerRound?.toFixed(1)}</span>
                  </div>
                  <div className="stat-row">
                    <span className="k">3-putts per round</span>
                    <span className={(o.threePuttsPerRound ?? 0) > 0 ? 'v num neg' : 'v num'}>
                      {o.threePuttsPerRound?.toFixed(1)}
                    </span>
                  </div>
                  <div className="stat-row">
                    <span className="k">
                      Make % from 3 to 10 ft <SampleTag s={sample(o.pooled.scoring.attempts, 50, 'putts')} />
                    </span>
                    <span className="v num">{pctText(o.scoringPct)}</span>
                  </div>
                  <div className="stat-row">
                    <span className="k">
                      Strokes gained per round <SampleTag s={sample(o.rounds, 5, 'rounds')} />
                    </span>
                    <span className={(o.sgPerRound ?? 0) >= 0 ? 'v num pos' : 'v num neg'}>
                      {signedFor(o.sgPerRound ?? 0, sample(o.rounds, 5, 'rounds'))}
                    </span>
                  </div>
                  {o.girPerRound !== null && (
                    <div className="stat-row">
                      <span className="k">
                        Greens in regulation per round{' '}
                        <SampleTag
                          s={sample(
                            o.points.reduce((n, p) => n + p.stats.scoredHoles, 0),
                            90,
                            'holes',
                          )}
                        />
                      </span>
                      <span className="v num">{o.girPerRound.toFixed(1)}</span>
                    </div>
                  )}
                  {conv.greens > 0 && (
                    <div className="stat-row">
                      <span className="k">
                        Birdies from greens <SampleTag s={sample(conv.greens, 60, 'greens')} />
                      </span>
                      <span className="v num">{Math.round((conv.birdies / conv.greens) * 100)}%</span>
                    </div>
                  )}
                  {conv.missed > 0 && (
                    <div className="stat-row">
                      <span className="k">
                        Pars saved <SampleTag s={sample(conv.missed, 40, 'misses')} />
                      </span>
                      <span className="v num">{Math.round((conv.saves / conv.missed) * 100)}%</span>
                    </div>
                  )}
                  {vol && (
                    <div className="stat-row">
                      <span className="k">Round-to-round swing</span>
                      <span className={vol.sd > 2.5 ? 'v num neg' : 'v num'}>±{vol.sd.toFixed(1)}</span>
                    </div>
                  )}
                </div>

                {vol && (
                  <p className="small muted" style={{ marginTop: 8 }}>
                    Swing is how far a normal round lands from your average. Your average is {signed(vol.mean)} strokes
                    gained, so most rounds fall between {signed(vol.mean - vol.sd)} and {signed(vol.mean + vol.sd)}.
                    Your best was {signed(vol.best)} and your worst {signed(vol.worst)}. A swing that wide is why one
                    round tells you almost nothing.
                  </p>
                )}

                {anyShort && (
                  <p className="small muted" style={{ marginTop: -4 }}>
                    A round shorter than eighteen is scaled up to compare with one.
                  </p>
                )}
              </section>
              <section className="mot">
                <p className="mg-head">More over time</p>
                <button className="mot-row" onClick={() => go('/stats/t/form')}>
                  <span>
                    <strong>Form</strong>
                    <small>Its own page now, every round by band</small>
                  </span>
                  <b className="num">{nums.form ? nums.form.now.toFixed(1) : '·'}</b>
                </button>
                <button className="mot-row" onClick={() => go('/stats/t/handicap')}>
                  <span>
                    <strong>Handicap</strong>
                    <small>Rated tees only, the standard way</small>
                  </span>
                  <b className="num">{handicap.length >= 2 ? fmtIndex(handicap[handicap.length - 1].index) : '·'}</b>
                </button>
                <button className="mot-row" onClick={() => go('/history')}>
                  <span>
                    <strong>History and records</strong>
                    <small>
                      {noThreeRun.current >= 9
                        ? `${noThreeRun.current} holes without a three-putt, still going`
                        : 'Every record, streak and month'}
                    </small>
                  </span>
                  <b className="num" />
                </button>
              </section>
            </>
          )}

          {!lock && topic === 'form' && (
            <>
              {!form && (
                <p className="topic-answer">
                  No Form yet in these rounds. A round needs 6 putts with the whole stroke checked when you log them.
                </p>
              )}
              {form && (
                <section className="fp-card">
                  <div className="fp-top">
                    <span className="fp-clean">
                      <span className="fp-n">
                        <b className="num">{form.clean}</b>
                        <em className="num">of {form.judged}</em>
                      </span>
                      <strong>strokes struck clean</strong>
                      <small>
                        {form.rounds} {form.rounds === 1 ? 'round' : 'rounds'} since {fmtDate(formRounds[0].r.date)}
                      </small>
                    </span>
                    <span className="fp-score" style={{ color: formBand(form.avg).ink }}>
                      <span className="fp-score-n">
                        <i style={{ background: formBand(form.avg).ink }} />
                        <b className="num">{form.avg.toFixed(1)}</b>
                      </span>
                      <small>FORM · {formBand(form.avg).word.toUpperCase()}</small>
                      {formRecent !== null && <em>Last 5 rounds {formRecent.toFixed(1)}</em>}
                    </span>
                  </div>
                  <div className="fp-scale">
                    <span className="fp-track">
                      <em style={{ width: `${form.avg * 10}%`, background: formBand(form.avg).ink }} />
                      {formRecent !== null && <i style={{ left: `${formRecent * 10}%` }} />}
                    </span>
                    <span className="fp-scale-k">
                      <b className="num">0</b>
                      {formRecent !== null && <span>line = last 5</span>}
                      <b className="num">10</b>
                    </span>
                  </div>
                  {formRounds.length >= 2 && (
                    <div className="fp-strip">
                      <span className="fp-cells">
                        {formRounds.map((x, i) => (
                          <button
                            key={x.r.id}
                            className={i === formRounds.length - 1 ? 'fp-cell last' : 'fp-cell'}
                            style={{ background: formBand(x.f.score).ink }}
                            onClick={() => go(`/round/${x.r.id}`)}
                            aria-label={`${fmtDate(x.r.date)}, Form ${x.f.score.toFixed(1)}`}
                          >
                            {formRounds.length <= 16 ? x.f.score.toFixed(1) : ''}
                          </button>
                        ))}
                      </span>
                      <span className="fp-strip-k">
                        <span>{fmtDate(formRounds[0].r.date)}</span>
                        <span>Every round, tap one to open it</span>
                        <span>{fmtDate(formRounds[formRounds.length - 1].r.date)}</span>
                      </span>
                    </div>
                  )}
                </section>
              )}

              {form && strokeParts.judged > 0 && (
                <>
                  <h2 className="fp-h">
                    The stroke <small>clean, of the {strokeParts.judged} you checked</small>
                  </h2>
                  {strokeParts.parts.map((x) => (
                    <div key={x.key} className={x.key === strokeParts.leak?.key ? 'fp-row leak' : 'fp-row'}>
                      <span className="fp-k">
                        <strong>{x.title}</strong>
                        <small>{x.detail || 'Nothing off'}</small>
                      </span>
                      <span className="fp-bar">
                        <em style={{ width: `${(x.clean / strokeParts.judged) * 100}%` }} />
                      </span>
                      <b className="num">{x.clean}</b>
                    </div>
                  ))}
                  {strokeParts.leak && (
                    <div className="fp-leak">
                      <span className="fp-leak-k">Your stroke's leak</span>
                      <strong>
                        {strokeParts.leak.title}: {strokeParts.leak.off} of {strokeParts.judged} strokes
                      </strong>
                      <p>
                        {strokeParts.leak.detail}, on {strokeParts.leak.holes}{' '}
                        {strokeParts.leak.holes === 1 ? 'hole' : 'different holes'}. {strokeParts.leak.fix.why}
                      </p>
                      <button className="fp-leak-go" onClick={() => go(strokeParts.leak!.fix.to)}>
                        {strokeParts.leak.fix.label}
                      </button>
                    </div>
                  )}
                </>
              )}

              {form && (
                <>
                  <h2 className="fp-h">
                    Does clean go in <small>3 to 10 ft</small>
                  </h2>
                  {cleanGoesIn.ready ? (
                    <div className="fp-vs">
                      <span>
                        <b className="num pos">{Math.round((cleanGoesIn.clean.made / cleanGoesIn.clean.n) * 100)}%</b>
                        <strong>Clean stroke</strong>
                        <small>
                          {cleanGoesIn.clean.made} of {cleanGoesIn.clean.n} holed
                        </small>
                      </span>
                      <span>
                        <b className="num neg">{Math.round((cleanGoesIn.off.made / cleanGoesIn.off.n) * 100)}%</b>
                        <strong>Something off</strong>
                        <small>
                          {cleanGoesIn.off.made} of {cleanGoesIn.off.n} holed
                        </small>
                      </span>
                    </div>
                  ) : (
                    <p className="fp-note" style={{ marginTop: 12 }}>
                      Shows once each side has {CLEAN_MIN} checked putts from 3 to 10 ft, so a few lucky drops can't fake it.
                      So far: {cleanGoesIn.clean.n} clean, {cleanGoesIn.off.n} with something off.
                    </p>
                  )}
                  {cleanGoesIn.ready && (
                    <p className="fp-note">Same lengths, same rounds, every checked putt from 3 to 10 ft.</p>
                  )}
                </>
              )}

              {form && formLengths.filter((x) => x.ready).length >= 2 && (
                <>
                  <h2 className="fp-h">
                    By length <small>Form, and what goes wrong</small>
                  </h2>
                  {formLengths
                    .filter((x) => x.ready)
                    .map((x) => (
                      <div key={x.key} className="fl-row">
                        <span className="fl-len">
                          <strong>{x.label}</strong>
                          <small>{x.judged} putts</small>
                        </span>
                        <span className="fl-miss">
                          {x.miss ? (
                            <>
                              <strong className={x.miss.key === 'pace' ? 'neg' : undefined}>{x.miss.title}</strong>
                              <small>{x.miss.detail}</small>
                            </>
                          ) : (
                            <strong>All clean</strong>
                          )}
                        </span>
                        <b className="num" style={{ color: formBand(x.score).ink }}>
                          {x.score.toFixed(1)}
                        </b>
                      </div>
                    ))}
                  {formLengthStory && (
                    <>
                      <p className="oc-story">{formLengthStory.text}</p>
                      <div className="fl-fixes">
                        {formLengthStory.fixes.map((f) => (
                          <button key={f.to} type="button" className="fl-fix" onClick={() => go(f.to)}>
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </>
              )}

              {form && formAfter.ready && (
                <>
                  <h2 className="fp-h">
                    After a bad one <small>your next checked stroke</small>
                  </h2>
                  <div className="fp-vs">
                    <span>
                      <b className="num">{Math.round(formAfter.afterFault.rate! * 100)}%</b>
                      <strong>Clean after a bad one</strong>
                      <small>
                        {formAfter.afterFault.clean} of {formAfter.afterFault.n}
                      </small>
                    </span>
                    <span>
                      <b className="num muted">{Math.round(formAfter.afterClean.rate! * 100)}%</b>
                      <strong>After a clean one</strong>
                      <small>
                        {formAfter.afterClean.clean} of {formAfter.afterClean.n}
                      </small>
                    </span>
                  </div>
                  <p className="oc-story">{formAfterStory}</p>
                </>
              )}

              {form && formNines.ready && (
                <>
                  <h2 className="fp-h">
                    Front nine vs back nine <small>18-hole rounds</small>
                  </h2>
                  <div className="fp-vs">
                    <span>
                      <b className="num" style={{ color: formBand(formNines.a.score!).ink }}>
                        {formNines.a.score!.toFixed(1)}
                      </b>
                      <strong>Front nine</strong>
                      <small>
                        {formNines.a.clean} of {formNines.a.judged} clean
                      </small>
                    </span>
                    <span>
                      <b className="num" style={{ color: formBand(formNines.b.score!).ink }}>
                        {formNines.b.score!.toFixed(1)}
                      </b>
                      <strong>Back nine</strong>
                      <small>
                        {formNines.b.clean} of {formNines.b.judged} clean
                      </small>
                    </span>
                  </div>
                  <p className="oc-story">{formNineStory}</p>
                </>
              )}

              {form && (
                <>
                  <h2 className="fp-h">
                    Tournament vs casual{' '}
                    {!formPressure.ready && (
                      <small>
                        {Math.min(formPressure.a.judged, FORM_SPLIT_MIN)} of {FORM_SPLIT_MIN} tournament putts
                      </small>
                    )}
                  </h2>
                  {formPressure.ready ? (
                    <>
                      <div className="fp-vs">
                        <span>
                          <b className="num" style={{ color: formBand(formPressure.a.score!).ink }}>
                            {formPressure.a.score!.toFixed(1)}
                          </b>
                          <strong>Tournament</strong>
                          <small>
                            {formPressure.a.clean} of {formPressure.a.judged} clean
                          </small>
                        </span>
                        <span>
                          <b className="num" style={{ color: formBand(formPressure.b.score!).ink }}>
                            {formPressure.b.score!.toFixed(1)}
                          </b>
                          <strong>Casual</strong>
                          <small>
                            {formPressure.b.clean} of {formPressure.b.judged} clean
                          </small>
                        </span>
                      </div>
                      <p className="oc-story">{formPressureStory}</p>
                    </>
                  ) : (
                    <>
                      <div className="fl-lock">
                        <em style={{ width: `${Math.max(2, (formPressure.a.judged / FORM_SPLIT_MIN) * 100)}%` }} />
                      </div>
                      <p className="fp-note">
                        Does your stroke hold up when it counts? Check your strokes in a tournament round and this fills
                        in at {FORM_SPLIT_MIN} putts.
                      </p>
                    </>
                  )}
                </>
              )}

              {formByPutter.filter((x) => x.rounds >= 3).length > 1 && (
                <>
                  <h2 className="fp-h">By putter</h2>
                  {formByPutter.filter((x) => x.rounds >= 3).length === 2 ? (
                    <div className="fp-vs">
                      {formByPutter
                        .filter((x) => x.rounds >= 3)
                        .map((x) => (
                          <span key={x.id}>
                            <PutterTag putterId={x.id} />
                            <b className="num" style={{ color: formBand(x.avg).ink }}>
                              {x.avg.toFixed(1)}
                            </b>
                            <small>
                              {x.rounds} rounds · {formBand(x.avg).word}
                            </small>
                          </span>
                        ))}
                    </div>
                  ) : (
                    formByPutter
                      .filter((x) => x.rounds >= 3)
                      .sort((a, b) => b.avg - a.avg)
                      .map((x) => (
                        <div key={x.id} className="tp-row">
                          <span className="tp-k">
                            <PutterTag putterId={x.id} />
                          </span>
                          <span className="tp-sub">
                            {x.rounds} rounds · {formBand(x.avg).word}
                          </span>
                          <span className="tp-v num" style={{ color: formBand(x.avg).ink }}>
                            {x.avg.toFixed(1)}
                          </span>
                        </div>
                      ))
                  )}
                </>
              )}

              {formRounds.length >= 2 && (
                <>
                  <h2 className="fp-h">Best and worst</h2>
                  {[formEnds.best, formEnds.worst].map((x, i) => (
                    <button key={x.r.id} className="tp-row tp-link" onClick={() => go(`/round/${x.r.id}`)}>
                      <span className="tp-k">{i === 0 ? 'Best' : 'Worst'}</span>
                      <span className="tp-sub">
                        {fmtDate(x.r.date)} · {courseLabel(x.r)} · {x.f.clean} of {x.f.judged} clean
                      </span>
                      <span className="tp-v num" style={{ color: formBand(x.f.score).ink }}>
                        {x.f.score.toFixed(1)}
                      </span>
                    </button>
                  ))}
                </>
              )}

              {form && (
                <p className="fp-note" style={{ marginTop: 18 }}>
                  Form is the share of checked strokes that were clean, out of 10. Clean: no push, pull, decel, accel, toe
                  or heel, and committed. A round needs 6 checked putts. Each split shows once every side has{' '}
                  {FORM_SPLIT_MIN} checked putts, so a couple of good holes can't fake it.{' '}
                  {trial.verdict === 'waiting'
                    ? `Its test against strokes gained needs ${trial.needed} rounds; ${trial.judged} so far.`
                    : trial.verdict === 'keep'
                      ? `Its test against strokes gained: passed, ${trial.judged} rounds.`
                      : trial.verdict === 'retire'
                        ? `Its test against strokes gained: failed, it ranks rounds the same way.`
                        : `Its test against strokes gained: undecided so far.`}
                </p>
              )}
            </>
          )}

          {!lock && topic === 'handicap' && (
            <>
              {handicap.length < 2 && (
                <p className="topic-answer">
                  {filtered
                    ? 'Not enough scores on rated tees in these rounds for a handicap. It needs four.'
                    : 'Shows once four scores are logged on tees with a rating. It works the standard way from your best scores, and rounds without a known tee do not count.'}
                </p>
              )}
              {handicap.length >= 2 && (
                <>
                  <div className="tp-hero">
                    <span className="tp-big num">{fmtIndex(handicap[handicap.length - 1].index)}</span>
                    <span className="tp-hero-side">
                      <b className={handicap[handicap.length - 1].index < handicap[0].index ? 'pos' : undefined}>
                        {handicap[handicap.length - 1].index < handicap[0].index ? '▼' : '▲'} from {fmtIndex(handicap[0].index)}
                      </b>
                      <span>
                        {hcpWindow.length} {hcpWindow.length === 1 ? 'score' : 'scores'}, best {hcpWindow.filter((d) => d.counts).length}{' '}
                        count{filtered ? ` · ${filterLabel(filter, state.putters)}` : ''}
                      </span>
                    </span>
                  </div>
                  <Trend
                    values={handicap.map((h) => h.index)}
                    invert
                    labels={handicap.map((h) => {
                      const ids = h.id.split('+');
                      const r = state.rounds.find((x) => x.id === ids[ids.length - 1]);
                      return [fmtDate(h.date), r ? courseLabel(r) : '', `handicap ${fmtIndex(h.index)}`]
                        .filter(Boolean)
                        .join(' · ');
                    })}
                  />
                </>
              )}
              {moveAt && (
                <div className="tp-callout">
                  <span>To bring it down</span>
                  <strong>
                    Shoot {moveAt.score} or better at {moveAt.course}
                  </strong>
                  <small>Off the {moveAt.tee} tees, holes capped at double bogey. A guide, not a promise.</small>
                </div>
              )}
              {hcpWindow.length > 0 && (
                <>
                  <h2>The scores it reads</h2>
                  {hcpWindow.map((d) => {
                    const ids = d.id.split('+');
                    const r = state.rounds.find((x) => x.id === ids[ids.length - 1]);
                    const score = ids
                      .map((id) => state.rounds.find((x) => x.id === id))
                      .reduce((a, x) => a + (x?.holes.reduce((n, hole) => n + (hole.strokes ?? 0), 0) ?? 0), 0);
                    return (
                      <button
                        key={d.id}
                        className={d.counts ? 'tp-row tp-link counts' : 'tp-row tp-link'}
                        onClick={() => r && go(`/round/${r.id}`)}
                      >
                        <span className="tp-mark">{d.counts ? '●' : ''}</span>
                        <span className="tp-k">{score || '·'}</span>
                        <span className="tp-sub">
                          {fmtDate(d.date)} · {r ? courseLabel(r) : ''}
                          {d.nines ? ' · nine' : ''}
                        </span>
                        <span className="tp-v num">{d.value.toFixed(1)}</span>
                      </button>
                    );
                  })}
                  <p className="tp-note">
                    The number on the right is each round's differential: how far over the course rating you played,
                    scaled by how hard the course is. A filled dot means it is one of the lowest, and those are what the
                    handicap averages.{' '}
                    {filtered
                      ? 'Only the rounds in this filter count here.'
                      : 'Worked out the standard way from rated tees. An estimate, not an official index.'}
                  </p>
                </>
              )}
              {teeless.length > 0 && (
                <p className="tp-note">
                  {teeless.length} {teeless.length === 1 ? 'round has' : 'rounds have'} no tee, so{' '}
                  {teeless.length === 1 ? 'it does' : 'they do'} not count.{' '}
                  <button
                    className="linkish"
                    onClick={() =>
                      teeless.forEach(({ r, pick }) =>
                        dispatch({
                          t: 'applyCourse',
                          roundId: r.id,
                          course: r.course ?? pick.course.name,
                          courseId: pick.course.id,
                          tee: pick.tee.name,
                          pars: pick.tee.pars,
                        }),
                      )
                    }
                  >
                    Count them off the back tees
                  </button>
                </p>
              )}
            </>
          )}

          {!lock && topic === 'distance' && (
            <>
              <Dial rounds={rounds} half={level?.d50 ?? null} />
              {spread.n > 0 && (
                <>
                  <h2>How often you beat the number</h2>
                  {spread.n > 0 && (
                    <>
                      <Why lead="One bar per hole, against what its first putt was worth.">
                        Left of zero cost you, right of zero you took it. This charted expected putts once and that
                        sorted holes in almost the order their length does, so it drew what the course handed you rather
                        than what you did with it.
                      </Why>
                      <BeatBar spread={spread} />
                    </>
                  )}
                </>
              )}

              <h2>By distance</h2>
              <DistanceTable stats={o.pooled} rounds={o.rounds} sgPerRound={o.bucketSgPerRound} />
              <p className="small muted" style={{ marginTop: 6 }}>
                Made and % count every putt as it happened. xP is what tour takes from there. Rows are rounded, so
                adding them by eye can land a hundredth off the total
                {anyShort ? '. Nine-hole rounds are scaled up to eighteen' : ''}.
              </p>

              {/* The denominator for everything above it. A make rate reads as a problem until you
              know how far away the putts were. */}
              {o.pooled.girProximity !== null && o.pooled.gir >= 10 && (
                <>
                  <h2>Your first putts</h2>
                  <div className="stat-row">
                    <span className="k">
                      Average first putt<small>On greens you hit, {o.pooled.gir} of them</small>
                    </span>
                    <span className="v num">{o.pooled.girProximity.toFixed(1)} ft</span>
                  </div>
                  {o.pooled.girProximityMedian !== null && (
                    <div className="stat-row">
                      <span className="k">Median first putt</span>
                      <span className="v num">{o.pooled.girProximityMedian.toFixed(1)} ft</span>
                    </div>
                  )}
                  <div className="stat-row">
                    <span className="k">Inside 10 feet</span>
                    <span className="v num">{Math.round((o.pooled.girInside10 / o.pooled.gir) * 100)}%</span>
                  </div>
                  <p className="small muted">
                    Hitting from further out and hitting it worse both move these the same way, so read them as why your
                    putts are the length they are, not as a verdict on your irons.
                  </p>
                </>
              )}
            </>
          )}

          {!lock && topic === 'strike' && (
            <>
              {strike.length > 0 && (
                <>
                  <StrikePanel rows={strike} byRound={strikeRounds} />
                </>
              )}
            </>
          )}

          {!lock && topic === 'misses' && (
            <>
              <MissAnatomyPanel miss={miss} />

              <h2>Your most common miss</h2>
              <MissShapesPanel shapes={shapes} />

              <h2>Where they finish</h2>
              <FinishGrid judged={grid.judged} cells={grid.cells} />
              <OvercorrectPanel rounds={rounds} />
              <PatternPanel stats={o.pooled} taggedRounds={taggedRounds} dial={grid.judged === 0} />
            </>
          )}

          {!lock && topic === 'reads' && (
            <>
              {read.judged > 0 && <ReadPanel read={read} />}

              {bias.n >= 10 && (
                <>
                  <h2>Too much break or not enough</h2>
                  <Why lead="From where your misses finished on putts that turn.">
                    A miss finishing high often means more break than it took, and low not enough, but pace can send a
                    putt either side too. The read tags above say which it was.
                  </Why>
                  <div className="biasbar">
                    <span className="bias-seg over" style={{ width: `${(bias.over / bias.n) * 100}%` }} />
                    <span className="bias-seg agreed" style={{ width: `${(bias.agreed / bias.n) * 100}%` }} />
                    <span className="bias-seg under" style={{ width: `${(bias.under / bias.n) * 100}%` }} />
                  </div>
                  <div className="stat-row">
                    <span className="k">Too much break</span>
                    <span className="v num">
                      {Math.round((bias.over / bias.n) * 100)}%<span className="small muted"> · {bias.over}</span>
                    </span>
                  </div>
                  <div className="stat-row">
                    <span className="k">Line and break agreed</span>
                    <span className="v num">
                      {Math.round((bias.agreed / bias.n) * 100)}%<span className="small muted"> · {bias.agreed}</span>
                    </span>
                  </div>
                  <div className="stat-row">
                    <span className="k">Not enough break</span>
                    <span className="v num">
                      {Math.round((bias.under / bias.n) * 100)}%<span className="small muted"> · {bias.under}</span>
                    </span>
                  </div>
                  <p className="note">From {bias.n} misses with a side tagged.</p>
                </>
              )}

              {makeModel.ready && (
                <>
                  <h2>What the break costs you</h2>
                  <LearnedPanel model={makeModel} />
                </>
              )}
            </>
          )}

          {!lock && topic === 'lag' && (
            <>
              {lagTrendStory(lagTrend(rounds)) && <p className="topic-answer">{lagTrendStory(lagTrend(rounds))}</p>}
              <LagPanel stats={o.pooled} lag={lag} />
              <p className="small muted">
                Inside 10% means it went in or finished within a tenth of the putt's length. The comeback is the putt
                the rest left you.
              </p>
              <LagMap rounds={rounds} />

              {lag.bySource.some((b) => b.threePutts > 0) && (
                <>
                  <h2>Where your three-putts start</h2>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>First putt</th>
                          <th>Holes</th>
                          <th>3-putts</th>
                          <th>Rate</th>
                        </tr>
                      </thead>
                      <tbody>
                        {lag.bySource.map((b) => {
                          const rate = Math.round((b.threePutts / b.holes) * 100);
                          return (
                            <tr key={b.label}>
                              <td>{b.label}</td>
                              <td className="num">{b.holes}</td>
                              <td className={b.threePutts ? 'num neg' : 'num'}>{b.threePutts}</td>
                              <td className={rate >= 25 ? 'num neg' : 'num'}>{rate}%</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
              <LagStory rounds={rounds} putters={state.putters} practice={null} />
              <TargetLine />
            </>
          )}

          {!lock && topic === 'bleed' && bleed.shotsPerRound !== null && bleed.shotsPerRound > 0 && (
            <>
              <TopicHero
                value={bleed.shotsPerRound.toFixed(1)}
                tone="neg"
                label="Strokes a round"
                sub="Your putting mistakes put on the card."
              />
              <Tiles
                tiles={[
                  { key: 'three', value: bleed.threePuttsPerRound!.toFixed(1), label: 'Three-putts', tone: 'neg' },
                  {
                    key: 'short',
                    value: bleed.shortMissesPerRound!.toFixed(1),
                    label: `Missed inside ${MAKEABLE.max} ft`,
                    tone: 'neg',
                  },
                ]}
              />
              {bleed.avgScore !== null && bleed.withoutScore !== null && (
                <div className="card th-without">
                  <small>Your average without them</small>
                  <p>
                    <b className="num">{bleed.avgScore.toFixed(1)}</b>
                    <svg width="34" height="14" viewBox="0 0 34 14" aria-hidden="true">
                      <path d="M1 7h31M26 1l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <b className="num pos">{bleed.withoutScore.toFixed(1)}</b>
                  </p>
                </div>
              )}

              {bleed.afterOver !== null && bleed.normalOver !== null && (
                <>
                  <h2>Does it spiral</h2>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>After a mistake</th>
                          <th>You</th>
                          <th>Otherwise</th>
                        </tr>
                      </thead>
                      <tbody>
                        <SpiralRow label="Next hole over par" you={bleed.afterOver} usual={bleed.normalOver} />
                        {bleed.afterRun !== null && bleed.normalRun !== null && (
                          <SpiralRow label="Two over par in a row" you={bleed.afterRun} usual={bleed.normalRun} />
                        )}
                        {after.nextShort.tried > 0 && (
                          <tr>
                            <td>Next 3 to 10 ft holed</td>
                            <td
                              className={
                                after.nextShort.usual - after.nextShort.made >= after.nextShort.tried * 0.05 ? 'num neg' : 'num'
                              }
                            >
                              {after.nextShort.made} of {after.nextShort.tried}
                            </td>
                            <td className="num">usual {Math.round(after.nextShort.usual)}</td>
                          </tr>
                        )}
                        {after.chainAfter !== null && after.chainNormal !== null && (
                          <SpiralRow label="Another mistake next" you={after.chainAfter} usual={after.chainNormal} />
                        )}
                      </tbody>
                    </table>
                  </div>
                  <p className="topic-answer">{spiralLine(bleed, after)}</p>
                  <p className="small muted">
                    A mistake is a three-putt, or a putt missed from {MAKEABLE.max} feet or closer. Usual is what you hole
                    from those lengths with that putter. From {bleed.sample} holes played right after one
                    {bleed.sample < 200 ? ', so read a small gap as a lead, not a verdict' : ''}.
                  </p>
                </>
              )}
            </>
          )}

          {!lock && topic === 'greens' && (
            <>
              {greensSplit && (
                <>
                  {greensStory(greensSplit.lines, greensPutter) && (
                    <p className="topic-answer">{greensStory(greensSplit.lines, greensPutter)}</p>
                  )}
                  <h2>
                    By speed, {greensSplit.putter.name} only{greensSplit.current ? '' : ' · previous putter'}
                  </h2>
                  <TallyTable
                    heads={['Rounds', '3 to 10 ft', 'Lags']}
                    rows={greensSplit.lines.map((l) => {
                      const x = speedExtremes(greensSplit.lines);
                      const clear = x?.verdict === 'clear';
                      return {
                        label: GREEN_SPEED_LABELS[l.speed],
                        cells: [String(l.rounds), l.short, l.lags],
                        tone: [undefined, clear && l === x.worst ? 'neg' : clear && l === x.best ? 'pos' : undefined],
                      };
                    })}
                  />
                  <p className="small muted" style={{ margin: '8px 0 0' }}>
                    One putter at a time, so a putter switch can't pass for green speed. Lags are first putts from 30 ft
                    or more that finish inside 10% of their length.
                  </p>
                </>
              )}
              {speeds.length > 1 && (
                <>
                  <h2>By speed, all putters</h2>
                  <SpeedPanel splits={speeds} />
                  <p className="small muted" style={{ margin: '8px 0 0' }}>
                    Per eighteen holes. If the miss line swings between bands, the greens moved your miss and not your
                    read.
                  </p>
                </>
              )}
              {trueness.length > 1 && (
                <>
                  <h2>How true they rolled</h2>
                  <CompareTable lines={trueness} />
                  <p className="small muted" style={{ margin: '8px 0 0' }}>
                    From the rounds you marked smooth, average or bumpy.
                  </p>
                </>
              )}
              {trueness.length < 2 && rounds.some((r) => r.bumpy) && (
                <>
                  <h2>How true they rolled</h2>
                  <p className="small muted" style={{ margin: 0 }}>
                    Shows once two kinds have 3 rounds each. You've marked{' '}
                    {rounds.filter((r) => r.bumpy && r.finished && !r.practice).length}.
                  </p>
                </>
              )}
            </>
          )}

          {!lock && topic === 'pressure' && (
            <>
              {samePutter && <PressureSplit p={samePutter} />}
              {pressure.length === 2 && (
                <>
                  <h2>All putters together</h2>
                  <CompareTable lines={pressure} />
                  <p className="small muted" style={{ margin: '8px 0 0' }}>
                    Mixes putters, so a putter switch shows up here as pressure.
                  </p>
                  {pressureByPutter.length > 0 && (
                    <>
                      <h2>Each putter, gained per 18</h2>
                      <div className="card">
                        {pressureByPutter.map(({ p, lines }) => (
                          <div className="stat-row" key={p.id}>
                            <span className="k">{p.name}</span>
                            <span className="v num">
                              {lines[0].sg === null ? '--' : signed(lines[0].sg, 1)}
                              <span className="small muted"> vs </span>
                              {lines[1].sg === null ? '--' : signed(lines[1].sg, 1)}
                            </span>
                          </div>
                        ))}
                      </div>
                      <p className="small muted" style={{ margin: '8px 0 0' }}>
                        Strokes gained per 18, tournament against casual, with one putter at a time, so a putter switch
                        cannot pass for nerves.
                      </p>
                    </>
                  )}
                </>
              )}
            </>
          )}

          {!lock && topic === 'timing' && (
            <>
              {stretches.length > 1 && (
                <>
                  {timingStory(stretches) && <p className="topic-answer">{timingStory(stretches)}</p>}
                  <CompareRows lines={stretches} />
                  <p className="small muted" style={{ margin: '8px 0 0' }}>
                    Gained is strokes gained per hole on average; 3-putts is how often a hole there took three. First
                    and last 3 go by the order you played, so a shotgun start still reads right. Nines go by hole
                    number, from every round that played them.
                  </p>
                </>
              )}
              {byDay.days.length > 0 && (
                <>
                  <h2>By day</h2>
                  <RoundSplitRows
                    lines={[...byDay.split, ...byDay.days]}
                    dividerAfter={byDay.split.length > 0 ? byDay.split.length : undefined}
                  />
                  <p className="small muted" style={{ margin: '8px 0 0' }}>
                    Per 18 holes across the rounds in the filter, so nine-hole rounds sit fairly beside eighteens.
                    Weekdays are Monday through Friday; weekends are Saturday and Sunday.
                  </p>
                </>
              )}
              <h2>Time of day</h2>
              {byTime.lines.length > 0 ? (
                <>
                  <RoundSplitRows lines={byTime.lines} />
                  <p className="small muted" style={{ margin: '8px 0 0' }}>
                    Morning is before 11 am, Midday 11 am to 3 pm, Late 3 pm and on.
                    {byTime.timedRounds < byTime.totalRounds
                      ? ` From ${byTime.timedRounds} of ${byTime.totalRounds} rounds started live on the course — imported rounds only carry a date.`
                      : ' From when each round was started on the course.'}
                  </p>
                </>
              ) : (
                <p className="small muted" style={{ margin: '0 0 8px' }}>
                  No tee times on these rounds yet — imported rounds only carry a date. Rounds you start live on the
                  course record their start time automatically.
                </p>
              )}
              <h2>Hole by hole</h2>
              {holes && (
                <>
                  {holes.mixed && (
                    <p className="small muted" style={{ margin: '0 0 8px' }}>
                      Every course combined, so hole 7 is a different hole at each one. Pick a course in the filter for
                      its own scorecard.
                    </p>
                  )}
                  <HoleCard rows={holes.rows} mixed={holes.mixed} />
                  <p className="small muted" style={{ margin: '8px 0 0' }}>
                    To par is your average on the hole against its par. SG is putting strokes gained there, Long your
                    longest made putt. Total adds the holes up into one round. From the rounds in the filter.
                  </p>
                </>
              )}
            </>
          )}

          {!lock && topic === 'putter' && (
            <>
              {pair ? (
                <PutterSplit pair={pair} />
              ) : (
                usedPutters.length === 1 &&
                state.putters.length > 1 && (
                  <p className="small muted" style={{ margin: '0 0 10px' }}>
                    Filtered to one putter. Clear the putter filter to compare them.
                  </p>
                )
              )}
              <h2>Every putter, per 18</h2>
              {anyShort && (
                <p className="small muted" style={{ margin: '0 0 6px' }}>
                  Per eighteen holes, so a nine-hole round counts double.
                </p>
              )}
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Putter</th>
                      <th>Putts</th>
                      <th>3P</th>
                      <th>3-10 ft</th>
                      <th>SG</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.putters.map((p) => {
                      const sub = overall(
                        rounds.filter((r) => r.putterId === p.id),
                        state.baseline,
                      );
                      if (!sub.rounds) return null;
                      return (
                        <tr key={p.id}>
                          <td>
                            <PutterTag putterId={p.id} />
                            <span className="small muted" style={{ display: 'block', marginTop: 4 }}>
                              {sub.rounds} {sub.rounds === 1 ? 'round' : 'rounds'}
                              {p.active ? ' · in the bag' : ''}
                            </span>
                          </td>
                          <td>{sub.puttsPerRound?.toFixed(1)}</td>
                          <td>{sub.threePuttsPerRound?.toFixed(1)}</td>
                          <td>{pctText(sub.scoringPct)}</td>
                          <td className={sgTone(sub.sgPerRound)}>
                            {signedFor(sub.sgPerRound ?? 0, sample(sub.rounds, 5, 'rounds'))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {!lock && topic === 'birdie' && (
            <>
              <p className="topic-answer">{birdieStory(birdie)}</p>
              {birdie.tried >= MIN_BIRDIE && (
                <div className="th-pair th-vs">
                  <TopicHero value={birdie.holed} label="Birdie putts holed" />
                  <TopicHero value={Math.round(birdie.expected)} label="Expected at par" />
                </div>
              )}
              {birdie.bands.length > 0 && (
                <>
                  <h2>First putt on the green</h2>
                  <TallyTable
                    heads={['For birdie', 'For par']}
                    rows={birdie.bands.map((b) => ({ label: b.label, cells: [b.birdie, b.par] }))}
                  />
                  <p className="small muted" style={{ margin: '8px 0 0' }}>
                    First putts only, so a comeback that already saw the line never counts as a par putt. Each birdie
                    putt is judged against par putts with the same putter from the same lengths.
                  </p>
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

const sgTone = (v: number | null) => (v === null ? undefined : v <= -0.05 ? 'neg' : v >= 0.05 ? 'pos' : undefined);

/** A rate after a mistake against every other hole. Red only when it is five points worse. */
function SpiralRow({ label, you, usual }: { label: string; you: number; usual: number }) {
  return (
    <tr>
      <td>{label}</td>
      <td className={you - usual >= 0.05 ? 'num neg' : 'num'}>{Math.round(you * 100)}%</td>
      <td className="num">{Math.round(usual * 100)}%</td>
    </tr>
  );
}

/** Tournament against casual with one putter, so nerves are measured and not the switch. */
function PressureSplit({ p }: { p: NonNullable<ReturnType<typeof pressureFor>> }) {
  const { tournament: t, casual: c } = p;
  const name = p.current ? p.putter.name : `${p.putter.name} (previous putter)`;
  const shortClear = compareRates(t.short, c.short).verdict === 'clear';
  const over = (x: number | null) => (x === null ? '--' : `${Math.round(x * 100)}%`);
  return (
    <>
      <p className="topic-answer">{pressureStory(p)}</p>
      <h2>Same putter only, {name}</h2>
      <TallyTable
        heads={['Tournament', 'Casual']}
        rows={[
          { label: 'Rounds', cells: [String(t.rounds), String(c.rounds)] },
          { label: '3 to 10 ft', cells: [t.short, c.short], tone: tonePair(t.short, c.short, shortClear) },
          {
            label: 'Gained per 18',
            cells: [t.sg === null ? '--' : signed(t.sg, 1), c.sg === null ? '--' : signed(c.sg, 1)],
            tone: [sgTone(t.sg), sgTone(c.sg)],
          },
          {
            label: 'Bleed a round',
            cells: [t.bleed === null ? '--' : t.bleed.toFixed(1), c.bleed === null ? '--' : c.bleed.toFixed(1)],
          },
        ]}
      />
      <h2>Next hole over par, after a mistake</h2>
      {t.mistakes >= MIN_MISTAKES && c.mistakes >= MIN_MISTAKES ? (
        <TallyTable
          heads={['Tournament', 'Casual']}
          rows={[
            { label: 'After a mistake', cells: [over(t.afterOver), over(c.afterOver)] },
            { label: 'Every other hole', cells: [over(t.normalOver), over(c.normalOver)] },
          ]}
        />
      ) : (
        <p className="small muted" style={{ margin: 0 }}>
          Shows at {MIN_MISTAKES} mistakes on each side with one putter. You have {t.mistakes} in tournaments and{' '}
          {c.mistakes} casual with the {name}.
        </p>
      )}
      <h2>Committed</h2>
      {t.committedRounds >= MIN_COMMITTED_ROUNDS && c.committedRounds >= MIN_COMMITTED_ROUNDS ? (
        <TallyTable
          heads={['Tournament', 'Casual']}
          rows={[{ label: 'Committed', cells: [t.committed, c.committed] }]}
        />
      ) : (
        <p className="small muted" style={{ margin: 0 }}>
          Shows once {MIN_COMMITTED_ROUNDS} tournament and {MIN_COMMITTED_ROUNDS} casual rounds have it tagged. You have{' '}
          {t.committedRounds} and {c.committedRounds}.
        </p>
      )}
    </>
  );
}

/** The two putters used most lately over the same distances, older first. */
function PutterSplit({ pair }: { pair: NonNullable<ReturnType<typeof putterPair>> }) {
  const [a, b] = pair;
  const line = (label: string, x: Tally, y: Tally) => ({
    label,
    cells: [x, y],
    tone: tonePair(x, y, compareRates(x, y).verdict === 'clear'),
  });
  return (
    <>
      <p className="topic-answer">{putterStory(pair)}</p>
      <h2>Same distances, each putter</h2>
      <TallyTable
        heads={[<PutterTag key="a" putterId={a.putter.id} />, <PutterTag key="b" putterId={b.putter.id} />]}
        rows={[
          ...PUTTER_BANDS.map((band, i) => line(band.label, a.bands[i], b.bands[i])),
          line('Lags inside 10%', a.lags, b.lags),
          line('Comebacks holed', a.comebacks, b.comebacks),
        ]}
      />
    </>
  );
}

/** A page without enough yet: what it will show, and what to log to open it. */
function LockedTopic({ topic, lock, filtered }: { topic: Topic; lock: Lock; filtered: boolean }) {
  return (
    <div className="card locked-topic">
      {TOPIC_ABOUT[topic] && <p className="topic-answer">{TOPIC_ABOUT[topic]}</p>}
      {filtered ? (
        <p className="small muted" style={{ margin: 0 }}>
          Not enough in this filter. Widen it to see this page.
        </p>
      ) : (
        <p className="small" style={{ margin: 0 }}>
          {lock.how}
          {lock.need ? <span className="muted"> · {lock.need}</span> : null}
        </p>
      )}
    </div>
  );
}
