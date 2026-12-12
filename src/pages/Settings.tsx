import { BASELINE_PRESETS, baselineFullName, detectBaselinePreset, fitPersonalBaseline } from '../lib/baselines';
import { BUILT_IN_COURSES } from '../lib/builtInCourses';
import { loadImage } from '../lib/avatar';
import { AvatarCrop } from '../components/AvatarCrop';
import { canPromptInstall, isIOS, justInstalled, onHomeScreen, promptInstall, refreshApp, subscribeInstall } from '../lib/install';
import { dedupeCourses } from '../lib/courses';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { go } from '../lib/router';
import { Account } from '../components/Account';
import { ConfirmButton } from '../components/ConfirmButton';
import { NameField } from '../components/NameField';
import { OldRoundImport } from '../components/OldRoundImport';
import { PracticeImport } from '../components/PracticeImport';
import { Sheet } from '../components/Sheet';
import { accountName, currentSession, saveSharing, type Sharing } from '../lib/cloud';
import { loadTeams, sharing, type TeamView } from '../lib/teams';
import { lastLoaded, remember } from '../lib/lastLoaded';
import { levelOf } from '../lib/level';
import { holesWithoutThree } from '../lib/runs';
import { weeklyActivityStreak } from '../lib/practiceProof';
import { PutterTag } from '../components/PutterTag';
import { fmtDate, today } from '../lib/format';
import { newId } from '../lib/storage';
import { lastSyncedAt } from '../lib/sync';
import { useApp } from '../lib/store';
import { planRestore } from '../lib/restore';
import { DEFAULT_BASELINE, type AppState } from '../lib/types';
import { lightWhileLogging, setLightWhileLogging, setThemeChoice, themeChoice, type ThemeChoice } from '../lib/theme';

type Open =
  | { k: 'name' | 'account' | 'addPutter' | 'practice' | 'oldRound' | 'baseline' }
  | { k: 'putter'; id: string }
  | { k: 'course'; id: string };

const THEMES: { v: ThemeChoice; label: string; note: string }[] = [
  { v: 'system', label: 'Match phone', note: 'Follows your phone. If it goes dark at night, so does BREAK!' },
  { v: 'light', label: 'Light', note: 'Always light. Easiest to read in sun on the course.' },
  { v: 'dark', label: 'Dark', note: 'Always dark.' },
];

function Appearance() {
  const [choice, setChoice] = useState(themeChoice);
  const [lightTrack, setLightTrack] = useState(lightWhileLogging);
  const pick = (v: ThemeChoice) => {
    setThemeChoice(v);
    setChoice(v);
  };
  const toggleLightTrack = () => {
    const next = !lightTrack;
    setLightWhileLogging(next);
    setLightTrack(next);
  };
  return (
    <>
      <h2>Appearance</h2>
      <div className="seg seg-quiet" role="group" aria-label="Appearance">
        {THEMES.map((t) => (
          <button key={t.v} type="button" aria-pressed={choice === t.v} onClick={() => pick(t.v)}>
            {t.label}
          </button>
        ))}
      </div>
      <p className="small muted set-theme-note">{THEMES.find((t) => t.v === choice)!.note}</p>
      {choice !== 'light' && (
        <div className="list" style={{ marginTop: 10 }}>
          <Row
            title="Light while logging"
            sub="Switches to Light from the moment you start a round until it's done, so you can read it in direct sun."
            end={
              <button
                type="button"
                role="switch"
                aria-checked={lightTrack}
                aria-label="Light while logging"
                className="switch"
                onClick={toggleLightTrack}
              />
            }
          />
        </div>
      )}
    </>
  );
}

function Row({
  title,
  sub,
  end,
  onClick,
}: {
  title: ReactNode;
  sub?: ReactNode;
  end?: ReactNode;
  onClick?: () => void;
}) {
  const inner = (
    <>
      <span className="list-main">
        <span className="list-title">{title}</span>
        {sub && <span className="list-sub">{sub}</span>}
      </span>
      {end ??
        (onClick && (
          <span className="list-chev" aria-hidden="true">
            ›
          </span>
        ))}
    </>
  );
  return onClick ? (
    <button type="button" className="list-row" onClick={onClick}>
      {inner}
    </button>
  ) : (
    <div className="list-row">{inner}</div>
  );
}

