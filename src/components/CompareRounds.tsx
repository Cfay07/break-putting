import { useMemo, useState } from 'react';
import { Sheet } from './Sheet';
import {
  BANDS,
  buildCompareSide,
  compareVerdict,
  holeByHoleDiff,
  targetKey,
  type CompareSide,
  type CompareTarget,
} from '../lib/compare';
import { fmtDate, signed } from '../lib/format';
import { shortCourse } from '../lib/roundSummary';
import { courseKey, holesPlayed, roundScale, roundStats } from '../lib/stats';
import type { Putter, Round } from '../lib/types';

interface MetricRow {
  k: string;
  get: (s: CompareSide) => number | null;
  lowerBetter: boolean;
  fmt: (v: number, single: boolean) => string;
  dfmt: (v: number) => string;
}

const METRICS: MetricRow[] = [
  { k: 'Score', get: (s) => s.score, lowerBetter: true, fmt: (v, one) => (one ? String(Math.round(v)) : v.toFixed(1)), dfmt: (v) => v.toFixed(1) },
  { k: 'Strokes gained', get: (s) => s.sg, lowerBetter: false, fmt: (v) => signed(v, 2), dfmt: (v) => v.toFixed(2) },
  { k: 'Putts', get: (s) => s.putts, lowerBetter: true, fmt: (v, one) => (one ? String(Math.round(v)) : v.toFixed(1)), dfmt: (v) => v.toFixed(1) },
  { k: 'One-putts', get: (s) => s.onePutts, lowerBetter: false, fmt: (v, one) => (one ? String(Math.round(v)) : v.toFixed(1)), dfmt: (v) => v.toFixed(1) },
  { k: '3-putts', get: (s) => s.threePutts, lowerBetter: true, fmt: (v, one) => (one ? String(Math.round(v)) : v.toFixed(1)), dfmt: (v) => v.toFixed(1) },
  { k: '3 to 5 ft make %', get: (s) => s.make35, lowerBetter: false, fmt: (v) => `${Math.round(v)}%`, dfmt: (v) => `${Math.round(v)}%` },
  { k: '6 to 10 ft make %', get: (s) => s.make610, lowerBetter: false, fmt: (v) => `${Math.round(v)}%`, dfmt: (v) => `${Math.round(v)}%` },
  { k: 'Lag inside 10%', get: (s) => s.lagPct, lowerBetter: false, fmt: (v) => `${Math.round(v)}%`, dfmt: (v) => `${Math.round(v)}%` },
  { k: 'Bled', get: (s) => s.bled, lowerBetter: true, fmt: (v, one) => (one ? String(Math.round(v)) : v.toFixed(1)), dfmt: (v) => v.toFixed(1) },
  { k: 'Form', get: (s) => s.form, lowerBetter: false, fmt: (v) => v.toFixed(1), dfmt: (v) => v.toFixed(1) },
  { k: 'Greens hit', get: (s) => s.gir, lowerBetter: false, fmt: (v, one) => (one ? String(Math.round(v)) : v.toFixed(1)), dfmt: (v) => v.toFixed(1) },
];

