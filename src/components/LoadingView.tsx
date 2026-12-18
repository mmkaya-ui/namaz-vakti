import { memo } from 'react';
import { useApp } from '@/context/AppContext';

export const LoadingView = memo(function LoadingView() {
  const { t } = useApp();
  return (
    <div className="flex justify-center items-center p-8" role="status" aria-label={t('loading')}>
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-600 dark:border-emerald-400" />
    </div>
  );
});
