import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { LocateFixed, Minus, Plus } from 'lucide-react';
import { Kaaba } from '@/components/qibla/parts';
import { useApp } from '@/context/AppContext';
import { toCoords, toMap } from '@/services/landmark';
import { qiblaBearing } from '@/services/qibla';
import type { Coords } from '@/types';

const TILE = 256;
const MIN_ZOOM = 12;
const MAX_ZOOM = 19;
const RAD = Math.PI / 180;
/** Parmak bundan az oynadıysa kaydırma değil dokunuştur (piksel). */
const TAP = 10;
/** Sağ üstteki düğmelerin kapladığı yer. */
const BUTTONS = { width: 72, height: 176 };

/**
 * İki hâli vardır. up verilmezse kuzey yukarıdadır, harita kayar: onPick yoksa ortadaki nokta seçilir (onMove),
 * varsa here yerinde durur ve dokunulan yer seçilir. up verilirse harita elle oynamaz: here ortada durur,
 * up yönü yukarı gelir ve mark görünecek kadar uzaktan bakılır.
 * Karolar OpenStreetMap'ten, yalnızca bakılan yer için gelir.
 */
export function TileMap({
  view,
  home,
  here,
  mark = null,
  up,
  aim = false,
  onMove,
  onPick,
  onProblem,
  children
}: {
  /** Değişince harita buraya gelir. */
  view: Coords;
  /** "Konumuma dön" ile gelinen yer. */
  home: Coords;
  here: Coords;
  mark?: Coords | null;
  up?: number;
  /** Telefonun baktığı yönü gösteren ok. */
  aim?: boolean;
  onMove?: (centre: Coords) => void;
  onPick?: (place: Coords) => void;
  onProblem: (failed: boolean) => void;
  children?: ReactNode;
}) {
  const { t } = useApp();
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [moved, setMoved] = useState(() => toMap(view));
  const [picked, setPicked] = useState(17);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ gap: number; zoom: number } | null>(null);
  const tap = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => setMoved(toMap(view)), [view]);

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

  const { width, height } = size;
  const mid = { x: width / 2, y: height / 2 };
  const fixed = up !== undefined;
  const centre = useMemo(() => (fixed ? toMap(here) : moved), [fixed, here, moved]);
  const zoom = useMemo(() => {
    if (!fixed || !mark || width === 0) return picked;
    const [a, b] = [toMap(here), toMap(mark)];
    const far = Math.max(1e-9, Math.hypot(b.x - a.x, b.y - a.y));
    return clampZoom(Math.log2((Math.min(width, height) * 0.27) / (far * TILE)));
  }, [fixed, here, mark, picked, width, height]);

  const level = Math.round(zoom);
  const scale = 2 ** (zoom - level);
  const world = TILE * 2 ** level;
  const bearing = useMemo(() => qiblaBearing(here), [here]);
  // Dönen haritanın köşeleri boş kalmasın diye karolar çapı kadar bir kareye döşenir.
  const plane = useMemo(() => {
    const side = Math.ceil(Math.hypot(width, height));
    return fixed ? { width: side, height: side } : { width, height };
  }, [fixed, width, height]);

  const tiles = useMemo(() => {
    const left = centre.x * world - plane.width / 2 / scale;
    const top = centre.y * world - plane.height / 2 / scale;
    const list: { key: string; url: string; x: number; y: number }[] = [];
    if (plane.width === 0) return list;
    const count = 2 ** level;
    for (let y = Math.floor(top / TILE); y * TILE < top + plane.height / scale; y++) {
      if (y < 0 || y >= count) continue;
      for (let x = Math.floor(left / TILE); x * TILE < left + plane.width / scale; x++) {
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
  }, [centre, level, scale, plane, world]);

  const change = (next: number) => setPicked(clampZoom(next));
  const gapOf = () => {
    const [a, b] = [...touches.current.values()];
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
  };
  const release = (id: number) => {
    touches.current.delete(id);
    pinch.current = null;
  };

  const turned = (up ?? 0) * RAD;
  /** Haritadaki bir yerin ekrandaki yeri. */
  const onScreen = (place: Coords) => {
    const p = toMap(place);
    const dx = (p.x - centre.x - Math.round(p.x - centre.x)) * world * scale;
    const dy = (p.y - centre.y) * world * scale;
    return { x: mid.x + dx * Math.cos(turned) + dy * Math.sin(turned), y: mid.y - dx * Math.sin(turned) + dy * Math.cos(turned) };
  };
  const from = onScreen(here);
  const to = mark && onScreen(mark);
  const reach = Math.hypot(width, height) * 2;
  const dir = { x: Math.sin(bearing * RAD - turned), y: -Math.cos(bearing * RAD - turned) };
  const kaaba = edgeOf(from, dir, width, height, !fixed);
  const button = 'w-11 h-11 flex items-center justify-center rounded-full bg-white/95 dark:bg-slate-900 shadow border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200';

  return (
    <div
      ref={boxRef}
      data-testid="qibla-map"
      style={fixed ? undefined : { touchAction: 'none' }}
      className={`relative w-full flex-1 min-h-[280px] max-h-[460px] rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-900 ${fixed ? '' : onPick ? 'cursor-crosshair' : 'cursor-grab'}`}
      onPointerDown={(e) => {
        if (fixed) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        tap.current = touches.current.size === 1 ? { x: e.clientX, y: e.clientY } : null;
        pinch.current = touches.current.size === 2 ? { gap: gapOf(), zoom } : null;
      }}
      onPointerMove={(e) => {
        const before = touches.current.get(e.pointerId);
        if (!before || fixed) return;
        // Dokunurken parmak biraz oynar; harita ancak kaydırma başlayınca yürür.
        if (tap.current && Math.hypot(e.clientX - tap.current.x, e.clientY - tap.current.y) < TAP) return;
        tap.current = null;
        touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinch.current && touches.current.size === 2) {
          change(pinch.current.zoom + Math.log2(gapOf() / pinch.current.gap));
          return;
        }
        if (touches.current.size > 1) return;
        const next = {
          x: (moved.x - (e.clientX - before.x) / (world * scale) + 1) % 1,
          y: Math.min(1, Math.max(0, moved.y - (e.clientY - before.y) / (world * scale)))
        };
        setMoved(next);
        onMove?.(toCoords(next));
      }}
      onPointerUp={(e) => {
        const at = tap.current;
        tap.current = null;
        release(e.pointerId);
        if (!at || !onPick || fixed) return;
        const box = e.currentTarget.getBoundingClientRect();
        onPick(
          toCoords({
            x: (centre.x + (at.x - box.left - mid.x) / (world * scale) + 1) % 1,
            y: centre.y + (at.y - box.top - mid.y) / (world * scale)
          })
        );
      }}
      onPointerCancel={(e) => {
        tap.current = null;
        release(e.pointerId);
      }}
      onWheel={(e) => !fixed && change(zoom - e.deltaY / 400)}
    >
      <div
        className="absolute dark:[filter:invert(1)_hue-rotate(180deg)_brightness(.85)_contrast(.9)]"
        style={{
          left: (width - plane.width) / 2,
          top: (height - plane.height) / 2,
          width: plane.width,
          height: plane.height,
          transform: fixed ? `rotate(${-up}deg)` : undefined
        }}
      >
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
        <line x1={from.x} y1={from.y} x2={from.x + dir.x * reach} y2={from.y + dir.y * reach} stroke="#fff" strokeWidth={8} strokeOpacity={0.7} />
        <line x1={from.x} y1={from.y} x2={from.x + dir.x * reach} y2={from.y + dir.y * reach} stroke="#059669" strokeWidth={4.5} />
        {to && (
          <>
            <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="#fff" strokeWidth={6} strokeOpacity={0.8} />
            <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="#b45309" strokeWidth={3} strokeDasharray="7 5" />
          </>
        )}
        <circle cx={from.x} cy={from.y} r={9} fill="#fff" stroke="#059669" strokeWidth={4} />
        {kaaba && (
          <g transform={`translate(${kaaba.x} ${kaaba.y}) scale(1.25)`}>
            <Kaaba />
          </g>
        )}
        {to && (
          <path
            data-testid="qibla-mark"
            transform={`translate(${to.x} ${to.y})`}
            d="M0 0 C-3 -9 -12 -14 -12 -23 A12 12 0 1 1 12 -23 C12 -14 3 -9 0 0 Z M0 -28 A5 5 0 1 0 0 -18 A5 5 0 1 0 0 -28 Z"
            fillRule="evenodd"
            fill="#b45309"
            stroke="#fff"
            strokeWidth={2}
          />
        )}
        {aim && <path transform={`translate(${mid.x} 8)`} d="M0 0 L-9 16 L0 12 L9 16 Z" fill="#0f172a" stroke="#fff" strokeWidth={2} />}
      </svg>
      {!fixed && (
        <>
          <span className="absolute top-2 left-2 px-1.5 pt-0.5 pb-1 rounded-lg bg-black/80 text-red-300 font-bold leading-none flex flex-col items-center pointer-events-none">
            <span aria-hidden className="text-[10px]">
              ▲
            </span>
            {t('qiblaNorth')}
          </span>
          <div className="absolute top-2 right-2 flex flex-col gap-2" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
            <button type="button" aria-label={t('qiblaZoomIn')} disabled={zoom >= MAX_ZOOM} onClick={() => change(level + 1)} className={button}>
              <Plus size={20} />
            </button>
            <button type="button" aria-label={t('qiblaZoomOut')} disabled={zoom <= MIN_ZOOM} onClick={() => change(level - 1)} className={button}>
              <Minus size={20} />
            </button>
            <button
              type="button"
              aria-label={t('qiblaMapHome')}
              onClick={() => {
                setMoved(toMap(home));
                onMove?.(home);
              }}
              className={button}
            >
              <LocateFixed size={20} />
            </button>
          </div>
        </>
      )}
      {children}
      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer noopener"
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        className="absolute bottom-0 right-0 px-1.5 py-0.5 bg-white/90 text-slate-700 text-[10px] rounded-tl"
      >
        © OpenStreetMap
      </a>
    </div>
  );
}

const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

/** Çizginin kutudan çıkmadan önceki son yeri; düğmelerin altında kalmaz. Başlangıç görünmüyorsa null. */
function edgeOf(from: { x: number; y: number }, dir: { x: number; y: number }, width: number, height: number, buttons: boolean) {
  const PAD = 24;
  /** Üst ortada telefonun yön oku durabilir. */
  const top = buttons ? PAD : 48;
  const free = (d: number) => {
    const [x, y] = [from.x + dir.x * d, from.y + dir.y * d];
    if (x < PAD || y < top || x > width - PAD || y > height - PAD - 14) return false;
    return !(buttons && x > width - BUTTONS.width && y < BUTTONS.height);
  };
  if (!free(0)) return null;
  let d = 0;
  while (free(d + 4)) d += 4;
  return { x: from.x + dir.x * d, y: from.y + dir.y * d };
}
