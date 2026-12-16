import { memo } from 'react';

export const ProgressBar = memo(function ProgressBar({
  current,
  total
}: {
  current: number;
  total: number;
}) {
  const pct = total > 0 ? Math.min(100, (current / total) * 100) : 0;
  return (
    <div className="w-full bg-gray-200 dark:bg-slate-700 rounded-full h-2 mt-1 transform-gpu">
      <div
        className="bg-emerald-600 h-2 rounded-full transition-all duration-300 ease-out will-change-transform"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
});
