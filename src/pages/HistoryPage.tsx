import { useMemo, useState, type ReactNode } from 'react';
import { RankedList } from '../components/RoundTrophies';
import { Sheet } from '../components/Sheet';
import { fmtDate } from '../lib/format';
import { go } from '../lib/router';
import { headlineRanks, rankedBy, rankText, roundRanks } from '../lib/roundRanks';
import { byMonth, holesWithoutThree, shortHoled, type Run } from '../lib/runs';
import { courseLabel } from '../lib/stats';
import { useApp } from '../lib/store';
import { streaks as streaksOf } from '../lib/streaks';
import { trophyRoom } from '../lib/trophies';
import { byPlayed, type Round } from '../lib/types';

const RECENT = 10;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const played = (r: Round) => r.holes.filter((h) => h.putts.length > 0).length;
/** "The Club At Strawberry Creek (9)" reads as "Strawberry Creek" in a 96-pixel column. */
const course = (r: Round) =>
  courseLabel(r)
    .replace(/\s*\(.*?\)/g, '')
    .replace(/\s*·.*$/, '')
    .replace(/^The Club At /i, '')
    .replace(/\s+(Golf|Country)?\s*(Course|Club|Links)$/i, '')
    .replace(/\s+Golf$/i, '')
    .trim();

/** "93% from 3 to 5 ft" splits into the number and what it counts. */
function split(v: string): { n: string; unit: string } {
  const m = v.match(/^([+−-]?[\d.,]+(?:%| ft)?)\s*(.*)$/);
  return m ? { n: m[1], unit: m[2] } : { n: v, unit: '' };
}

const SECTIONS = [
  ['going', 'Going now'],
  ['score', 'Score'],
  ['putts', 'Putts'],
  ['distance', 'Distance'],
  ['stroke', 'Read and stroke'],
  ['recent', 'Last 10'],
  ['months', 'By month'],
] as const;

type Pick = { key: string; length?: number };

/**
 * Everything you have done, in one scroll: what is running now, your record on every number, what
 * your recent rounds did against them, and month by month. Every record opens as a ranked list.
 */
