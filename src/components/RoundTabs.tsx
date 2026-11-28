import type { ReactNode } from 'react';
import { resolveDrill } from '../lib/drills';
import { signed } from '../lib/format';
import { expectedPutts } from '../lib/sg';
import { BUCKETS, LAG_FROM, missGrid, type Stats } from '../lib/stats';
import { FOCUS, startSession, type FocusBand } from '../lib/starters';
import { usePractice } from '../lib/usePractice';
import { breakDirsOf, type Hole, type Putt, type Round } from '../lib/types';
import { FinishGrid } from './FinishGrid';

/** Every putt in the round with where it sat: hole, which putt, what it left, and what it gained. */
export interface PuttLine {
  hole: number;
  i: number;
  p: Putt;
  leave: number;
  sg: number;
}

export function puttLines(round: Round, baseline: [number, number][]): PuttLine[] {
  return round.holes.flatMap((h: Hole) =>
    h.putts.map((p, i) => {
      const next = h.putts[i + 1];
      const leave = p.made ? 0 : (next?.d ?? 0);
      const sg = expectedPutts(baseline, p.d) - 1 - (p.made || !next ? 0 : expectedPutts(baseline, next.d));
      return { hole: h.hole, i, p, leave, sg };
    }),
  );
}

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
/** Small counts read as words in a sentence: "two misreads", not "2 misreads". */
const word = (n: number) => WORDS[n] ?? String(n);
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);

const READ_WORD: Record<number, string> = { 0: 'none', 1: 'slight', 2: 'some', 3: 'lots', 4: 'severe' };
const tone = (v: number) => (v >= 0.005 ? 'pos' : v <= -0.005 ? 'neg' : '');
const range = (label: string) =>
  label.startsWith('Tap') ? 'Tap-ins, 2 ft and in' : label.replace(/^(\d+)-(\d+) ft$/, '$1 to $2 ft');

/** "Left to right, downhill" from the tags, or nothing when the putt was not tagged. */
export function lineWords(p: Putt): string {
  const dirs = breakDirsOf(p);
  const turn = dirs.includes('L→R') ? 'Left to right' : dirs.includes('R→L') ? 'Right to left' : dirs.includes('straight') ? 'Straight' : '';
  const slope = dirs.includes('uphill') ? 'uphill' : dirs.includes('downhill') ? 'downhill' : '';
  return [turn, slope].filter(Boolean).join(', ');
}

/** How a miss finished, in the words the logging screen used. */
export function finishWords(p: Putt): string {
  if (p.made) return 'holed';
  if (p.lip) return 'lipped out';
  const parts = [p.speed === 'short' ? 'short' : p.speed === 'long' ? 'long' : '', p.missSide === 'online' ? 'on line' : p.missSide ?? ''];
  return parts.filter(Boolean).join(', ') || 'missed';
}

/** "missed low", "lipped out", "holed": the finish said as a result. */
const result = (p: Putt) => (p.made || p.lip ? finishWords(p) : `missed ${finishWords(p).replace(/^missed$/, '')}`.trim());

function faults(p: Putt): string[] {
  const out: string[] = [];
  if (p.push) out.push('pushed');
  if (p.pull) out.push('pulled');
  if (p.decel) out.push('decel');
  if (p.accel) out.push('accel');
  if (p.uncommitted) out.push('not committed');
  return out;
}

export function Answer({ children }: { children: ReactNode }) {
  return <p className="rt-answer">{children}</p>;
}

function Head({ cols }: { cols: string[] }) {
  return (
    <div className="rt-thead">
      {cols.map((c) => (
        <span key={c}>{c}</span>
      ))}
    </div>
  );
}

