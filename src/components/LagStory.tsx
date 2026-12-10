import { go } from '../lib/router';
import {
  bestLags,
  lagByLength,
  lagBySlope,
  lagSpread,
  lagsOf,
  lagTrend,
  TREND_MIN_LAGS,
  TREND_ROUNDS,
  worstLags,
  type Lag,
  type LagSplit,
  type LagSpread,
  PACE_MIN,
  type TrendPoint,
} from '../lib/lagStory';
import { brandPill, type Putter, type Round } from '../lib/types';

const pct = (x: number) => Math.round(x * 100);
const day = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

const W = 330;
const H = 176;
const PAD = { l: 26, r: 14, t: 26, b: 26 };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Inside-10% over the last five rounds at each round: the number now and how far it came on top,
 * a dot for every round, the low and now labelled on the line, a tick at each new month, and the
 * day each putter came in marked.
 */
function TrendChart({ points, putters }: { points: TrendPoint[]; putters: Putter[] }) {
  const x = (i: number) => PAD.l + (i / Math.max(1, points.length - 1)) * (W - PAD.l - PAD.r);
  const y = (r: number) => PAD.t + (1 - r) * (H - PAD.t - PAD.b);
  const low = points.reduce((m, p, i) => (p.rate < points[m].rate ? i : m), 0);
  const high = points.reduce((m, p, i) => (p.rate > points[m].rate ? i : m), 0);
  const last = points.length - 1;
  const moved = pct(points[last].rate) - pct(points[0].rate);
  const months = points
    .map((p, i) => ({ i, m: Number(p.date.slice(5, 7)) }))
    .filter(({ i, m }) => i > 0 && m !== Number(points[i - 1].date.slice(5, 7)));
  // A putter only gets a line once it sticks: in play for two rounds running, or the one in the bag
  // now. Swapping back and forth every round would otherwise draw a fence of lines.
  const switches = points
    .map((p, i) => ({ i, p }))
    .filter(({ i, p }) => i > 0 && p.putterId !== points[i - 1].putterId)
    .filter(({ i, p }) => i === last || points[i + 1]?.putterId === p.putterId)
    .map(({ i, p }) => {
      const name = putters.find((q) => q.id === p.putterId)?.name ?? '';
      return { i, name: name.split(' ')[0], color: brandPill(name)?.bg ?? 'var(--ink)' };
    });
  // Names only where there is room for them; the line still marks every switch.
  let lastLabel = -Infinity;
  const labelled = new Set<number>();
  for (const sw of switches) {
    if (x(sw.i) - lastLabel >= 52 && W - PAD.r - x(sw.i) >= 34) {
      labelled.add(sw.i);
      lastLabel = x(sw.i);
    }
  }
  const line = points.map((p, i) => `${x(i)},${y(p.rate)}`).join(' ');
  const tag = (i: number, color: string, below: boolean) => {
    const anchor = i === 0 ? 'start' : i === last ? 'end' : 'middle';
    return (
      <text
        x={x(i)}
        y={below ? y(points[i].rate) + 17 : y(points[i].rate) - 9}
        fontSize="12"
        fontWeight="800"
        textAnchor={anchor}
        fill={color}
        className="lag-tag"
      >
        {pct(points[i].rate)}%
      </text>
    );
  };
  return (
    <>
      <div className="lag-now">
        <span>
          <b className="num">{pct(points[last].rate)}%</b>
          <small>inside 10%, last {TREND_ROUNDS} rounds</small>
        </span>
        <span className={moved > 0 ? 'pos' : moved < 0 ? 'neg' : undefined}>
          <b className="num">
            {moved > 0 ? '+' : moved < 0 ? '−' : ''}
            {Math.abs(moved)}
          </b>
          <small>since {day(points[0].date)}</small>
        </span>
        {low !== last && (
          <span>
            <b className="num">{pct(points[low].rate)}%</b>
            <small>low, {day(points[low].date)}</small>
          </span>
        )}
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        role="img"
        aria-label={`Inside 10% over your last ${TREND_ROUNDS} rounds, from ${pct(points[0].rate)}% on ${day(points[0].date)} to ${pct(points[last].rate)}% on ${day(points[last].date)}`}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((r) => (
          <g key={r}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(r)} y2={y(r)} stroke="var(--line)" strokeDasharray={r % 0.5 ? '2 4' : undefined} />
            {r % 0.5 === 0 && (
              <text x={PAD.l - 5} y={y(r) + 3} fontSize="10" textAnchor="end" fill="var(--ink-2)">
                {r * 100}
              </text>
            )}
          </g>
        ))}
        {switches.map((s) => (
          <g key={s.i}>
            <line x1={x(s.i)} x2={x(s.i)} y1={PAD.t - 14} y2={H - PAD.b} stroke={s.color} strokeDasharray="3 3" />
            {labelled.has(s.i) && (
              <text x={x(s.i) + 4} y={PAD.t - 6} fontSize="10" fontWeight="700" fill={s.color}>
                {s.name} in
              </text>
            )}
          </g>
        ))}
        <polygon points={`${x(0)},${y(0)} ${line} ${x(last)},${y(0)}`} fill="var(--ink)" opacity="0.07" />
        <polyline fill="none" stroke="var(--ink)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points={line} />
        {points.map((p, i) => (
          <circle key={i} cx={x(i)} cy={y(p.rate)} r="2" fill="var(--ink)" />
        ))}
        {high !== last && high !== low && <circle cx={x(high)} cy={y(points[high].rate)} r="4" fill="var(--ink)" />}
        {high !== last && high !== low && tag(high, 'var(--ink)', false)}
        {low !== last && <circle cx={x(low)} cy={y(points[low].rate)} r="4.5" fill="var(--red)" />}
        {low !== last && tag(low, 'var(--red)', true)}
        <circle cx={x(last)} cy={y(points[last].rate)} r="5" fill="var(--good)" />
        {tag(last, 'var(--good)', points[last].rate > 0.85)}
        <text x={PAD.l} y={H - 6} fontSize="10" fill="var(--ink-2)">
          {day(points[0].date)}
        </text>
        {months
          .filter(({ i }) => x(i) - x(0) > 40 && x(last) - x(i) > 40)
          .map(({ i, m }) => (
            <g key={i}>
              <line x1={x(i)} x2={x(i)} y1={H - PAD.b} y2={H - PAD.b + 4} stroke="var(--ink-2)" />
              <text x={x(i)} y={H - 6} fontSize="10" textAnchor="middle" fill="var(--ink-2)">
                {MON[m - 1]}
              </text>
            </g>
          ))}
        <text x={W - PAD.r} y={H - 6} fontSize="10" textAnchor="end" fill="var(--ink-2)">
          {day(points[last].date)}
        </text>
      </svg>
    </>
  );
}

