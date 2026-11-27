import { LAG_FROM, type LagSave, type Stats } from '../lib/stats';
import { TopicHero, Tiles, type Tile } from './TopicHero';

/**
 * How many lags were good for their length, then where they finished and what the rest cost. A
 * good lag is judged against its own length, a tenth of the putt, so a 4 footer counts as good from
 * 40 and not from 30.
 */
export function LagPanel({ stats, lag }: { stats: Stats; lag: LagSave }) {
  const maybe: (Tile | false)[] = [
    stats.avgLeave !== null && { key: 'leave', value: `${stats.avgLeave.toFixed(1)} ft`, label: 'Average leave' },
    lag.avgComeback !== null && { key: 'comeback', value: `${lag.avgComeback.toFixed(1)} ft`, label: 'Comeback left' },
    lag.comebacks > 0 && {
      key: 'holed',
      value: `${lag.comebacksHoled}/${lag.comebacks}`,
      label: 'Comebacks holed',
      tone: lag.comebacksHoled / lag.comebacks < 0.6 ? ('neg' as const) : undefined,
    },
  ];
  const tiles = maybe.filter((t): t is Tile => !!t);

  return (
    <>
      <TopicHero
        value={lag.lags ? `${Math.round((lag.good / lag.lags) * 100)}%` : '--'}
        label="Inside 10% of the putt"
        sub={`${lag.good} of ${lag.lags} lags from ${LAG_FROM} ft and out`}
      />
      <Tiles tiles={tiles} />
    </>
  );
}