function syncedText(): string {
  const at = lastSyncedAt();
  if (!at) return 'Not synced yet';
  const mins = Math.round((Date.now() - new Date(at).getTime()) / 60000);
  if (mins < 1) return 'Synced just now';
  if (mins < 60) return `Synced ${mins} min ago`;
  if (mins < 60 * 24) return `Synced ${Math.round(mins / 60)} hr ago`;
  return `Synced ${fmtDate(at.slice(0, 10))}`;
}

/**
 * Deleting a putter never deletes putting. Its rounds and practice sets move to the putter you
 * pick first, so the per-putter splits stay true; one with nothing logged just goes.
 */
function PutterDelete({ id, onDone }: { id: string; onDone: () => void }) {
  const { state, dispatch } = useApp();
  const [moveTo, setMoveTo] = useState('');
  const rounds = state.rounds.filter((r) => r.putterId === id).length;
  const others = state.putters.filter((p) => p.id !== id);
  if (rounds > 0 && others.length === 0) {
    return (
      <p className="small" style={{ margin: 0 }}>
        {rounds} {rounds === 1 ? 'round was' : 'rounds were'} putted with this one. Add the putter they belong to first,
        then delete this one.
      </p>
    );
  }
  return (
    <>
      {rounds > 0 && (
        <>
          <p className="small" style={{ margin: '0 0 8px' }}>
            Its {rounds} {rounds === 1 ? 'round moves' : 'rounds move'} to:
          </p>
          <div className="chips chips-sm">
            {others.map((o) => (
              <button key={o.id} className={moveTo === o.id ? 'chip chip-sel' : 'chip'} onClick={() => setMoveTo(o.id)}>
                {o.name}
              </button>
            ))}
          </div>
        </>
      )}
      <ConfirmButton
        label="Delete putter"
        confirmLabel="Tap again to delete"
        className="btn btn-danger btn-wide"
        style={{ marginTop: 12, ...(rounds > 0 && !moveTo ? { opacity: 0.4, pointerEvents: 'none' } : {}) }}
        onConfirm={() => {
          dispatch({ t: 'deletePutter', id, moveTo: rounds > 0 ? moveTo : undefined });
          onDone();
        }}
      />
    </>
  );
}

function PutterSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { state, dispatch } = useApp();
  const [deleting, setDeleting] = useState(false);
  const p = state.putters.find((x) => x.id === id);
  if (!p) return null;
  return (
    <Sheet title={p.name || 'Putter'} onClose={onClose}>
      <div className="field-label" style={{ marginTop: 0 }}>
        Name
      </div>
      <input
        type="text"
        aria-label="putter name"
        value={p.name}
        onChange={(e) => dispatch({ t: 'renamePutter', id: p.id, name: e.target.value })}
      />
      <div className="btn-row" style={{ marginTop: 14 }}>
        {!p.active && !p.retired && (
          <button className="btn" onClick={() => dispatch({ t: 'setActivePutter', id: p.id })}>
            Put in the bag
          </button>
        )}
        <button className="btn" onClick={() => dispatch({ t: 'retirePutter', id: p.id, retired: !p.retired })}>
          {p.retired ? 'Unretire' : 'Retire'}
        </button>
      </div>
      <div style={{ marginTop: 20 }}>
        {deleting ? (
          <PutterDelete id={p.id} onDone={onClose} />
        ) : (
          <button className="text-btn text-danger" onClick={() => setDeleting(true)}>
            Delete this putter
          </button>
        )}
      </div>
    </Sheet>
  );
}