/** Holed and gained by how long the putt was, with the round total under a rule. */
export function DistanceTab({ stats }: { stats: Stats }) {
  const bands = BUCKETS.map((b) => ({ ...b, t: stats.buckets[b.key] })).filter((b) => b.t.attempts > 0);
  const ordered = [...bands.filter((b) => b.key !== 'tapin'), ...bands.filter((b) => b.key === 'tapin')];
  const worst = bands.reduce<(typeof bands)[number] | null>((a, b) => (b.t.sg < (a?.t.sg ?? -0.05) ? b : a), null);
  const longer = worst ? bands.filter((b) => b.max > worst.max) : [];
  const longerSg = longer.reduce((a, b) => a + b.t.sg, 0);
  const made = bands.reduce((n, b) => n + b.t.makes, 0);

  return (
    <section className="rt">
      {worst ? (
        <Answer>
          Your {worst.t.attempts === 1 ? 'putt' : `${word(worst.t.attempts)} putts`} from {range(worst.label)} cost{' '}
          <b>{Math.abs(worst.t.sg).toFixed(2)} strokes</b>.
          {longer.length > 0 && ` Everything longer ${longerSg >= 0 ? 'gained' : 'lost'} ${Math.abs(longerSg).toFixed(2)}.`}
        </Answer>
      ) : (
        <Answer>Every length at or above tour averages this round.</Answer>
      )}
      <Head cols={['Putt from', 'Holed', 'Gained']} />
      {ordered.map((b) => (
        <div key={b.key} className="rt-row">
          <span>{range(b.label)}</span>
          <b className="num">
            {b.t.makes} of {b.t.attempts}
          </b>
          <b className={`num ${tone(b.t.sg)}`}>{signed(b.t.sg)}</b>
        </div>
      ))}
      <div className="rt-row total">
        <span>Round</span>
        <b className="num">
          {made} of {stats.totalPutts}
        </b>
        <b className={`num ${tone(stats.sg)}`}>{signed(stats.sg)}</b>
      </div>
      <p className="rt-note">
        Gained is strokes against what tour takes from the same length. Small groups swing a lot in one round; Stats
        pools every round.
      </p>
    </section>
  );
}

/** Where a first putt finished, as a dot on rings at 3 and 9 feet, seen from where you stood. */
function LeaveRings({ lines }: { lines: PuttLine[] }) {
  const R = 64;
  const scale = (ft: number) => Math.min(R - 6, (ft / 9) * (R * 0.72));
  return (
    <svg className="rt-rings" viewBox="-96 -80 192 160" aria-hidden="true">
      <circle r={R} fill="none" stroke="currentColor" strokeOpacity="0.18" />
      <circle r={(3 / 9) * R * 0.72} fill="none" stroke="currentColor" strokeOpacity="0.18" />
      <text y={-R - 6} textAnchor="middle">LONG</text>
      <text y={R + 12} textAnchor="middle">SHORT</text>
      <text x={-R - 4} y="3" textAnchor="end">LOW</text>
      <text x={R + 4} y="3" textAnchor="start">HIGH</text>
      {lines.map((l, k) => {
        const y = l.p.speed === 'long' ? -1 : l.p.speed === 'short' ? 1 : 0;
        const x = l.p.missSide === 'high' ? 1 : l.p.missSide === 'low' ? -1 : 0;
        const len = Math.hypot(x, y) || 1;
        const r = l.p.made ? 0 : scale(l.leave);
        return (
          <circle
            key={k}
            cx={(x / len) * r + (k - (lines.length - 1) / 2) * 4}
            cy={(y / len) * r + (r ? 0 : 2)}
            r="4.5"
            fill="currentColor"
          />
        );
      })}
    </svg>
  );
}

export function LagTab({ round, baseline }: { round: Round; baseline: [number, number][] }) {
  const firsts = puttLines(round, baseline).filter((l) => l.i === 0);
  const lags = firsts.filter((l) => l.p.d >= LAG_FROM);
  const shown = lags.length ? lags : [...firsts].sort((a, b) => b.p.d - a.p.d).slice(0, 3);
  if (!shown.length) return <Answer>No putts logged this round.</Answer>;
  const inside = shown.filter((l) => l.p.made || l.leave <= l.p.d / 10).length;
  const shorts = shown.filter((l) => !l.p.made && l.p.speed === 'short').length;
  const longs = shown.filter((l) => !l.p.made && l.p.speed === 'long').length;
  const pace =
    shorts === shown.length
      ? `${shown.length === 2 ? 'both' : `all ${word(shown.length)}`} came up short`
      : longs === shown.length
        ? `${shown.length === 2 ? 'both' : `all ${word(shown.length)}`} went long`
        : shorts > longs
          ? `${shorts} of ${shown.length} came up short`
          : longs > shorts
            ? `${longs} of ${shown.length} went long`
            : '';

  return (
    <section className="rt">
      <Answer>
        {lags.length
          ? `${lags.length} ${lags.length === 1 ? 'lag' : 'lags'} from 30 feet and out. ${inside} finished inside a tenth of the putt`
          : `No lags today, nothing from 30 feet. Your ${shown.length === 1 ? 'longest' : `${word(shown.length)} longest`} left ${inside === shown.length ? 'a tap-in' : `${word(inside)} inside a tenth`}`}
        {pace ? <>, and <b>{pace}</b>.</> : '.'}
      </Answer>
      <div className="rt-lag">
        <LeaveRings lines={shown} />
        <div>
          <b className="num">
            {inside} of {shown.length}
          </b>
          <span>left inside a tenth of the putt. Rings at 3 and 9 ft, seen from where you stood.</span>
        </div>
      </div>
      <Head cols={[lags.length ? 'Lags' : 'Longest first putts', 'Left', 'Gained']} />
      {shown.map((l) => (
        <div key={l.hole} className="rt-row two">
          <span>
            {l.p.d} ft on {l.hole}
            <small>{[lineWords(l.p), finishWords(l.p)].filter(Boolean).join(' · ')}</small>
          </span>
          <b className="num">{l.p.made ? 'In' : `${l.leave} ft`}</b>
          <b className="num">{signed(l.sg)}</b>
        </div>
      ))}
      <p className="rt-note">
        A lag is a first putt from 30 ft or more. When a round has none, this shows the longest ones instead, and says so.
      </p>
    </section>
  );
}

