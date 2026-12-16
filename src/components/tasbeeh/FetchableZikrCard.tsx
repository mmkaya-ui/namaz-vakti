import { memo, useEffect, useState } from 'react';
import { BookOpen, Lock } from 'lucide-react';
import { LoadingView } from '@/components/LoadingView';
import { ResetBtn } from '@/components/tasbeeh/ResetBtn';
import { useApp } from '@/context/AppContext';
import { getSpecialReading } from '@/services/quranDb';
import type { SpecialAyah, ZikrItem } from '@/types';

type SpecialReadingZikr = Extract<ZikrItem, { kind: 'reading_special' }>;

export const FetchableZikrCard = memo(function FetchableZikrCard({
  current,
  count,
  next,
  tap,
  cooldown,
  resetLocal
}: {
  current: SpecialReadingZikr;
  count: number;
  next: () => void;
  tap: () => void;
  cooldown: boolean;
  resetLocal: () => void;
}) {
  const { t, lang, fs } = useApp();
  const [data, setData] = useState<SpecialAyah[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadData = async (cancelledCheck?: () => boolean) => {
    setLoading(true);
    setError(false);
    try {
      const ayahs = await getSpecialReading(current.readingType, lang);
      if (!cancelledCheck?.()) {
        setData(ayahs);
      }
    } catch {
      if (!cancelledCheck?.()) {
        setError(true);
      }
    } finally {
      if (!cancelledCheck?.()) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    let cancelled = false;
    void loadData(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [current.readingType, lang]);

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center">
        <LoadingView />
      </div>
    );
  }

  if (error || !data || data.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-4 border border-red-200 dark:border-red-900/50 rounded-2xl gap-2">
        <p className="text-red-500 text-xs">{t('connectionError')}</p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            className="bg-emerald-600 text-white px-3 py-1.5 rounded text-xs"
          >
            {t('tryAgain')}
          </button>
          <button
            type="button"
            onClick={next}
            className="bg-slate-100 dark:bg-slate-700 px-3 py-1.5 rounded text-xs text-slate-600 dark:text-slate-300"
          >
            {t('next')}
          </button>
        </div>
      </div>
    );
  }

  const idx = Math.min(count, data.length - 1);
  const item = data[idx];
  const isLast = count >= current.target - 1;

  return (
    <div className="bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm relative overflow-hidden flex flex-col transition-colors duration-300 h-full">
      <div className="flex justify-between items-center mb-2 text-xs shrink-0">
        <div className="flex items-center space-x-1 text-emerald-600 dark:text-emerald-400 font-bold">
          <BookOpen size={16} />
          <span style={fs(1)}>{current.title}</span>
        </div>
        <div className="flex items-center space-x-2">
          <span
            className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-slate-500 dark:text-slate-400 font-mono"
            style={fs(0.75)}
          >
            {Math.min(count + 1, current.target)}/{current.target}
          </span>
          <ResetBtn onClick={resetLocal} />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto mb-2 no-scrollbar">
        {current.readingType === 'amenarresulu' ? (
          <div className="space-y-4 p-2">
            <div
              className="text-right font-serif text-xl text-emerald-800 dark:text-emerald-400 mb-2 leading-loose"
              dir="rtl"
              style={fs(1.5)}
            >
              {data.map((d, i) => (
                <span key={i}>
                  {d.arabic}{' '}
                  <span className="text-sm border border-current rounded-full w-6 h-6 inline-flex items-center justify-center mx-1">
                    {d.number}
                  </span>
                </span>
              ))}
            </div>
            <div className="text-slate-800 dark:text-slate-200 font-medium text-base mb-1 leading-relaxed">
              <h4
                className="font-bold text-emerald-700 dark:text-emerald-500 text-xs mb-1 uppercase tracking-wider"
                style={fs(0.75)}
              >
                {t('turkishTrans')}
              </h4>
              <p style={fs(1)}>{data.map((d) => d.trans).join(' ')}</p>
            </div>
            <div className="text-slate-600 dark:text-slate-400 text-base italic leading-relaxed">
              <h4
                className="font-bold text-emerald-700 dark:text-emerald-500 text-xs mb-1 uppercase tracking-wider"
                style={fs(0.75)}
              >
                {t('turkishMean')}
              </h4>
              <p style={fs(1)}>{data.map((d) => d.mean).join(' ')}</p>
            </div>
          </div>
        ) : (
          <>
            <p
              className="text-right font-serif text-2xl text-emerald-800 dark:text-emerald-400 mb-2 leading-relaxed"
              dir="rtl"
              style={fs(1.5)}
            >
              {item.arabic}
            </p>
            <p
              className="text-slate-800 dark:text-slate-200 font-semibold text-sm mb-1 leading-relaxed"
              style={fs(0.875)}
            >
              {item.trans}
            </p>
            <p className="text-slate-600 dark:text-slate-400 italic text-xs" style={fs(0.75)}>
              {item.mean}
            </p>
          </>
        )}
      </div>

      <div className="shrink-0 h-16 flex items-center justify-center border-t border-slate-100 dark:border-slate-800 pt-2">
        <button
          type="button"
          onClick={isLast ? next : tap}
          disabled={cooldown}
          className={`w-full py-2.5 rounded-lg font-bold flex justify-center items-center space-x-1 transition text-sm ${
            cooldown
              ? 'bg-slate-200 dark:bg-slate-700 text-slate-400 dark:text-slate-500'
              : 'bg-emerald-600 text-white active:scale-95'
          }`}
        >
          {cooldown ? (
            <Lock size={16} />
          ) : (
            <span style={fs(0.875)}>
              {isLast
                ? t('completed')
                : current.readingType === 'amenarresulu'
                  ? t('tapToCount')
                  : t('nextAyah')}
            </span>
          )}
        </button>
      </div>
    </div>
  );
});