export function HistoryPage() {
  const { state } = useApp();
  const [list, setList] = useState<Pick | null>(null);
  const [activeSec, setActiveSec] = useState<string>(SECTIONS[0][0]);
  const { rounds: all, baseline } = state;

  const rounds = useMemo(() => all.filter((r) => r.finished && !r.practice && played(r) > 0), [all]);
  const runs = useMemo(
    () =>
      streaksOf(all, baseline)
        .filter((s) => s.current > 0)
        .sort((a, b) => b.current / Math.max(b.best, 1) - a.current / Math.max(a.best, 1) || b.current - a.current),
    [all, baseline],
  );
  const noThree = useMemo(() => holesWithoutThree(all), [all]);
  const short = useMemo(() => shortHoled(all), [all]);
  const trophies = useMemo(() => trophyRoom(all, baseline).highs, [all, baseline]);
  const recent = useMemo(
    () =>
      [...rounds]
        .sort((a, b) => byPlayed(b, a))
        .slice(0, RECENT)
        .map((r) => ({ r, best: headlineRanks(roundRanks(r, all, baseline))[0] ?? null })),
    [rounds, all, baseline],
  );
  const months = useMemo(() => byMonth(all, baseline), [all, baseline]);

  const best = (key: string, length?: number) => {
    const ranked = rankedBy(all, baseline, key, length);
    return ranked?.rows[0] ? { ...ranked.rows[0], n: ranked.rows.length } : null;
  };
  const open = list ? rankedBy(all, baseline, list.key, list.length) : null;

  if (rounds.length < 3) {
    return (
      <>
        <BackPill />
        <h1 className="topic-h1">History</h1>
        <p className="small muted">Your records on every number show up after three rounds.</p>
      </>
    );
  }

  const putts = rounds.reduce((a, r) => a + r.holes.reduce((n, h) => n + h.putts.length, 0), 0);
  const first = rounds.reduce((a, r) => (r.date < a ? r.date : a), rounds[0].date);
  const longest = trophies.find((t) => t.key === 'high-longest');
  const longestRound = longest && rounds.find((r) => r.id === longest.roundId);
  const onesRun = trophies.find((t) => t.key === 'high-onerun');
  const sg = best('sg');
  const noThreeCount = (n: number) => {
    const pool = rounds.filter((r) => played(r) === n);
    return pool.length ? { v: pool.filter((r) => !r.holes.some((h) => h.putts.length >= 3)).length, of: pool.length } : null;
  };

  const has18 = rounds.some((r) => played(r) === 18);
  const has9 = rounds.some((r) => played(r) === 9);
  const lengths = has18 && has9 ? [18, 9] : has18 ? [18] : has9 ? [9] : [18];
  const pairCols = lengths.map((n) => `${n} holes`);
  const pair = (key: string, title: string) => (
    <PairRow
      title={title}
      lengths={lengths}
      a={best(key, 18)}
      b={best(key, 9)}
      onOpen={(length) => setList({ key, length })}
    />
  );
  const single = (key: string, title?: string) => {
    const b = best(key);
    const ranked = rankedBy(all, baseline, key);
    if (!b || !ranked) return null;
    const { n, unit } = split(b.value);
    return (
      <Row
        key={key}
        title={title ?? ranked.label}
        sub={`${course(b.round)} · ${fmtDate(b.round.date)}`}
        value={n}
        unit={unit}
        onClick={() => setList({ key })}
      />
    );
  };

  return (
    <div className="hist">
      <BackPill />
      <h1 className="topic-h1">History</h1>
      <p className="hist-sub">
        {rounds.length} rounds, {putts.toLocaleString('en-US')} putts, since {fmtDate(first)}
      </p>

      <nav className="hist-jump" aria-label="Jump to">
        {SECTIONS.map(([id, label]) => (
          <button
            key={id}
            aria-pressed={activeSec === id}
            onClick={() => {
              setActiveSec(id);
              document.getElementById(`hist-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          >
            {label}
          </button>
        ))}
      </nav>

      {longest && (
        <button className="hist-longest" onClick={() => go(`/round/${longest.roundId}${longest.hole ? `/hole/${longest.hole}` : ''}`)}>
          <span>
            <small>Longest make</small>
            <b className="num">{longest.value}</b>
          </span>
          <span className="hist-longest-where">
            {longestRound ? course(longestRound) : ''}
            {longest.hole ? `, hole ${longest.hole}` : ''}
            <br />
            {longest.where.split(' · ')[0]}
          </span>
        </button>
      )}

      <Section id="going" title="Going now" note="full bar is your record">
        {noThree.current >= 9 && (
          <div className="hist-hero">
            <div className="hist-hero-top">
              <small>Holes without a three-putt</small>
              <span className="hist-going">Still going</span>
            </div>
            <div className="hist-hero-main">
              <b className="num">{noThree.current}</b>
              <span>
                Since {noThree.since ? fmtDate(noThree.since.date) : ''}
                <br />
                {noThree.current >= noThree.best ? 'Your record' : `Best ${noThree.best}`}
              </span>
            </div>
          </div>
        )}
        {runs.map((s) => {
          const record = s.current >= s.best;
          return (
            <button key={s.key} className="hist-run" onClick={() => s.latest && go(`/round/${s.latest.id}`)}>
              <span className="hist-run-top">
                <span className="hist-run-name">
                  <strong>{s.label}</strong>
                  <small className={record ? 'rec' : ''}>
                    Since {fmtDate(s.since!.date)} ·{' '}
                    {record ? 'your record' : `best ${s.best}, ${fmtDate(s.bestFrom!.date)} to ${fmtDate(s.bestTo!.date)}`}
                  </small>
                </span>
                <b className="num">{s.current}</b>
                <i>{s.current === 1 ? 'Round' : 'Rounds'}</i>
              </span>
              <span className={record ? 'hist-bar rec' : 'hist-bar'}>
                <em style={{ width: `${Math.min(100, (s.current / Math.max(s.best, 1)) * 100)}%` }} />
              </span>
            </button>
          );
        })}
        {!runs.length && noThree.current < 9 && <p className="hist-empty">Nothing running right now.</p>}
      </Section>

      <Section id="score" title="Score" cols={pairCols}>
        {pair('score', 'Lowest score')}
        {pair('birdies', 'Most birdies or better')}
        {pair('pars', 'Most pars or better')}
        {pair('greens', 'Most greens hit')}
      </Section>

      <Section id="putts" title="Putts" cols={pairCols}>
        {pair('putts', 'Fewest putts')}
        {pair('ones', 'Most one-putts')}
        {pair('feet', 'Most feet holed')}
        <div className="hist-pair">
          <span className="hist-pair-k">Rounds with no three-putt</span>
          {lengths.map((n) => {
            const c = noThreeCount(n);
            return (
              <span key={n} className="hist-cell">
                <b className="num">{c ? c.v : '·'}</b>
                {c && <small>of {c.of}</small>}
              </span>
            );
          })}
        </div>
        {sg && (
          <button className="hist-sg" onClick={() => setList({ key: 'sg' })}>
            <span>
              <strong>Most strokes gained</strong>
              <small>
                {played(sg.round) === 18
                  ? `${course(sg.round)} · ${fmtDate(sg.round.date)}`
                  : `Per 18, so the ${fmtDate(sg.round.date)} ${played(sg.round) === 9 ? 'nine' : `${played(sg.round)} holes`} at ${course(sg.round)} counts ${played(sg.round) === 9 ? 'double' : 'scaled up'}`}
              </small>
            </span>
            <b className={sg.value.startsWith('-') || sg.value.startsWith('−') ? 'num neg' : 'num pos'}>{split(sg.value).n}</b>
          </button>
        )}
      </Section>

      <Section id="distance" title="By distance" note="one round">
        {single('short')}
        {single('scoring')}
        {single('mid')}
        {single('lag')}
      </Section>

      <Section title="In a row" note="across rounds">
        {short.best >= 3 && (
          <Row
            title="Holed inside 5 ft"
            sub={
              short.current >= short.best
                ? `Since ${fmtDate(short.since!.date)} · still going`
                : `${fmtDate(short.bestFrom!.date)} to ${fmtDate(short.bestTo!.date)}${short.current ? ` · ${short.current} now` : ''}`
            }
            value={String(short.best)}
            unit="putts"
            onClick={() => short.bestTo && go(`/round/${short.bestTo.id}`)}
          />
        )}
        {onesRun && (
          <Row
            title="One-putts"
            sub={onesRun.where}
            value={onesRun.value.split(' ')[0]}
            unit="holes"
            onClick={() => go(`/round/${onesRun.roundId}${onesRun.hole ? `/hole/${onesRun.hole}` : ''}`)}
          />
        )}
        {noThree.best >= 18 && noThree.current < noThree.best && (
          <Row
            title="Holes without a three-putt"
            sub={runSpan(noThree)}
            value={String(noThree.best)}
            unit="holes"
            onClick={() => noThree.bestTo && go(`/round/${noThree.bestTo.id}`)}
          />
        )}
      </Section>

      <Section id="stroke" title="Read and stroke" note="tagged rounds">
        {single('reads')}
        {single('stroke')}
        {single('centre')}
        {single('line')}
        {single('pace')}
      </Section>

      <Section title="Converting">
        {single('convert')}
        {single('saves')}
      </Section>

      <Section id="recent" title={`Your last ${recent.length} rounds`} note="the best thing each one did">
        {recent.map(({ r, best: b }) => (
          <button key={r.id} className="hist-recent" onClick={() => go(`/round/${r.id}`)}>
            <span className={b && b.rank === 1 && !b.since ? 'hist-badge gold' : 'hist-badge'}>
              {b ? (b.since ? '↑' : `${b.tied ? 'T' : '#'}${b.rank}`) : '·'}
            </span>
            <span className="hist-recent-main">
              <strong>{b ? `${b.value}, ${rankText(b).replace(/^Your/, 'your').replace(/^Tied/, 'tied').replace(/^Best/, 'best')}` : 'No records this round'}</strong>
              <small>
                {fmtDate(r.date)} · {course(r)}
                {played(r) !== 18 ? `, ${played(r)}` : ''}
              </small>
            </span>
            <svg width="7" height="12" viewBox="0 0 7 12" aria-hidden="true">
              <path d="M1 1l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        ))}
      </Section>

      <section className="hist-sec" id="hist-months">
        <div className="hist-mhead">
          <span>By month</span>
          <span>Rounds</span>
          <span>Avg / 18</span>
          <span>Gained / 18</span>
        </div>
        {months.map((m) => {
          const putter = m.switched && state.putters.find((p) => p.id === m.switched!.putterId);
          return (
            <div key={m.key} className="hist-month">
              <span className="hist-month-name">
                <strong>{MONTHS[Number(m.key.slice(5)) - 1]}</strong>
                {putter && (
                  <small>
                    Switched to the {putter.name}, {fmtDate(m.switched!.date)}
                  </small>
                )}
              </span>
              <span className="num">{m.rounds}</span>
              <span className="num">{m.score === null ? '·' : m.score.toFixed(1)}</span>
              <span className={m.gained === null || Math.abs(m.gained) < 0.05 ? 'num' : m.gained > 0 ? 'num pos' : 'num neg'}>
                {m.gained === null ? '·' : `${m.gained > 0 ? '+' : m.gained < 0 ? '−' : ''}${Math.abs(m.gained).toFixed(1)}`}
              </span>
            </div>
          );
        })}
        <p className="hist-note">Nine-hole rounds count toward the per-18 numbers by the holes they had.</p>
      </section>

      {open && (
        <Sheet title={list?.length ? `${open.label}, ${list.length} holes` : open.label} onClose={() => setList(null)}>
          <RankedList rows={open.rows} onPick={(id) => (setList(null), go(`/round/${id}`))} />
        </Sheet>
      )}
    </div>
  );
}

const runSpan = (r: Run) => (r.bestFrom && r.bestTo ? `${fmtDate(r.bestFrom.date)} to ${fmtDate(r.bestTo.date)}` : '');

function BackPill() {
  return (
    <button type="button" className="pill-btn topic-back" onClick={() => go('/')}>
      <svg width="9" height="14" viewBox="0 0 9 14" aria-hidden="true">
        <path d="M7.5 1.5 2 7l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Rounds
    </button>
  );
}

function Section({
  id,
  title,
  note,
  cols,
  children,
}: {
  id?: string;
  title: string;
  note?: string;
  cols?: string[];
  children: ReactNode;
}) {
  return (
    <section className="hist-sec" id={id ? `hist-${id}` : undefined}>
      <div className="hist-head">
        <span>{title}</span>
        {note && <small>{note}</small>}
        {cols?.map((c) => (
          <small key={c} className="hist-col">
            {c}
          </small>
        ))}
      </div>
      {children}
    </section>
  );
}

function Row({
  title,
  sub,
  value,
  unit,
  onClick,
}: {
  title: string;
  sub: string;
  value: string;
  unit: string;
  onClick: () => void;
}) {
  return (
    <button className="hist-row" onClick={onClick}>
      <span className="hist-row-name">
        <strong>{title}</strong>
        <small>{sub}</small>
      </span>
      <span className="hist-row-v">
        <b className="num">{value}</b>
        {unit && <small>{unit}</small>}
      </span>
    </button>
  );
}

type Best = { round: Round; value: string; n: number } | null;

function PairRow({
  title,
  lengths,
  a,
  b,
  onOpen,
}: {
  title: string;
  lengths: number[];
  a: Best;
  b: Best;
  onOpen: (length: number) => void;
}) {
  if (!a && !b) return null;
  const cell = (x: Best, length: number) =>
    x ? (
      <button key={length} className="hist-cell" onClick={() => onOpen(length)}>
        <b className="num">{split(x.value).n}</b>
        <small>
          {course(x.round)}
          <br />
          {fmtDate(x.round.date)}
        </small>
      </button>
    ) : (
      <span key={length} className="hist-cell">
        <b className="num">·</b>
      </span>
    );
  return (
    <div className="hist-pair">
      <span className="hist-pair-k">{title}</span>
      {lengths.map((n) => cell(n === 18 ? a : b, n))}
    </div>
  );
}
