import { useMemo, useState } from 'react';
import { fmtDate, signed } from '../lib/format';
import { go } from '../lib/router';
import { headlineRanks, rankedRounds, rankText, roundRanks, swingHoles, type RankLine } from '../lib/roundRanks';
import { courseLabel, type Stats } from '../lib/stats';
import { roundStreaks } from '../lib/streaks';
import { holeVsPar, type Round } from '../lib/types';
import { Sheet } from './Sheet';
import { fmtIndex, indexAt, indexMove } from '../lib/handicap';
import { modelForPutter } from '../lib/makeability';
import { makeChanceOf } from '../lib/xp';
import { useCourseRatings } from '../lib/useCourseRatings';

const parText = (v: number) => (v === 0 ? 'E' : v > 0 ? `+${v}` : String(v));
const badge = (l: RankLine) => (l.since ? '↑' : `${l.tied ? 'T' : '#'}${l.rank}`);

/**
 * The round in one card: score, putts and gained, where it ranks among your rounds (found for
 * you, three at most, only real records), then the hole that made it and the one that cost it.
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
  const swing = swingHoles(round, baseline);
  const scored = round.holes.filter((h) => holeVsPar(h) !== undefined);
  const toPar = scored.reduce((a, h) => a + holeVsPar(h)!, 0);
  const heads = useMemo(() => headlineRanks(roundRanks(round, rounds, baseline)), [round, rounds, baseline]);
  const runs = useMemo(() => roundStreaks(round, rounds, baseline), [round, rounds, baseline]);
  const [open, setOpen] = useState<string | null>(null);
  const list = open ? rankedRounds(round, rounds, baseline, open) : null;
  const courses = useCourseRatings();
  const index = useMemo(() => indexAt(round, rounds, courses), [round, rounds, courses]);
  const move = useMemo(() => indexMove(round, rounds, courses), [round, rounds, courses]);
  // Your own make chance on the first putt of the two holes that swung the round.
  const model = useMemo(() => modelForPutter(rounds, round.putterId), [rounds, round.putterId]);
  const chanceOn = (hole: number) => {
    const p = round.holes.find((h) => h.hole === hole)?.putts[0];
    const c = p ? makeChanceOf(model, p) : null;
    return c === null ? null : `${c < 0.01 ? 'under 1' : Math.round(c * 100)}% chance`;
  };

  const empty = !numbers && index === null && !heads.length && !swing && !runs.length;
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

      <h2 className="story-h">This round</h2>

      {(index !== null || heads.length > 0 || runs.length > 0) && (
        <div className="story-list">
          {index !== null && (
            <div className="story-line">
              <span>Handicap</span>
              <b className="num">{fmtIndex(index)}</b>
              {move !== null && move !== 0 && (
                <small className={move < 0 ? 'up' : 'down'}>
                  {move < 0 ? '▼' : '▲'} {Math.abs(move).toFixed(1)}
                </small>
              )}
            </div>
          )}

          {heads.map((l, i) => (
            <button key={l.key} className="story-rank" onClick={() => setOpen(l.key)}>
              <em className={i === 0 && !l.since ? 'gold' : undefined}>{badge(l)}</em>
              <span>
                <b>{`${l.label}, ${l.value}`}</b>
                <small>{rankText(l)}</small>
              </span>
              <i className="story-chev" aria-hidden="true">
                ›
              </i>
            </button>
          ))}

          {runs.map((r) => (
            <div key={r.key} className="story-run">
              <b className="num">{r.n}</b>
              <span>
                rounds running, {r.short}
                <small>{r.n >= r.best ? 'your record' : `your best is ${r.best}`}</small>
              </span>
            </div>
          ))}
        </div>
      )}

      {swing && (
        <div className="story-swing">
          <div>
            <span>Best hole</span>
            <b>
              {swing.best.hole} · {swing.best.first} ft{swing.best.putts === 1 ? ', holed' : ''}
            </b>
            <em className="up num">{signed(swing.best.sg)}</em>
            {chanceOn(swing.best.hole) && <small>{chanceOn(swing.best.hole)}</small>}
          </div>
          <div>
            <span>Cost the most</span>
            <b>
              {swing.worst.hole} ·{' '}
              {swing.worst.putts >= 3 ? `3-putt from ${swing.worst.first} ft` : `missed ${swing.worst.first} ft`}
            </b>
            <em className={swing.worst.sg <= -0.005 ? 'down num' : 'num'}>{signed(swing.worst.sg)}</em>
            {chanceOn(swing.worst.hole) && <small>{chanceOn(swing.worst.hole)}</small>}
          </div>
        </div>
      )}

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
