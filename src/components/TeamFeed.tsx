import { useEffect, useMemo, useState } from 'react';
import { buildFeed, liveNow, reactionsFor, type Post, type Reaction } from '../lib/feed';
import { fmtDate, signed } from '../lib/format';
import { lastLoaded, remember } from '../lib/lastLoaded';
import { loadFeed, setReaction, type PlayerStats, type TeamRound } from '../lib/teams';
import { go } from '../lib/router';
import type { TeamPracticeRow } from '../lib/feed';

const SHOWN = 25;
const DAY = 86_400_000;
/** A make this long or longer is worth calling out as the team's longest. */
const RECORD_MIN = 20;

const parText = (v: number) => (v === 0 ? 'E' : v > 0 ? `+${v}` : String(v));

/**
 * The team, as it happens: who is on the course right now, how the week is going, then every
 * round and practice day, newest first, each with one tap to say nice. Nobody writes a post.
 */
export function TeamFeed({
  members,
  stats,
  me,
}: {
  members: { id: string; name: string; coach: boolean }[];
  stats: PlayerStats[];
  me: string;
}) {
  const [data, setData] = useState<{ rounds: TeamRound[]; practice: TeamPracticeRow[]; reactions: Reaction[] } | null>(
    () => lastLoaded('feed') ?? null,
  );
  const [err, setErr] = useState('');
  useEffect(() => {
    loadFeed()
      .then((d) => setData(remember('feed', d)))
      .catch((e) => setErr(e instanceof Error ? e.message : 'Could not load the feed.'));
  }, []);

  const ids = useMemo(() => members.map((m) => m.id), [members]);
  const players = useMemo(() => members.filter((m) => !m.coach).map((m) => m.id), [members]);
  const names = useMemo(() => new Map(members.map((m) => [m.id, m.id === me ? 'You' : m.name])), [members, me]);
  const live = liveNow(
    stats,
    ids.filter((id) => id !== me),
  );
  const posts = useMemo(
    () =>
      data
        ? buildFeed(
            data.rounds.filter((r) => ids.includes(r.user_id)),
            data.practice.filter((p) => ids.includes(p.user_id)),
            names,
          ).slice(0, SHOWN)
        : [],
    [data, ids, names],
  );
  const week = useMemo(() => {
    if (!data) return null;
    const from = new Date(Date.now() - 7 * DAY).toISOString().slice(0, 10);
    const sets = data.practice.filter((p) => players.includes(p.user_id) && p.played_on >= from);
    return {
      practiced: new Set(sets.map((p) => p.user_id)).size,
      putts: sets.reduce((a, p) => a + p.attempts, 0),
      rounds: data.rounds.filter((r) => players.includes(r.user_id) && r.played_on && r.played_on >= from).length,
    };
  }, [data, players]);
  const teamLongest = useMemo(
    () => posts.reduce((a, p) => (p.kind === 'round' && (p.longest ?? 0) > a ? p.longest! : a), 0),
    [posts],
  );

  const toggle = async (post: string) => {
    if (!data) return;
    const { mine } = reactionsFor(post, data.reactions, me);
    const next = mine
      ? data.reactions.filter((r) => !(r.post === post && r.user_id === me))
      : [...data.reactions, { post, user_id: me }];
    setData({ ...data, reactions: next });
    try {
      await setReaction(post, !mine);
    } catch (e) {
      setData(data);
      setErr(e instanceof Error ? e.message : 'Could not save that.');
    }
  };

  return (
    <section className="tm-feed">
      {live.map((l) => (
        <button key={l.user} className="tm-live" onClick={() => go(`/team/live/${l.user}`)}>
          <span className="tm-live-tag">Live</span>
          <span className="tm-live-main">
            <strong>
              {names.get(l.user)} · hole {l.hole}
            </strong>
            <span>
              {l.putts !== undefined ? `${l.putts} putts thru ${l.thru}` : `${l.thru} ${l.thru === 1 ? 'hole' : 'holes'} logged`}
              {l.toPar !== undefined && l.toPar !== null ? `, ${parText(l.toPar)}` : ''}
              {l.course ? ` · ${l.course}` : ''}
            </span>
          </span>
          <svg width="8" height="14" viewBox="0 0 8 14" aria-hidden="true">
            <path d="M1.5 1.5 6.5 7l-5 5.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      ))}

      {week && (
        <div className="tm-week">
          <p className="tm-label ruled">This week</p>
          <div className="tm-week-nums">
            <span>
              <b className="num">
                {week.practiced} of {players.length}
              </b>
              <small>Practiced</small>
            </span>
            <span>
              <b className="num">{week.putts}</b>
              <small>Practice putts</small>
            </span>
            <span>
              <b className="num">{week.rounds}</b>
              <small>{week.rounds === 1 ? 'Round' : 'Rounds'}</small>
            </span>
          </div>
        </div>
      )}

      {err && <p className="small neg">{err}</p>}
      {!data && !err && <p className="small muted">Loading the feed…</p>}
      {data && !posts.length && (
        <p className="small muted">
          Nothing yet. Every round and practice day your team shares shows up here on its own.
        </p>
      )}

      {posts.map((p) => (
        <FeedCard
          key={p.key}
          post={p}
          me={me}
          record={p.kind === 'round' && p.longest !== null && p.longest >= RECORD_MIN && p.longest === teamLongest}
          react={reactionsFor(p.key, data!.reactions, me)}
          onReact={() => void toggle(p.key)}
        />
      ))}

      {posts.length > 0 && (
        <p className="tm-foot">Every post is made from what was logged. Nobody writes one. One tap to say nice, no comments.</p>
      )}
    </section>
  );
}

function FeedCard({
  post,
  me,
  record,
  react,
  onReact,
}: {
  post: Post;
  me: string;
  record: boolean;
  react: { count: number; mine: boolean };
  onReact: () => void;
}) {
  const own = post.user === me;
  // Your own round opens the full round you logged; anyone else's opens what they shared.
  const href =
    post.kind === 'round'
      ? own
        ? `/round/${post.roundId}`
        : `/team/round/${post.user}/${encodeURIComponent(post.roundId)}`
      : `/team/practice/${post.user}/${post.date}`;
  const open = (e: React.MouseEvent | React.KeyboardEvent) => {
    if ((e.target as HTMLElement).closest('.tm-nice')) return;
    go(href);
  };
  return (
    <article
      className={record ? 'tm-card record' : 'tm-card'}
      role="link"
      tabIndex={0}
      onClick={open}
      onKeyDown={(e) => e.key === 'Enter' && open(e)}
    >
      <header className="tm-card-head">
        <span>{post.headline}</span>
        <time>{fmtDate(post.date)}</time>
      </header>

      {post.kind === 'round' ? (
        <>
          {record ? (
            <div className="tm-card-record">
              <strong>{post.highlight}</strong>
              <span>
                <b className="num">{post.longest} ft</b>
                <small>Longest make on the team</small>
              </span>
            </div>
          ) : (
            post.highlight && <strong className="tm-card-big">{post.highlight}</strong>
          )}
          {!record && (
            <div className="tm-card-nums">
              {post.big.putts !== null && (
                <span>
                  <b className="num">{post.big.putts}</b> putts
                </span>
              )}
              {post.big.three !== null && (
                <span>
                  <b className="num">{post.big.three}</b> three-putts
                </span>
              )}
              {post.big.sg !== null && (
                <span>
                  <b className={post.big.sg >= 0.005 ? 'num pos' : post.big.sg <= -0.005 ? 'num neg' : 'num'}>
                    {signed(post.big.sg)}
                  </b>{' '}
                  gained
                </span>
              )}
            </div>
          )}
        </>
      ) : (
        <>
          {post.test && (
            <p className="tm-card-test">
              <b className="num">
                {post.test.made} of {post.test.attempts}
              </b>
              <span>
                on the weekly test
                {post.testChange ? `, ${post.testChange > 0 ? 'up' : 'down'} ${Math.abs(post.testChange)}` : ''}
              </span>
            </p>
          )}
          {post.sets.length > 0 && (
            <p className="tm-card-sets">
              {post.sets
                .slice(0, 4)
                .map((s) => (s.attempts ? `${s.title} ${s.made}/${s.attempts}` : s.title))
                .join(' · ')}
              {post.sets.length > 4 ? ` · ${post.sets.length - 4} more` : ''}
            </p>
          )}
        </>
      )}

      <footer className="tm-card-foot">
        <button
          className="tm-nice"
          aria-pressed={react.mine}
          onClick={(e) => {
            e.stopPropagation();
            onReact();
          }}
        >
          Nice{react.count ? ` · ${react.count}` : ''}
        </button>
        <span className="tm-card-open" aria-hidden="true">
          {post.kind === 'round' ? 'Round' : 'Practice'} ›
        </span>
      </footer>
    </article>
  );
}
