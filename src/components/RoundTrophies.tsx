import { useMemo, useState, type ReactNode } from 'react';
import { fmtDate, signed } from '../lib/format';
import { go } from '../lib/router';
import { headlineRanks, rankedRounds, rankText, roundRanks, type RankLine } from '../lib/roundRanks';
import { chanceText, hotStretch, shotLine, type Moment, type MomentKind, type Stretch } from '../lib/highlights';
import { courseLabel, type Stats } from '../lib/stats';
import { roundStreaks } from '../lib/streaks';
import { holeVsPar, type Round } from '../lib/types';
import { Sheet } from './Sheet';
import { FormMark, RecordMark } from './RecordMark';
import { CountMark, CrownHole, MomentMark } from './MomentMark';
import { formBand, formOf, type Form } from '../lib/form';
import { Chevron } from './Chevron';
import { fmtIndex, indexAt, indexMove } from '../lib/handicap';
import { useCourseRatings } from '../lib/useCourseRatings';
import { commitSplitHighlight } from '../lib/xMakes';

/** "3 birdies" gives 3 for the birdie circle; anything else draws its own mark. */
const leadingNumber = (v: string) => {
  const m = v.match(/^(\d+)\b/);
  return m ? Number(m[1]) : undefined;
};

/** What goes inside the record's circle: the count, or the score to par for Lowest score. */
const markValue = (key: string, v: string) => (key === 'score' ? (v === 'Even par' ? 'E' : v) : leadingNumber(v));

const parText = (v: number) => (v === 0 ? 'E' : v > 0 ? `+${v}` : String(v));

/**
 * The round in one card: score, putts and gained, where it ranks among your rounds (found for
 * you, three at most, only real records) and the streaks it kept going, drawn like the Reveal.
 * A ranking opens as your own leaderboard for that number.
 */
