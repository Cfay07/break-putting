import { signed } from '../lib/format';
import { sample, signedFor } from '../lib/sample';
import { BUCKETS, pct, type Stats } from '../lib/stats';

/** Green or red only once the number reads as more than nothing at the precision it prints. */
const tone = (v: number) => (v >= 0.05 ? 'pos' : v <= -0.05 ? 'neg' : '');

/** Per round once there is more than one: a total over 33 rounds is a big number that means little. */
export function DistanceTable({
  stats,
  rounds,
  sgPerRound,
  countsOnly,
}: {
  stats: Stats;
  /** One round: 1 of 2 printed as 50% reads like a finding, so the rate column goes. */
  countsOnly?: boolean;
  rounds?: number;
  /** Per-round strokes gained with nine-hole rounds doubled, matching the Averages card. */
  sgPerRound?: Record<string, number | null>;
}) {
  const perRound = rounds && rounds > 1 && sgPerRound ? sgPerRound : null;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Distance</th>
            <th>Made</th>
            {!countsOnly && <th>%</th>}
            <th title="Typical expected putts for a putt in this band">xP</th>
            {!perRound && <th>SG</th>}
            {perRound && <th>SG/rd</th>}
          </tr>
        </thead>
        <tbody>
          {BUCKETS.map((b) => {
            const t = stats.buckets[b.key];
            const p = pct(t);
            return (
              <tr key={b.key}>
                <td>{b.label}</td>
                <td>{t.attempts ? `${t.makes}/${t.attempts}` : '--'}</td>
                {!countsOnly && <td>{p === null ? '--' : `${p.toFixed(0)}%`}</td>}
                <td className="dim">
                  {t.attempts ? (t.xpSum / t.attempts).toFixed(2) : '--'}
                </td>
                {!perRound && (
                  <td className={t.sgPutts === 0 ? '' : tone(t.sg)}>{t.sgPutts === 0 ? '--' : signed(t.sg)}</td>
                )}
                {perRound && (
                  <td className={tone(perRound[b.key] ?? 0)}>
                    {perRound[b.key] === null || perRound[b.key] === undefined
                      ? '--'
                      : signedFor(perRound[b.key]!, sample(t.attempts, 30, 'putts'))}
                  </td>
                )}
              </tr>
            );
          })}
          <tr className="dist-total">
            <td>Total</td>
            <td>
              {stats.totalPutts
                ? `${BUCKETS.reduce((n, b) => n + stats.buckets[b.key].makes, 0)}/${stats.totalPutts}`
                : '--'}
            </td>
            {!countsOnly && <td />}
            {/* No total. Summing xP double counts, because every putt's figure already carries
                the putt it leaves, and averaging across bands only describes which distances you
                happened to face. The per-row number is context for its own row and nothing more. */}
            <td />
            {!perRound && <td className={tone(stats.sg)}>{signed(stats.sg)}</td>}
            {perRound && (
              <td className={tone(BUCKETS.reduce((n, b) => n + (perRound[b.key] ?? 0), 0))}>
                {signedFor(
                  BUCKETS.reduce((n, b) => n + (perRound[b.key] ?? 0), 0),
                  sample(rounds ?? 0, 5, 'rounds'),
                )}
              </td>
            )}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