function Splits({ rows }: { rows: LagSplit[] }) {
  const rates = rows.map((r) => r.good / r.lags);
  const best = Math.max(...rates);
  const worst = Math.min(...rates);
  // Colour only a real gap, so two rates a putt or two apart are not painted as a finding.
  const tone = (r: number) => (best - worst < 0.15 ? '' : r === best ? 'pos' : r === worst ? 'neg' : '');
  return (
    <div className="card">
      {rows.map((r, i) => (
        <div className="stat-row" key={r.label}>
          <span className="k">{r.label}</span>
          <span className={`v num ${tone(rates[i])}`}>
            {r.good} of {r.lags} · {pct(rates[i])}%
            <span className="small muted"> · leave {r.avgLeave.toFixed(1)} ft</span>
          </span>
        </div>
      ))}
    </div>
  );
}

function LagList({ lags, bad }: { lags: Lag[]; bad?: boolean }) {
  return (
    <div className="card">
      {lags.map((l) => (
        <button
          key={`${l.roundId}-${l.hole}`}
          className="lag-pick"
          onClick={() => go(`/round/${l.roundId}/hole/${l.hole}`)}
        >
          <span className={bad ? 'lp-d num neg' : 'lp-d num'}>
            {l.leave === 0 ? `${l.d} ft · in` : `${l.d} → ${l.leave} ft`}
          </span>
          <span className="lp-w">
            <b>
              {l.course || 'Round'}, hole {l.hole}
            </b>
            <small>
              {day(l.date)}
              {l.putts >= 3 ? ` · ${l.putts} putts` : ''}
              {l.uphill ? ' · uphill' : l.downhill ? ' · downhill' : ''}
            </small>
          </span>
          <span className="chev">›</span>
        </button>
      ))}
    </div>
  );
}

