import { useMemo, useState } from 'react';
import { BUILT_IN_COURSES, NAMED_NINES, NINES_SEP, ninesPart } from '../lib/builtInCourses';
import { dedupeCourses, dedupeHits, teeLabel } from '../lib/courses';
import { loadCourse, searchCourses, type CourseHit } from '../lib/courseApi';
import { openDirectoryCourse, searchDirectory } from '../lib/courseDirectory';
import { newId } from '../lib/storage';
import { shareCourse, useSharedCourses } from '../lib/sharedCourses';
import { MAX_FAV_COURSES, useApp } from '../lib/store';
import type { SavedCourse, SavedTee } from '../lib/types';

export interface CourseChoice {
  name: string;
  courseId?: string;
  tee?: string;
  pars?: number[];
  /** Every tee on the course is nine holes, so a new round there is a nine. */
  nineOnly?: boolean;
}

/**
 * Saved courses and built-in ones, with the useless duplicates dropped.
 *
 * Deduping by id alone is not enough. A course pulled from the API before a built-in existed for
 * it keeps its own id and an empty tee list, so both show up under the same name and the one you
 * tap first is the one with nothing to pick. Shiloh Park was exactly this: saved with no tees,
 * built in with three.
 *
 * A saved course wins on name only if it actually carries tees. Otherwise the built-in does.
 */
/**
 * A tee's pars stretched or trimmed to the holes being played.
 *
 * Slicing alone was wrong in one direction. A nine hole course picked for an eighteen hole round
 * returned nine pars for eighteen holes, so ten through eighteen had none at all and every stat
 * that reads par quietly skipped them. Playing a nine twice round is ordinary, so the nine
 * repeats rather than the round being forced down to nine.
 */
export function fitPars(pars: number[], holeCount: number): number[] {
  if (!pars.length) return [];
  const out: number[] = [];
  while (out.length < holeCount) out.push(...pars);
  return out.slice(0, holeCount);
}

/**
 * The tees that fit the round. A nine-hole tee on a course that also has eighteen-hole ones is
 * one nine rated on its own, so it is offered for a nine and never stretched over eighteen.
 */
export function teesFor(course: SavedCourse, holeCount: number): SavedTee[] {
  const full = course.tees.filter((t) => t.pars.length >= 18);
  const nines = course.tees.filter((t) => t.pars.length === 9);
  if (holeCount >= 18) return full.length ? full : nines;
  return [...nines, ...full];
}

export const isNine = (c: SavedCourse) => c.tees.length > 0 && c.tees.every((t) => t.pars.length === 9);

export function mergeCourses(saved: SavedCourse[]): SavedCourse[] {
  return dedupeCourses([...saved, ...BUILT_IN_COURSES]);
}