/** A read and what it did, drawn as two curves from the ball to the hole: dashed is the read. */
function ReadCurve({ readAs, brokeAs, rtl }: { readAs: number; brokeAs: number; rtl: boolean }) {
  const bend = (n: number) => (rtl ? -1 : 1) * n * 11;
  return (
    <svg className="rt-curve" viewBox="0 0 60 90" aria-hidden="true">
      <path d={`M30 82 Q ${30 + bend(readAs)} 45 30 10`} fill="none" stroke="#b5603a" strokeWidth="2" strokeDasharray="4 3" />
      <path d={`M30 82 Q ${30 + bend(brokeAs)} 45 30 10`} fill="none" stroke="currentColor" strokeWidth="2.5" />
      <circle cx="30" cy="8" r="6" fill="#fbf9f3" stroke="currentColor" strokeWidth="2" />
      <circle cx="30" cy="82" r="3.5" fill="currentColor" />
    </svg>
  );
}

export function ReadsTab({ round, baseline }: { round: Round; baseline: [number, number][] }) {
  const lines = puttLines(round, baseline);
  const judged = lines.filter((l) => l.p.readAs !== undefined);
  const misreads = judged.filter((l) => l.p.wrongWay || (l.p.brokeAs !== undefined && l.p.brokeAs !== l.p.readAs));
  const right = judged.length - misreads.length;
  const side = (dir: 'L→R' | 'R→L') => {
    const ls = lines.filter((l) => breakDirsOf(l.p).includes(dir));
    return { n: ls.length, made: ls.filter((l) => l.p.made).length, sg: ls.reduce((a, l) => a + l.sg, 0) };
  };
  const lr = side('L→R');
  const rl = side('R→L');
  const grid = missGrid([round]);
  const under = misreads.filter((l) => !l.p.wrongWay && (l.p.brokeAs ?? 0) > (l.p.readAs ?? 0)).length;
  const worse = lr.n && rl.n ? (lr.sg < rl.sg ? { k: 'Left to right', ...lr } : { k: 'Right to left', ...rl }) : null;

  if (!judged.length && !lr.n && !rl.n) return <Answer>No reads tagged this round.</Answer>;

  return (
    <section className="rt">
      <Answer>
        {misreads.length === 0
          ? 'Every read went the way it broke.'
          : under === misreads.length
            ? <>{misreads.length === 1 ? 'The misread was' : misreads.length === 2 ? 'Both misreads were' : `All ${word(misreads.length)} misreads were`} read <b>too small</b>.</>
            : `${misreads.length} misreads, ${under} read too small.`}
        {worse && worse.sg < -0.05 && ` ${worse.k} you holed ${worse.made === 0 ? 'none' : word(worse.made)} of ${word(worse.n)}.`}
      </Answer>

      {judged.length > 0 && (
        <div className="rt-hero">
          <b className="num">
            {right} of {judged.length}
          </b>
          <span>putts read right, {Math.round((right / judged.length) * 100)}%.</span>
        </div>
      )}

      {misreads.length > 0 && (
        <>
          <div className="rt-label">
            <span>{misreads.length === 1 ? 'The misread' : `The ${word(misreads.length)} misreads`}</span>
            <small>
              <i className="dash" /> read <i className="solid" /> broke
            </small>
          </div>
          <div className="rt-cards">
            {misreads.slice(0, 4).map((l) => (
              <div key={`${l.hole}-${l.i}`} className="rt-card">
                <ReadCurve
                  readAs={l.p.readAs ?? 0}
                  brokeAs={l.p.wrongWay ? -(l.p.readAs ?? 1) : (l.p.brokeAs ?? l.p.readAs ?? 0)}
                  rtl={breakDirsOf(l.p).includes('R→L')}
                />
                <strong>
                  {l.p.d} ft on {l.hole}
                </strong>
                <small>
                  Read {READ_WORD[l.p.readAs ?? 0]}, {l.p.wrongWay ? 'broke the other way' : `broke ${READ_WORD[l.p.brokeAs ?? 0]}`}.{' '}
                  {l.p.made ? 'Holed anyway.' : l.p.lip ? 'Lipped out.' : `Missed ${finishWords(l.p)}.`}
                </small>
              </div>
            ))}
          </div>
        </>
      )}

      {(lr.n > 0 || rl.n > 0) && (
        <>
          <Head cols={['By break', 'Holed', 'Gained']} />
          {[
            ['Left to right', lr],
            ['Right to left', rl],
          ]
            .filter(([, s]) => (s as typeof lr).n > 0)
            .map(([k, s]) => {
              const x = s as typeof lr;
              return (
                <div key={k as string} className="rt-row">
                  <span>{k as string}</span>
                  <b className="num">
                    {x.made} of {x.n}
                  </b>
                  <b className={`num ${tone(x.sg)}`}>{signed(x.sg)}</b>
                </div>
              );
            })}
        </>
      )}

      {grid.judged > 0 && (
        <>
          <div className="rt-label">
            <span>Where the {grid.judged === 1 ? 'miss' : `${grid.judged} misses`} finished</span>
          </div>
          <FinishGrid judged={grid.judged} cells={grid.cells} />
        </>
      )}
    </section>
  );
}

