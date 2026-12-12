import { useState } from 'react';
import { formBand, formVerdict, strokeJudged, type Form } from '../lib/form';
import type { Putt, Round } from '../lib/types';
import { expectedFirstMakes, formVsMakesLine } from '../lib/xMakes';
import { Answer, result, StrokeTab } from './RoundTabs';
import { Sheet } from './Sheet';

const list = (xs: (string | number)[]) => xs.join(', ').replace(/, ([^,]+)$/, ' and $1');
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);

export function FormTab({
  round,
  baseline,
  form,
  usual = null,
  chanceOf,
}: {
  round: Round;
  baseline: [number, number][];
  form: Form | null;
  /** Your average Form over your other rounds that have one, or null with too few to call it usual. */
  usual?: { score: number; rounds: number } | null;
  chanceOf?: (p: Putt) => number | null;
}) {
  const [open, setOpen] = useState(false);
  if (!form) {
    return (
      <div className="form-band">
        <Answer>
          No Form this round. It needs 6 putts with the whole stroke checked when you log them: the face, start line,
          pace and whether you committed.
        </Answer>
        <StrokeTab round={round} baseline={baseline} />
      </div>
    );
  }
  const band = formBand(form.score);
  const cleanHoles = form.holes.filter((h) => h.clean).map((h) => h.hole);
  const xMakes = expectedFirstMakes(round, baseline, chanceOf);
  const quadLine = formVsMakesLine(form.score, xMakes);

  return (
    <div className="form-band">
      <Answer>{formVerdict(form)}</Answer>
      <div className="form-card">
        <div className="form-top">
          <div>
            <div className="form-count">
              <b className="num">{form.clean}</b>
              <span className="num">of {form.judged}</span>
            </div>
            <strong>clean putts</strong>
            <small>{cleanHoles.length ? `All four green on ${list(cleanHoles)}` : 'None all-green'}</small>
          </div>
          <div className="form-score">
            <b className="num">
              <i style={{ background: band.ink }} aria-hidden="true" />
              {form.score.toFixed(1)}
            </b>
            <small style={{ color: band.ink }}>Form · {band.word}</small>
            {usual !== null && (
              <span className="form-usual">
                Your usual {usual.score.toFixed(1)} · {usual.rounds} rounds
              </span>
            )}
          </div>
        </div>
        <div className="form-meter">
          <i>
            <em style={{ width: `${form.score * 10}%`, background: band.ink }} />
            {usual !== null && <b className="form-tick" style={{ left: `${usual.score * 10}%` }} aria-hidden="true" />}
          </i>
          <span>
            <small>0</small>
            <small>10</small>
          </span>
        </div>
        <div className="form-holes" aria-label="Clean holes">
          {form.holes.map((h) => (
            <span key={h.hole} className={h.clean ? 'on' : h.clean === null ? 'none' : undefined}>
              <i />
              <small>{h.hole}</small>
            </span>
          ))}
        </div>
        {xMakes && (
          <div className="form-read">
            <div>
              <b className="num">
                Made {xMakes.made} of {xMakes.attempts}
              </b>
              <span>Expected {xMakes.expected.toFixed(1)}</span>
            </div>
            {quadLine && <small>{quadLine}</small>}
          </div>
        )}
        {form.read.of > 0 && (
          <div className="form-read">
            <div>
              <b className="num">
                Read {form.read.right} of {form.read.of}
              </b>
              {form.read.wrongHoles.length > 0 && <span>Misread {list(form.read.wrongHoles)}</span>}
            </div>
            <small>Scored apart from the stroke.</small>
          </div>
        )}
        {form.lips.length > 0 && <LipLine lips={form.lips} />}
        <button type="button" className="form-each" onClick={() => setOpen(true)}>
          See each putt <span aria-hidden="true">›</span>
        </button>
      </div>
      <StrokeTab round={round} baseline={baseline} />
      {open && <EachPutt form={form} onClose={() => setOpen(false)} />}
    </div>
  );
}

function LipLine({ lips }: { lips: Form['lips'] }) {
  const n = lips.length;
  const clean = lips.filter((l) => l.clean).length;
  const note =
    clean === n ? 'Clean stroke on every one. A lip-out never counts against Form.' : 'A lip-out never counts against Form by itself.';
  return (
    <div className="form-read">
      <div>
        <b className="num">
          {n} {n === 1 ? 'lip-out' : 'lip-outs'}
        </b>
        <span>{list(lips.map((l) => `${l.d} ft on ${l.hole}`))}</span>
      </div>
      <small>{note}</small>
    </div>
  );
}

function EachPutt({ form, onClose }: { form: Form; onClose: () => void }) {
  const head = (
    <div>
      <h3 className="each-h">Each putt</h3>
      <small className="muted">
        {form.judged} putts tagged · {form.clean} clean
        {form.read.of ? ` · read ${form.read.right} of ${form.read.of}` : ''}
      </small>
    </div>
  );
  return (
    <Sheet title="Each putt" onClose={onClose} head={head}>
      <div className="each">
        <div className="each-row each-headrow">
          <span>Hole</span>
          <span>Ft</span>
          <span>Stroke</span>
          <span>Read</span>
        </div>
        {form.putts.map((x) => {
          const judged = strokeJudged(x.p);
          const stroke = !judged ? 'Not tagged' : x.faults.length ? cap(x.faults.join(', ')) : 'Clean';
          const finish = x.p.made && x.faults.length ? 'Holed anyway' : cap(result(x.p));
          return (
            <div key={`${x.hole}-${x.i}`} className="each-row">
              <b className="num">{x.hole}</b>
              <b className="num">{x.p.d}</b>
              <span className="each-stroke">
                <i className={judged && !x.faults.length ? 'on' : undefined} aria-hidden="true" />
                <span>
                  <strong>{stroke}</strong>
                  <small>{finish}</small>
                </span>
              </span>
              <span className={x.read === 'wrong' ? 'each-read wrong' : 'each-read'}>
                {x.read === 'wrong' ? 'Misread' : x.read === 'right' ? 'Right' : ''}
              </span>
            </div>
          );
        })}
      </div>
      <p className="rt-note">
        A putt is clean when nothing on the stroke was off. A lip-out is never a fault by itself. Reads are scored on
        their own and don&apos;t touch the clean count.
      </p>
    </Sheet>
  );
}