export function RoundStory({
  round,
  rounds,
  stats,
  baseline,
  numbers = true,
  highlights,
}: {
  round: Round;
  rounds: Round[];
  stats: Stats;
  baseline: [number, number][];
  /** Off where the page already leads with score, putts and gained. */
  numbers?: boolean;
  /** The round's moments and its shot, worked out once on the page so the scorecard can crown the same hole. */
  highlights: { moments: Moment[]; shot: Moment | null };
}) {
  const scored = round.holes.filter((h) => holeVsPar(h) !== undefined);
  const toPar = scored.reduce((a, h) => a + holeVsPar(h)!, 0);
  const heads = useMemo(() => headlineRanks(roundRanks(round, rounds, baseline)), [round, rounds, baseline]);
  const runs = useMemo(() => roundStreaks(round, rounds, baseline), [round, rounds, baseline]);
  const [open, setOpen] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const list = open ? rankedRounds(round, rounds, baseline, open) : null;
  const courses = useCourseRatings();
  const index = useMemo(() => indexAt(round, rounds, courses), [round, rounds, courses]);
  const move = useMemo(() => indexMove(round, rounds, courses), [round, rounds, courses]);

  const stretch = useMemo(() => hotStretch(round), [round]);
  const form = useMemo(() => formOf(round, baseline), [round, baseline]);
  const latestDate = useMemo(
    () =>
      rounds
        .filter((r) => r.finished && !r.practice && !(r as { deleted?: boolean }).deleted)
        .reduce((m, r) => (r.date > m ? r.date : m), ''),
    [rounds],
  );
  const historical = Boolean(latestDate && round.date < latestDate);
  const rows = highlightRows({
    form,
    round,
    heads,
    runs,
    shot: highlights.shot,
    moments: highlights.moments,
    stretch,
    historical,
    onRank: setOpen,
  });
  const shown = more ? rows : rows.slice(0, MAX_ROWS);
  const hidden = rows.slice(MAX_ROWS);
  const empty = !numbers && index === null && !rows.length;
  if (empty) return null;

  return (
    <section className="story">
      {numbers && (
        <div className="story-nums">
          {round.score !== undefined && (
            <div>
              <span>Score</span>
              <strong className="num">
                {round.score}
                {scored.length > 0 && <small> ({parText(toPar)})</small>}
              </strong>
            </div>
          )}
          <div>
            <span>Putts</span>
            <strong className="num">{stats.totalPutts}</strong>
          </div>
          <div>
            <span>Gained</span>
            <strong className={stats.sg >= 0 ? 'num up' : 'num down'}>{signed(stats.sg)}</strong>
          </div>
        </div>
      )}

      <div className="story-head">
        <h2 className="story-h">Highlights</h2>
        {index !== null && (
          <span className="story-hcp">
            Handicap <b className="num">{fmtIndex(index)}</b>
            {move !== null && move !== 0 && (
              <em className={move < 0 ? 'up' : 'down'}>
                {move < 0 ? '▼' : '▲'} {Math.abs(move).toFixed(1)}
              </em>
            )}
          </span>
        )}
      </div>

      {shown.map((r) => {
        const inner = (
          <>
            <span className="story-mark">{r.mark}</span>
            <span className="story-what">
              <b>{r.title}</b>
              <small>{r.sub}</small>
            </span>
            {r.scores.map((sc) => (
              <span key={sc.label} className={`story-score ${sc.tone}`}>
                <b className="num">{sc.value}</b>
                <small>{sc.label}</small>
                {sc.under && <em>{sc.under}</em>}
              </span>
            ))}
          </>
        );
        return r.onClick ? (
          <button key={r.key} className="story-row" onClick={r.onClick}>
            {inner}
          </button>
        ) : (
          <div key={r.key} className="story-row">
            {inner}
          </div>
        );
      })}
      {hidden.length > 0 && (
        <button className="story-more" aria-expanded={more} onClick={() => setMore(!more)}>
          <span>
            {more
              ? 'Show less'
              : `${hidden.length} more${hidden.every((r) => r.streak) ? (hidden.length === 1 ? ' streak' : ' streaks') : ''}`}
          </span>
          <Chevron />
        </button>
      )}
      {!rows.length && <p className="story-none">No records or streaks this round.</p>}

      {list && (
        <Sheet title={list.label} onClose={() => setOpen(null)}>
          <p className="small muted" style={{ margin: '0 0 8px' }}>
            Every round you have logged, best first. This round is marked.
          </p>
          <RankedList rows={list.rows} current={round.id} onPick={(id) => (setOpen(null), go(`/round/${id}`))} />
          <button type="button" className="rank-history" onClick={() => (setOpen(null), go('/history'))}>
            <span>Full history</span>
            <small>Every record, streak and month</small>
            <Chevron />
          </button>
        </Sheet>
      )}
    </section>
  );
}

/** Five rows, then the rest behind "N more". */
const MAX_ROWS = 5;

interface Score {
  value: string;
  label: string;
  tone: 'copper' | 'good' | 'bad' | 'ink';
  /** A second fact under the label: "in 8 rounds". */
  under?: string;
}

interface Row {
  key: string;
  mark: ReactNode;
  title: string;
  sub: string;
  /** One number in the scoreboard column. */
  scores: Score[];
  streak?: boolean;
  onClick?: () => void;
}

const ORDINAL = ['', '', '2nd', '3rd'];
const capFirst = (t: string) => t[0].toUpperCase() + t.slice(1);
const list = (xs: (string | number)[]) => xs.join(', ').replace(/, ([^,]+)$/, ' and $1');
const KIND_ORDER: MomentKind[] = ['chipin', 'eagle', 'birdie', 'save', 'comeback', 'bleed', 'lag'];
const PLURAL: Partial<Record<MomentKind, string>> = {
  chipin: 'chip-ins',
  eagle: 'eagle putts',
  birdie: 'birdie putts',
  save: 'par saves',
  comeback: 'comeback putts',
};

/** Holes lead, since runs mix nines and eighteens; past rounds stamp their date so they don't look out of sync with Profile. */
const runScores = (holes: number, from: string, tone: Score['tone'], asOf?: string): Score[] => [
  {
    value: String(holes),
    label: 'Holes',
    tone,
    ...(asOf ? { under: `as of ${fmtDate(asOf)}` } : from ? { under: `since ${fmtDate(from)}` } : {}),
  },
];

