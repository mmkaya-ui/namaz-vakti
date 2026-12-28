import type { ReactNode } from 'react';
import { useApp } from '@/context/AppContext';

export const CARD = 'bg-white dark:bg-slate-850 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800';
export const MUTED = 'text-slate-500 dark:text-slate-400';
export const INK = 'text-slate-800 dark:text-slate-100';
export const ACCENT = 'text-emerald-700 dark:text-emerald-400';

/** Üstteki büyük yönerge ve altındaki kısa açıklama. */
export function Headline({ title, sub }: { title: string; sub: string }) {
  const { fs } = useApp();
  return (
    <div className="text-center px-1">
      <h2 data-testid="qibla-title" className={`font-bold tabular-nums ${INK}`} style={{ ...fs(1.15), lineHeight: 1.2 }}>
        {title}
      </h2>
      <p className={MUTED} style={fs(0.69)}>
        {sub}
      </p>
    </div>
  );
}

export function Note({ icon, warn = false, children }: { icon: ReactNode; warn?: boolean; children: ReactNode }) {
  const { fs } = useApp();
  return (
    <div
      className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border leading-snug ${
        warn
          ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
          : 'bg-white dark:bg-slate-850 border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-300 shadow-sm'
      }`}
      style={fs(0.69)}
    >
      <span className={`shrink-0 ${warn ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>{icon}</span>
      <span className="min-w-0">{children}</span>
    </div>
  );
}

export function BigButton({ primary = false, disabled = false, onClick, children }: { primary?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  const { fs } = useApp();
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`w-full min-h-[46px] px-3 py-2 rounded-xl font-semibold transition active:scale-[0.98] disabled:opacity-40 ${
        primary
          ? 'bg-emerald-700 hover:bg-emerald-600 text-white'
          : 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
      }`}
      style={fs(0.79)}
    >
      {children}
    </button>
  );
}

/** Kâbe işareti; SVG içinde (0,0) merkezli, 26 birim çapında. */
export function Kaaba() {
  return (
    <g>
      <circle r={13} className="fill-emerald-600 dark:fill-emerald-400" />
      <rect x={-6.5} y={-6.5} width={13} height={13} rx={1} fill="#0b0b0b" />
      <rect x={-6.5} y={-3.6} width={13} height={2.2} fill="#e8b93c" />
    </g>
  );
}

const TICKS = Array.from({ length: 72 }, (_, i) => i * 5);

/** Kadranın çizgileri; r = 100. */
export function DialTicks() {
  return (
    <g>
      {TICKS.map((deg) => (
        <line
          key={deg}
          y1={-97}
          y2={deg % 45 === 0 ? -86 : -92}
          transform={`rotate(${deg})`}
          strokeWidth={deg % 45 === 0 ? 1.8 : 0.9}
          className={deg % 45 === 0 ? 'stroke-slate-500 dark:stroke-slate-200' : 'stroke-slate-300 dark:stroke-slate-600'}
        />
      ))}
    </g>
  );
}
