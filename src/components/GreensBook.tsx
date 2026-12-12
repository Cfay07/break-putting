import { useEffect, useMemo, useState } from 'react';
import { greenNoteForHole, greenNoteKey } from '../lib/greenNotes';
import { greenShape, greenSize, loadGreens, ROLLING_CM, type GreenSet } from '../lib/greens';
import {
  buildPocketEntries,
  downloadPdfBytes,
  generatePocketGreenBookPdf,
  type BookLayout,
  type BookMode,
} from '../lib/pocketBookPdf';
import { shortCourse } from '../lib/roundSummary';
import { useApp } from '../lib/store';
import { GreenNoteBox } from './GreenNoteBox';
import { GreenOutline, GreenSheet } from './GreenSheet';
import { Sheet } from './Sheet';

/** Every green on a course, for scouting before you play, plus 1-tap USGA 1:480 pocket book PDF export. */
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
  const [mode, setMode] = useState<BookMode>('usga');
  const [layout, setLayout] = useState<BookLayout>('sheet');
  const [exporting, setExporting] = useState(false);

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

  const exportCount = useMemo(
    () =>
      set === undefined
        ? holeCount
        : buildPocketEntries({
            courseId,
            courseName: name,
            set,
            holeCount,
            pars,
            firstNine,
            secondNine,
            nineOnly,
            greenNotes: state.greenNotes,
          }).length,
    [set, courseId, name, holeCount, pars, firstNine, secondNine, nineOnly, state.greenNotes],
  );

  const exportPdf = async () => {
    if (exporting || set === undefined) return;
    setExporting(true);
    try {
      const res = await generatePocketGreenBookPdf({
        courseId,
        courseName: name,
        set,
        holeCount,
        pars,
        firstNine,
        secondNine,
        nineOnly,
        greenNotes: state.greenNotes,
        mode,
        layout,
      });
      downloadPdfBytes(res.pdf, res.filename);
    } finally {
      setExporting(false);
    }
  };

  const shown = open && set ? set.greens[open] : null;
  const openIdx = open ? rows.findIndex((r) => r.key === open) : -1;
  const prevKey = openIdx > 0 ? rows[openIdx - 1]?.key : null;
  const nextKey = openIdx >= 0 && openIdx < rows.length - 1 ? rows[openIdx + 1]?.key : null;
  const noteForHole = (h: number) =>
    greenNoteForHole({ courseId, course: name, firstNine, secondNine, holeCount }, h, nineOnly);

  return (
    <>
      <Sheet title={`${shortCourse(name) || name} greens`} onClose={onClose} onBack={onClose}>
        {set === undefined && <p className="small muted">Loading the greens…</p>}
        {set !== undefined && (
          <div className="gb-print">
            <div className="gb-print-opts">
              <div className="seg seg-quiet" role="group" aria-label="Sheet layout">
                <button type="button" aria-pressed={layout === 'sheet'} onClick={() => setLayout('sheet')}>
                  1 page
                </button>
                <button type="button" aria-pressed={layout === 'cards'} onClick={() => setLayout('cards')}>
                  Pocket cards
                </button>
              </div>
              {set && (
                <div className="seg seg-quiet" role="group" aria-label="Pocket book rule mode">
                  <button type="button" aria-pressed={mode === 'usga'} onClick={() => setMode('usga')}>
                    USGA 4.3
                  </button>
                  <button type="button" aria-pressed={mode === 'g11'} onClick={() => setMode('g11')}>
                    G-11
                  </button>
                </div>
              )}
            </div>
            <button type="button" className="btn btn-primary btn-wide" disabled={exporting} onClick={exportPdf}>
              {exporting
                ? `Building ${exportCount} greens…`
                : layout === 'sheet'
                  ? `Download 1-page sheet · all ${exportCount} ${set ? 'greens' : 'holes'} (PDF)`
                  : `Download pocket cards · all ${exportCount} ${set ? 'greens' : 'holes'} (PDF)`}
            </button>
            <small className="gb-print-sub">
              {layout === 'sheet'
                ? set
                  ? mode === 'usga'
                    ? 'All 18 greens + your notes on one 8.5 × 11 sheet (folds to 2.8 × 5.5 in, USGA 1:480 legal).'
                    : 'All 18 blank 1-yd outlines + your notes on one 8.5 × 11 sheet for strict G-11 events.'
                  : 'All 18 ruled hole-note boxes on one foldable 8.5 × 11 sheet.'
                : set
                  ? mode === 'usga'
                    ? '4.0 × 5.2 in cards (4 per sheet, 1:491 scale) with LiDAR slopes + your notes.'
                    : '4.0 × 5.2 in blank 1-yd grid outlines + your notes for strict G-11 events.'
                  : '4.0 × 5.2 in ruled pocket cards (4 per sheet) with your notes.'}
            </small>
          </div>
        )}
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
            From {set.source} and OpenStreetMap outlines. Not checked against these greens yet. Digital maps stay off in
            tournament rounds; printed 1:480 books and your own notes are tournament-legal.
          </p>
        )}
      </Sheet>
      {shown && set && (
        <GreenSheet
          map={shown}
          title={/\D/.test(open!) ? open! : `Hole ${open}`}
          source={set.source}
          noteKey={greenNoteKey(courseId, name, open!)}
          onBack={() => setOpen(null)}
          backLabel="Greens"
          onPrev={prevKey ? () => setOpen(prevKey) : undefined}
          onNext={nextKey ? () => setOpen(nextKey) : undefined}
          onClose={() => setOpen(null)}
        />
      )}
      {noteHole !== null && (
        <Sheet title={`Hole ${noteHole}`} onClose={() => setNoteHole(null)} onBack={() => setNoteHole(null)} backLabel="Holes">
          <GreenNoteBox noteKey={noteForHole(noteHole)} autoFocus />
        </Sheet>
      )}
    </>
  );
}
