import type { ReadSummary } from '../lib/readError';
import { TopicHero } from './TopicHero';

const AMOUNT: Record<number, string> = { 0: 'Straight', 1: 'Slight', 2: 'Some', 3: 'Lots', 4: 'Severe' };

/** Enough tagged reads before a share is worth printing as a tendency rather than a coincidence. */
const MIN_JUDGED = 8;

export function ReadPanel({ read }: { read: ReadSummary }) {
  if (!read.judged) return null;
  const pct = (n: number) => `${Math.round((n / read.judged) * 100)}%`;
  // Only a backwards read that happened gets a row. A zero row for the worst read available is noise.
  const parts = [
    { key: 'right', label: 'Read it right', n: read.hadIt, color: 'var(--good)' },
    { key: 'under', label: 'Played too little break', n: read.under, color: 'var(--ink)' },
    { key: 'over', label: 'Played too much', n: read.over, color: 'var(--sage)' },
    { key: 'wrong', label: 'Read the turn backwards', n: read.wrong, color: 'color-mix(in srgb, var(--sage) 45%, var(--paper))' },
  ].filter((p) => p.key !== 'wrong' || p.n > 0);

  return (
    <>
      <TopicHero value={pct(read.hadIt)} label="Read it right" sub={`${read.hadIt} of ${read.judged} reads tagged`} />
      <h2>How your reads went</h2>
      <div className="ss-bar">
        {parts.map((p) => (
          <i key={p.key} style={{ width: `${(p.n / read.judged) * 100}%`, background: p.color }} />
        ))}
      </div>
      <div className="ss-legs">
        {parts.map((p) => (
          <div className="ss-leg" key={p.key}>
            <i style={{ background: p.color }} />
            <span>{p.label}</span>
            <b className={p.key === 'wrong' ? 'num neg' : 'num'}>{pct(p.n)}</b>
            <small className="num">{p.n}</small>
          </div>
        ))}
      </div>

      {read.bands.length > 1 && (
        <>
          <h2>By how much it broke</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Break</th>
                  <th>Putts</th>
                  <th>Right</th>
                  <th>Too little</th>
                  <th>Miss by</th>
                </tr>
              </thead>
              <tbody>
                {read.bands.map((b) => (
                  <tr key={b.amount}>
                    <td>{AMOUNT[b.amount] ?? b.amount}</td>
                    <td className="num">{b.putts}</td>
                    <td className="num">{Math.round((b.hadIt / b.putts) * 100)}%</td>
                    <td className={b.under > b.hadIt ? 'num neg' : 'num'}>{Math.round((b.under / b.putts) * 100)}%</td>
                    <td className="num">{b.avgLeave === null ? '--' : `${b.avgLeave.toFixed(1)} ft`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="small muted" style={{ margin: '6px 0 0' }}>
            If the too-little column climbs as the break gets bigger, you are under-reading the severe ones. Miss by is
            how far the ball finished from the hole when it did not drop.
          </p>
        </>
      )}

      {read.sides.length === 2 && (
        <>
          <h2>Which way it breaks</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Break</th>
                  <th>Putts</th>
                  <th>Right</th>
                  <th>Too little</th>
                  <th>Too much</th>
                </tr>
              </thead>
              <tbody>
                {read.sides.map((d) => (
                  <tr key={d.key}>
                    <td>{d.label}</td>
                    <td className="num">{d.putts}</td>
                    <td className="num">{Math.round((d.right / d.putts) * 100)}%</td>
                    <td className={d.under > d.right ? 'num neg' : 'num'}>{Math.round((d.under / d.putts) * 100)}%</td>
                    <td className="num">{Math.round((d.over / d.putts) * 100)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="small muted" style={{ margin: '6px 0 0' }}>
            Most right-handers miss one of these two far more than the other. Double breakers are left out, because the
            error does not belong to either side.
          </p>
        </>
      )}

      {read.leaveWhenRight !== null && read.leaveWhenWrong !== null && (
        <p className="small" style={{ margin: '10px 0 0' }}>
          A miss with the read right finishes {read.leaveWhenRight.toFixed(1)} ft away. With the read wrong,{' '}
          {read.leaveWhenWrong.toFixed(1)} ft.
        </p>
      )}

      {read.blamed >= MIN_JUDGED && (
        <>
          <h2>What the misses were</h2>
          {/* Shares, not counts. A miss with more than one fault is split between them, so the raw
              numbers are fractions and "2.3 misses" means nothing to anybody. */}
          {[
            { key: 'read', label: 'The read', sub: 'Where you aimed', v: read.blameRead },
            { key: 'speed', label: 'The speed', sub: 'Short, long, decel, accel', v: read.blameSpeed },
            { key: 'stroke', label: 'The stroke', sub: 'Push, pull, toe or heel', v: read.blameStroke },
          ].map((r) => (
            <div className="share-row" key={r.key}>
              <span className="share-k">{r.label}</span>
              <b className="num">{Math.round((r.v / read.blamed) * 100)}%</b>
              <span className="share-bar">
                <i style={{ width: `${(r.v / read.blamed) * 100}%` }} />
              </span>
              <small>{r.sub}</small>
            </div>
          ))}
          <p className="small muted" style={{ margin: '6px 0 0' }}>
            Across {Math.round(read.blamed)} tagged miss
            {Math.round(read.blamed) === 1 ? '' : 'es'}. A putt carrying more than one fault is split between them
            rather than handed to whichever is checked first, so a misread you also pushed counts as half of each. A
            miss with the read right and nothing else flagged is put down to the pace.
          </p>
        </>
      )}
    </>
  );
}
