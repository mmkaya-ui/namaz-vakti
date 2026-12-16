import { memo } from 'react';
import { RotateCcw } from 'lucide-react';
import { useApp } from '@/context/AppContext';

export const ResetBtn = memo(function ResetBtn({ onClick }: { onClick: () => void }) {
  const { t, fs } = useApp();
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="px-2 py-1 rounded-md bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 hover:bg-orange-100 dark:hover:bg-orange-900/40 transition flex items-center space-x-1 border border-orange-100 dark:border-orange-900/30"
      title={t('resetStep')}
    >
      <RotateCcw size={14} />
      <span className="text-xs font-bold" style={fs(0.75)}>
        {t('reset')}
      </span>
    </button>
  );
});