/**
 * Shot of the round, then records, then streaks at your record, then the hot stretch, then the
 * moments by longest odds, then streaks still chasing one. Each hole is said once, under its best
 * kind, and two of a kind share a row: two eagles read as two eagles, not one and a silence.
 */
function highlightRows({
  round,
  heads,
  runs,
  shot,
  moments,
  stretch,
  historical,
  onRank,
  form,
}: {
  round: Round;
  heads: RankLine[];
  runs: ReturnType<typeof roundStreaks>;
  shot: Moment | null;
  moments: Moment[];
  stretch: Stretch | null;
  historical: boolean;
  onRank: (key: string) => void;
  form: Form | null;
}): Row[] {
  const rows: Row[] = [];
  if (shot) {
    rows.push({ key: 'shot', mark: <CrownHole />, title: 'Shot of the round', sub: shotLine(shot), scores: momentScores(shot) });
  }
  for (const l of heads) {
    const top = l.rank === 1 && !l.since;
    // Cleanest stroke is the round's Form, so it counts putts the way the Form page does.
    const asForm = l.key === 'stroke' && form;
    rows.push({
      key: l.key,
      mark: asForm ? <FormMark ink={formBand(form.score).ink} /> : <RecordMark metric={l.key} n={markValue(l.key, l.value)} />,
      title: asForm ? `${l.label}, ${form.clean} of ${form.judged}` : `${l.label}, ${l.value}`,
      sub: rankText(l),
      scores: [
        {
          value: l.since ? String(l.since.rounds) : `${l.tied ? 'T' : '#'}${l.rank}`,
          label: l.since ? 'Rounds back' : l.rank === 1 ? (l.tied ? 'Tied best' : 'Best') : `${ORDINAL[l.rank] ?? `${l.rank}th`} best`,
          tone: top ? 'copper' : 'ink',
        },
      ],
      onClick: () => onRank(l.key),
    });
  }
  const runRow = (r: (typeof runs)[number]): Row => ({
    key: `run-${r.key}`,
    mark: <RecordMark metric={r.key} />,
    title: capFirst(r.short),
    sub: `${r.n} rounds running${historical ? ' then' : ''}, ${r.n >= r.best ? 'your record' : `your best is ${r.best}`}`,
    scores: runScores(r.holes, r.from, r.n >= r.best ? 'copper' : 'ink', historical ? round.date : undefined),
    streak: true,
  });
  rows.push(...runs.filter((r) => r.n >= r.best).map(runRow));

  const commitSplit = commitSplitHighlight(round);
  if (commitSplit) {
    rows.push({
      key: 'commit-split',
      mark: <RecordMark metric="stroke" />,
      title: `Committed, ${commitSplit.yesMade} of ${commitSplit.yesTotal} holed`,
      sub: `${commitSplit.noMade} of ${commitSplit.noTotal} when not committed`,
      scores: [
        {
          value: `${commitSplit.yesPct}%`,
          label: 'Committed',
          tone: 'copper',
          under: `vs ${commitSplit.noPct}%`,
        },
      ],
    });
  }

  if (stretch) {
    const birdies = stretch.kind === 'birdies';
    rows.push({
      key: 'stretch',
      mark: birdies ? <MomentMark kind="birdie" /> : <MomentMark kind="oneputts" />,
      title: birdies ? `Birdie run, ${stretch.from} to ${stretch.to}` : `One-putts on ${stretch.from} to ${stretch.to}`,
      sub: birdies ? `${stretch.n} straight under par` : `${stretch.n} holes in a row`,
      scores: [{ value: String(stretch.n), label: 'In a row', tone: 'ink' }],
    });
  }

  // Each hole once, under its best kind. The shot's hole only stays in the shot's own kind.
  const byHole = new Map<number, Moment>();
  for (const m of [...moments].sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind))) {
    if (shot && m.hole === shot.hole && m !== shot) continue;
    if (!byHole.has(m.hole)) byHole.set(m.hole, m);
  }
  const groups = new Map<MomentKind, Moment[]>();
  for (const m of byHole.values()) groups.set(m.kind, [...(groups.get(m.kind) ?? []), m]);
  const order = (ms: Moment[]) => Math.min(...ms.map((m) => m.chance ?? (m.kind === 'chipin' ? -1 : 2)));
  const grouped = [...groups.entries()]
    .map(([kind, ms]) => {
      // Bleeds and lags read one at a time; the rest can share a row.
      const pool = PLURAL[kind] ? ms : ms.filter((m) => m !== shot).slice(0, 1);
      return [kind, pool.sort((a, b) => a.hole - b.hole)] as const;
    })
    .filter(([, ms]) => ms.length && !(ms.length === 1 && ms[0] === shot))
    .sort((a, b) => order(a[1]) - order(b[1]));

  for (const [kind, ms] of grouped) {
    if (ms.length > 1) {
      const gained = ms.reduce((a, m) => a + m.gained, 0);
      const hardest = ms.reduce((a, m) => ((m.chance ?? 1) < (a.chance ?? 1) ? m : a));
      rows.push({
        key: `m-${kind}`,
        mark: <CountMark kind={kind} n={ms.length} />,
        title: kind === 'chipin' ? `${ms.length} chip-ins` : `${ms.length} ${PLURAL[kind]}, ${list(ms.map((m) => m.d!))} ft`,
        sub: `On ${list(ms.map((m) => m.hole))}${hardest.chance !== null ? `. Hardest was ${chanceText(hardest.chance).replace(/^A/, 'a')}` : ''}`,
        scores: kind === 'chipin' ? [] : [{ value: signed(gained), label: 'Gained', tone: gained >= 0 ? 'good' : 'bad' }],
      });
      continue;
    }
    const m = ms[0];
    const leave = m.kind === 'lag' ? round.holes.find((h) => h.hole === m.hole)?.putts[1]?.d : undefined;
    rows.push({
      key: `m-${kind}`,
      mark: <MomentMark kind={m.kind} />,
      title: m.kind === 'chipin' ? `Chip-in on ${m.hole}` : `${m.title}, ${m.d} ft on ${m.hole}`,
      sub: m.kept
        ? m.closing
          ? 'Sealed the no three-putt run on the last hole'
          : 'Kept the no three-putt run alive'
        : leave !== undefined
          ? `Left it ${leave} ft`
          : m.chance !== null
            ? chanceText(m.chance)
            : 'Holed from off the green',
      scores: momentScores(m),
    });
  }
  rows.push(...runs.filter((r) => r.n < r.best).map(runRow));
  return rows;
}

function momentScores(m: Moment): Score[] {
  if (m.kept && m.closing) return runScores(m.kept.holes, m.kept.from, 'copper');
  if (m.kept) return [{ value: String(m.kept.holes), label: 'Holes', tone: 'copper', under: 'at that putt' }];
  if (m.kind === 'chipin') return [];
  return [{ value: signed(m.gained), label: 'Gained', tone: m.gained >= 0 ? 'good' : 'bad' }];
}

export function RankedList({
  rows,
  current,
  onPick,
}: {
  rows: { round: Round; value: string; place: number }[];
  current?: string;
  onPick: (id: string) => void;
}) {
  return (
    <div className="board">
      {rows.map((r) => (
        <button
          key={r.round.id}
          className={r.round.id === current ? 'lb-row me lead' : 'lb-row'}
          onClick={() => onPick(r.round.id)}
        >
          <span className="place num">
            {rows.filter((x) => x.place === r.place).length > 1 ? `T${r.place}` : r.place}
          </span>
          <span className="nm">
            {fmtDate(r.round.date)}
            <small>{courseLabel(r.round)}</small>
          </span>
          <span className="val num">{r.value}</span>
        </button>
      ))}
    </div>
  );
}
