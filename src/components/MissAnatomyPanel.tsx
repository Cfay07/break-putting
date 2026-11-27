import type { MissAnatomy } from '../lib/stats';
import { TopicHero } from './TopicHero';

const MIN_JUDGED = 20;

const pct = (n: number, d: number) => Math.round((n / d) * 100);

/**
 * Measured on misses, so it never restates the make rate. Line and pace can both be wrong on
 * one putt, which is why the two headline numbers add past a hundred and the split underneath
 * is the part that adds to it.
 */
export function MissAnatomyPanel({ miss }: { miss: MissAnatomy }) {
  if (miss.judged < MIN_JUDGED) {
    return (
      <p className="small muted" style={{ margin: 0 }}>
        Needs {MIN_JUDGED} misses tagged with both a side and a pace, and has {miss.judged}. The grid sets both in one
        tap.
      </p>
    );
  }

  const line = pct(miss.lineWrong, miss.judged);
  const pace = pct(miss.paceWrong, miss.judged);

  return (
    <>
      <div className="th-pair">
        <TopicHero value={`${line}%`} label="Finished off line" sub={`${miss.lineWrong} of ${miss.judged}`} />
        <TopicHero value={`${pace}%`} label="Short or long" sub={`${miss.paceWrong} of ${miss.judged}`} />
      </div>
      <p className="small muted">
        Both wrong {pct(miss.bothWrong, miss.judged)}% · line only {pct(miss.lineOnly, miss.judged)}% · pace only{' '}
        {pct(miss.paceOnly, miss.judged)}% · lip-out {pct(miss.lipOut, miss.judged)}%. A putt can be both, so the two
        above overlap. Off line can be the read or the start line. Reads and your stroke tags say which.
      </p>
    </>
  );
}
