import { memo } from 'react';
import { CheckSquare } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import type { ZikrItem } from '@/types';

type ChecklistZikr = Extract<ZikrItem, { kind: 'checklist' }>;

export const ChecklistCard = memo(function ChecklistCard({
  current,
  onToggleItem,
  checkedState
}: {
  current: ChecklistZikr;
  onToggleItem: (idx: number) => void;
  checkedState: Record<number, boolean>;
}) {
  const { fs } = useApp();
  const list = current.list ?? [];

  return (
    <div className="bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm relative overflow-hidden flex flex-col h-full transition-colors duration-300">
      <div className="flex justify-between items-center mb-4 text-xs shrink-0 pb-2 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center space-x-2 text-emerald-600 dark:text-emerald-400 font-bold">
          <CheckSquare size={18} />
          <span style={fs(1)}>{current.title}</span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto mb-4 no-scrollbar">
        <div className="space-y-2 p-1">
          {list.map((item, idx) => {
            const isChecked = Boolean(checkedState[idx]);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onToggleItem(idx)}
                aria-pressed={isChecked}
                className={`w-full text-left flex items-center space-x-3 p-3 rounded-xl transition-all cursor-pointer select-none border ${
                  isChecked
                    ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-100 dark:border-emerald-900/50'
                    : 'bg-slate-50 dark:bg-slate-800/50 border-transparent hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <div
                  className={`w-6 h-6 rounded-lg flex items-center justify-center border-2 transition-colors shrink-0 ${
                    isChecked
                      ? 'bg-emerald-500 border-emerald-500 text-white'
                      : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-transparent'
                  }`}
                >
                  <CheckSquare size={14} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-start gap-2">
                    <p
                      className={`text-sm font-semibold leading-tight ${
                        isChecked
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                      style={fs(0.9)}
                    >
                      {item.text}
                    </p>
                    {item.arabic && (
                      <span
                        className="font-serif text-lg text-emerald-600 dark:text-emerald-500 ml-2 whitespace-nowrap"
                        dir="rtl"
                      >
                        {item.arabic}
                      </span>
                    )}
                  </div>
                  {item.sub && (
                    <p
                      className={`text-xs whitespace-normal ${
                        isChecked
                          ? 'text-emerald-600/70 dark:text-emerald-500/70'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                      style={fs(0.7)}
                    >
                      {item.sub}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});