export function StrokeTab({ round, baseline }: { round: Round; baseline: [number, number][] }) {
  const lines = puttLines(round, baseline).filter((l) => l.p.d > 2);
  const looked = lines.filter((l) => l.p.executionAssessed || l.p.strike || faults(l.p).length || l.p.uncommitted === false);
  if (!looked.length) return <Answer>No strokes tagged this round. Tag the face, start line and pace and they show here.</Answer>;
  const n = looked.length;
  const struck = looked.filter((l) => l.p.strike);
  const centre = struck.filter((l) => l.p.strike === 'centre').length;
  const pushes = looked.filter((l) => l.p.push).length;
  const pulls = looked.filter((l) => l.p.pull).length;
  const decels = looked.filter((l) => l.p.decel).length;
  const accels = looked.filter((l) => l.p.accel).length;
  const committedKnown = looked.filter((l) => l.p.uncommitted !== undefined);
  const committed = committedKnown.filter((l) => !l.p.uncommitted);
  const notCommitted = committedKnown.filter((l) => l.p.uncommitted);
  const bars = [
    { k: 'Strike', sub: 'off the middle', v: centre, of: struck.length },
    {
      k: 'Start line',
      sub: [pushes && `${pushes} pushed`, pulls && `${pulls} pulled`].filter(Boolean).join(', ') || 'nothing pushed or pulled',
      v: n - looked.filter((l) => l.p.push || l.p.pull).length,
      of: n,
    },
    {
      k: 'Pace',
      sub: [decels && `${decels} decel`, accels && `${accels} accel`].filter(Boolean).join(', ') || 'no decel or accel',
      v: n - looked.filter((l) => l.p.decel || l.p.accel).length,
      of: n,
    },
    { k: 'Committed', sub: 'said yes before you hit', v: committed.length, of: committedKnown.length },
  ].filter((b) => b.of > 0);
  const flagged = looked.filter((l) => l.p.push || l.p.pull || l.p.decel || l.p.accel);
  const holes = (ls: PuttLine[]) => [...new Set(ls.map((l) => l.hole))];

  return (
    <section className="rt">
      <Answer>
        {struck.length && centre === struck.length ? 'Every putt came off the middle of the face.' : `${centre} of ${struck.length} came off the middle.`}
        {notCommitted.length > 0 && (
          <>
            {' '}
            The {word(notCommitted.length)} you <b>didn&apos;t commit to</b>{' '}
            {notCommitted.every((l) => !l.p.made) ? (notCommitted.length === 1 ? 'missed' : 'all missed') : `holed ${notCommitted.filter((l) => l.p.made).length}`}.
          </>
        )}
      </Answer>
      {bars.map((b) => (
        <div key={b.k} className="rt-bar">
          <span>
            {b.k}
            <small>{b.sub}</small>
          </span>
          <i>
            <em style={{ width: `${(b.v / b.of) * 100}%` }} />
          </i>
          <b className="num">
            {b.v}/{b.of}
          </b>
        </div>
      ))}
      {committedKnown.length > 0 && (
        <div className="rt-pair">
          <div className="rt-tile on">
            <small>Committed</small>
            <b className="num">
              {committed.filter((l) => l.p.made).length} of {committed.length}
            </b>
            <span>
              holed
              {committed.some((l) => l.p.made)
                ? `, ${committed.filter((l) => l.p.made).map((l) => l.p.d).join(', ').replace(/, (\d+)$/, ' and $1')} ft`
                : ''}
            </span>
          </div>
          <div className="rt-tile">
            <small>Not committed</small>
            <b className="num">
              {notCommitted.filter((l) => l.p.made).length} of {notCommitted.length}
            </b>
            <span>{notCommitted.length ? `holes ${holes(notCommitted).join(', ').replace(/, (\d+)$/, ' and $1')}` : 'none'}</span>
          </div>
        </div>
      )}
      {flagged.length > 0 && (
        <>
          <div className="rt-label">
            <span>Pushes, pulls and decels</span>
          </div>
          {flagged.map((l) => (
            <div key={`${l.hole}-${l.i}`} className="rt-item">
              <b className="num">{l.hole}</b>
              <span>
                {l.p.d} ft, {result(l.p)}
                <small>
                  {faults(l.p)
                    .map((f, k) => (k ? f : f[0].toUpperCase() + f.slice(1)))
                    .join(', ')}
                  {l.p.made ? ', and it still went in' : ''}
                </small>
              </span>
            </div>
          ))}
        </>
      )}
    </section>
  );
}

