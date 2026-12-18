import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '@/context/AppContext';

/** Alttan açılan onay penceresi. Dışına dokununca veya Escape ile kapanır. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { fs } = useApp();
  const id = useId();
  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    boxRef.current?.focus();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      before?.focus?.();
    };
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center modal-overlay" onClick={onClose}>
      <div
        ref={boxRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-850 w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl shadow-2xl border-t dark:border-slate-700 p-5 pb-safe outline-none animate-fade-in"
      >
        <h2 id={id} className="font-bold text-slate-800 dark:text-slate-100" style={fs(1.02)}>
          {title}
        </h2>
        {children}
      </div>
    </div>,
    document.body
  );
}

const STYLES = {
  primary: 'bg-emerald-700 hover:bg-emerald-600 text-white',
  danger: 'bg-red-700 hover:bg-red-600 text-white',
  plain: 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'
};

export function SheetButton({
  kind,
  onClick,
  children,
  className = 'w-full'
}: {
  kind: keyof typeof STYLES;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  const { fs } = useApp();
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-[46px] px-3 py-2 rounded-xl font-semibold transition active:scale-[0.98] ${STYLES[kind]} ${className}`}
      style={fs(0.75)}
    >
      {children}
    </button>
  );
}
