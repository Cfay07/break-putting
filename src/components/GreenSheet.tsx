import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { inside, readLine, slopeAt, type GreenMap, type MapPin } from '../lib/greens';
import { Sheet } from './Sheet';

const YD = 0.9144;
const PAD = 1.5;
const SHADES: [number, string][] = [
  [1, '#e2ecd6'],
  [2, '#eee4be'],
  [3, '#f0d2a8'],
  [4, '#eab896'],
  [99, '#e29c86'],
];

type Pt = [number, number];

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

/**
 * One green, all of it on screen, front at the bottom. Tap the flag, then your ball, and it reads
 * the line: how far, how much up or down, and which way it falls across. After that a tap moves
 * whichever of Flag or Ball is picked (the ball, unless you pick the flag), and either one can be
 * dragged by grabbing it. Moving "the nearer one" kept grabbing the wrong marker.
 */
export function GreenSheet({
  map,
  title,
  source,
  onUse,
  onClose,
}: {
  map: GreenMap;
  title: string;
  source: string;
  /** Logging only: puts the distance in the box and keeps the spots on the putt. */
  onUse?: (pin: MapPin, feet: number) => void;
  onClose: () => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [flag, setFlag] = useState<Pt | null>(null);
  const [ball, setBall] = useState<Pt | null>(null);
  const [target, setTarget] = useState<'flag' | 'ball'>('flag');
  const dragging = useRef<'flag' | 'ball' | null>(null);

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const us = map.outline.map((p) => p[0]);
  const vs = map.outline.map((p) => p[1]);
  const umin = Math.min(...us) - PAD;
  const umax = Math.max(...us) + PAD;
  const vmin = Math.min(...vs) - PAD;
  const vmax = Math.max(...vs) + PAD;
  const maxH = Math.min(typeof window === 'undefined' ? 480 : window.innerHeight * 0.46, 520);
  const scale = width ? Math.min(width / (umax - umin), maxH / (vmax - vmin)) : 0;
  const cw = (umax - umin) * scale;
  const ch = (vmax - vmin) * scale;
  const toPx = (u: number, v: number): Pt => [(u - umin) * scale, (vmax - v) * scale];

  useEffect(() => {
    const cv = canvas.current;
    if (!cv || !scale) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(cw * dpr);
    cv.height = Math.round(ch * dpr);
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const css = getComputedStyle(document.documentElement);
    const inkRgb = css.getPropertyValue('--ink-rgb').trim() || '20 57 43';
    const ink = css.getPropertyValue('--ink').trim() || '#14392b';
    const accent = css.getPropertyValue('--accent').trim() || '#b5603a';
    ctx.clearRect(0, 0, cw, ch);

    const path = new Path2D();
    map.outline.forEach(([u, v], i) => {
      const [x, y] = toPx(u, v);
      if (i) path.lineTo(x, y);
      else path.moveTo(x, y);
    });
    path.closePath();

    // Steepness, shaded in small cells inside the outline.
    ctx.save();
    ctx.clip(path);
    const cell = 3;
    for (let y = 0; y < ch; y += cell)
      for (let x = 0; x < cw; x += cell) {
        const u = umin + (x + cell / 2) / scale;
        const v = vmax - (y + cell / 2) / scale;
        const [gu, gv] = slopeAt(map, u, v);
        const pct = Math.hypot(gu, gv) * 100;
        ctx.fillStyle = (SHADES.find(([lim]) => pct < lim) ?? SHADES[SHADES.length - 1])[1];
        ctx.fillRect(x, y, cell + 0.5, cell + 0.5);
      }
    ctx.restore();

    // One-yard grid.
    ctx.strokeStyle = `rgb(${inkRgb} / 0.1)`;
    ctx.lineWidth = 1;
    for (let k = Math.ceil(umin / YD); k * YD < umax; k++) {
      const [x] = toPx(k * YD, 0);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, ch);
      ctx.stroke();
    }
    for (let k = Math.ceil(vmin / YD); k * YD < vmax; k++) {
      const [, y] = toPx(0, k * YD);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(cw, y);
      ctx.stroke();
    }

    // Arrows downhill, every two yards, longer where it is steeper.
    // Full-strength ink and a heavier line: this gets read in direct sun.
    ctx.strokeStyle = `rgb(${inkRgb} / 0.9)`;
    ctx.fillStyle = `rgb(${inkRgb} / 0.9)`;
    ctx.lineWidth = Math.max(1.8, scale * 0.1);
    const stepM = 2 * YD;
    for (let u = Math.ceil(umin / stepM) * stepM; u < umax; u += stepM)
      for (let v = Math.ceil(vmin / stepM) * stepM; v < vmax; v += stepM) {
        if (!inside(map.outline, u, v)) continue;
        const [gu, gv] = slopeAt(map, u, v);
        const pct = Math.hypot(gu, gv) * 100;
        const [x, y] = toPx(u, v);
        if (pct < 0.4) {
          ctx.beginPath();
          ctx.arc(x, y, 1.5, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }
        const n = Math.hypot(gu, gv);
        const dx = -gu / n;
        const dy = gv / n;
        const len = scale * (0.55 + Math.min(pct, 5) * 0.12);
        const [x0, y0, x1, y1] = [x - (dx * len) / 2, y - (dy * len) / 2, x + (dx * len) / 2, y + (dy * len) / 2];
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        const hs = Math.max(3, scale * 0.2);
        ctx.beginPath();
        ctx.moveTo(x1 + dx * hs, y1 + dy * hs);
        ctx.lineTo(x1 - dy * hs * 0.8, y1 + dx * hs * 0.8);
        ctx.lineTo(x1 + dy * hs * 0.8, y1 - dx * hs * 0.8);
        ctx.closePath();
        ctx.fill();
      }

    // Slope in percent printed across the green like a green book: every four yards, set between
    // the arrows, with a paper halo so it reads over the shading in sun.
    const paper = css.getPropertyValue('--paper').trim() || '#f2efe6';
    const numStep = 4 * YD;
    ctx.font = `700 ${Math.max(11, Math.min(14, scale * 0.55))}px "Barlow Condensed", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (let u = Math.ceil(umin / numStep) * numStep + YD; u < umax; u += numStep)
      for (let v = Math.ceil(vmin / numStep) * numStep + YD; v < vmax; v += numStep) {
        // Only where the whole number fits on the green, so none run over the outline.
        const half = 14 / scale;
        if (![[-half, 0], [half, 0], [0, half * 0.6], [0, -half * 0.6]].every(([du, dv]) => inside(map.outline, u + du, v + dv)))
          continue;
        const [gu, gv] = slopeAt(map, u, v);
        const label = (Math.hypot(gu, gv) * 100).toFixed(1);
        const [x, y] = toPx(u, v);
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = paper;
        ctx.strokeText(label, x, y);
        ctx.fillStyle = ink;
        ctx.fillText(label, x, y);
      }

    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.5;
    ctx.lineJoin = 'round';
    ctx.stroke(path);

    if (flag && ball) {
      const [fx, fy] = toPx(...flag);
      const [bx, by] = toPx(...ball);
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(fx, fy);
      ctx.stroke();
      ctx.restore();
    }
    if (ball) {
      const [bx, by] = toPx(...ball);
      ctx.beginPath();
      ctx.arc(bx, by, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    if (flag) {
      const [fx, fy] = toPx(...flag);
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(fx, fy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx, fy - 30);
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(fx, fy - 30);
      ctx.lineTo(fx + 17, fy - 24);
      ctx.lineTo(fx, fy - 18);
      ctx.closePath();
      ctx.fill();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, scale, flag, ball, width]);

  const at = (e: PointerEvent<HTMLCanvasElement>): Pt => {
    const box = e.currentTarget.getBoundingClientRect();
    return [umin + (e.clientX - box.left) / scale, vmax - (e.clientY - box.top) / scale];
  };
  const near = (p: Pt, q: Pt | null) => !!q && Math.hypot(p[0] - q[0], p[1] - q[1]) * scale < 26;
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

  const read = flag && ball ? readLine(map, flag, ball) : null;
  const feet = read ? Math.max(1, Math.round(read.feet)) : 0;
  const prompt = !flag
    ? 'Tap where the flag is.'
    : !ball
      ? 'Now tap your ball.'
      : target === 'ball'
        ? 'Tap to move your ball. Drag either one.'
        : 'Tap to move the flag. Drag either one.';

  return (
    <Sheet title={title} onClose={onClose}>
      <div className="gm-wrap" ref={wrap}>
        <canvas
          ref={canvas}
          className="gm-canvas"
          style={{ width: cw, height: ch }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          role="img"
          aria-label="Green map. Arrows run downhill. Tap to place the flag, then your ball."
        />
        <span className="gm-front">Front</span>
      </div>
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
      <div className="gm-key" aria-label="Slope key">
        {SHADES.map(([lim, col], i) => (
          <span key={lim}>
            <i style={{ background: col }} />
            {i === SHADES.length - 1 ? `${SHADES[i - 1][0]}%+` : `${i === 0 ? 0 : SHADES[i - 1][0]}–${lim}%`}
          </span>
        ))}
      </div>
      <p className="small muted gm-note">
        Numbers are the slope in percent. Arrows run downhill. Each square is 1 yard. From {source} and OpenStreetMap
        outlines; not checked against this green yet.
      </p>
    </Sheet>
  );
}
