import { RefreshCw, X } from 'lucide-react';
import { useApp } from '@/context/AppContext';

interface PwaUpdateToastProps {
  visible: boolean;
  onUpdate: () => void;
  onClose: () => void;
}

export function PwaUpdateToast({ visible, onUpdate, onClose }: PwaUpdateToastProps) {
  const { t } = useApp();
  if (!visible) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 left-0 right-0 mx-auto max-w-md px-4 z-[65] animate-fade-in"
    >
      <div className="bg-slate-900 dark:bg-slate-800 text-white rounded-xl shadow-xl border border-slate-700 px-3 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <RefreshCw size={16} className="text-emerald-400 shrink-0" />
          <span className="text-xs font-medium truncate">{t('updateAvailable')}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onUpdate}
            className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-2.5 py-1 rounded-lg transition"
          >
            {t('updateNow')}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('dismiss')}
            className="text-slate-400 hover:text-white p-1 rounded"
          >
            <X size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
