import { useEffect, useMemo, useState } from 'react';
import { weeklyCrown } from '../lib/board';
import { playerWeeks, teamLeak } from '../lib/coach';
import { fmtDate, signed } from '../lib/format';
import { isLive } from '../lib/feed';
import { FOCUS, findFocus } from '../lib/starters';
import { lastLoaded, remember } from '../lib/lastLoaded';
import { loadCoach, setFocus, type Focus, type PlayerStats, type TeamRound } from '../lib/teams';
import { DEFAULT_BASELINE } from '../lib/types';
import type { TeamPracticeRow } from '../lib/feed';
import { Sheet } from './Sheet';

const QUIET_DAYS = 7;

/**
 * Everything a coach needs from one screen, and nothing for them to log: where the team loses
 * strokes, one tap to make that the week's practice, and who is doing the work.
 */
export function CoachView({
  team,
  players,
  stats,
}: {
  team: { id: string; name: string };
  players: { id: string; name: string }[];
  stats: PlayerStats[];
}) {
  const [data, setData] = useState<{ rounds: TeamRound[]; practice: TeamPracticeRow[]; focus: Focus | null } | null>(
    () => lastLoaded(`coach:${team.id}`) ?? null,
  );
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    loadCoach(team.id)
      .then((d) => setData(remember(`coach:${team.id}`, d)))
      .catch((e) => setErr(e instanceof Error ? e.message : 'Could not load the team.'));
  }, [team.id]);

  const ids = useMemo(() => players.map((p) => p.id), [players]);
  const leak = useMemo(() => (data ? teamLeak(data.rounds, ids, DEFAULT_BASELINE) : null), [data, ids]);
  const weeks = useMemo(
    () => (data ? playerWeeks(ids, data.rounds, data.practice, stats, data.focus) : []),
    [data, ids, stats],
  );

  if (err) return <p className="small neg">{err}</p>;
  if (!data) return <p className="small muted">Loading the team…</p>;

  const name = (id: string) => players.find((p) => p.id === id)?.name ?? 'A player';
  const focus = findFocus(data.focus?.session);
  const suggested = leak ? FOCUS.find((f) => f.band === leak.worst.key)! : null;
  const did = weeks.filter((w) => w.didFocus);
  const activeCount = weeks.filter((w) => w.rounds > 0 || w.sets > 0).length;
  const crown = weeklyCrown(ids, data.rounds, data.practice);
  const leakRounds = data.rounds.filter((r) => ids.includes(r.user_id) && r.played_on);
  const span = leakRounds.length
    ? `${fmtDate(leakRounds[leakRounds.length - 1].played_on!)} to ${fmtDate(leakRounds[0].played_on!)}`
    : '';

  const pick = async (session: string) => {
    setBusy(true);
    setErr('');
    try {
      await setFocus(team.id, session);
      setData({ ...data, focus: { team_id: team.id, session, set_at: new Date().toISOString() } });
      setPicking(false);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not set the week.');
    } finally {
      setBusy(false);
    }
  };

  const live = (id: string) => {
    const st = stats.find((x) => x.user_id === id);
    return isLive(st?.live, st?.updated_at);
  };
  const maxLoss = leak ? Math.max(...leak.bands.map((b) => Math.abs(b.per18)), 0.01) : 1;

  return (
    <section className="tm-coach">
      <div className="tm-digest">
        <div className="tm-crown-top">
          <span>Weekly coach digest</span>
          <small>Auto-updated</small>
        </div>
        <div className="tm-digest-rows">
          <div>
            <span>Active this week</span>
            <b className="num">
              {activeCount} of {players.length} players
            </b>
          </div>
          {leak && (
            <div>
              <span>#1 team leak</span>
              <b className="num neg">
                {leak.worst.label} ({signed(leak.worst.per18, 1)} / rd)
              </b>
            </div>
          )}
          {crown.leader && (
            <div>
              <span>Weekly crown ({crown.def.label})</span>
              <b>
                {name(crown.leader.user)} · {crown.leader.formatted}
              </b>
            </div>
          )}
        </div>
        {suggested && focus?.id !== suggested.id && (
          <button
            className="btn btn-primary btn-wide"
            style={{ marginTop: 10 }}
            disabled={busy}
            onClick={() => void pick(suggested.id)}
          >
            Assign {suggested.name} · 15 min
          </button>
        )}
      </div>

      <p className="tm-label">Where the team loses strokes</p>
      {leak ? (
        <>
          <h2 className="tm-coach-leak">{leak.worst.label.replace('ft', 'feet')}</h2>
          <p className="tm-coach-sub">
            {Math.abs(leak.worst.per18).toFixed(1)} strokes a round against tour averages.
            {leak.players > 1 && ` ${leak.sharing} of ${leak.players} players have it as their biggest leak.`}
          </p>
          <div className="tm-bands">
            {leak.bands.map((b) => {
              const worst = b.key === leak.worst.key;
              return (
                <div key={b.key} className={worst ? 'tm-band worst' : 'tm-band'}>
                  <span>{b.label}</span>
                  <i>
                    <em style={{ width: `${(Math.max(0, -b.per18) / maxLoss) * 100}%` }} />
                  </i>
                  <b className={b.per18 <= -0.05 && worst ? 'num neg' : b.per18 >= 0.05 ? 'num pos' : 'num'}>
                    {signed(b.per18, 1)}
                  </b>
                </div>
              );
            })}
            <p className="tm-bands-note">
              Strokes per 18 holes by where the first putt started. {leak.rounds} rounds{span ? `, ${span}` : ''}.
            </p>
          </div>
        </>
      ) : (
        <p className="small muted">
          Shows once the team has shared two rounds with putt lengths. Every round a player shares counts.
        </p>
      )}

      <p className="tm-label tm-gap">This week&apos;s practice</p>
      <div className={focus ? 'tm-focus set' : 'tm-focus'}>
        {focus ? (
          <>
            <div className="tm-focus-top">
              <strong>{focus.name}</strong>
              <time>Set {fmtDate(data.focus!.set_at.slice(0, 10))}</time>
            </div>
            <p className="tm-focus-sub">
              15 minutes, three drills, fitted to each player&apos;s room. It sits at the top of everyone&apos;s Practice.
            </p>
            <div className="tm-focus-bar">
              <i>
                <em style={{ width: `${players.length ? (did.length / players.length) * 100 : 0}%` }} />
              </i>
              <b className="num">
                {did.length} of {players.length} done
              </b>
            </div>
            <p className="tm-focus-who">
              {did.length ? did.map((w) => name(w.user)).join(', ') : 'Nobody has run it yet.'}
            </p>
          </>
        ) : (
          <p className="tm-focus-sub" style={{ marginTop: 0 }}>
            Nothing set. Pick one and every player sees it first thing on Practice.
          </p>
        )}
        {suggested && focus?.id !== suggested.id && (
          <button className="btn btn-primary btn-wide" disabled={busy} onClick={() => void pick(suggested.id)}>
            Make it this week&apos;s practice
          </button>
        )}
        <button className="btn btn-wide" onClick={() => setPicking(true)}>
          {focus ? 'Change it' : 'Pick a session'}
        </button>
      </div>

      <p className="tm-label tm-gap ruled">Players · last 7 days</p>
      <div className="tm-ptable">
        <div className="tm-prow head">
          <span />
          <span>Rounds</span>
          <span>Putts</span>
          <span>Test</span>
          <span>Trend</span>
        </div>
        {weeks
          .slice()
          .sort((a, b) => {
            const qa = a.quiet === null || a.quiet >= QUIET_DAYS ? 1 : 0;
            const qb = b.quiet === null || b.quiet >= QUIET_DAYS ? 1 : 0;
            return qa - qb || b.putts - a.putts || b.rounds - a.rounds || name(a.user).localeCompare(name(b.user));
          })
          .map((w) => {
            const quiet = w.quiet === null || w.quiet >= QUIET_DAYS;
            return (
              <div key={w.user} className={quiet ? 'tm-prow quiet' : 'tm-prow'}>
                <span className="tm-pname">
                  <strong>
                    {name(w.user)}
                    {live(w.user) && (
                      <small className="tm-oncourse">
                        <i className="tm-live-dot" /> on the course
                      </small>
                    )}
                  </strong>
                  {w.quiet === null ? <small>Nothing logged yet</small> : quiet ? <small>Quiet {w.quiet} days</small> : null}
                </span>
                <span className="num">{w.rounds || '·'}</span>
                <span className="num">{w.putts || '·'}</span>
                <span className="num">{w.test ? `${w.test.made}/${w.test.attempts}` : '·'}</span>
                <span
                  className={
                    w.trend === null || Math.abs(w.trend) < 0.05 ? 'num' : w.trend > 0 ? 'num pos' : 'num neg'
                  }
                >
                  {w.trend === null ? '·' : signed(w.trend, 1)}
                </span>
              </div>
            );
          })}
      </div>
      <p className="tm-foot">
        Test is each player&apos;s newest weekly test. Trend is strokes gained per round, last 30 days against their
        season. Nothing here is logged by the coach.
      </p>

      {picking && (
        <Sheet title="This week's practice" onClose={() => setPicking(false)}>
          <p className="small muted" style={{ margin: '0 0 8px' }}>
            Fifteen minutes, three drills, fitted to each player's room.
          </p>
          <div className="menu">
            {FOCUS.map((f) => (
              <button key={f.id} aria-current={f.id === focus?.id} disabled={busy} onClick={() => void pick(f.id)}>
                <span className="menu-row">
                  {f.name}
                  {f.id === suggested?.id && <small className="muted"> · the team's leak</small>}
                </span>
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </section>
  );
}
