import { usual } from '../lib/roundRanks';
import { pct, type Stats } from '../lib/stats';
import type { Round } from '../lib/types';

interface Row {
  label: string;
  today: number;
  usual: number | null;
  show: (v: number) => string;
  /** How a difference reads: "1 fewer", "8 points better", "3 ft longer". */
  diff: (d: number) => string;
}

const count = (more: string, less: string) => (d: number) => `${Math.abs(d)} ${d > 0 ? more : less} than usual`;

/** What a round's extra numbers mean, shown against the putts faced and against your usual. */
export function MoreNumbers({
  round,
  rounds,
  baseline,
  stats: s,
  xp,
  xpot,
  nineHoles,
}: {
  round: Round;
  rounds: Round[];
  baseline: [number, number][];
  stats: Stats;
  xp: number | null;
  xpot: number | null;
  nineHoles: boolean;
}) {
  const u = (key: string) => usual(round, rounds, baseline, key);
  const longest = Math.max(0, ...round.holes.flatMap((h) => h.putts.filter((p) => p.made).map((p) => p.d)));
  const scoring = pct(s.scoring);
  const rows: Row[] = [
    { label: 'Putts', today: s.totalPutts, usual: u('putts'), show: String, diff: count('more', 'fewer') },
    { label: 'One-putts', today: s.onePutts, usual: u('ones'), show: String, diff: count('more', 'fewer') },
    { label: 'Three-putts', today: s.threePlus, usual: u('threes'), show: String, diff: count('more', 'fewer') },
    ...(scoring !== null
      ? [
          {
            label: 'Made from 3 to 10 ft',
            today: scoring / 100,
            usual: u('scoring'),
            show: (v: number) => `${Math.round(v * 100)}%`,
            diff: (d: number) => `${Math.abs(Math.round(d * 100))} points ${d > 0 ? 'better' : 'worse'}`,
          },
        ]
      : []),
    {
      label: 'Feet holed',
      today: s.makesTotalFeet,
      usual: u('feet'),
      show: String,
      diff: (d: number) => (d > 0 ? `${d} ft more than usual` : `${Math.abs(d)} ft short of usual`),
    },
    ...(longest
      ? [
          {
            label: 'Longest make',
            today: longest,
            usual: u('longest'),
            show: (v: number) => `${v} ft`,
            diff: (d: number) => `${Math.abs(d)} ft ${d > 0 ? 'longer' : 'shorter'} than usual`,
          },
        ]
      : []),
    ...(s.scoredHoles > 0 ? [{ label: 'Greens hit', today: s.gir, usual: u('greens'), show: String, diff: count('more', 'fewer') }] : []),
  ];
  const anyUsual = rows.some((r) => r.usual !== null);

  return (
    <div className="more-nums">
      {xp !== null && <PuttsWorth xp={xp} xpot={xpot} took={s.totalPutts} />}

      <section>
        <div className="mn-head">
          <span>Today vs your usual {nineHoles ? 'nine' : 'eighteen'}</span>
          {anyUsual && <small>the tick is your usual</small>}
        </div>
        <div className="mn-rows">
          {rows.map((r) => {
            const usualRounded = r.usual === null ? null : r.label.startsWith('Made') ? r.usual : Math.round(r.usual);
            const d = usualRounded === null ? null : r.today - usualRounded;
            const same = d !== null && Math.abs(d) < (r.label.startsWith('Made') ? 0.005 : 0.5);
            const rel = d === null || usualRounded === null ? 0 : usualRounded === 0 ? d / 4 : d / usualRounded;
            const offset = Math.max(-1, Math.min(1, rel * 2.5)) * 34;
            return (
              <div key={r.label} className="mn-row">
                <span className="mn-label">
                  {r.label}
                  <small>{d === null ? 'no usual yet' : same ? 'same as usual' : r.diff(d)}</small>
                </span>
                {d !== null && (
                  <span className="mn-track" aria-hidden="true">
                    <i className="mn-tick" />
                    <i className="mn-dot" style={{ transform: `translateX(${same ? 0 : offset}px)` }} />
                  </span>
                )}
                <span className="mn-val num">{r.show(r.today)}</span>
              </div>
            );
          })}
        </div>
        <p className="mn-note">
          Your usual is the middle of your other {nineHoles ? 'nine-hole' : 'eighteen-hole'} rounds. It shows once you
          have eight to compare with.
        </p>
      </section>
    </div>
  );
}

function PuttsWorth({ xp, xpot, took }: { xp: number; xpot: number | null; took: number }) {
  const points = [
    ...(xpot !== null ? [{ key: 'stroke', v: xpot, label: 'What your strokes were worth' }] : []),
    { key: 'tour', v: xp, label: 'What tour takes from your putts' },
    { key: 'took', v: took, label: 'What you took' },
  ];
  const lo = Math.min(...points.map((p) => p.v)) - 0.4;
  const hi = Math.max(...points.map((p) => p.v)) + 0.4;
  const at = (v: number) => ((v - lo) / (hi - lo)) * 100;
  const base = xpot ?? xp;
  const gap = took - base;
  const sentence = [
    'Fewer is better.',
    xpot !== null
      ? xpot < xp
        ? 'Your strokes were good enough to beat tour from these putts.'
        : 'Your strokes gave a little back against tour from these putts.'
      : null,
    gap > 0.05
      ? `The extra ${gap.toFixed(1)} came from reads, pace and putts that just didn't drop.`
      : gap < -0.05
        ? `You took ${Math.abs(gap).toFixed(1)} fewer than that, so putts dropped for you.`
        : 'You took about what that was worth.',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <section>
      <div className="mn-head">
        <span>What your putts were worth</span>
      </div>
      <div className="mn-card">
        <div className="mn-line" aria-hidden="true">
          {points.map((p) => (
            <span key={p.key} className={`mn-point ${p.key}`} style={{ left: `${at(p.v)}%` }}>
              <b className="num">{p.key === 'took' ? p.v : p.v.toFixed(1)}</b>
              <i />
            </span>
          ))}
        </div>
        <div className="mn-key">
          {points.map((p) => (
            <span key={p.key} className={`mn-key-row ${p.key}`}>
              <i />
              {p.label}
              <b className="num">{p.key === 'took' ? p.v : p.v.toFixed(1)}</b>
            </span>
          ))}
        </div>
        <p>{sentence}</p>
      </div>
    </section>
  );
}