/** Rounds arrive newest first, the way the list shows them. */
export function CompareRounds({
  rounds,
  baseline,
  putters = [],
}: {
  rounds: Round[];
  baseline: [number, number][];
  putters?: Putter[];
}) {
  const [leftTarget, setLeftTarget] = useState<CompareTarget>(() =>
    rounds[0] ? { kind: 'round', id: rounds[0].id } : { kind: 'avg' },
  );
  const [rightTarget, setRightTarget] = useState<CompareTarget>({ kind: 'avg' });
  const [picking, setPicking] = useState<'left' | 'right' | null>(null);
  const [holesOpen, setHolesOpen] = useState(false);

  const left = useMemo(
    () => (rounds.length ? buildCompareSide(leftTarget, rounds, baseline, putters) : null),
    [leftTarget, rounds, baseline, putters],
  );
  const right = useMemo(
    () => (rounds.length ? buildCompareSide(rightTarget, rounds, baseline, putters) : null),
    [rightTarget, rounds, baseline, putters],
  );

  const sameCourseTarget = useMemo((): CompareTarget | null => {
    const r = left?.single;
    if (!r || !r.course) return null;
    const key = courseKey(r.course);
    const matches = rounds.filter((x) => courseKey(x.course ?? '') === key);
    if (matches.length < 2) return null;
    return { kind: 'course', key, label: `${shortCourse(r.course)} avg` };
  }, [left?.single, rounds]);

  const prevRoundTarget = useMemo((): CompareTarget | null => {
    const r = left?.single;
    if (!r) return rounds[1] ? { kind: 'round', id: rounds[1].id } : null;
    const idx = rounds.findIndex((x) => x.id === r.id);
    const next = idx >= 0 ? rounds[idx + 1] : rounds[1];
    return next ? { kind: 'round', id: next.id } : null;
  }, [left?.single, rounds]);

  const putterPair = useMemo((): [CompareTarget, CompareTarget] | null => {
    const counts = new Map<string, number>();
    const order: string[] = [];
    for (const r of rounds) {
      if (!r.putterId) continue;
      if (!counts.has(r.putterId)) order.push(r.putterId);
      counts.set(r.putterId, (counts.get(r.putterId) ?? 0) + 1);
    }
    const named = order
      .map((id) => ({ id, p: putters.find((x) => x.id === id), n: counts.get(id) ?? 0 }))
      .filter((x): x is { id: string; p: Putter; n: number } => !!x.p && x.n >= 1);
    if (named.length < 2) return null;
    const activeIdx = named.findIndex((x) => x.p.active && !x.p.retired);
    const first = activeIdx >= 0 ? named[activeIdx] : named[0];
    const second = named.find((x) => x.id !== first.id)!;
    return [
      { kind: 'putter', id: first.id, label: first.p.name },
      { kind: 'putter', id: second.id, label: second.p.name },
    ];
  }, [rounds, putters]);

  const holeDiffs = useMemo(
    () => holeByHoleDiff(left?.single ?? null, right?.single ?? null, baseline),
    [left?.single, right?.single, baseline],
  );

  if (rounds.length < 2 || !left || !right) return null;

  const verdict = compareVerdict(left, right);
  const bandRows = BANDS.map((b) => {
    const a = left.bands[b.key] ?? 0;
    const bv = right.bands[b.key] ?? 0;
    return { ...b, a, b: bv, delta: a - bv };
  });
  const maxBandDelta = Math.max(0.5, ...bandRows.map((x) => Math.abs(x.delta)));
  const anyScaled = left.scaled || right.scaled;

  const presets: { label: string; target: CompareTarget; pair?: [CompareTarget, CompareTarget] }[] = [
    { label: 'Average', target: { kind: 'avg' } },
    ...(rounds.length >= 6 ? [{ label: 'Last 5', target: { kind: 'last5' } as CompareTarget }] : []),
    { label: 'Best', target: { kind: 'best' } },
    ...(putterPair ? [{ label: 'By putter', target: putterPair[1], pair: putterPair }] : []),
    ...(sameCourseTarget ? [{ label: 'Same course', target: sameCourseTarget }] : []),
    ...(prevRoundTarget ? [{ label: 'Previous', target: prevRoundTarget }] : []),
  ];
  const lKey = targetKey(leftTarget);
  const rKey = targetKey(rightTarget);
  const minGroupRounds =
    !left.single && !right.single
      ? Math.min(left.rounds, right.rounds)
      : !left.single
        ? left.rounds
        : !right.single
          ? right.rounds
          : null;
  const sampleNote =
    minGroupRounds !== null
      ? minGroupRounds < 5
        ? `Early signal · ${minGroupRounds} ${minGroupRounds === 1 ? 'round' : 'rounds'} on smaller side`
        : minGroupRounds < 12
          ? `Trending · ${minGroupRounds}+ rounds per side`
          : null
      : null;

  return (
    <section className="cmp">
      <div className="cmp-head">
        <h2>Compare</h2>
        <div className="cmp-presets" role="group" aria-label="Compare against">
          {presets.map((p) => {
            const on = p.pair
              ? lKey === targetKey(p.pair[0]) && rKey === targetKey(p.pair[1])
              : rKey === targetKey(p.target);
            return (
              <button
                key={p.label}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  if (p.pair) {
                    setLeftTarget(p.pair[0]);
                    setRightTarget(p.pair[1]);
                  } else {
                    setRightTarget(p.target);
                  }
                }}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="cmp-cards">
        <SideCard side={left} roleLabel="Left side" onClick={() => setPicking('left')} />
        <button
          type="button"
          className="cmp-swap"
          aria-label="Swap sides"
          onClick={() => {
            setLeftTarget(rightTarget);
            setRightTarget(leftTarget);
          }}
        >
          ⇄
        </button>
        <SideCard side={right} roleLabel="Right side" onClick={() => setPicking('right')} />
      </div>

      {verdict && (
        <p className="cmp-verdict">
          {verdict}
          {sampleNote ? <span className="muted"> ({sampleNote})</span> : null}
        </p>
      )}

      <div className="cmp-block">
        <div className="cmp-block-head">
          <span>Where the strokes differed</span>
          <small>
            {left.short} vs {right.short}
          </small>
        </div>
        <div className="cmp-bands">
          {bandRows.map((row) => {
            const pct = Math.min(100, (Math.abs(row.delta) / maxBandDelta) * 100);
            const flat = Math.abs(row.delta) < 0.05;
            return (
              <div key={row.key} className="cmp-band">
                <span className="cmp-band-name">{row.label}</span>
                <span className="cmp-band-nums num">
                  {signed(row.a, 1)} / {signed(row.b, 1)}
                </span>
                <span className="cmp-divbar" aria-hidden="true">
                  <span className="cmp-div-l">{!flat && row.delta < 0 && <i style={{ width: `${pct}%` }} />}</span>
                  <span className="cmp-div-mid" />
                  <span className="cmp-div-r">{!flat && row.delta > 0 && <i style={{ width: `${pct}%` }} />}</span>
                </span>
                <b className={`cmp-band-diff num ${flat ? '' : row.delta > 0 ? 'pos' : 'neg'}`}>
                  {flat ? '=' : signed(row.delta, 1)}
                </b>
              </div>
            );
          })}
        </div>
      </div>

      <div className="cmp-block">
        <div className="cmp-block-head">
          <span>By the numbers</span>
          <small>Diff</small>
        </div>
        <div className="cmp-table">
          <div className="cmp-tr cmp-th" aria-hidden="true">
            <span />
            <span>{left.short}</span>
            <span>{right.short}</span>
            <span>Diff</span>
          </div>
          {METRICS.map((m) => {
            const a = m.get(left);
            const b = m.get(right);
            if (a === null || b === null) return null;
            const delta = a - b;
            const flat = Math.abs(delta) < 0.04;
            const better = m.lowerBetter ? delta < 0 : delta > 0;
            return (
              <div key={m.k} className="cmp-tr">
                <span className="cmp-k">{m.k}</span>
                <span className="num">{m.fmt(a, !!left.single && !left.scaled)}</span>
                <span className="num muted">{m.fmt(b, !!right.single && !right.scaled)}</span>
                <span className={`num cmp-d ${flat ? 'muted' : better ? 'pos' : 'neg'}`}>
                  {flat ? '=' : `${delta > 0 ? '+' : '−'}${m.dfmt(Math.abs(delta))}`}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {holeDiffs.length > 0 && left.single && right.single && (
        <div className="cmp-block">
          <button
            type="button"
            className="cmp-holes-toggle"
            aria-expanded={holesOpen}
            onClick={() => setHolesOpen(!holesOpen)}
          >
            <span>Hole by hole at {shortCourse(left.single.course)}</span>
            <small>{holesOpen ? 'Hide' : `${holeDiffs.length} holes ›`}</small>
          </button>
          {holesOpen && (
            <div className="cmp-holes">
              <div className="cmp-hr cmp-hh" aria-hidden="true">
                <span>#</span>
                <span>Par</span>
                <span>{left.short}</span>
                <span>{right.short}</span>
                <span>SG diff</span>
              </div>
              {holeDiffs.map((h) => {
                const flat = h.diff === null || Math.abs(h.diff) < 0.05;
                return (
                  <div key={h.hole} className="cmp-hr">
                    <span className="num cmp-hn">{h.hole}</span>
                    <span className="num muted">{h.par ?? ''}</span>
                    <span className="num">
                      {h.aScore ?? '--'} <small>({h.aPutts}p)</small>
                    </span>
                    <span className="num muted">
                      {h.bScore ?? '--'} <small>({h.bPutts}p)</small>
                    </span>
                    <span className={`num cmp-d ${flat ? 'muted' : h.diff! > 0 ? 'pos' : 'neg'}`}>
                      {h.diff === null ? '--' : flat ? '=' : signed(h.diff, 2)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {anyScaled && (
        <p className="small muted" style={{ marginTop: 8 }}>
          Short rounds are scaled to 18 holes so both sides compare like for like.
        </p>
      )}

      {picking && (
        <ComparePickerSheet
          title={picking === 'left' ? 'Pick first side' : 'Compare against'}
          current={picking === 'left' ? leftTarget : rightTarget}
          other={picking === 'left' ? right : left}
          rounds={rounds}
          baseline={baseline}
          putters={putters}
          onPick={(t) => {
            if (picking === 'left') setLeftTarget(t);
            else setRightTarget(t);
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      )}
    </section>
  );
}

function SideCard({ side, roleLabel, onClick }: { side: CompareSide; roleLabel: string; onClick: () => void }) {
  return (
    <button type="button" className="cmp-card" aria-label={`${roleLabel}: ${side.title}`} onClick={onClick}>
      <span className="cmp-card-top">
        <span className="cmp-card-title">{side.title}</span>
        <span className="cmp-card-chev" aria-hidden="true">
          ▾
        </span>
      </span>
      <span className="cmp-card-sub">{side.sub}</span>
      <span className="cmp-card-nums">
        {side.score !== null && (
          <b className="num">{side.single && !side.scaled ? Math.round(side.score) : side.score.toFixed(1)}</b>
        )}
        {side.sg !== null && (
          <em className={`num ${side.sg >= 0 ? 'pos' : 'neg'}`}>{signed(side.sg, 2)} SG</em>
        )}
      </span>
    </button>
  );
}

function ComparePickerSheet({
  title,
  current,
  other,
  rounds,
  baseline,
  putters,
  onPick,
  onClose,
}: {
  title: string;
  current: CompareTarget;
  other: CompareSide;
  rounds: Round[];
  baseline: [number, number][];
  putters: Putter[];
  onPick: (t: CompareTarget) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const curKey = targetKey(current);
  const putterMap = useMemo(() => new Map(putters.map((p) => [p.id, p.name])), [putters]);

  const benchmarks = useMemo(() => {
    const list: { target: CompareTarget; label: string; sub: string }[] = [
      { target: { kind: 'avg' }, label: 'My average', sub: `All ${rounds.length} rounds` },
    ];
    if (rounds.length >= 6) {
      list.push({ target: { kind: 'last5' }, label: 'Last 5 rounds', sub: 'Recent form' });
    }
    list.push({ target: { kind: 'best' }, label: 'Best putting round', sub: 'Highest strokes gained' });

    if (other.single?.course) {
      const key = courseKey(other.single.course);
      const n = rounds.filter((r) => courseKey(r.course ?? '') === key).length;
      if (n >= 2) {
        const name = shortCourse(other.single.course);
        list.push({ target: { kind: 'course', key, label: `${name} avg` }, label: `${name} average`, sub: `${n} rounds` });
      }
    }

    const putterCounts = new Map<string, number>();
    for (const r of rounds) {
      if (r.putterId) putterCounts.set(r.putterId, (putterCounts.get(r.putterId) ?? 0) + 1);
    }
    if (putterCounts.size >= 2) {
      for (const [id, count] of putterCounts) {
        const name = putterMap.get(id);
        if (name) {
          list.push({
            target: { kind: 'putter', id, label: name },
            label: name,
            sub: `${count} ${count === 1 ? 'round' : 'rounds'}`,
          });
        }
      }
    }
    return list;
  }, [rounds, other.single, putterMap]);

  const roundItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rounds
      .map((r) => {
        const s = roundStats(r, baseline);
        const pName = putterMap.get(r.putterId) ?? '';
        const course = shortCourse(r.course) || 'Course not named';
        const date = fmtDate(r.date);
        const holes = holesPlayed(r) || r.holes.length;
        return { r, s, pName, course, date, holes };
      })
      .filter((x) => {
        if (!q) return true;
        return (
          x.course.toLowerCase().includes(q) ||
          x.date.toLowerCase().includes(q) ||
          x.pName.toLowerCase().includes(q) ||
          String(x.r.score ?? '').includes(q)
        );
      });
  }, [rounds, baseline, putterMap, query]);

  return (
    <Sheet title={title} onClose={onClose}>
      <div className="cmp-sheet">
        <input
          type="search"
          className="cmp-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search course, date, score, or putter"
          aria-label="Search rounds"
        />

        {!query.trim() && (
          <>
            <p className="cmp-sec-lbl">Benchmarks</p>
            <div className="cmp-bench-grid">
              {benchmarks.map((b) => {
                const on = curKey === targetKey(b.target);
                return (
                  <button
                    key={targetKey(b.target)}
                    type="button"
                    className={on ? 'cmp-bench on' : 'cmp-bench'}
                    onClick={() => onPick(b.target)}
                  >
                    <strong>{b.label}</strong>
                    <small>{b.sub}</small>
                  </button>
                );
              })}
            </div>
          </>
        )}

        <p className="cmp-sec-lbl">Rounds ({roundItems.length})</p>
        <div className="cmp-pick-list">
          {roundItems.map(({ r, s, pName, course, date, holes }) => {
            const t: CompareTarget = { kind: 'round', id: r.id };
            const on = curKey === targetKey(t);
            return (
              <button
                key={r.id}
                type="button"
                className={on ? 'cmp-pick-row on' : 'cmp-pick-row'}
                onClick={() => onPick(t)}
              >
                <span className="cmp-pick-score num">{r.score ?? '--'}</span>
                <span className="cmp-pick-body">
                  <strong>{course}</strong>
                  <small>
                    {date} · {s.totalPutts} putts{holes < 18 ? ` · ${holes}h` : ''}
                    {pName ? ` · ${pName}` : ''}
                  </small>
                </span>
                <span className={`cmp-pick-sg num ${s.sg >= 0 ? 'pos' : 'neg'}`}>
                  {signed(s.sg * roundScale(r), 2)}
                </span>
              </button>
            );
          })}
          {roundItems.length === 0 && <p className="small muted">No rounds match "{query}".</p>}
        </div>
      </div>
    </Sheet>
  );
}
