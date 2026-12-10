import { useEffect, useState } from 'react';
import { fmtDate, fmtDay, signed } from '../lib/format';
import { headlineRanks, rankText, roundRanks } from '../lib/roundRanks';
import { chanceText, type Moment } from '../lib/highlights';
import { CrownHole } from './MomentMark';
import { holeSG } from '../lib/sg';
import { holesPlayed, roundStats } from '../lib/stats';
import { roundStreaks } from '../lib/streaks';
import { holeVsPar, holedOut, type Round } from '../lib/types';
import { Mark } from './ScoreMark';

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const BAR_PX = 54;
const HOLE_GAP_MS = 40;

function toParWords(n: number): string {
  if (n === 0) return 'even';
  const w = WORDS[Math.abs(n)] ?? String(Math.abs(n));
  return `${w} ${n < 0 ? 'under' : 'over'}`;
}

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts from zero to the value inside the hole draw, unless the reveal is already done. */
function useCount(target: number, ms: number, done: boolean) {
  const [v, setV] = useState(done ? target : 0);
  useEffect(() => {
    if (done) return;
    let raf = 0;
    const start = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      setV(target * k);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms, done]);
  return done ? target : v;
}

/**
 * The round, landed. Score first, the holes draw in 40 ms apart with gained running, then what
 * the round did and the shot of the round. Under a second in all; any tap jumps to the end.
 */
export function Reveal({
  round,
  rounds,
  baseline,
  shot = null,
  onOpen,
  onShare,
}: {
  round: Round;
  rounds: Round[];
  baseline: [number, number][];
  /** The same shot the round page crowns, so the two never disagree. */
  shot?: Moment | null;
  onOpen: () => void;
  onShare?: () => void;
}) {
  const [done, setDone] = useState(reduced);
  const s = roundStats(round, baseline);
  const holes = round.holes.filter((h) => h.putts.length > 0 || h.strokes !== undefined || holedOut(h));
  const drawMs = holes.length * HOLE_GAP_MS + 120;
  const putts = useCount(s.totalPutts, drawMs, done);
  const gained = useCount(s.sg, drawMs, done);
  const scored = round.holes.filter((h) => holeVsPar(h) !== undefined);
  const toPar = scored.reduce((n, h) => n + holeVsPar(h)!, 0);

  const heads = headlineRanks(roundRanks(round, rounds, baseline));
  const runs = roundStreaks(round, rounds, baseline);
  const lines = [
    ...heads.map((l) => ({ key: l.key, title: `${l.label}, ${l.value}`, sub: rankText(l) })),
    ...runs.map((r) => ({
      key: r.key,
      title: `${r.short[0].toUpperCase()}${r.short.slice(1)}, ${r.holes} holes`,
      sub: `${r.n} rounds running, ${r.n >= r.best ? 'your record' : `your best is ${r.best}`}${r.from ? `. Since ${fmtDate(r.from)}` : ''}`,
    })),
  ].slice(0, 4);

  useEffect(() => {
    if (done) return;
    const t = setTimeout(() => setDone(true), 900);
    return () => clearTimeout(t);
  }, [done]);

  return (
    <div className={done ? 'reveal done' : 'reveal'} role="dialog" aria-modal="true" aria-label="Round saved" onClick={() => setDone(true)}>
      <div className="rv-top">
        <span>Round saved · {fmtDay(round.date)}</span>
      </div>
      <h2 className="rv-course">{round.course || (round.practice ? 'Practice round' : 'Your round')}</h2>
      <p className="rv-sub">
        {holesPlayed(round)} holes{scored.length ? ` · ${toParWords(toPar)}` : ''}
      </p>

      <div className="rv-nums">
        <strong className="rv-score num">{round.score ?? '--'}</strong>
        <span>
          <b className="num">{Math.round(putts)}</b>
          <small>Putts</small>
        </span>
        <span>
          <b className={`num ${s.sg < 0 ? 'neg' : ''}`}>{signed(gained)}</b>
          <small>Gained</small>
        </span>
      </div>

      <div className="rv-holes" aria-hidden="true">
        {holes.map((h, i) => {
          const sg = h.putts.length ? holeSG(baseline, h.putts.map((p) => p.d), h.putts.length) : 0;
          const px = Math.min(48, Math.abs(sg) * BAR_PX);
          return (
            <span key={h.hole} className="rv-hole" style={{ animationDelay: `${50 + i * HOLE_GAP_MS}ms` }}>
              <small>{h.hole}</small>
              <span className="rv-mark num">{h.strokes !== undefined ? <Mark strokes={h.strokes} vsPar={holeVsPar(h)} /> : ''}</span>
              <span className="rv-bar">
                <span className="rv-up">{sg > 0 && <i style={{ height: px }} />}</span>
                <span className="rv-zero" />
                <span className="rv-down">{sg < 0 && <i style={{ height: px }} />}</span>
              </span>
            </span>
          );
        })}
      </div>

      {lines.length > 0 && (
        <div className="rv-did">
          <span className="rv-label">Highlights</span>
          {lines.map((l) => (
            <p key={l.key}>
              <b>{l.title}</b>
              <small>{l.sub}</small>
            </p>
          ))}
        </div>
      )}

      <div className="rv-end">
        {shot && (
          <div className="rv-star">
            <span className="rv-label rv-crown">
              <CrownHole size={20} cup="var(--paper)" />
              Shot of the round
            </span>
            <p>
              <b>{shot.kind === 'chipin' ? `Chip-in on ${shot.hole}` : `${shot.d} ft on ${shot.hole}`}</b>
              <em className="num">{shot.kept ? `${shot.kept.holes} holes` : shot.kind === 'chipin' ? '' : signed(shot.gained)}</em>
            </p>
            <small>
              {shot.kind === 'chipin'
                ? 'Holed from off the green'
                : `${shot.title}. ${shot.kept ? (shot.closing ? 'Sealed the no three-putt run on the last hole' : 'Kept the no three-putt run alive') : shot.chance !== null ? chanceText(shot.chance) : ''}`}
            </small>
          </div>
        )}
        <div className="rv-btns">
          <button
            type="button"
            className="rv-open"
            onClick={(e) => {
              e.stopPropagation();
              onOpen();
            }}
          >
            Open the round
          </button>
          {onShare && (
            <button
              type="button"
              className="rv-share"
              onClick={(e) => {
                e.stopPropagation();
                onShare();
              }}
            >
              Share
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