/** Which fifteen-minute session works on a distance band. */
const BAND_FOCUS: Record<string, FocusBand> = {
  tapin: 'short',
  b35: 'short',
  b68: 'mid',
  b915: 'makeable',
  b1630: 'lag',
  b3140: 'lag',
  b4150: 'long',
  b5160: 'long',
  b61: 'long',
};

export function PracticeTab({ round, stats, baseline }: { round: Round; stats: Stats; baseline: [number, number][] }) {
  const { state, dispatch, surface } = usePractice();
  const bands = BUCKETS.map((b) => ({ ...b, t: stats.buckets[b.key] })).filter((b) => b.t.attempts > 0);
  const worst = bands.reduce<(typeof bands)[number] | null>((a, b) => (b.t.sg < (a?.t.sg ?? -0.05) ? b : a), null);
  const focus = worst ? FOCUS.find((f) => f.band === BAND_FOCUS[worst.key]) : undefined;
  const mins = focus ? focus.blocks.reduce((n, b) => n + (b.minutes ?? 0), 0) : 0;
  const hurt = round.holes
    .map((h) => {
      const ls = puttLines({ ...round, holes: [h] }, baseline);
      return { h, sg: ls.reduce((a, l) => a + l.sg, 0), first: ls[0] };
    })
    .filter((x) => x.first && x.sg <= -0.3)
    .sort((a, b) => a.sg - b.sg)
    .slice(0, 3);

  return (
    <section className="rt">
      {worst ? (
        <Answer>
          The strokes went <b>{range(worst.label).replace(/^Tap-ins, /, '')}</b>.{' '}
          {cap(word(worst.t.attempts - worst.t.makes))} {worst.t.attempts - worst.t.makes === 1 ? 'miss' : 'misses'} from there cost{' '}
          {Math.abs(worst.t.sg).toFixed(2)}.
        </Answer>
      ) : (
        <Answer>Nothing cost you this round. Every length was at or above tour averages.</Answer>
      )}

      {focus && (
        <div className="rt-session">
          <div className="rt-session-top">
            <small>Practice from this round</small>
            <small>{mins} min</small>
          </div>
          <strong>{focus.name}</strong>
          {focus.blocks.map((b, k) => (
            <div key={k} className="rt-block">
              <b className="num">{k + 1}</b>
              <span>{resolveDrill(state, b.drill)?.name ?? 'Drill'}</span>
              <small>{b.minutes ?? 0} min</small>
            </div>
          ))}
          <button className="btn btn-primary btn-wide" onClick={() => startSession(state, dispatch, focus, surface)}>
            Start · {mins} min
          </button>
        </div>
      )}

      {hurt.length > 0 && (
        <>
          <div className="rt-label">
            <span>The holes that hurt</span>
          </div>
          {hurt.map(({ h, sg, first }) => (
            <div key={h.hole} className="rt-item">
              <b className="num">{h.hole}</b>
              <span>
                {first!.p.d} ft, {h.putts.length >= 3 ? 'three putts' : result(first!.p)}
                <small>
                  {[lineWords(first!.p), [first!.p.readAs !== undefined && first!.p.brokeAs !== undefined && first!.p.brokeAs > first!.p.readAs ? 'read too small' : '', ...faults(first!.p)].filter(Boolean).join(', ')]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </span>
              <b className="num neg">{signed(sg)}</b>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
