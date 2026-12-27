import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { useApp } from '@/context/AppContext';

/** Dakika kutusu: eksi ve artı düğmeleri, istenirse elle yazma. Yarım kalan yazı kaydedilmez. */
export function MinuteStepper({
  id,
  label,
  value,
  min,
  max,
  onChange,
  className = ''
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  className?: string;
}) {
  const { fs } = useApp();
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (n: number) => Math.max(min, Math.min(max, n));
  const step = (delta: number) => {
    setDraft(null);
    onChange(clamp(value + delta));
  };
  const button =
    'px-2 py-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 active:scale-95 transition shrink-0';

  return (
    <div
      className={`flex items-center bg-slate-50 dark:bg-slate-900 border dark:border-slate-700 rounded-lg overflow-hidden ${className}`}
    >
      <button type="button" aria-label={`${label} -1`} onClick={() => step(-1)} className={button}>
        <Minus size={12} />
      </button>
      <input
        id={id}
        type="text"
        inputMode={min < 0 ? 'text' : 'numeric'}
        value={draft ?? String(value)}
        onChange={(e) => {
          const raw = e.target.value;
          if (!(min < 0 ? /^-?\d*$/ : /^\d*$/).test(raw)) return;
          setDraft(raw);
          if (/^-?\d+$/.test(raw)) onChange(clamp(parseInt(raw, 10)));
        }}
        onBlur={() => {
          if (min < 0 && (draft === '' || draft === '-')) onChange(0);
          setDraft(null);
        }}
        className="w-full min-w-0 bg-transparent px-1 py-1 text-xs font-mono text-center outline-none text-slate-700 dark:text-slate-300"
        style={fs(0.75)}
      />
      <button type="button" aria-label={`${label} +1`} onClick={() => step(1)} className={button}>
        <Plus size={12} />
      </button>
    </div>
  );
}