const fmtFt = (v: number) => `${Number.isInteger(v) ? v : v.toFixed(1)} ft`;

const SW = 358;
const COLS = 16;
const SPAD = 6;
const BASE = 128;

/**
 * One dot per lag from 30 ft and out, stacked by how far it left you, coloured by whether it ran
 * long or came up short. The green zone is inside 3 ft; the dashed line is the 1-in-10 worst leave.
 */
function WhereTheyStop({ lags, spread }: { lags: Lag[]; spread: LagSpread }) {
  const cw = (SW - SPAD * 2) / COLS;
  const cols: ('long' | 'short' | 'other')[][] = Array.from({ length: COLS }, () => []);
  for (const l of lags) {
    const kind = l.leave > 0 && l.speed === 'long' ? 'long' : l.leave > 0 && l.speed === 'short' ? 'short' : 'other';
    cols[Math.min(COLS - 1, Math.round(l.leave))].push(kind);
  }
  const order = { long: 0, short: 1, other: 2 };
  cols.forEach((c) => c.sort((a, b) => order[a] - order[b]));
  const tallest = Math.max(...cols.map((c) => c.length), 1);
  const perRow = Math.max(2, Math.ceil(tallest / 14));
  const dot = Math.min(6.4, (cw - 3) / perRow - 1.2);
  const step = dot + 1.2;
  const fill = { long: 'var(--red)', short: 'var(--ink)', other: 'rgb(var(--ink-rgb) / 0.3)' };
  const p90x = SPAD + cw * Math.min(COLS - 1, Math.round(spread.p90)) + cw / 2;
  const labelLeft = p90x > SW - 90;

  return (
    <svg className="wts-svg" viewBox={`0 0 ${SW} 168`} role="img" aria-label={`${spread.inside3} of ${spread.total} lags finish inside 3 ft. One in ten leaves ${fmtFt(spread.p90)} or more.`}>
      <rect x={SPAD} y={14} width={cw * 4} height={BASE - 10} rx={6} fill="var(--good)" opacity={0.1} />
      <text x={SPAD + 6} y={10} className="wts-zone">
        Inside 3 ft
      </text>
      <line x1={p90x} y1={20} x2={p90x} y2={BASE + 3} stroke="var(--ink)" strokeWidth={1.2} strokeDasharray="3 3" />
      <text x={labelLeft ? p90x - 5 : p90x + 5} y={28} textAnchor={labelLeft ? 'end' : 'start'} className="wts-p90">
        Worst 1 in 10
      </text>
      {cols.map((c, k) =>
        c.map((kind, i) => {
          const center = SPAD + cw * k + cw / 2;
          const slot = i % perRow;
          const x = center + (slot - (perRow - 1) / 2) * step;
          const y = BASE - dot / 2 - Math.floor(i / perRow) * step;
          return <circle key={`${k}-${i}`} cx={x} cy={y} r={dot / 2} fill={fill[kind]} />;
        }),
      )}
      <line x1={SPAD} y1={BASE + 3} x2={SW - SPAD} y2={BASE + 3} stroke="rgb(var(--ink-rgb) / 0.35)" strokeWidth={1} />
      {[0, 3, 6, 9, 12, 15].map((ft) => (
        <text key={ft} x={SPAD + cw * ft + cw / 2} y={BASE + 19} textAnchor="middle">
          {ft === 15 ? '15+' : ft}
        </text>
      ))}
      <text x={SW - SPAD} y={BASE + 36} textAnchor="end">
        feet left after the lag
      </text>
    </svg>
  );
}

function damageLine(s: LagSpread): string | null {
  if (!s.damage || !s.short || !s.long) return null;
  const side = s.damage.side === 'long' ? s.long : s.short;
  const counts = `${side.over5} of your ${s.over5} leaves over 5 ft ${
    s.damage.side === 'long' ? 'went long' : 'came up short'
  }, from only ${side.n} ${s.damage.side} lags.`;
  if (!s.damage.clear)
    return `Your ${s.damage.side} ones leave you further away: ${counts}`;
  return s.damage.side === 'long'
    ? `The bad leaves come from running it past: ${counts} Die it at the hole.`
    : `The bad leaves come from leaving it short: ${counts} Get it to the hole.`;
}

