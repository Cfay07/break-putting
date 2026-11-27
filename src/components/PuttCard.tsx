import type { MakeModel } from '../lib/makeability';
import { puttSG } from '../lib/sg';
import { breakDirsOf, type BreakDir, type Putt } from '../lib/types';
import { difficultyOf, makeChanceOf, puttSGAdjusted, xpOf, xpotStatus, type ExecModel } from '../lib/xp';
import { signed } from '../lib/format';

const READ_WORDS = ['none', 'slight', 'some', 'lots', 'severe'];

const FAULTS: [keyof Putt, string][] = [
  ['push', 'pushed'],
  ['pull', 'pulled'],
  ['decel', 'decel'],
  ['accel', 'accel'],
  ['uncommitted', 'not committed'],
  ['wrongWay', 'read it the wrong way'],
];

/** Plain words for the shape: "Right to left, downhill". */
export function dirsWords(dirs: BreakDir[]): string {
  const side =
    dirs.includes('L→R') && dirs.includes('R→L')
      ? 'Double break'
      : dirs.includes('L→R')
        ? 'Left to right'
        : dirs.includes('R→L')
          ? 'Right to left'
          : dirs.includes('straight')
            ? 'Straight'
            : '';
  const slope = dirs.includes('uphill') ? 'uphill' : dirs.includes('downhill') ? 'downhill' : '';
  return [side, slope].filter(Boolean).join(', ');
}

function shapeWords(p: Putt): string {
  return dirsWords(breakDirsOf(p)) || 'Shape not tagged';
}

function finishWords(p: Putt, leave: number | null): string {
  if (p.made) return 'Holed';
  if (p.lip) return leave !== null ? `Lipped out, left ${leave} ft` : 'Lipped out';
  const side = p.missSide === 'high' ? 'High side' : p.missSide === 'low' ? 'Low side' : p.missSide === 'online' ? 'On line' : '';
  const pace = p.speed === 'short' ? 'short' : p.speed === 'long' ? 'long' : '';
  const where = [side, pace].filter(Boolean).join(', ') || 'Missed';
  return leave !== null ? `${where}, left ${leave} ft` : where;
}

function gainedClass(v: number): string {
  return v <= -0.5 ? 'neg' : v > 0 ? 'pos' : '';
}

/**
 * The break drawn from where you stand, cup at the top, and the slope as a ramp under it.
 * Uphill rises toward the cup, downhill falls toward it.
 */
export function BreakGlyph({ putt }: { putt: Putt }) {
  const dirs = breakDirsOf(putt);
  const lr = dirs.includes('L→R');
  const rl = dirs.includes('R→L');
  const line = lr && rl
    ? 'M15 41 C 23 33, 7 22, 15 11'
    : rl
      ? 'M15 41 C 23 30, 24 18, 16 11'
      : lr
        ? 'M15 41 C 7 30, 6 18, 14 11'
        : 'M15 41 L 15 11';
  const up = dirs.includes('uphill');
  const down = dirs.includes('downhill');
  return (
    <span className="pc-glyph" aria-hidden="true">
      <svg width="30" height="46" viewBox="0 0 30 46">
        <circle cx="15" cy="6" r="4" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d={line} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="15" cy="42" r="3" fill="currentColor" />
      </svg>
      {(up || down) && (
        <svg width="26" height="10" viewBox="0 0 26 10">
          <path d={up ? 'M2 9 L24 2 L24 9 Z' : 'M2 2 L24 9 L2 9 Z'} fill="currentColor" opacity="0.35" />
        </svg>
      )}
    </span>
  );
}

