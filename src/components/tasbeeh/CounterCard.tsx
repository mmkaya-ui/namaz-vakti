import { memo } from 'react';
import { ChevronRight, Lock, Trash2 } from 'lucide-react';
import { ProgressBar } from '@/components/tasbeeh/ProgressBar';
import { ResetBtn } from '@/components/tasbeeh/ResetBtn';
import { useApp } from '@/context/AppContext';
import type { ZikrItem } from '@/types';
import { formatMmSs } from '@/utils/date';

type CounterZikr = Extract<
  ZikrItem,
  { kind: 'standard' | 'timer' | 'infinite' | 'min_timer' }
>;

export const CounterCard = memo(function CounterCard({
  current,
  count,
  next,
  tap,
  cooldown,
  index,
  totalLength,
  resetLocal,
  timeLeft,
  onDelete
}: {
  current: CounterZikr;
  count: number;
  next: () => void;
  tap: () => void;
  cooldown: boolean;
  index: number;
  totalLength: number;
  resetLocal: () => void;
  timeLeft: number;
  onDelete: ((id: string) => void) | null;
}) {
  const { t, fs } = useApp();

  let done = false;
  if (current.kind === 'timer') {
    done = timeLeft === 0;
  } else if (current.kind === 'min_timer') {
    done = timeLeft === 0 && count >= current.minTarget;
  } else if (current.kind === 'standard') {
    done = count >= current.target;
  }

  const canAdvanceEarly =
    !done &&
    ((current.kind === 'timer') ||
      (current.kind === 'infinite' && count >= (current.minTarget ?? 0)) ||
      (current.kind === 'standard' && Boolean(current.skippable)));

  const showLockedNext =
    !done &&
    ((current.kind === 'infinite' && count < (current.minTarget ?? 0)) ||
      current.kind === 'min_timer');

  const timerProgressPct =
    (current.kind === 'timer' || current.kind === 'min_timer') && current.duration > 0
      ? Math.min(100, ((current.duration - timeLeft) / current.duration) * 100)
      : 0;

  return (
    <div
      className={`border-2 rounded-2xl p-3 flex flex-col text-center shadow-sm transition-colors duration-300 select-none h-full relative ${
        done
          ? 'bg-emerald-50 dark:bg-emerald-900/30 border-emerald-500'
          : 'bg-white dark:bg-slate-850 border-emerald-100 dark:border-slate-700'
      }`}
    >
      <div className="w-full flex justify-between text-[10px] text-slate-400 dark:text-slate-500 font-medium mb-1 relative z-10 shrink-0">
        <span style={fs(0.65)}>
          {t('step')} {index + 1}/{totalLength}
        </span>

        <div className="flex items-center gap-2">
          {current.kind === 'timer' && (
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300 font-mono" style={fs(0.75)}>
              {t('timeTarget')}: {formatMmSs(timeLeft)}
            </span>
          )}

          {current.kind === 'min_timer' && (
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 font-mono" style={fs(0.75)}>
                {formatMmSs(timeLeft)}
              </span>
              <span className="text-[10px] bg-slate-100 dark:bg-slate-700 px-1.5 py-0.5 rounded text-slate-600 dark:text-slate-300 font-mono">
                {t('minTarget')}: {count}/{current.minTarget}
              </span>
            </div>
          )}

          {current.kind === 'infinite' && (
            <div className="flex items-center space-x-1">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300" style={fs(0.75)}>
                {t('unlimited')}
              </span>
              {(current.minTarget ?? 0) > 0 && (
                <span className="text-[9px] bg-slate-100 dark:bg-slate-700 px-1 rounded text-slate-500 dark:text-slate-300">
                  {t('minTarget')}: {current.minTarget}
                </span>
              )}
            </div>
          )}

          {current.kind === 'standard' && (
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300" style={fs(0.75)}>
              {t('target')}: {current.target}
            </span>
          )}

          {onDelete && current.id && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(current.id!);
              }}
              aria-label={t('delete')}
              className="text-red-500 p-0.5"
            >
              <Trash2 size={14} />
            </button>
          )}
          <ResetBtn onClick={resetLocal} />
        </div>
      </div>

      {/* Progress Bars */}
      <div className="w-full shrink-0 mb-2">
        {current.kind === 'timer' && (
          <div className="w-full bg-gray-200 dark:bg-slate-700 rounded-full h-2 mt-1 transform-gpu">
            <div
              className="bg-emerald-600 h-2 rounded-full transition-all duration-300 ease-linear will-change-transform"
              style={{ width: `${timerProgressPct}%` }}
            />
          </div>
        )}

        {current.kind === 'min_timer' && (
          <div className="space-y-1">
            <div className="w-full bg-gray-200 dark:bg-slate-700 rounded-full h-1.5 mt-1 transform-gpu">
              <div
                className="bg-emerald-600 h-1.5 rounded-full transition-all duration-300 ease-linear"
                style={{ width: `${timerProgressPct}%` }}
              />
            </div>
            <div className="w-full bg-gray-200 dark:bg-slate-700 rounded-full h-1.5 transform-gpu">
              <div
                className="bg-teal-500 h-1.5 rounded-full transition-all duration-300"
                style={{
                  width: `${
                    current.minTarget > 0 ? Math.min(100, (count / current.minTarget) * 100) : 100
                  }%`
                }}
              />
            </div>
          </div>
        )}

        {current.kind === 'infinite' && (
          <div className="w-full bg-gray-200 dark:bg-slate-700 rounded-full h-2 mt-1">
            {(current.minTarget ?? 0) > 0 && (
              <div
                className="bg-emerald-600 h-2 rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, (count / (current.minTarget ?? 1)) * 100)}%` }}
              />
            )}
          </div>
        )}

        {current.kind === 'standard' && <ProgressBar current={count} total={current.target} />}
      </div>

      {/* Content Display */}
      <div className="flex-1 w-full flex flex-col justify-center items-center relative overflow-y-auto no-scrollbar py-2 px-1 min-h-0">
        <div className="w-full">
          <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-2" style={fs(1.125)}>
            {current.title}
          </h2>
          {current.arabic && (
            <p
              className="text-2xl font-serif text-emerald-600 dark:text-emerald-400 dir-rtl mb-3 leading-relaxed"
              style={fs(1.5)}
            >
              {current.arabic}
            </p>
          )}
          {current.text && (
            <p
              className="text-slate-500 dark:text-slate-400 leading-relaxed mx-auto max-w-[280px] text-xs"
              style={fs(0.75)}
            >
              {current.text}
            </p>
          )}
        </div>
      </div>

      {/* Tap Circle / Action Area */}
      <div
        className="shrink-0 h-60 flex flex-col justify-center items-center w-full touch-manipulation cursor-pointer relative"
        onClick={!done ? tap : undefined}
        role={!done ? 'button' : undefined}
        tabIndex={!done ? 0 : undefined}
        onKeyDown={
          !done
            ? (e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault();
                  tap();
                }
              }
            : undefined
        }
        aria-label={!done ? `${current.title} - ${count}` : undefined}
      >
        {!done && (
          <>
            <div className="w-48 h-48 rounded-full border-8 border-slate-100 dark:border-slate-700 flex items-center justify-center bg-emerald-50 dark:bg-slate-800 shadow-inner ripple-effect transition-transform active:scale-95 relative">
              <span
                data-testid="counter-value"
                className="text-6xl font-mono font-bold text-emerald-600 dark:text-emerald-400 select-none"
                style={fs(3.75)}
              >
                {count}
              </span>
              {(current.kind === 'timer' || current.kind === 'min_timer') && (
                <span
                  data-testid="timer-value"
                  className="absolute bottom-7 text-xs font-mono text-slate-500 dark:text-slate-400"
                >
                  {formatMmSs(timeLeft)}
                </span>
              )}
            </div>
            <span
              className="mt-4 text-[10px] text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-full font-medium mx-auto"
              style={fs(0.65)}
            >
              {t('tapToCount')}
            </span>
          </>
        )}

        {done && (
          <div className="h-full flex flex-col justify-end w-full pb-2">
            <button
              type="button"
              onClick={next}
              disabled={cooldown}
              className={`w-full py-2.5 rounded-lg font-bold text-white flex justify-center items-center space-x-1 transition text-sm ${
                cooldown ? 'bg-slate-400 dark:bg-slate-600' : 'bg-emerald-600 animate-pulse-slow'
              }`}
            >
              <span style={fs(0.875)}>{t('nextZikr')}</span>
              <ChevronRight size={16} />
            </button>
          </div>
        )}

        {canAdvanceEarly && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              next();
            }}
            aria-label={t('nextZikr')}
            className="absolute bottom-2 right-2 bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300 p-2 rounded-full hover:bg-emerald-100 dark:hover:bg-emerald-900/30 hover:text-emerald-600 transition-colors z-20"
          >
            <ChevronRight size={20} />
          </button>
        )}

        {showLockedNext && (
          <button
            type="button"
            disabled
            aria-label={t('minRemainingHint')}
            title={t('minRemainingHint')}
            className="absolute bottom-2 right-2 bg-slate-50 dark:bg-slate-800 text-slate-300 dark:text-slate-600 p-2 rounded-full cursor-not-allowed z-20 border border-slate-100 dark:border-slate-700"
          >
            <Lock size={20} />
          </button>
        )}
      </div>
    </div>
  );
});
