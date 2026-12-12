import { useEffect, useMemo, useState } from 'react';
import { greenShape, greenSize, loadGreens, ROLLING_CM, type GreenSet } from '../lib/greens';
import { GreenOutline, GreenSheet } from './GreenSheet';
import { Sheet } from './Sheet';
import { shortCourse } from '../lib/roundSummary';

/** Every green on a course, for scouting before you play. Tap one for the full map and a read. */
export function GreensBook({ courseId, name, onClose }: { courseId?: string; name: string; onClose: () => void }) {
  const [set, setSet] = useState<GreenSet | null | undefined>(undefined);
  const [open, setOpen] = useState<string | null>(null);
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
  return (
    <>
      <Sheet title={`${shortCourse(name) || name} greens`} onClose={onClose}>
        {set === undefined && <p className="small muted">Loading the greens…</p>}
        {set === null && <p className="small muted">No green maps for this course yet.</p>}
        {groups.map(([nine, list]) => (
          <section key={nine || 'all'} className="gb-group">
            {nine && <h2 className="fp-h">{nine} nine</h2>}
            {list.map((r) => (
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
                    {r.shape.typical.toFixed(1)}% typical slope · {Math.round(r.size.deep)} deep, {Math.round(r.size.wide)}{' '}
                    wide
                  </small>
                </span>
              </button>
            ))}
          </section>
        ))}
        {set && (
          <p className="small muted gm-note">
            From {set.source} and OpenStreetMap outlines. Not checked against these greens yet. Maps stay off in
            tournament rounds.
          </p>
        )}
      </Sheet>
      {shown && set && (
        <GreenSheet
          map={shown}
          title={/\D/.test(open!) ? open! : `Hole ${open}`}
          source={set.source}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
