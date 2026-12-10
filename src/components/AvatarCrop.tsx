import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { cropAvatar, releaseImage } from '../lib/avatar';
import { Sheet } from './Sheet';

const VIEW = 280;
const MAX_ZOOM = 4;

interface Frame {
  zoom: number;
  x: number;
  y: number;
}

/**
 * Drag to move, pinch or slide to zoom, and the circle shows exactly what your avatar will be.
 * The photo always covers the circle, so there is no way to save an empty edge.
 */
export function AvatarCrop({
  img,
  onSave,
  onClose,
}: {
  img: HTMLImageElement;
  onSave: (dataUrl: string) => void;
  onClose: () => void;
}) {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const cover = VIEW / Math.min(w, h);

  const clamp = (f: Frame): Frame => {
    const s = cover * f.zoom;
    const minX = VIEW - w * s;
    const minY = VIEW - h * s;
    return { zoom: f.zoom, x: Math.min(0, Math.max(minX, f.x)), y: Math.min(0, Math.max(minY, f.y)) };
  };
  const centered = (zoom: number): Frame =>
    clamp({ zoom, x: (VIEW - w * cover * zoom) / 2, y: (VIEW - h * cover * zoom) / 2 });

  const [frame, setFrame] = useState<Frame>(() => centered(1));
  useEffect(() => () => releaseImage(img), [img]);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);

  /** Zoom around a point in the viewport, so the face under your fingers stays put. */
  const zoomTo = (next: number, cx = VIEW / 2, cy = VIEW / 2) => {
    setFrame((f) => {
      const zoom = Math.min(MAX_ZOOM, Math.max(1, next));
      const k = zoom / f.zoom;
      return clamp({ zoom, x: cx - (cx - f.x) * k, y: cy - (cy - f.y) * k });
    });
  };

  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: frame.zoom };
    }
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const box = e.currentTarget.getBoundingClientRect();
      zoomTo(
        pinch.current.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.dist),
        (a.x + b.x) / 2 - box.left,
        (a.y + b.y) / 2 - box.top,
      );
      return;
    }
    setFrame((f) => clamp({ ...f, x: f.x + e.clientX - prev.x, y: f.y + e.clientY - prev.y }));
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  };

  const save = () => {
    const s = cover * frame.zoom;
    onSave(cropAvatar(img, -frame.x / s, -frame.y / s, VIEW / s));
  };

  const s = cover * frame.zoom;
  return (
    <Sheet title="Frame your photo" onClose={onClose}>
      <div
        className="crop-view"
        style={{ width: VIEW, height: VIEW }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onWheel={(e) => zoomTo(frame.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))}
      >
        <img
          src={img.src}
          alt=""
          draggable={false}
          style={{ width: w * s, height: h * s, transform: `translate(${frame.x}px, ${frame.y}px)` }}
        />
        <span className="crop-ring" aria-hidden="true" />
      </div>
      <label className="crop-zoom">
        <span>Zoom</span>
        <input
          type="range"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={frame.zoom}
          onChange={(e) => zoomTo(Number(e.target.value))}
          aria-label="Zoom"
        />
      </label>
      <p className="small muted" style={{ margin: '8px 0 0', textAlign: 'center' }}>
        Drag to move it. Pinch or slide to zoom.
      </p>
      <div className="crop-btns">
        <button type="button" className="btn" onClick={() => setFrame(centered(1))}>
          Reset
        </button>
        <button type="button" className="btn btn-primary" onClick={save}>
          Use photo
        </button>
      </div>
    </Sheet>
  );
}
