import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { greenSize, readLine, type GreenMap, type MapPin } from '../lib/greens';
import { HEIGHT_RAMP, SLOPE_BANDS, buildField, relief, type GreenView } from '../lib/greenBook';
import { frameFor, paintPage, paintPutt, readInk, toGreen } from '../lib/greenPaint';
import { GreenNoteBox } from './GreenNoteBox';
import { Sheet } from './Sheet';

const VIEWS: [GreenView, string][] = [
  ['slope', 'Slope'],
  ['height', 'Height'],
  ['numbers', 'Numbers'],
];
const VIEW_KEY = 'break.greenView';
/** The faces the page prints in. Canvas text does not wait for a font, so the sheet asks first. */
const FACES = ['700 12px "Barlow Condensed"', '700 10px "Barlow Semi Condensed"'];

type Pt = [number, number];

function savedView(): GreenView {
  try {
    const v = localStorage.getItem(VIEW_KEY);
    return VIEWS.find(([k]) => k === v)?.[0] ?? 'slope';
  } catch {
    return 'slope';
  }
}

/** 7 inches, 1 foot, 1½ feet: inches under a foot, then feet to the nearest half. */
export function howMuch(inches: number): string {
  const n = Math.round(Math.abs(inches));
  if (n < 12) return `${n} ${n === 1 ? 'inch' : 'inches'}`;
  const halves = Math.round(n / 6);
  const whole = Math.floor(halves / 2);
  const text = `${whole}${halves % 2 ? '½' : ''}`;
  return `${text} ${halves === 2 ? 'foot' : 'feet'}`;
}

