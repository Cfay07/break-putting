import { useEffect, useMemo, useState } from 'react';
import { greenNoteForHole, greenNoteKey } from '../lib/greenNotes';
import { greenShape, greenSize, loadGreens, ROLLING_CM, type GreenSet } from '../lib/greens';
import { shortCourse } from '../lib/roundSummary';
import { useApp } from '../lib/store';
import { GreenNoteBox } from './GreenNoteBox';
import { GreenOutline, GreenSheet } from './GreenSheet';
import { Sheet } from './Sheet';

/** Every green on a course, for scouting before you play. Tap one for the full map and your note. */
export function GreensBook({
  courseId,
  name,
  holeCount = 18,
  pars,
  firstNine,
  secondNine,
  nineOnly,
  onClose,
}: {
  courseId?: string;
  name: string;
  holeCount?: number;
  pars?: number[];
  firstNine?: string;
  secondNine?: string;
  nineOnly?: boolean;
  onClose: () => void;
}) {
  const { state } = useApp();
  const [set, setSet] = useState<GreenSet | null | undefined>(undefined);
  const [open, setOpen] = useState<string | null>(null);
  const [noteHole, setNoteHole] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    loadGreens({ courseId, course: name }).then((s) => live && setSet(s));
    return () => {
      live = false;
    };
  }, [courseId, name]);

  const rows = useMemo(
    () =>
      set
        ? Object.entries(set.greens).map(([key, map]) => ({
            key,
            map,
            shape: greenShape(map),
            size: greenSize(map),
          }))
        : [],
    [set],
  );
  // Named nines read in the order a card lists them; plain numbers in order.
  const groups = useMemo(() => {
    const out = new Map<string, typeof rows>();
    for (const r of rows) {
      const nine = /\D/.test(r.key) ? r.key.split(' ')[0] : '';
      out.set(nine, [...(out.get(nine) ?? []), r]);
    }
    return [...out.entries()];
  }, [rows]);

  const shown = open && set ? set.greens[open] : null;
  const noteForHole = (h: number) =>
    greenNoteForHole({ courseId, course: name, firstNine, secondNine, holeCount }, h, nineOnly);

  return (
    <>
      <Sheet title={`${shortCourse(name) || name} greens`} onClose={onClose}>
        {set === undefined && <p className="small muted">Loading the greens…</p>}
        {set === null && (
          <>
            <p className="small muted" style={{ margin: '0 0 10px' }}>
              Type or speak green notes ahead of time — they show up on each hole even in tournament rounds.
            </p>
            <section className="gb-group">
              {Array.from({ length: holeCount }, (_, i) => i + 1).map((h) => {
                const k = noteForHole(h);
                const saved = k ? state.greenNotes?.[k] : undefined;
                const par = pars?.[h - 1];
                return (
                  <button key={h} type="button" className="gb-row" onClick={() => setNoteHole(h)}>
                    <span className="gb-shape gb-num num">{h}</span>
                    <span className="gb-what">
                      <strong>
                        Hole {h}
                        {par ? ` · par ${par}` : ''}
                      </strong>
                      {saved ? <span className="gb-saved">{saved}</span> : <small>Tap to add a green note</small>}
                    </span>
                  </button>
                );
              })}
            </section>
          </>
        )}
        {groups.map(([nine, list]) => (
          <section key={nine || 'all'} className="gb-group">
            {nine && <h2 className="fp-h">{nine} nine</h2>}
            {list.map((r) => {
              const k = greenNoteKey(courseId, name, r.key);
              const saved = k ? state.greenNotes?.[k] : undefined;
              return (
                <button key={r.key} type="button" className="gb-row" onClick={() => setOpen(r.key)}>
                  <span className="gb-shape">
                    <GreenOutline map={r.map} size={44} />
                  </span>
                  <span className="gb-what">
                    <strong>
                      {r.key.replace(/^\D+\s/, '')} · par {r.map.par}
                    </strong>
                    <span>
                      {r.shape.lean < 0.8 ? 'No one way it falls' : `Falls ${r.shape.leanWords}`}
                      {r.shape.humps >= ROLLING_CM ? ', rolling' : ''}
                    </span>
                    <small>
                      {r.shape.typical.toFixed(1)}% typical slope · {Math.round(r.size.deep)} deep,{' '}
                      {Math.round(r.size.wide)} wide
                    </small>
                    {saved && <em className="gb-saved">{saved}</em>}
                  </span>
                </button>
              );
            })}
          </section>
        ))}
        {set && (
          <p className="small muted gm-note">
            From {set.source} and OpenStreetMap outlines. Not checked against these greens yet. Maps stay off in
            tournament rounds; your own notes stay on.
          </p>
        )}
      </Sheet>
      {shown && set && (
        <GreenSheet
          map={shown}
          title={/\D/.test(open!) ? open! : `Hole ${open}`}
          source={set.source}
          noteKey={greenNoteKey(courseId, name, open!)}
          onClose={() => setOpen(null)}
        />
      )}
      {noteHole !== null && (
        <Sheet title={`Hole ${noteHole}`} onClose={() => setNoteHole(null)}>
          <GreenNoteBox noteKey={noteForHole(noteHole)} autoFocus />
        </Sheet>
      )}
    </>
  );
}
