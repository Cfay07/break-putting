import { go } from '../lib/router';
import { formBand } from '../lib/form';
import type { Headline, ShootSplit, Within } from '../lib/statsHome';

/** The four biggest, like the mock. The bar above still carries every piece. */
const LEGEND = 4;
const SHADES = ['var(--ink)', 'var(--ink-2)', 'var(--sage)', 'color-mix(in srgb, var(--sage) 70%, var(--paper))', 'color-mix(in srgb, var(--sage) 45%, var(--paper))', 'color-mix(in srgb, var(--sage) 30%, var(--paper))', 'color-mix(in srgb, var(--sage) 18%, var(--paper))'];

/**
 * What you would be shooting: your average, the same rounds with tour putting, and the gap between
 * them in pieces by where the putt started, biggest first. The card you show a friend.
 */
export function ShootSplitCard({ split, within, head }: { split: ShootSplit; within: Within | null; head: Headline }) {
  const losses = split.pieces.filter((p) => p.sg <= -0.05).sort((a, b) => a.sg - b.sg);
  const gains = split.pieces.filter((p) => p.sg >= 0.05);
  const gap = losses.reduce((a, p) => a - p.sg, 0);
  const top = losses[0];

  return (
    <section className="shoot-split">
      <p className="topic-group">What you would be shooting</p>
      <div className="ss-big">
        <div>
          <strong className="num">{split.shoot.toFixed(1)}</strong>
          <span>You shoot</span>
        </div>
        <svg className="ss-arrow" width="34" height="14" viewBox="0 0 34 14" aria-hidden="true">
          <path d="M1 7h31M26 1l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div className="ss-tour">
          <strong className="num">{split.withTour.toFixed(1)}</strong>
          <span>With tour putting</span>
        </div>
      </div>
      <HeadStrip head={head} />

      {losses.length > 0 ? (
        <>
          <p className="ss-lead">
            The <b>{gap.toFixed(1)} strokes</b> between them, by where the putt started.
          </p>
          <div className="ss-bar">
            {losses.map((p, i) => (
              <i key={p.key} style={{ width: `${(-p.sg / gap) * 100}%`, background: SHADES[i] }} />
            ))}
          </div>
          <div className="ss-legs">
            {losses.slice(0, LEGEND).map((p, i) => (
              <div className="ss-leg" key={p.key}>
                <i style={{ background: SHADES[i] }} />
                <span>{p.label}</span>
                <b className={i === 0 ? 'num neg' : 'num'}>−{(-p.sg).toFixed(1)}</b>
                <small className="num">{Math.round((-p.sg / gap) * 100)}%</small>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="ss-lead">You putt better than tour from every range.</p>
      )}

      {top && within && (
        <button className="ss-target" onClick={() => go('/practice')}>
          <span>
            Inside {top.label}, <b>{within.label}</b> cost you the most: {(-within.perPutt).toFixed(2)} a putt over{' '}
            {within.putts} putts.
          </span>
          <span className="ss-target-go">Practice it →</span>
        </button>
      )}
      {gains.length > 0 && (
        <p className="ss-note">
          {gains.map((p) => p.label).join(', ')}: you already beat tour, by {gains.reduce((a, p) => a + p.sg, 0).toFixed(2)} a
          round.
        </p>
      )}
      <p className="ss-note">
        Strokes a round against tour, over {split.rounds} scored {split.rounds === 1 ? 'round' : 'rounds'}.
      </p>
    </section>
  );
}

/** Gained, Form (or Bled until putts are judged), and 3 to 5 ft, in one row under the big numbers. */
function HeadStrip({ head }: { head: Headline }) {
  const band = head.form !== null ? formBand(head.form) : null;
  const tone = band ? (band.min >= 6 ? 'pos' : band.min < 4 ? 'neg' : '') : '';
  return (
    <div className="ss-strip">
      {head.sg !== null && (
        <div>
          <b className={`num ${head.sg >= 0 ? 'pos' : 'neg'}`}>{head.sg >= 0 ? '+' : '−'}{Math.abs(head.sg).toFixed(2)}</b>
          <span>Gained a round</span>
        </div>
      )}
      {head.form !== null && band ? (
        <div>
          <b className="num">
            {head.form.toFixed(1)}
            <small>/10</small>
          </b>
          <span>
            Form <em className={tone}>{band.word}</em>
          </span>
        </div>
      ) : (
        head.bled !== null && (
          <div>
            <b className="num neg">{head.bled.toFixed(1)}</b>
            <span>Bled a round</span>
          </div>
        )
      )}
      {head.make35 && (
        <div>
          <b className="num">{Math.round((head.make35.made / head.make35.tries) * 100)}%</b>
          <span>Make 3 to 5 ft</span>
        </div>
      )}
    </div>
  );
}
