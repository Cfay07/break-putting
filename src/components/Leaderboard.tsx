import { useEffect, useMemo, useState } from 'react';
import { BOARDS, WINDOWS, board as rankBoard, type BoardRow, type Window } from '../lib/board';
import type { TeamPracticeRow } from '../lib/feed';
import { lastLoaded, remember } from '../lib/lastLoaded';
import { loadBoard, type TeamRound } from '../lib/teams';

const SINCE: Record<Window, string> = { week: 'in 7 days', month: 'in 30 days', season: 'this season', all: 'yet' };

/**
 * The team, ranked. Pick what to rank on and over how long; the leader gets the big card, every
 * row says what its number stands on, and arrows show who moved since the window before.
 */
export function Leaderboard({
  players,
  me,
  onOpen,
}: {
  players: { id: string; name: string; live: boolean }[];
  me: string;
  onOpen: (user: string) => void;
}) {
  const [data, setData] = useState<{ rounds: TeamRound[]; practice: TeamPracticeRow[] } | null>(
    () => lastLoaded('board') ?? null,
  );
  const [err, setErr] = useState('');
  const [key, setKey] = useState(BOARDS[0].key);
  const [win, setWin] = useState<Window>('month');

  useEffect(() => {
    loadBoard()
      .then((d) => setData(remember('board', d)))
      .catch((e) => setErr(e instanceof Error ? e.message : 'Could not load the leaderboard.'));
  }, []);

  const def = BOARDS.find((b) => b.key === key)!;
  const ids = useMemo(() => players.map((p) => p.id), [players]);
  const rows = useMemo(
    () => (data ? rankBoard(def, ids, data.rounds, data.practice, win, false) : []),
    [data, def, ids, win],
  );
  const name = (id: string) => (id === me ? 'You' : (players.find((p) => p.id === id)?.name ?? 'A teammate'));
  const live = (id: string) => players.find((p) => p.id === id)?.live ?? false;
  const tied = (r: BoardRow) => rows.filter((x) => x.place === r.place).length > 1;

  const leader = rows[0]?.place === 1 && rows[0].value ? rows[0] : null;
  const rest = leader ? rows.slice(1) : rows;
  const moveText = (m: number | null) =>
    !m ? '' : ` · ${m > 0 ? 'up' : 'down'} ${Math.abs(m)} ${Math.abs(m) === 1 ? 'place' : 'places'}`;
  const nothing = (r: BoardRow) =>
    r.empty
      ? def.kind === 'rounds'
        ? `no rounds ${SINCE[win]}`
        : def.key === 'test'
          ? `no test ${SINCE[win]}`
          : `no practice ${SINCE[win]}`
      : def.key === 'time'
        ? 'no timed sets yet'
        : 'not enough to rank yet';

  return (
    <section className="tm-board">
      <p className="tm-label">Rank by</p>
      <div className="tm-chips" role="group" aria-label="Rank by">
        {BOARDS.map((b) => (
          <button key={b.key} aria-pressed={b.key === key} onClick={() => setKey(b.key)}>
            {b.label}
          </button>
        ))}
      </div>
      <div className="tm-wins" role="group" aria-label="Over how long">
        {WINDOWS.map((w) => (
          <button key={w.key} aria-pressed={win === w.key} onClick={() => setWin(w.key)}>
            {w.label}
          </button>
        ))}
      </div>

      {err && <p className="small neg">{err}</p>}
      {!data && !err && <p className="small muted">Loading the leaderboard…</p>}

      {leader && (
        <button className="tm-leader" onClick={() => onOpen(leader.user)}>
          <span className="tm-leader-l">
            <small>{tied(leader) ? 'Tied for the lead' : 'Leads the team'}</small>
            <strong>
              {name(leader.user)}
              {live(leader.user) && <i className="tm-live-dot" aria-label="playing now" />}
            </strong>
            <span>
              {leader.value!.n}
              {moveText(leader.moved)}
            </span>
          </span>
          <span className="tm-leader-r">
            <b className="num">{def.fmt(leader.value!.v)}</b>
            <small>{def.unit}</small>
          </span>
        </button>
      )}

      {data && (
        <div className="tm-rows">
          {rest.map((r) => (
            <button
              key={r.user}
              className={`tm-row${r.user === me ? ' me' : ''}${r.place === null ? ' off' : ''}`}
              onClick={() => onOpen(r.user)}
            >
              <span className="tm-place num">{r.place === null ? '' : tied(r) ? `T${r.place}` : r.place}</span>
              <span className="tm-move">
                {r.moved ? (
                  <span className={r.moved > 0 ? 'up' : 'down'}>
                    {r.moved > 0 ? '▲' : '▼'}
                    {Math.abs(r.moved)}
                  </span>
                ) : null}
              </span>
              <span className="tm-who">
                <strong>
                  {name(r.user)}
                  {live(r.user) && <i className="tm-live-dot" aria-label="playing now" />}
                </strong>
                <small>{r.value ? r.value.n : nothing(r)}</small>
              </span>
              {r.value ? (
                <b className="tm-val num">{def.fmt(r.value.v)}</b>
              ) : (
                <span className="tm-unranked">Not ranked</span>
              )}
            </button>
          ))}
        </div>
      )}
      {data && (
        <p className="tm-foot">
          {def.says} {win === 'season' && 'Since August 1.'}
          {win !== 'season' && `Arrows are places moved since the ${win === 'week' ? '7' : '30'} days before.`}
          {def.kind === 'rounds' && ' A rate needs eight tries behind it.'}
        </p>
      )}
    </section>
  );
}