function AddPutterSheet({ onClose }: { onClose: () => void }) {
  const { dispatch } = useApp();
  const [name, setName] = useState('');
  const add = () => {
    dispatch({ t: 'addPutter', id: newId(), name });
    onClose();
  };
  return (
    <Sheet title="Add a putter" onClose={onClose}>
      <input type="text" value={name} placeholder="Cobra Stingray" onChange={(e) => setName(e.target.value)} />
      <button className="btn btn-primary btn-wide" style={{ marginTop: 12 }} disabled={!name.trim()} onClick={add}>
        Add putter
      </button>
    </Sheet>
  );
}

function BaselineSheet({ onClose }: { onClose: () => void }) {
  const { state, dispatch } = useApp();
  const activeKey = detectBaselinePreset(state.baseline);
  const personal = fitPersonalBaseline(state.rounds);
  const activeNote =
    activeKey === 'custom'
      ? 'Custom or personal table. Every Strokes Gained figure in BREAK! compares against these numbers.'
      : BASELINE_PRESETS.find((p) => p.key === activeKey)!.note;
  return (
    <Sheet title="Expected putts baseline" onClose={onClose}>
      <div className="seg seg-quiet" role="group" aria-label="Baseline preset">
        {BASELINE_PRESETS.map((p) => (
          <button
            key={p.key}
            type="button"
            aria-pressed={activeKey === p.key}
            onClick={() => dispatch({ t: 'setBaseline', baseline: p.table })}
          >
            {p.key === 'college' ? 'College' : p.key === 'five' ? '5 Hcp' : p.label}
          </button>
        ))}
        {personal && (
          <button
            type="button"
            aria-pressed={activeKey === 'custom'}
            onClick={() => dispatch({ t: 'setBaseline', baseline: personal })}
          >
            My usual
          </button>
        )}
      </div>
      <p className="small muted" style={{ margin: '8px 0 12px' }}>
        {activeNote}
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Feet</th>
              <th>Expected putts</th>
            </tr>
          </thead>
          <tbody>
            {state.baseline.map(([feet, exp], i) => (
              <tr key={feet}>
                <td>{feet}</td>
                <td>
                  <input
                    type="number"
                    step="0.01"
                    value={exp}
                    className="baseline-input"
                    onChange={(e) => {
                      const next = state.baseline.map(
                        (row, j) => (j === i ? [row[0], Number(e.target.value)] : row) as [number, number],
                      );
                      dispatch({ t: 'setBaseline', baseline: next });
                    }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        className="btn btn-wide"
        style={{ marginTop: 10 }}
        onClick={() => dispatch({ t: 'setBaseline', baseline: DEFAULT_BASELINE })}
      >
        Reset to PGA Tour
      </button>
    </Sheet>
  );
}

function CourseSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { state, dispatch } = useApp();
  const c = state.courses.find((x) => x.id === id);
  if (!c) return null;
  const tees = [...new Set(c.tees.map((t) => t.name))];
  return (
    <Sheet title={c.name} onClose={onClose}>
      {c.place && (
        <p className="small muted" style={{ marginTop: 0 }}>
          {c.place}
        </p>
      )}
      {tees.length > 0 && (
        <>
          <div className="field-label">Tees</div>
          <p style={{ margin: 0 }}>{tees.join(', ')}</p>
        </>
      )}
      <ConfirmButton
        className="btn btn-danger btn-wide"
        style={{ marginTop: 20 }}
        label="Remove course"
        confirmLabel="Tap again to remove"
        onConfirm={() => {
          dispatch({ t: 'deleteCourse', id: c.id });
          onClose();
        }}
      />
      <p className="small muted">Rounds played there keep their scores and pars.</p>
    </Sheet>
  );
}

export function Settings() {
  const { state, dispatch } = useApp();
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [restoreNote, setRestoreNote] = useState('');
  const [pending, setPending] = useState<{ state: AppState; rounds: number; fresh: number; kept: number } | null>(null);
  const session = currentSession();
  const [teams, setTeams] = useState(() => lastLoaded<TeamView>('teams'));
  useEffect(() => {
    if (session && !teams) loadTeams().then((v) => setTeams(remember('teams', v))).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [share, setShare] = useState<Sharing>(sharing);
  const [shareErr, setShareErr] = useState('');
  const flip = (next: Sharing) => {
    const before = share;
    setShare(next);
    setShareErr('');
    saveSharing(next).catch((e: unknown) => {
      setShare(before);
      setShareErr(e instanceof Error ? e.message : 'Could not save that.');
    });
  };

  const backUp = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `break-backup-${today()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const readBackup = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as AppState;
      if (!Array.isArray(parsed.rounds) || !Array.isArray(parsed.putters)) {
        setRestoreNote('That file is not a BREAK! backup.');
        return;
      }
      const incoming = { ...parsed, baseline: parsed.baseline ?? DEFAULT_BASELINE };
      const plan = planRestore(state.rounds, incoming.rounds);
      setPending({ state: incoming, rounds: incoming.rounds.length, fresh: plan.fresh.length, kept: plan.kept.length });
      setRestoreNote('');
    } catch {
      setRestoreNote('Could not read that file.');
    }
  };

  const putters = state.putters
    .slice()
    .sort((a, b) => Number(a.retired) - Number(b.retired) || Number(b.active) - Number(a.active));
  const newest = state.rounds.length ? state.rounds.reduce((a, b) => (a.date > b.date ? a : b)).date : null;
  const teamName = teams?.teams.length
    ? (teams.teams.find((t) => teams.members.some((m) => m.team_id === t.id && m.user_id === session?.userId && m.starred)) ??
        teams.teams[0]).name
    : null;

  return (
    <div className="set-page">
      {!onHomeScreen() && <InstallCard />}
      {session ? (
        <Profile onEdit={() => setOpen({ k: 'name' })} team={teamName} />
      ) : (
        <>
          <h2>You</h2>
          <div className="list">
            <Row
              title="Sign in"
              sub="Back up your rounds and sync goals and photo across devices"
              onClick={() => setOpen({ k: 'account' })}
            />
            <Row
              title="Profile photo"
              sub={state.avatar ? 'Change or remove your photo' : 'Add a photo in place of your initials'}
              onClick={() => setOpen({ k: 'name' })}
            />
          </div>
        </>
      )}

      {session && (
        <>
          <h2>Account</h2>
          <div className="list">
            <Row title="Account" end={<RowEnd text={syncedText()} />} onClick={() => setOpen({ k: 'account' })} />
            <Row title="Team" end={<RowEnd text={teamName ?? 'Join one'} />} onClick={() => go('/team')} />
          </div>
        </>
      )}

      <Appearance />

      <h2>Your bag</h2>
      <div className="list">
        {putters.map((p) => {
          const n = state.rounds.filter((r) => r.putterId === p.id && r.finished).length;
          return (
            <Row
              key={p.id}
              title={<PutterTag putterId={p.id} />}
              end={
                p.active ? (
                  <span className="set-inbag">In the bag</span>
                ) : (
                  <span className="set-meta">
                    {n} {n === 1 ? 'round' : 'rounds'}
                    {p.retired ? ' · retired' : ''}
                  </span>
                )
              }
              onClick={() => setOpen({ k: 'putter', id: p.id })}
            />
          );
        })}
        <Row title={<span className="list-add">Add a putter</span>} onClick={() => setOpen({ k: 'addPutter' })} />
      </div>

      <h2>While you play</h2>
      <div className="seg seg-quiet" role="group" aria-label="Logging mode">
        <button
          type="button"
          aria-pressed={!!state.quickTags}
          onClick={() => dispatch({ t: 'setQuickTags', on: true })}
        >
          Fast · 3 sec/green
        </button>
        <button
          type="button"
          aria-pressed={!state.quickTags}
          onClick={() => dispatch({ t: 'setQuickTags', on: false })}
        >
          Full · Every tag
        </button>
      </div>
      <p className="small muted set-theme-note">
        {state.quickTags
          ? 'Distance → Made or 2-putt. A missed makeable putt gives you 1-tap fault chips; every other tag stays optional.'
          : 'Asks for break, slope, read and full stroke tags on every putt.'}
      </p>
      <div className="list" style={{ marginTop: 10 }}>
        <Row
          title="Putts only"
          sub="Skip hole scores after each green when your scorecard already lives in DECADE or on paper."
          end={
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={!!state.puttsOnly}
              aria-label="Putts only"
              onClick={() => dispatch({ t: 'setPuttsOnly', on: !state.puttsOnly })}
            />
          }
        />
      </div>

      {session && (
        <>
          <h2>What your team sees</h2>
          <div className="list">
            <Row
              title="Share my rounds"
              sub="Scores, putts and gained, for teammates and the coach. Off takes back what is already shared."
              end={
                <button
                  type="button"
                  role="switch"
                  className="switch"
                  aria-checked={share.rounds}
                  aria-label="Share my rounds"
                  onClick={() => flip({ rounds: !share.rounds, live: share.rounds ? false : share.live })}
                />
              }
            />
            <Row
              title="Show me live"
              sub={
                share.rounds
                  ? 'Your hole and putts on the team feed while you play.'
                  : 'Needs Share my rounds on first.'
              }
              end={
                <button
                  type="button"
                  role="switch"
                  className="switch"
                  aria-checked={share.live}
                  aria-label="Show me live"
                  disabled={!share.rounds}
                  onClick={() => flip({ ...share, live: !share.live })}
                />
              }
            />
          </div>
          {shareErr && <p className="small neg">{shareErr}</p>}
        </>
      )}

      <h2>This app</h2>
      <div className="list">
        <Row
          title="Refresh BREAK!"
          sub="Loads the newest version. Your rounds stay where they are."
          onClick={() => void refreshApp()}
        />
      </div>

      <h2>Courses</h2>
      {state.courses.length === 0 ? (
        <p className="small muted">
          None saved yet. Pick one when you start a round and it gets kept here with its pars.
        </p>
      ) : (
        <div className="list">
          {dedupeCourses([...state.courses, ...BUILT_IN_COURSES])
            .filter((c) => state.courses.some((s) => s.id === c.id))
            .map((c) => (
              <Row key={c.id} title={c.name} sub={c.place} onClick={() => setOpen({ k: 'course', id: c.id })} />
            ))}
        </div>
      )}

      <h2 id="imports">Your data</h2>
      <div className="list">
        <Row
          title="Back up"
          sub={`${state.rounds.length} ${state.rounds.length === 1 ? 'round' : 'rounds'}${newest ? `, newest ${fmtDate(newest)}` : ''}`}
          onClick={backUp}
        />
        <Row title="Restore from a backup" onClick={() => fileRef.current?.click()} />
        <Row
          title="Team practice file"
          sub="Bring in your team's sheet, PDF or pasted text"
          onClick={() => setOpen({ k: 'practice' })}
        />
        <Row title="Load an old round" sub="Typed out hole by hole" onClick={() => setOpen({ k: 'oldRound' })} />
        <Row
          title="Expected putts baseline"
          sub={baselineFullName(state.baseline)}
          onClick={() => setOpen({ k: 'baseline' })}
        />
      </div>
      <p className="small muted">
        This phone can lose its storage without warning. Back up after rounds you care about.
      </p>
      <input
        ref={fileRef}
        type="file"
        accept="application/json"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) readBackup(f);
          e.target.value = '';
        }}
      />
      {pending && (
        <div className="card card-live" style={{ marginTop: 10 }}>
          <h3>
            That file holds {pending.rounds} {pending.rounds === 1 ? 'round' : 'rounds'}
          </h3>
          <p className="small muted" style={{ margin: '2px 0 12px' }}>
            {pending.fresh} new to this device, {pending.rounds - pending.fresh} covering rounds you already have.{' '}
            {pending.kept} here {pending.kept === 1 ? 'is' : 'are'} not in the file.
          </p>
          {pending.fresh > 0 && (
            <button
              className="btn btn-primary btn-wide"
              onClick={() => {
                dispatch({ t: 'mergeState', state: pending.state });
                setPending(null);
                setRestoreNote(`Added ${pending.fresh}. Nothing here was removed.`);
              }}
            >
              Add the {pending.fresh} new {pending.fresh === 1 ? 'round' : 'rounds'}
            </button>
          )}
          <button
            className={pending.fresh > 0 ? 'btn btn-wide' : 'btn btn-primary btn-wide'}
            style={{ marginTop: pending.fresh > 0 ? 8 : 0 }}
            onClick={() => {
              dispatch({ t: 'updateFromFile', state: pending.state });
              setPending(null);
              setRestoreNote(
                `Updated ${pending.rounds - pending.fresh}, added ${pending.fresh}, kept ${pending.kept} the file did not mention.`,
              );
            }}
          >
            Update matching rounds, keep the rest
          </button>
          <div className="btn-row" style={{ marginTop: 8 }}>
            <ConfirmButton
              className="btn btn-ghost btn-danger"
              label="Replace everything instead"
              confirmLabel="Tap again to wipe and replace"
              onConfirm={() => {
                dispatch({ t: 'replaceState', state: pending.state });
                setPending(null);
                setRestoreNote('Replaced everything on this device.');
              }}
            />
            <button className="btn btn-ghost" style={{ flex: '0 0 auto' }} onClick={() => setPending(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {restoreNote && <p className="small muted">{restoreNote}</p>}

      {/* The open ratings data is ODbL, which requires this credit wherever its numbers are used. */}
      <p className="small muted" style={{ marginTop: 24 }}>
        Some course ratings: © OpenStreetMap contributors (ODbL), via OpenGolfAPI.
      </p>

      <div className="set-foot">
        <a href="#/privacy">Privacy</a>
        <a href="#/terms">Terms</a>
        <ConfirmButton
          className="text-btn text-danger"
          label="Clear all data"
          confirmLabel="Tap again to wipe this phone"
          onConfirm={() => dispatch({ t: 'clearAll' })}
        />
      </div>

      {open?.k === 'name' && (
        <Sheet title="Profile" onClose={close}>
          <AvatarPicker />
          {session && <NameField onSaved={close} />}
        </Sheet>
      )}
      {open?.k === 'account' && (
        <Sheet title={session ? 'Account' : 'Sign in'} onClose={close}>
          <Account />
        </Sheet>
      )}
      {open?.k === 'putter' && <PutterSheet id={open.id} onClose={close} />}
      {open?.k === 'addPutter' && <AddPutterSheet onClose={close} />}
      {open?.k === 'course' && <CourseSheet id={open.id} onClose={close} />}
      {open?.k === 'practice' && (
        <Sheet title="Team practice file" onClose={close}>
          <PracticeImport />
        </Sheet>
      )}
      {open?.k === 'oldRound' && (
        <Sheet title="Load an old round" onClose={close}>
          <OldRoundImport />
        </Sheet>
      )}
      {open?.k === 'baseline' && <BaselineSheet onClose={close} />}
    </div>
  );
}

function RowEnd({ text }: { text: string }) {
  return (
    <span className="set-meta">
      {text} <span aria-hidden="true">›</span>
    </span>
  );
}

function AvatarPicker() {
  const { state, dispatch } = useApp();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const name = accountName();
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

  const [cropping, setCropping] = useState<HTMLImageElement | null>(null);
  const onFile = async (file: File) => {
    setBusy(true);
    setErr('');
    try {
      setCropping(await loadImage(file));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not use that photo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="av-pick">
      <button
        type="button"
        className={state.avatar ? 'set-avatar av-pick-circle has-photo' : 'set-avatar av-pick-circle'}
        onClick={() => inputRef.current?.click()}
        aria-label="Choose profile photo"
      >
        {state.avatar ? <img src={state.avatar} alt="" className="avatar-img" /> : initials || '?'}
      </button>
      <div className="av-pick-actions">
        <div className="field-label" style={{ marginTop: 0 }}>
          Photo
        </div>
        <div className="av-pick-btns">
          <button type="button" className="btn" disabled={busy} onClick={() => inputRef.current?.click()}>
            {busy ? 'Saving…' : state.avatar ? 'Change photo' : 'Upload photo'}
          </button>
          {state.avatar && (
            <button
              type="button"
              className="btn btn-ghost btn-danger"
              onClick={() => dispatch({ t: 'setAvatar', avatar: undefined })}
            >
              Remove
            </button>
          )}
        </div>
        {err && (
          <p className="small neg" style={{ margin: '6px 0 0' }}>
            {err}
          </p>
        )}
      </div>
      {cropping && (
        <AvatarCrop
          img={cropping}
          onClose={() => setCropping(null)}
          onSave={(dataUrl) => {
            dispatch({ t: 'setAvatar', avatar: dataUrl });
            setCropping(null);
          }}
        />
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void onFile(f);
          e.target.value = '';
        }}
      />
    </div>
  );
}

/** Who you are and the three numbers that say how you putt, above everything you can change. */
function Profile({ onEdit, team }: { onEdit: () => void; team: string | null }) {
  const { state } = useApp();
  const name = accountName();
  const active = state.putters.find((p) => p.active && !p.retired);
  const done = state.rounds.filter((r) => r.finished && !r.practice);
  const level = levelOf(done);
  const run = holesWithoutThree(done);
  const weekRun = weeklyActivityStreak(state.rounds, state.practice, today());
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
  return (
    <section className="set-profile">
      <p className="set-label">You</p>
      <div className="set-who">
        <button
          type="button"
          className={state.avatar ? 'set-avatar set-avatar-btn has-photo' : 'set-avatar set-avatar-btn'}
          onClick={onEdit}
          aria-label="Change profile photo"
        >
          {state.avatar ? <img src={state.avatar} alt="" className="avatar-img" /> : initials || '?'}
          <span className="set-avatar-badge" aria-hidden="true">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
          </span>
        </button>
        <span className="set-who-main">
          <strong>{name || 'Add your name'}</strong>
          <span>
            {team && <span>{team}</span>}
            {active && <PutterTag putterId={active.id} />}
          </span>
        </span>
      </div>
      <div className="set-stats">
        <span>
          <b className="num">{done.length}</b>
          <small>Rounds</small>
        </span>
        <span>
          <b className="num">{level ? `${level.d50.toFixed(1)} ft` : '·'}</b>
          <small>50% from</small>
        </span>
        <span>
          <b className={run.current >= run.best && run.current > 0 ? 'num pos' : 'num'}>{run.current}</b>
          <small>Holes no 3-putt</small>
        </span>
        {weekRun.current > 0 && (
          <span>
            <b className="num">{weekRun.current}w</b>
            <small>Weekly streak</small>
          </span>
        )}
      </div>
      <div className="set-btns">
        <button className="btn" onClick={onEdit}>
          Edit profile
        </button>
        <button className="btn" onClick={() => go('/history')}>
          History and records
        </button>
      </div>
    </section>
  );
}

function InstallCard() {
  const [, redraw] = useState(0);
  const [added, setAdded] = useState(false);
  useEffect(() => subscribeInstall(() => redraw((n) => n + 1)), []);
  if (added || justInstalled()) return null;
  const canPrompt = canPromptInstall();
  if (!canPrompt && !isIOS()) return null;
  return (
    <div className="card install-card">
      <strong>Put BREAK! on your home screen</strong>
      <p className="small">It opens full screen like an app, and keeps working with no signal on the course.</p>
      {canPrompt ? (
        <button className="btn btn-primary btn-wide" onClick={() => void promptInstall().then(setAdded)}>
          Add to home screen
        </button>
      ) : (
        <p className="small install-how">In Safari, tap the Share button, then Add to Home Screen.</p>
      )}
    </div>
  );
}
