import { useRef } from 'react';
import { useApp } from '@/context/AppContext';
import { tiltOf, type Vec } from '@/services/orientation';

/** Halkanın kenarı (derece). Nokta titreyip durmasın diye çıkınca biraz daha geniş sayılır. */
const RING = 8;
const OUT = 10;
const R = 20;
const REACH = 42;

/** Telefon düz mü; eğim bilinmiyorsa düz sayılır. */
export function useFlat(up: Vec | null | undefined): boolean {
  const flat = useRef(true);
  if (!up) return true;
  flat.current = tiltOf(up).total <= (flat.current ? OUT : RING);
  return flat.current;
}

/** Su terazisi: nokta yüksekte kalan kenara kayar, telefon düzken halkanın içindedir. SVG içinde (0,0) merkezli. */
export function Level({ up, flat }: { up: Vec; flat: boolean }) {
  const { t } = useApp();
  const { x, y, total } = tiltOf(up);
  const k = Math.min(R / RING, REACH / Math.max(total, 1e-6));
  const ink = flat ? 'fill-emerald-600 dark:fill-emerald-400' : 'fill-amber-600 dark:fill-amber-400';
  return (
    <g role="img" aria-label={t('qiblaLevel', { n: Math.round(total) })} data-flat={flat}>
      <circle
        r={R}
        strokeWidth={2.5}
        className={`fill-white/80 dark:fill-slate-900/80 ${flat ? 'stroke-emerald-600 dark:stroke-emerald-400' : 'stroke-slate-400 dark:stroke-slate-500'}`}
      />
      <path d="M-4 0H4M0 -4V4" strokeWidth={1.2} className="stroke-slate-400 dark:stroke-slate-500" />
      <circle cx={x * k} cy={-y * k} r={7} strokeWidth={2} className={`${ink} stroke-white dark:stroke-slate-950`} />
    </g>
  );
}

/** Haritanın ve gölge çizgisinin köşesindeki terazi. */
export function LevelBadge({ up, flat }: { up: Vec; flat: boolean }) {
  return (
    <svg
      viewBox="-52 -52 104 104"
      className="absolute bottom-2 left-2 w-[76px] h-[76px] rounded-full bg-white/90 dark:bg-slate-900/90 shadow border border-slate-200 dark:border-slate-700 pointer-events-none"
    >
      <Level up={up} flat={flat} />
    </svg>
  );
}
