import { useMemo, useState } from 'react';
import { fmtDate, signed } from '../lib/format';
import { go } from '../lib/router';
import { headlineRanks, rankedRounds, rankText, roundRanks } from '../lib/roundRanks';
import { courseLabel, type Stats } from '../lib/stats';
import { roundStreaks } from '../lib/streaks';
import { holeVsPar, type Round } from '../lib/types';
import { Sheet } from './Sheet';
import { RecordMark } from './RecordMark';
import { fmtIndex, indexAt, indexMove } from '../lib/handicap';
import { useCourseRatings } from '../lib/useCourseRatings';

/** Four lines at most, the same cut as the Reveal, so the round page never turns into a list. */
const ROWS = 4;

/** "3 birdies" gives 3 for the birdie circle; anything else draws its own mark. */
const leadingNumber = (v: string) => {
  const m = v.match(/^(\d+)\b/);
  return m ? Number(m[1]) : undefined;
};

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
}: {
  round: Round;
  rounds: Round[];
  stats: Stats;
  baseline: [number, number][];
  /** Off where the page already leads with score, putts and gained. */
  numbers?: boolean;
}) {
  const scored = round.holes.filter((h) => holeVsPar(h) !== undefined);
  const toPar = scored.reduce((a, h) => a + holeVsPar(h)!, 0);
  const heads = useMemo(() => headlineRanks(roundRanks(round, rounds, baseline)), [round, rounds, baseline]);
  const runs = useMemo(() => roundStreaks(round, rounds, baseline), [round, rounds, baseline]);
  const [open, setOpen] = useState<string | null>(null);
  const list = open ? rankedRounds(round, rounds, baseline, open) : null;
  const courses = useCourseRatings();
  const index = useMemo(() => indexAt(round, rounds, courses), [round, rounds, courses]);
  const move = useMemo(() => indexMove(round, rounds, courses), [round, rounds, courses]);
  const empty = !numbers && index === null && !heads.length && !runs.length;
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
        <h2 className="story-h">What this round did</h2>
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

      {heads.slice(0, ROWS).map((l) => (
        <button key={l.key} className="story-row" onClick={() => setOpen(l.key)}>
          <span className="story-mark">
            <RecordMark metric={l.key} n={leadingNumber(l.value)} />
          </span>
          <span className="story-what">
            <b>{`${l.label}, ${l.value}`}</b>
            <small>{rankText(l)}</small>
          </span>
          <em className={l.rank === 1 && !l.since ? 'story-badge best' : 'story-badge'}>
            {l.since ? '↑' : `${l.tied ? 'T' : '#'}${l.rank}`}
          </em>
        </button>
      ))}
      {runs.slice(0, Math.max(0, ROWS - Math.min(heads.length, ROWS))).map((r) => (
        <div key={r.key} className="story-row">
          <span className="story-mark">
            <RecordMark metric={r.key} />
          </span>
          <span className="story-what">
            <b>{`${r.n} rounds running, ${r.short}`}</b>
            <small>{r.n >= r.best ? 'Your record' : `Your best is ${r.best}`}</small>
          </span>
          <em className={r.n >= r.best ? 'story-badge best' : 'story-badge'}>{r.n}×</em>
        </div>
      ))}
      {!heads.length && !runs.length && <p className="story-none">No records or streaks this round.</p>}

      {list && (
        <Sheet title={list.label} onClose={() => setOpen(null)}>
          <p className="small muted" style={{ margin: '0 0 8px' }}>
            Every round you have logged, best first. This round is marked.
          </p>
          <RankedList rows={list.rows} current={round.id} onPick={(id) => (setOpen(null), go(`/round/${id}`))} />
        </Sheet>
      )}
    </section>
  );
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