function LagStops({ lags }: { lags: Lag[] }) {
  const spread = lagSpread(lags);
  if (!spread) return null;
  const damage = damageLine(spread);
  return (
    <>
      <h2 className="fp-h">
        Where they stop <small>{spread.total} lags from 30 ft and out</small>
      </h2>
      <WhereTheyStop lags={lags} spread={spread} />
      <div className="wts-key">
        <span>
          <i style={{ background: 'var(--red)' }} />
          Ran long
        </span>
        <span>
          <i style={{ background: 'var(--ink)' }} />
          Came up short
        </span>
        <span className="muted">
          <i style={{ background: 'rgb(var(--ink-rgb) / 0.3)' }} />
          Holed, pace right, or not tagged
        </span>
      </div>
      {spread.short && spread.long && (
        <div className="fp-vs wts-vs">
          <span>
            <b className={spread.damage?.side === 'short' ? 'num neg' : 'num'}>{fmtFt(spread.short.median)}</b>
            <strong>When you're short</strong>
            <small>
              typical leave, {spread.short.n} lags · {spread.short.over5} over 5 ft
            </small>
          </span>
          <span>
            <b className={spread.damage?.side === 'long' ? 'num neg' : 'num'}>{fmtFt(spread.long.median)}</b>
            <strong>When you're long</strong>
            <small>
              typical leave, {spread.long.n} lags · {spread.long.over5} over 5 ft
            </small>
          </span>
        </div>
      )}
      <p className="oc-story">
        {spread.inside3} of your {spread.total} lags finish inside 3 ft.{damage ? ` ${damage}` : ''}
      </p>
      <p className="fp-note">
        Worst 1 in 10 is {fmtFt(spread.p90)}: one lag in ten leaves you that far or further. The short and long split
        needs {PACE_MIN} tagged lags each way.
      </p>
    </>
  );
}

/** The rest of the lag page: how it moved, what it is made of, and the lags that tell the story. */
export function LagStory({
  rounds,
  putters,
  practice,
}: {
  rounds: Round[];
  putters: Putter[];
  practice: { label: string; start: () => void } | null;
}) {
  const lags = lagsOf(rounds);
  const points = lagTrend(rounds);
  const length = lagByLength(lags);
  const slope = lagBySlope(lags);
  const best = bestLags(lags);
  const worst = worstLags(lags);
  return (
    <>
      <h2>Over time</h2>
      {points.length >= 2 ? (
        <div className="card" style={{ padding: 12 }}>
          <TrendChart points={points} putters={putters} />
          <p className="small muted" style={{ margin: '2px 0 0' }}>
            Each dot is a round: the share of your lags from 30 ft and out that finished inside a tenth of the putt,
            over the {TREND_ROUNDS} rounds up to it. Starts once {TREND_MIN_LAGS} lags are behind it.
          </p>
        </div>
      ) : (
        <p className="small muted" style={{ margin: 0 }}>
          Shows once {TREND_MIN_LAGS} lags sit inside {TREND_ROUNDS} rounds, twice. You have {lags.length} lags.
        </p>
      )}

      <LagStops lags={lags} />

      {length.length > 0 && (
        <>
          <h2>By length</h2>
          <Splits rows={length} />
        </>
      )}
      {slope.length > 0 && (
        <>
          <h2>Uphill or downhill</h2>
          <Splits rows={slope} />
        </>
      )}
      {best.length > 0 && (
        <>
          <h2>Your best</h2>
          <LagList lags={best} />
        </>
      )}
      {worst.length > 0 && (
        <>
          <h2>Your worst</h2>
          <LagList lags={worst} bad />
        </>
      )}
      {practice && (
        <button className="btn btn-primary btn-wide" style={{ marginTop: 16 }} onClick={practice.start}>
          {practice.label}
        </button>
      )}
    </>
  );
}