export function PuttCard({
  putts,
  i,
  model,
  exec,
  baseline,
  whyXp,
  onWhyXp,
  onEdit,
}: {
  putts: Putt[];
  i: number;
  model: MakeModel;
  exec: ExecModel;
  baseline: [number, number][];
  whyXp: boolean;
  onWhyXp: () => void;
  onEdit: () => void;
}) {
  const p = putts[i]!;
  const leave = i + 1 < putts.length ? putts[i + 1]!.d : null;
  const sg = puttSG(baseline, p.d, p.made, leave);

  // A holed tap-in has nothing to say beyond that it went in.
  if (p.made && p.d <= 2) {
    return (
      <button type="button" className="pc-row" onClick={onEdit}>
        <svg width="22" height="22" viewBox="0 0 26 24" aria-hidden="true">
          <circle cx="15" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="2.2" />
          <circle cx="15" cy="12" r="3.4" fill="currentColor" />
          <path d="M1.5 12 H5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
        <span className="pc-row-main">
          <span className="pc-kicker">Putt {i + 1}</span>
          <span className="pc-len">{p.d} ft</span>
          <span className="pc-sub">tap-in, holed</span>
        </span>
        <span className="pc-row-sg num">{sg === null ? '' : signed(sg)}</span>
        <span className="pc-chev">›</span>
      </button>
    );
  }

  const xp = xpOf(model, baseline, p);
  const chance = makeChanceOf(model, p);
  const xpot = xpotStatus(model, exec, baseline, p);
  const adj = difficultyOf(model, baseline, p);
  const sgAdj = puttSGAdjusted(model, baseline, putts, i);
  const faults = FAULTS.filter(([k]) => p[k]).map(([, w]) => w);
  if (p.strike === 'toe') faults.push('toe strike');
  if (p.strike === 'heel') faults.push('heel strike');
  const stroke = faults.length
    ? faults.join(', ')
    : p.executionAssessed
      ? 'Nothing wrong'
      : 'Not tagged';
  const read = p.readAs !== undefined ? `read ${READ_WORDS[p.readAs] ?? p.readAs}` : '';
  const result = p.made ? 'Holed' : p.lip ? 'Lip-out' : 'Missed';

  return (
    <div className="pc">
      <div className="pc-top">
        <BreakGlyph putt={p} />
        <div className="pc-title">
          <span className="pc-head">
            <span className="pc-kicker">Putt {i + 1}</span>
            <span className="pc-len">{p.d} ft</span>
          </span>
          <span className="pc-sub">{[shapeWords(p), read].filter(Boolean).join(' · ')}</span>
        </div>
        <span className={p.made ? 'pc-result made' : 'pc-result'}>{result}</span>
      </div>

      <div className="pc-big">
        {chance !== null && (
          <span>
            <strong className="num">{Math.round(chance * 100)}%</strong>
            <small>Chance it drops</small>
          </span>
        )}
        {xp !== null && (
          <span>
            <strong className="num">{xp.toFixed(2)}</strong>
            <small>
              Expected (xP)
              <button type="button" className="why" aria-expanded={whyXp} onClick={onWhyXp}>
                ?
              </button>
            </small>
          </span>
        )}
        {sg !== null && (
          <span className="pc-big-sg">
            <strong className={`num ${gainedClass(sg)}`}>{signed(sg)}</strong>
            <small>Gained</small>
          </span>
        )}
      </div>
      {whyXp && xp !== null && (
        <p className="why-note">
          The level comes from PGA Tour averages, which is what makes it a comparison and not a mirror. The break and
          slope adjustment is fitted to your own putts. So xP is what a tour player would expect from here, nudged by
          how this kind of putt behaves for you.
        </p>
      )}

      <div className="pc-rows">
        <div>
          <span>Where it finished</span>
          <b>{finishWords(p, leave)}</b>
        </div>
        <div>
          <span>The stroke</span>
          <b className={p.executionAssessed ? undefined : 'quiet'}>{stroke[0]!.toUpperCase() + stroke.slice(1)}</b>
        </div>
        {adj !== null && Math.abs(adj) >= 0.005 && (
          <div>
            <span>Break added vs straight</span>
            <b className="num">{signed(adj)}</b>
          </div>
        )}
        {xpot.ok && (
          <div>
            <span>After the stroke</span>
            <b className="num">
              {xpot.xpot.toFixed(2)}, the stroke {xpot.cost >= 0 ? 'cost' : 'saved'} {Math.abs(xpot.cost).toFixed(2)}
            </b>
          </div>
        )}
        {sg !== null && sgAdj !== null && Math.abs(sgAdj - sg) >= 0.005 && (
          <div>
            <span>Gained, counting the break</span>
            <b className="num">{signed(sgAdj)}</b>
          </div>
        )}
      </div>

      <button type="button" className="pc-edit" onClick={onEdit}>
        Edit putt {i + 1}
        <span className="pc-chev">›</span>
      </button>
    </div>
  );
}
