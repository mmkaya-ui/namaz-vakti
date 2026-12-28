import { memo, useCallback, useEffect, useRef, useState, type UIEvent } from 'react';
import { BookOpen, ChevronRight } from 'lucide-react';
import { LoadingView } from '@/components/LoadingView';
import { useApp } from '@/context/AppContext';
import { getQuranPage, getRandomAvailableOfflinePage, TOTAL_QURAN_PAGES } from '@/services/quranDb';
import { STORAGE_KEYS, StorageService } from '@/services/storage';
import type { QuranAyah, ZikrItem } from '@/types';
import { getLocalDateKey, getSecureRandomInt } from '@/utils/date';

type PageReadingZikr = Extract<ZikrItem, { kind: 'reading_page' }>;

export const MultiAyahReadingCard = memo(function MultiAyahReadingCard({
  current,
  next
}: {
  current: PageReadingZikr;
  next: () => void;
}) {
  const { t, lang, fs } = useApp();
  const [showHint, setShowHint] = useState(true);
  const [ayahs, setAyahs] = useState<QuranAyah[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [pageNumber, setPageNumber] = useState(0);

  // Dil değişince ya da yeniden denenince geç gelen eski cevap yazılmaz.
  const turnRef = useRef(0);
  const load = useCallback(async () => {
    const turn = ++turnRef.current;
    const stale = () => turn !== turnRef.current;
    setLoading(true);
    setError(false);

    const today = getLocalDateKey();
    const dailyKey = `tasbeeh_read_page_${today}`;
    let targetPage = StorageService.getNullable<number>(dailyKey);

    if (!targetPage) {
      const lastPicked = StorageService.getNullable<number>(STORAGE_KEYS.LAST_PICKED_ASR_PAGE) ?? undefined;
      if (navigator.onLine) {
        let pick = getSecureRandomInt(1, TOTAL_QURAN_PAGES);
        if (lastPicked && pick === lastPicked) {
          pick = (pick % TOTAL_QURAN_PAGES) + 1;
        }
        targetPage = pick;
      } else {
        targetPage = await getRandomAvailableOfflinePage(lang, lastPicked);
      }

      if (targetPage) {
        StorageService.set(dailyKey, targetPage);
        StorageService.set(STORAGE_KEYS.LAST_PICKED_ASR_PAGE, targetPage);
      }
    }

    if (stale()) return;
    if (!targetPage) {
      setError(true);
      setLoading(false);
      return;
    }

    try {
      const pageData = await getQuranPage(targetPage, lang);
      if (stale()) return;
      setAyahs(pageData);
      setPageNumber(targetPage);
    } catch {
      const fallback = await getRandomAvailableOfflinePage(lang, targetPage);
      if (fallback) {
        try {
          const fallbackData = await getQuranPage(fallback, lang);
          if (stale()) return;
          setAyahs(fallbackData);
          setPageNumber(fallback);
          StorageService.set(dailyKey, fallback);
          StorageService.set(STORAGE_KEYS.LAST_PICKED_ASR_PAGE, fallback);
          return;
        } catch {
          // fall through to error
        }
      }
      if (!stale()) setError(true);
    } finally {
      if (!stale()) setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    void load();
    return () => {
      turnRef.current++;
    };
  }, [load]);

  const handleScroll = (e: UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    setShowHint(scrollHeight - scrollTop > clientHeight + 20);
  };

  if (error) {
    return (
      <div className="bg-white dark:bg-slate-850 border border-red-200 dark:border-red-900/50 rounded-2xl p-4 flex flex-col items-center justify-center text-center h-full gap-2">
        <p className="text-red-500 text-xs">{t('connectionError')}</p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void load()}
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

  if (loading || !ayahs) return <LoadingView />;

  return (
    <div className="bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm relative overflow-hidden flex flex-col h-full transition-colors duration-300">
      <div className="flex justify-between items-center mb-2 text-xs shrink-0">
        <div className="flex items-center space-x-1 text-emerald-600 dark:text-emerald-400 font-bold">
          <BookOpen size={16} />
          <span style={fs(1)}>{current.title}</span>
        </div>
        <span
          className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-slate-500 dark:text-slate-400 font-mono"
          style={fs(0.75)}
        >
          {t('pageInfo')} {pageNumber}
        </span>
      </div>

      <div className="flex-1 relative overflow-hidden mb-2">
        <div className="h-full overflow-y-auto no-scrollbar space-y-4 pr-1 pb-6" onScroll={handleScroll}>
          {ayahs.map((currentAyah, index) => (
            <div key={index} className="border-b border-slate-50 dark:border-slate-800 pb-3 last:border-0">
              <div
                className="mb-1 text-[10px] text-emerald-600 dark:text-emerald-500 font-bold uppercase tracking-wider"
                style={fs(0.65)}
              >
                {currentAyah.info}
              </div>
              <p
                className="text-right font-serif text-2xl text-emerald-800 dark:text-emerald-400 mb-2 leading-relaxed"
                dir="rtl"
                style={fs(1.5)}
              >
                {currentAyah.arabic}
              </p>
              <p className="text-slate-800 dark:text-slate-200 font-medium mb-1 text-xs" style={fs(0.75)}>
                {currentAyah.trans}
              </p>
              <p className="text-slate-500 dark:text-slate-400 italic text-xxs" style={fs(0.65)}>
                {currentAyah.text}
              </p>
            </div>
          ))}
        </div>

        {showHint && (
          <div className="absolute bottom-0 left-0 right-0 h-12 bg-gradient-to-t from-white dark:from-slate-850 to-transparent pointer-events-none flex justify-center items-end pb-1">
            <div className="animate-bounce text-emerald-500/30 dark:text-emerald-400/30">
              <ChevronRight className="rotate-90" size={16} />
            </div>
          </div>
        )}
      </div>

      <div className="shrink-0 h-16 flex items-center justify-center border-t border-slate-100 dark:border-slate-800 pt-2">
        <button
          type="button"
          onClick={next}
          className="w-full py-2.5 rounded-lg font-bold bg-emerald-600 text-white active:scale-95 transition text-sm"
        >
          <span style={fs(0.875)}>{t('completed')}</span>
        </button>
      </div>
    </div>
  );
});
