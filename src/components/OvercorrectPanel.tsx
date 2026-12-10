import { MIN_OVERCORRECT, overcorrectOf, overcorrectStory, type OvercorrectRow } from '../lib/overcorrect';
import type { Round } from '../lib/types';

const rate = (t: { hits: number; n: number }) => t.hits / t.n;

/** Two putts on two greens: the miss that started it, an arrow, and the miss it led to. */
function PairMark({ kind }: { kind: 'speed' | 'break' }) {
  return (
    <svg className="oc-mark" width="60" height="24" viewBox="0 0 60 24" aria-hidden="true">
      {kind === 'speed' ? (
        <>
          <circle cx="9" cy="12" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="20" cy="12" r="2.6" fill="var(--red)" />
          <circle cx="41" cy="12" r="2.6" fill="currentColor" />
          <circle cx="52" cy="12" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </>
      ) : (
        <>
          <circle cx="9" cy="10" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="9" cy="20.5" r="2.6" fill="var(--red)" />
          <circle cx="52" cy="14" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="52" cy="3.5" r="2.6" fill="currentColor" />
        </>
      )}
      <path d="M27 12h7M31 9l3 3-3 3" fill="none" stroke="var(--ink-2)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Row({
  kind,
  title,
  sub,
  after,
  r,
}: {
  kind: 'speed' | 'break';
  title: string;
  sub: string;
  after: string;
  r: OvercorrectRow;
}) {
  const flagged = r.verdict === 'clear' && r.more;
  return (
    <div className="oc-row">
      <div className="oc-top">
        <span className="oc-k">
          <strong>{title}</strong>
          <small>
            {sub} · {r.after.hits} of {r.after.n}
          </small>
        </span>
        <PairMark kind={kind} />
      </div>
      <div className={flagged ? 'oc-bar you bad' : 'oc-bar you'}>
        <span>{after}</span>
        <i>
          <em style={{ width: `${rate(r.after) * 100}%` }} />
        </i>
        <b className="num">{Math.round(rate(r.after) * 100)}%</b>
      </div>
      <div className="oc-bar">
        <span>Other misses</span>
        <i>
          <em style={{ width: `${rate(r.other) * 100}%` }} />
        </i>
        <b className="num">{Math.round(rate(r.other) * 100)}%</b>
      </div>
    </div>
  );
}

/**
 * Overcorrecting: last green's miss steering this one. Each row shows only once it has
 * MIN_OVERCORRECT back-to-back misses on both sides, so a few holes can't call a habit.
 */
export function OvercorrectPanel({ rounds }: { rounds: Round[] }) {
  const o = overcorrectOf(rounds);
  const story = overcorrectStory(o);
  const started = o.speed.after.n + o.speed.other.n + o.brk.after.n + o.brk.other.n > 0;
  if (!started) return null;

  return (
    <section className="oc">
      <h2 className="fp-h">
        Overcorrecting <small>your next miss, on the next green</small>
      </h2>
      <p className="oc-lede">Blow one past on 6, then baby the next one short on 7. That is last green's miss steering this one.</p>
      {o.speed.ready && (
        <Row kind="speed" title="Short after a long miss" sub="ran one past, next miss came up short" after="After long" r={o.speed} />
      )}
      {o.brk.ready && (
        <Row kind="break" title="High after a low miss" sub="under-read one, over-read the next" after="After low" r={o.brk} />
      )}
      {story ? (
        <p className="oc-story">{story}</p>
      ) : (
        <p className="fp-note" style={{ marginTop: 12 }}>
          Shows once there are {MIN_OVERCORRECT} back-to-back missed putts each way with a speed or miss-side tag on
          both. So far: {o.speed.after.n} after a long miss, {o.brk.after.n} after a low one.
        </p>
      )}
      {story && (
        <p className="fp-note">
          Other misses is the same thing after every other miss you had, so you can see if the long or low one changed
          anything. Each row needs {MIN_OVERCORRECT} back-to-back misses with the tag on both.
        </p>
      )}
    </section>
  );
}
