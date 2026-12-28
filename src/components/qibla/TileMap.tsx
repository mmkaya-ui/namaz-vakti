import { useEffect, useMemo, useRef, useState } from 'react';
import { LocateFixed, Minus, Plus } from 'lucide-react';
import { Kaaba } from '@/components/qibla/parts';
import { useApp } from '@/context/AppContext';
import { qiblaBearing } from '@/services/qibla';
import type { Coords } from '@/types';

const TILE = 256;
const MIN_ZOOM = 12;
const MAX_ZOOM = 19;
const RAD = Math.PI / 180;

/** Web Mercator: dünya 0..1 karesi. */
const toMap = ({ lat, lng }: Coords) => ({
  x: (lng + 180) / 360,
  y: (1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2
});
const toCoords = ({ x, y }: { x: number; y: number }): Coords => ({
  lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / RAD,
  lng: x * 360 - 180
});

/**
 * Kuzeyi yukarıda duran harita. Nokta hep ortadadır, harita altından kayar; kıble çizgisi ortadaki yerin çizgisidir.
 * Karolar OpenStreetMap'ten, yalnızca bakılan yer için gelir.
 */
export function TileMap({ coords, onProblem }: { coords: Coords; onProblem: (failed: boolean) => void }) {
  const { t } = useApp();
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [centre, setCentre] = useState(() => toMap(coords));
  const [zoom, setZoom] = useState(17);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ gap: number; zoom: number } | null>(null);

  useEffect(() => setCentre(toMap(coords)), [coords]);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => setSize({ width: box.clientWidth, height: box.clientHeight });
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const level = Math.round(zoom);
  const scale = 2 ** (zoom - level);
  const world = TILE * 2 ** level;
  const bearing = useMemo(() => qiblaBearing(toCoords(centre)), [centre]);

  const tiles = useMemo(() => {
    const left = centre.x * world - size.width / 2 / scale;
    const top = centre.y * world - size.height / 2 / scale;
    const list: { key: string; url: string; x: number; y: number }[] = [];
    if (size.width === 0) return list;
    const count = 2 ** level;
    for (let y = Math.floor(top / TILE); y * TILE < top + size.height / scale; y++) {
      if (y < 0 || y >= count) continue;
      for (let x = Math.floor(left / TILE); x * TILE < left + size.width / scale; x++) {
        const wrapped = ((x % count) + count) % count;
        list.push({
          key: `${level}/${x}/${y}`,
          url: `https://tile.openstreetmap.org/${level}/${wrapped}/${y}.png`,
          x: (x * TILE - left) * scale,
          y: (y * TILE - top) * scale
        });
      }
    }
    return list;
  }, [centre, level, scale, size, world]);

  const change = (next: number) => setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next)));
  const gapOf = () => {
    const [a, b] = [...touches.current.values()];
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
  };
  const release = (id: number) => {
    touches.current.delete(id);
    pinch.current = null;
  };

  const button = 'w-11 h-11 flex items-center justify-center rounded-full bg-white/95 dark:bg-slate-900 shadow border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200';
  const { width, height } = size;
  const mid = { x: width / 2, y: height / 2 };
  const reach = Math.hypot(width, height);
  const dir = { x: Math.sin(bearing * RAD), y: -Math.cos(bearing * RAD) };
  const mark = Math.min(
    Math.abs((mid.x - 24) / (dir.x || 1e-6)),
    Math.abs((mid.y - 24) / (dir.y || 1e-6))
  );

  return (
    <div
      ref={boxRef}
      data-testid="qibla-map"
      style={{ touchAction: 'none' }}
      className="relative w-full flex-1 min-h-[280px] max-h-[460px] rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-900 cursor-grab"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        pinch.current = touches.current.size === 2 ? { gap: gapOf(), zoom } : null;
      }}
      onPointerMove={(e) => {
        const before = touches.current.get(e.pointerId);
        if (!before) return;
        touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinch.current && touches.current.size === 2) {
          change(pinch.current.zoom + Math.log2(gapOf() / pinch.current.gap));
          return;
        }
        if (touches.current.size > 1) return;
        const dx = (e.clientX - before.x) / (world * scale);
        const dy = (e.clientY - before.y) / (world * scale);
        setCentre((c) => ({ x: (c.x - dx + 1) % 1, y: Math.min(1, Math.max(0, c.y - dy)) }));
      }}
      onPointerUp={(e) => release(e.pointerId)}
      onPointerCancel={(e) => release(e.pointerId)}
      onWheel={(e) => change(zoom - e.deltaY / 400)}
    >
      <div className="absolute inset-0 dark:[filter:invert(1)_hue-rotate(180deg)_brightness(.85)_contrast(.9)]">
        {tiles.map(({ key, url, x, y }) => (
          <img
            key={key}
            src={url}
            alt=""
            draggable={false}
            onLoad={() => onProblem(false)}
            onError={() => onProblem(true)}
            className="absolute max-w-none select-none"
            style={{ left: x, top: y, width: TILE * scale + 0.5, height: TILE * scale + 0.5 }}
          />
        ))}
      </div>
      <svg aria-hidden className="absolute inset-0 w-full h-full pointer-events-none">
        <line x1={mid.x} y1={mid.y} x2={mid.x + dir.x * reach} y2={mid.y + dir.y * reach} stroke="#fff" strokeWidth={8} strokeOpacity={0.7} />
        <line x1={mid.x} y1={mid.y} x2={mid.x + dir.x * reach} y2={mid.y + dir.y * reach} stroke="#059669" strokeWidth={4.5} />
        <circle cx={mid.x} cy={mid.y} r={9} fill="#fff" stroke="#059669" strokeWidth={4} />
        <g transform={`translate(${mid.x + dir.x * mark} ${mid.y + dir.y * mark}) scale(1.25)`}>
          <Kaaba />
        </g>
      </svg>
      <span className="absolute top-2 left-2 w-8 h-8 rounded-full bg-black/80 text-red-300 font-bold flex items-center justify-center pointer-events-none">
        {t('qiblaNorth')}
      </span>
      <div className="absolute top-2 right-2 flex flex-col gap-2" onPointerDown={(e) => e.stopPropagation()}>
        <button type="button" aria-label={t('qiblaZoomIn')} disabled={zoom >= MAX_ZOOM} onClick={() => change(level + 1)} className={button}>
          <Plus size={20} />
        </button>
        <button type="button" aria-label={t('qiblaZoomOut')} disabled={zoom <= MIN_ZOOM} onClick={() => change(level - 1)} className={button}>
          <Minus size={20} />
        </button>
        <button type="button" aria-label={t('qiblaMapHome')} onClick={() => setCentre(toMap(coords))} className={button}>
          <LocateFixed size={20} />
        </button>
      </div>
      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer noopener"
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute bottom-0 right-0 px-1.5 py-0.5 bg-white/90 text-slate-700 text-[10px] rounded-tl"
      >
        © OpenStreetMap
      </a>
    </div>
  );
}
