import { DEFAULT_BASELINE, DEFAULT_ROOM, tracedBaseline, type AppState } from './types';

const KEY = 'break.state';
const OWNER_KEY = 'break.owner';
export const STATE_VERSION = 1;

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function emptyState(): AppState {
  return {
    version: STATE_VERSION,
    putters: [],
    courses: [],
    rounds: [],
    baseline: DEFAULT_BASELINE,
    tombstones: [],
    practice: [],
    drills: [],
    practiceRounds: [],
    sessions: [],
    room: DEFAULT_ROOM,
    track: { hole: 1, phase: 'distance', distanceInput: '', draft: null },
  };
}

/**
 * A round with no `updated` was treated as "changed" by every sync, so a device holding a stale
 * copy re-uploaded it forever and overwrote newer edits made anywhere else. Stamping one on load
 * stops that. It is dated to the round itself rather than now, so an unknown-provenance copy
 * loses to any real edit instead of winning by being loaded most recently.
 */
function stamped(rounds: AppState['rounds'] | undefined): AppState['rounds'] {
  return (rounds ?? []).map((r) => (r.updated ? r : { ...r, updated: `${r.date}T00:00:00.000Z` }));
}

export function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return {
      ...emptyState(),
      ...parsed,
      version: STATE_VERSION,
      rounds: stamped(parsed.rounds),
      favCourses: parsed.favCourses ?? oldFavCourses(),
      baseline: tracedBaseline(parsed.baseline ?? DEFAULT_BASELINE),
    };
  } catch {
    return emptyState();
  }
}

/** Stars used to live only in this browser. Read once so nobody loses the ones they set. */
function oldFavCourses(): string[] | undefined {
  try {
    const raw = localStorage.getItem('break.favCourses');
    const ids = raw ? JSON.parse(raw) : null;
    return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string').slice(0, 5) : undefined;
  } catch {
    return undefined;
  }
}

export function save(state: AppState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // storage full or blocked; keep the session running in memory
  }
}

/**
 * Which account the rounds sitting in this browser belong to. Kept deliberately across sign
 * out: it is the only thing that can tell a second account signing in on the same phone that
 * the rounds it found are somebody else's. Null means nobody has claimed them yet.
 */
export function storedOwner(): string | null {
  try {
    return localStorage.getItem(OWNER_KEY);
  } catch {
    return null;
  }
}

export function claimStored(userId: string | null): void {
  try {
    if (userId) localStorage.setItem(OWNER_KEY, userId);
    else localStorage.removeItem(OWNER_KEY);
  } catch {
    // an unclaimed device just gets asked again at the next sign in
  }
}

export function clearStored(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nothing to do
  }
}
