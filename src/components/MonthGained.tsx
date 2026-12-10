import { fmtDate } from '../lib/format';
import { byMonth } from '../lib/runs';
import { useApp } from '../lib/store';
import { brandPill, type Round } from '../lib/types';

const SHOWN = 6;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Strokes gained per 18, a column a month, hanging down from zero when lost and standing up from it
 * when gained. The month a new putter came in is marked with that putter's own colour.
 */
export function MonthGained({ rounds }: { rounds: Round[] }) {
  const { state } = useApp();
  const months = byMonth(rounds, state.baseline)
    .filter((m) => m.gained !== null)
    .slice(0, SHOWN)
    .reverse();
  if (months.length < 2) return null;
  const top = Math.max(...months.map((m) => Math.abs(m.gained!)), 0.5);
  const switches = months.filter((m) => m.switched);
  const putterOf = (id: string) => state.putters.find((p) => p.id === id);

  return (
    <section className="mg">
      <p className="mg-head">Gained per 18, by month</p>
      <div className="mg-chart">
        {months.map((m) => {
          const v = m.gained!;
          const putter = m.switched && putterOf(m.switched.putterId);
          const pill = putter ? brandPill(putter.name) : null;
          return (
            <div key={m.key} className="mg-col">
              <span className="mg-tag">
                {putter && (
                  <i style={pill ? { background: pill.bg, color: pill.ink } : undefined}>{putter.name.split(' ')[0]} in</i>
                )}
              </span>
              <span className="mg-up">{v > 0 && <em className="gain" style={{ height: `${Math.max(4, (v / top) * 56)}px` }} />}</span>
              <span className="mg-down">{v < 0 && <em style={{ height: `${Math.max(4, (-v / top) * 56)}px` }} />}</span>
              <b className={v >= 0.05 ? 'num pos' : v <= -0.05 ? 'num neg' : 'num'}>
                {v >= 0 ? '+' : '−'}
                {Math.abs(v).toFixed(1)}
              </b>
              <small>{MON[Number(m.key.slice(5)) - 1]}</small>
            </div>
          );
        })}
      </div>
      <p className="mg-note">
        {months.map((m) => m.rounds).join(', ').replace(/, (\d+)$/, ' and $1')} rounds.
        {switches.map((m) => {
          const p = putterOf(m.switched!.putterId);
          return p ? ` The ${p.name} came in on ${fmtDate(m.switched!.date)}.` : '';
        })}
      </p>
    </section>
  );
}