/** The outline of a green, small, for the button that opens it. */
export function GreenOutline({ map, size = 22 }: { map: GreenMap; size?: number }) {
  const us = map.outline.map((p) => p[0]);
  const vs = map.outline.map((p) => p[1]);
  const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
  const k = (size - 3) / Math.max(u1 - u0, v1 - v0);
  const ox = (size - (u1 - u0) * k) / 2;
  const oy = (size - (v1 - v0) * k) / 2;
  const d = map.outline
    .map(([u, v], i) => `${i ? 'L' : 'M'}${(ox + (u - u0) * k).toFixed(1)} ${(oy + (v1 - v) * k).toFixed(1)}`)
    .join(' ');
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <path
        d={`${d} Z`}
        fill="var(--good)"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** What the colours mean, printed under the page the way a green book prints it. */
function GreenKey({ view, deep, wide, fallIn }: { view: GreenView; deep: number; wide: number; fallIn: number }) {
  return (
    <div className="gm-key">
      <div className="gm-key-head">
        <b>{view === 'height' ? 'Height' : 'Slope, percent'}</b>
        <span>
          {Math.round(deep)} yards deep, {Math.round(wide)} wide
        </span>
      </div>
      {view === 'height' ? (
        <>
          <i
            className="gm-ramp"
            style={{ background: `linear-gradient(90deg, ${HEIGHT_RAMP.map(([t, c]) => `${c} ${t * 100}%`).join(', ')})` }}
          />
          <div className="gm-ramp-ends">
            <span>Low</span>
            <span>{howMuch(fallIn)} from low to high</span>
            <span>High</span>
          </div>
        </>
      ) : (
        <div className={view === 'numbers' ? 'gm-strip pale' : 'gm-strip'}>
          {SLOPE_BANDS.map((b) => (
            <span key={b.label}>
              <i style={{ background: b.color }} />
              {b.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

const NOTES: Record<GreenView, string> = {
  slope: 'Arrows run downhill. Thin lines are 3 inches of height apart.',
  height: 'Arrows run downhill, longer where it is steeper.',
  numbers: '',
};

/**
 * One green, all of it on screen, front at the bottom, drawn like a page from a green book. Three
 * pages: slope in colour, height from low to high, and slope numbers. Tap the flag, then your
 * ball, and it reads the line: how far, how much up or down, and which way it falls across. After
 * that a tap moves whichever of Flag or Ball is picked (the ball, unless you pick the flag), and
 * either one can be dragged by grabbing it. Moving "the nearer one" kept grabbing the wrong marker.
 */
export function GreenSheet({
  map,
  title,
  source,
  noteKey,
  onUse,
  onBack,
  backLabel,
  onPrev,
  onNext,
  onClose,
}: {
  map: GreenMap;
  title: string;
  source: string;
  noteKey?: string | null;
  /** Logging only: puts the distance in the box and keeps the spots on the putt. */
  onUse?: (pin: MapPin, feet: number) => void;
  onBack?: () => void;
  backLabel?: string;
  onPrev?: () => void;
  onNext?: () => void;
  onClose: () => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  /** Each page without the flag and ball. Painted once, so a drag only redraws the putt and turning back to a page is instant. */
  const pages = useRef<{ made: string; map: GreenMap; byView: Map<GreenView, HTMLCanvasElement> } | null>(null);
  const [width, setWidth] = useState(0);
  const [view, setView] = useState<GreenView>(savedView);
  const [faces, setFaces] = useState(false);
  const [flag, setFlag] = useState<Pt | null>(null);
  const [ball, setBall] = useState<Pt | null>(null);
  const [target, setTarget] = useState<'flag' | 'ball'>('flag');
  const dragging = useRef<'flag' | 'ball' | null>(null);

  useEffect(() => {
    setFlag(null);
    setBall(null);
    setTarget('flag');
  }, [map]);

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!document.fonts) return;
    let live = true;
    Promise.all(FACES.map((f) => document.fonts.load(f))).then(
      () => live && setFaces(true),
      () => {},
    );
    return () => {
      live = false;
    };
  }, []);

  const field = useMemo(() => buildField(map), [map]);
  const maxH = Math.min(typeof window === 'undefined' ? 480 : window.innerHeight * 0.42, 520);
  const frame = useMemo(() => (width ? frameFor(map, width, maxH) : null), [map, width, maxH]);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv || !frame) return;
    const dpr = window.devicePixelRatio || 1;
    const ink = readInk();
    const made = [frame.cw, frame.ch, dpr, ink.card, faces].join('|');
    if (pages.current?.made !== made || pages.current.map !== map) pages.current = { made, map, byView: new Map() };
    let base = pages.current.byView.get(view);
    if (!base) {
      base = document.createElement('canvas');
      base.width = Math.round(frame.cw * dpr);
      base.height = Math.round(frame.ch * dpr);
      const pen = base.getContext('2d');
      if (!pen) return;
      pen.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintPage(pen, map, field, frame, view, ink);
      pages.current.byView.set(view, base);
    }
    if (cv.width !== base.width || cv.height !== base.height) {
      cv.width = base.width;
      cv.height = base.height;
    }
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintPutt(ctx, frame, flag, ball, ink);
  }, [map, field, frame, view, faces, flag, ball]);

  const pick = (v: GreenView) => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      // Private windows can refuse storage; the page still turns.
    }
  };

  const at = (e: PointerEvent<HTMLCanvasElement>): Pt => {
    const box = e.currentTarget.getBoundingClientRect();
    return frame ? toGreen(frame, e.clientX - box.left, e.clientY - box.top) : [0, 0];
  };
  const near = (p: Pt, q: Pt | null) => !!q && !!frame && Math.hypot(p[0] - q[0], p[1] - q[1]) * frame.scale < 26;
  const put = (which: 'flag' | 'ball', p: Pt) => (which === 'flag' ? setFlag(p) : setBall(p));

  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = at(e);
    // Grabbing a marker drags that marker, whatever is picked below.
    dragging.current = near(p, ball) ? 'ball' : near(p, flag) ? 'flag' : null;
    if (dragging.current) e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    if (dragging.current) put(dragging.current, at(e));
  };
  const up = (e: PointerEvent<HTMLCanvasElement>) => {
    if (dragging.current) {
      dragging.current = null;
      return;
    }
    const p = at(e);
    put(target, p);
    if (target === 'flag' && !ball) setTarget('ball');
  };

  const size = useMemo(() => greenSize(map), [map]);
  const fallIn = useMemo(() => {
    const { low, high } = relief(field, map.outline);
    return (high - low) / 0.0254;
  }, [field, map]);
  const read = flag && ball ? readLine(map, flag, ball) : null;
  const feet = read ? Math.max(1, Math.round(read.feet)) : 0;
  const prompt = !flag
    ? 'Tap where the flag is.'
    : !ball
      ? 'Now tap your ball.'
      : target === 'ball'
        ? 'Tap to move your ball. Drag either one.'
        : 'Tap to move the flag. Drag either one.';

  const navHead =
    onPrev || onNext ? (
      <div className="gm-step-head">
        <button type="button" className="pill-btn icon" disabled={!onPrev} aria-label="Previous green" onClick={onPrev}>
          <svg width="8" height="13" viewBox="0 0 9 14" aria-hidden="true">
            <path d="M7.5 1.5 2 7l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <h3 className="sheet-title">{title}</h3>
        <button type="button" className="pill-btn icon" disabled={!onNext} aria-label="Next green" onClick={onNext}>
          <svg width="8" height="13" viewBox="0 0 9 14" aria-hidden="true">
            <path d="M1.5 1.5 7 7l-5.5 5.5" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
    ) : undefined;

  return (
    <Sheet title={title} onClose={onClose} onBack={onBack} backLabel={backLabel} head={navHead} tall>
      <div className="seg seg-quiet gm-views" role="group" aria-label="Page">
        {VIEWS.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={view === k} onClick={() => pick(k)}>
            {label}
          </button>
        ))}
      </div>
      <div className="gm-wrap" ref={wrap}>
        <canvas
          ref={canvas}
          className="gm-canvas"
          style={{ width: frame?.cw ?? 0, height: frame?.ch ?? 0 }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          role="img"
          aria-label="Green map, front at the bottom. Arrows run downhill. Tap to place the flag, then your ball."
        />
      </div>
      <GreenKey view={view} deep={size.deep} wide={size.wide} fallIn={fallIn} />
      <div className="gm-pick">
        {(['flag', 'ball'] as const).map((w) => (
          <button key={w} type="button" aria-pressed={target === w} onClick={() => setTarget(w)}>
            {w === 'flag' ? 'Flag' : 'Ball'}
          </button>
        ))}
      </div>
      <p className="gm-prompt">{prompt}</p>
      {read && (
        <div className="gm-read">
          <div className="gm-feet">
            <b className="num">{feet}</b>
            <span>ft</span>
          </div>
          <div className="gm-line">
            <strong>{Math.abs(read.riseIn) < 1 ? 'Flat' : read.riseIn > 0 ? 'Uphill' : 'Downhill'}</strong>
            <span>
              {Math.abs(read.riseIn) < 1
                ? 'under an inch either way'
                : `${read.riseIn > 0 ? 'climbs' : 'drops'} ${howMuch(read.riseIn)} to the hole · ${Math.abs(read.risePct).toFixed(1)}%`}
            </span>
          </div>
          <div className="gm-line">
            <strong>
              {Math.abs(read.sidePct) < 0.5
                ? 'Straight'
                : read.sidePct > 0
                  ? 'Breaks left to right'
                  : 'Breaks right to left'}
            </strong>
            <span>
              {Math.abs(read.sidePct) < 0.5
                ? 'under 0.5% side slope'
                : `${Math.abs(read.sidePct).toFixed(1)}% side slope`}
            </span>
          </div>
        </div>
      )}
      <div className="gm-actions">
        {read && onUse && (
          <button
            type="button"
            className="btn btn-primary btn-wide"
            onClick={() =>
              onUse(
                {
                  flag: flag!,
                  ball: ball!,
                  rise: Number(read.risePct.toFixed(2)),
                  side: Number(read.sidePct.toFixed(2)),
                },
                feet,
              )
            }
          >
            Use {feet} ft
          </button>
        )}
        {(flag || ball) && (
          <button
            type="button"
            className="btn btn-ghost btn-wide"
            onClick={() => (setFlag(null), setBall(null), setTarget('flag'))}
          >
            Start over
          </button>
        )}
      </div>
      <GreenNoteBox noteKey={noteKey} />
      <p className="small muted gm-note">
        {NOTES[view]} Squares are 1 yard, and the numbers down the sides are yards from the front. From {source} and
        OpenStreetMap outlines; not checked against this green yet.
      </p>
    </Sheet>
  );
}