export function CoursePicker({
  holeCount,
  value,
  onChange,
  onOpen,
}: {
  holeCount: number;
  value: CourseChoice;
  onChange: (c: CourseChoice) => void;
  /** A course was opened to pick its tees, so a nine-hole course can switch the round to 9 first. */
  onOpen?: (c: SavedCourse) => void;
}) {
  const { state, dispatch } = useApp();
  const shared = useSharedCourses();
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<(CourseHit & { saved?: boolean; nine?: boolean })[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<SavedCourse | null>(null);
  const [nines, setNines] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  const [mName, setMName] = useState('');
  const [mTee, setMTee] = useState('');
  const [mPars, setMPars] = useState<number[]>(() => Array(18).fill(4));
  const favIds = useMemo(() => state.favCourses ?? [], [state.favCourses]);
  const favFull = favIds.length >= MAX_FAV_COURSES;

  // The courses already on the phone are nearly always the one you want, starred favorites first.
  const known = useMemo(() => {
    const all = mergeCourses(state.courses);
    const favSet = new Set(favIds);
    return [...all].sort((a, b) => Number(favSet.has(b.id)) - Number(favSet.has(a.id)));
  }, [state.courses, favIds]);

  const pick = (course: SavedCourse, tee: SavedTee) => {
    onChange({
      name: course.name,
      courseId: course.id,
      tee: tee.name,
      pars: fitPars(tee.pars, holeCount),
      nineOnly: isNine(course),
    });
    setOpen(null);
    setNines(null);
    setHits(null);
    setManual(false);
  };

  const openCourse = (course: SavedCourse) => {
    onOpen?.(course);
    const fits = teesFor(course, holeCount);
    if (fits.length === 1) pick(course, fits[0]);
    else setOpen(course);
  };

  // Courses already on the phone narrow as you type; Search is for everything else.
  const typed = query.trim() ? known.filter((c) => c.name.toLowerCase().includes(query.trim().toLowerCase())) : known;

  const runSearch = async () => {
    const q = query.trim();
    if (!q) return;
    setBusy(true);
    setError('');

    // Courses on the phone and built in, then ones other players added: no call to the course
    // service needed for any of them.
    const local = dedupeCourses([...mergeCourses(state.courses), ...shared]);
    const mine = local
      .filter((c) => c.name.toLowerCase().includes(q.toLowerCase()))
      .map((c) => ({
        id: c.id,
        name: c.name,
        place: c.place ?? '',
        saved: state.courses.some((s) => s.id === c.id) || c.id.startsWith('builtin-'),
        nine: isNine(c),
      }));

    // Then every course in Wisconsin and Illinois from BREAK!'s own directory. The course service
    // is only asked when neither has it, so its small daily allowance goes on courses elsewhere.
    const dir = await searchDirectory(q).catch(() => []);
    type Row = CourseHit & { saved?: boolean; nine?: boolean };
    let all: Row[] = dedupeHits<Row>([
      ...mine,
      ...dir.map((d) => ({ id: d.id, name: d.name, place: d.place, nine: d.holes === 9 })),
    ]);
    let problem = '';
    if (!all.length) {
      try {
        all = dedupeHits(await searchCourses(q));
      } catch (e) {
        problem = `${(e as Error).message} Try again tomorrow, or type the pars in below.`;
      }
    }
    setHits(all);
    setError(all.length ? '' : problem || 'Nothing came back for that. Type the pars in by hand instead.');
    setBusy(false);
  };

  const openHit = async (hit: CourseHit & { saved?: boolean }) => {
    const mine = state.courses.find((c) => c.id === hit.id) ?? BUILT_IN_COURSES.find((c) => c.id === hit.id);
    if (mine) {
      openCourse(mine);
      return;
    }
    const theirs = shared.find((c) => c.id === hit.id);
    if (theirs) {
      dispatch({ t: 'saveCourse', course: theirs });
      openCourse(theirs);
      return;
    }
    setBusy(true);
    setError('');
    if (hit.id.startsWith('oga-')) {
      const course = await openDirectoryCourse({ id: hit.id, name: hit.name, place: hit.place, holes: null });
      setBusy(false);
      if (!course) {
        setError('No scorecard for this course yet. Type the pars in below, and it is saved for everyone.');
        setManual(true);
        setMName(hit.name);
        return;
      }
      dispatch({ t: 'saveCourse', course });
      void shareCourse(course, 'service');
      openCourse(course);
      return;
    }
    try {
      const course = await loadCourse(hit.id);
      dispatch({ t: 'saveCourse', course });
      void shareCourse(course, 'service');
      openCourse(course);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const saveManual = () => {
    if (!mName.trim()) return;
    const course: SavedCourse = {
      id: newId(),
      name: mName.trim(),
      tees: [{ name: mTee.trim() || 'Pars', pars: mPars.slice(0, holeCount) }],
    };
    dispatch({ t: 'saveCourse', course });
    void shareCourse(course, 'typed');
    pick(course, course.tees[0]);
    setMName('');
    setMTee('');
  };

  if (value.pars?.length) {
    const par = value.pars.reduce((a, b) => a + b, 0);
    return (
      <>
        <div className="field-label">Course</div>
        <div className="card card-live">
          <h3>{value.name}</h3>
          <p className="small muted" style={{ margin: '2px 0 10px' }}>
            {value.tee} · par {par}
          </p>
          <button
            className="btn btn-ghost btn-wide"
            onClick={() => onChange({ name: value.name, courseId: undefined, tee: undefined, pars: undefined })}
          >
            Change course
          </button>
        </div>
      </>
    );
  }

  if (open) {
    const fits = teesFor(open, holeCount);
    const byNines = NAMED_NINES.has(open.id);
    const pairs = byNines ? [...new Set(fits.map((t) => ninesPart(t.name)))] : [];
    const shown = byNines ? fits.filter((t) => ninesPart(t.name) === nines) : fits;
    const mixed = open.tees.some((t) => t.pars.length >= 18) && open.tees.some((t) => t.pars.length === 9);
    const chip = (t: SavedTee) =>
      [teeLabel(byNines ? t.name.split(NINES_SEP)[1] : t.name), t.yards, mixed && t.pars.length === 9 ? '9 holes' : '']
        .filter(Boolean)
        .join(' · ');
    return (
      <>
        <div className="field-label">Course</div>
        <div className="card">
          <h3>{open.name}</h3>
          <p className="small muted" style={{ margin: '2px 0 10px' }}>
            {[open.place, byNines && !nines ? 'Which nines?' : 'Which tees?'].filter(Boolean).join(' · ')}
          </p>
          <div className="chips">
            {byNines && !nines
              ? pairs.map((p) => (
                  <button key={p} className="chip" onClick={() => setNines(p)}>
                    {p}
                  </button>
                ))
              : shown.map((t) => (
                  <button key={`${t.name}${t.yards}`} className="chip" onClick={() => pick(open, t)}>
                    {chip(t)}
                  </button>
                ))}
          </div>
          <button
            className="btn btn-ghost btn-wide"
            style={{ marginTop: 10 }}
            onClick={() => (nines ? setNines(null) : setOpen(null))}
          >
            Back
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="field-label">Find a course</div>
      <div style={{ display: 'flex', gap: 10 }}>
        <input
          type="text"
          value={query}
          placeholder="Course or club name"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && runSearch()}
        />
        <button className="btn" style={{ flex: '0 0 auto' }} disabled={busy || !query.trim()} onClick={runSearch}>
          {busy ? '...' : 'Search'}
        </button>
      </div>

      {!hits && known.length > 0 && (
        <>
          <div className="field-label">On your phone</div>
          {typed.length === 0 && (
            <p className="small muted" style={{ margin: '4px 0 0' }}>
              None of yours match. Tap Search to look everywhere.
            </p>
          )}
          {typed.map((c) => {
            const starred = favIds.includes(c.id);
            return (
              <div key={c.id} className="cp-row">
                <button type="button" className="round-row" onClick={() => openCourse(c)}>
                  <span className="round-date" style={{ fontSize: 15 }}>
                    {c.name}
                  </span>
                  <span className="small muted" style={{ display: 'block' }}>
                    {[
                      c.place,
                      isNine(c) ? '9 holes' : '',
                      NAMED_NINES.has(c.id) ? '27 holes' : `${c.tees.length} tee${c.tees.length === 1 ? '' : 's'}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </button>
                <button
                  type="button"
                  className={starred ? 'cp-star on' : 'cp-star'}
                  aria-label={starred ? `Unstar ${c.name}` : `Star ${c.name} as favorite`}
                  aria-pressed={starred}
                  onClick={() => dispatch({ t: 'toggleFavCourse', id: c.id })}
                  disabled={!starred && favFull}
                >
                  {starred ? '★' : '☆'}
                </button>
              </div>
            );
          })}
          <p className="small muted" style={{ margin: '10px 0 0' }}>
            {favFull
              ? `${MAX_FAV_COURSES} starred, the most there can be. Unstar one to add another.`
              : `Star up to ${MAX_FAV_COURSES} courses and they show up on New round.`}
          </p>
        </>
      )}

      {hits?.map((h) => {
        const starred = favIds.includes(h.id);
        return (
          <div key={h.id} className="cp-row">
            <button type="button" className="round-row" onClick={() => openHit(h)}>
              <span className="round-date" style={{ fontSize: 15 }}>
                {h.name}
              </span>
              <span className="small muted" style={{ display: 'block' }}>
                {[h.saved ? 'Already on your phone' : '', h.place, h.nine ? '9 holes' : ''].filter(Boolean).join(' · ')}
              </span>
            </button>
            {h.saved && (
              <button
                type="button"
                className={starred ? 'cp-star on' : 'cp-star'}
                aria-label={starred ? `Unstar ${h.name}` : `Star ${h.name} as favorite`}
                aria-pressed={starred}
                onClick={() => dispatch({ t: 'toggleFavCourse', id: h.id })}
                disabled={!starred && favFull}
              >
                {starred ? '★' : '☆'}
              </button>
            )}
          </div>
        );
      })}

      {error && <p className="small neg">{error}</p>}

      {!manual ? (
        <button className="btn btn-ghost btn-wide" style={{ marginTop: 10 }} onClick={() => setManual(true)}>
          Type the pars in by hand
        </button>
      ) : (
        <div className="card" style={{ marginTop: 10 }}>
          <div className="field-label" style={{ marginTop: 0 }}>
            Course
          </div>
          <input type="text" value={mName} onChange={(e) => setMName(e.target.value)} placeholder="Ives Grove" />
          <div className="field-label">Tees or nines</div>
          <input type="text" value={mTee} onChange={(e) => setMTee(e.target.value)} placeholder="Blue + Red" />
          <div className="field-label">Par for each hole</div>
          <div className="par-grid">
            {Array.from({ length: holeCount }, (_, i) => (
              <label key={i}>
                <span className="tiny">{i + 1}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  value={mPars[i]}
                  onChange={(e) => {
                    const next = [...mPars];
                    next[i] = Number(e.target.value) || 0;
                    setMPars(next);
                  }}
                />
              </label>
            ))}
          </div>
          <p className="small muted">
            Par {mPars.slice(0, holeCount).reduce((a, b) => a + b, 0)}. Saved for every BREAK! player, so nobody types
            this course again.
          </p>
          <button className="btn btn-primary btn-wide" disabled={!mName.trim()} onClick={saveManual}>
            Save course
          </button>
        </div>
      )}
    </>
  );
}
