import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type UIEvent } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { LoadingView } from '@/components/LoadingView';
import { useApp } from '@/context/AppContext';
import { PAGE_GAP, usePageTurn, type PageStep } from '@/hooks/usePageTurn';
import {
  getQuranPage,
  getRandomAvailableOfflinePage,
  TOTAL_QURAN_PAGES
} from '@/services/quranDb';
import { STORAGE_KEYS, StorageService } from '@/services/storage';
import type { Lang, QuranAyah } from '@/types';
import { getSecureRandomInt } from '@/utils/date';

/** Son sayfadan sonra ilk sayfa gelir. */
const pageAt = (page: number, step: PageStep) => ((page - 1 + step + TOTAL_QURAN_PAGES) % TOTAL_QURAN_PAGES) + 1;

const PageText = memo(function PageText({ ayahs }: { ayahs: QuranAyah[] }) {
  const { fs } = useApp();
  return (
    <>
      {ayahs.map((a, i) => (
        <div
          key={i}
          className="bg-white dark:bg-slate-850 p-4 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800"
        >
          <div className="mb-2 border-b border-slate-50 dark:border-slate-800 pb-2 flex justify-between items-center">
            <span
              className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30 px-2 py-0.5 rounded"
              style={fs(0.65)}
            >
              {a.info}
            </span>
          </div>
          <p
            className="text-right font-serif text-2xl text-emerald-800 dark:text-emerald-400 mb-3 leading-loose"
            dir="rtl"
            style={fs(1.5)}
          >
            {a.arabic}
          </p>
          <p
            className="text-slate-800 dark:text-slate-200 font-medium mb-1 text-sm leading-relaxed"
            style={fs(0.85)}
          >
            {a.trans}
          </p>
          <p
            className="text-slate-500 dark:text-slate-400 italic text-xs leading-relaxed"
            style={fs(0.7)}
          >
            {a.text}
          </p>
        </div>
      ))}
    </>
  );
});

export const QuranView = memo(function QuranView({
  target = null
}: {
  /** Ayet widget'ından gelindiyse açılacak sayfa */
  target?: { page: number } | null;
}) {
  const { t, lang, fs } = useApp();
  const [showHint, setShowHint] = useState(true);
  /** Açık sayfa ve iki komşusu; komşular önceden alınır ki çevirirken yazıları hazır olsun. */
  const [cache, setCache] = useState<{ lang: Lang; pages: Record<number, QuranAyah[]> }>({ lang, pages: {} });
  const cacheRef = useRef(cache);
  cacheRef.current = cache;
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pageInfo, setPageInfo] = useState<number>(() => {
    const saved = StorageService.getNullable<number | string>(STORAGE_KEYS.LAST_QURAN_PAGE);
    const parsed = saved ? Number(saved) : 0;
    return parsed >= 1 && parsed <= TOTAL_QURAN_PAGES ? parsed : 0;
  });

  useEffect(() => {
    if (target && target.page >= 1 && target.page <= TOTAL_QURAN_PAGES) setPageInfo(target.page);
  }, [target]);

  const handleScroll = (e: UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    setShowHint(scrollHeight - scrollTop > clientHeight + 20);
  };

  // Single source-of-truth effect: loads whenever pageInfo (> 0) or lang changes (zero double fetch!)
  useEffect(() => {
    if (pageInfo <= 0) return;

    let cancelled = false;
    setErrorMsg(null);
    const around = [pageInfo, pageAt(pageInfo, 1), pageAt(pageInfo, -1)];

    const load = async (page: number) => {
      const { lang: cachedLang, pages } = cacheRef.current;
      if (cachedLang === lang && pages[page]) return;
      const data = await getQuranPage(page, lang);
      if (cancelled) return;
      setCache((old) => {
        const kept = old.lang === lang ? Object.entries(old.pages).filter(([p]) => around.includes(Number(p))) : [];
        return { lang, pages: { ...Object.fromEntries(kept), [page]: data } };
      });
    };

    const run = async () => {
      try {
        await load(pageInfo);
      } catch {
        // Offline fallback to any locally downloaded page
        const fallbackPage = await getRandomAvailableOfflinePage(lang, pageInfo);
        if (cancelled) return;
        if (fallbackPage && fallbackPage !== pageInfo) setPageInfo(fallbackPage);
        else setErrorMsg(navigator.onLine ? t('connectionError') : t('offlineNoData'));
        return;
      }
      if (cancelled) return;
      StorageService.set(STORAGE_KEYS.LAST_QURAN_PAGE, pageInfo);
      StorageService.set(STORAGE_KEYS.LAST_PICKED_QURAN_PAGE, pageInfo);
      for (const neighbor of around.slice(1)) {
        if (cancelled) return;
        // Alınamazsa sayfa çevrilince yeniden denenir.
        await load(neighbor).catch(() => {});
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [pageInfo, lang, t]);

  const loadRandomPage = useCallback(async () => {
    setErrorMsg(null);
    const lastPicked =
      StorageService.getNullable<number>(STORAGE_KEYS.LAST_PICKED_QURAN_PAGE) ?? pageInfo;

    if (navigator.onLine) {
      let pick = getSecureRandomInt(1, TOTAL_QURAN_PAGES);
      if (pick === lastPicked) {
        pick = (pick % TOTAL_QURAN_PAGES) + 1;
      }
      setPageInfo(pick);
      return;
    }

    const offlinePick = await getRandomAvailableOfflinePage(lang, pageInfo || undefined);
    if (offlinePick) {
      setPageInfo(offlinePick);
    } else {
      setErrorMsg(t('offlineNoData'));
    }
  }, [lang, pageInfo, t]);

  const pages = cache.lang === lang ? cache.pages : {};
  const ready = pages[pageInfo] !== undefined;
  const loading = pageInfo > 0 && !ready && !errorMsg;

  // Sola kaydırma sağ okla, sağa kaydırma sol okla aynı işi yapar.
  const trackRef = useRef<HTMLDivElement | null>(null);
  const pageRef = useRef<HTMLDivElement | null>(null);
  const { go, handlers } = usePageTurn(trackRef, pageInfo, (step) => setPageInfo((p) => pageAt(p, step)));

  // Her sayfa baştan açılır; aşağı oku yalnızca yazı ekrana sığmıyorsa görünür.
  useLayoutEffect(() => {
    for (const panel of trackRef.current?.children ?? []) panel.scrollTop = 0;
    const el = pageRef.current;
    if (el && ready) setShowHint(el.scrollHeight > el.clientHeight + 20);
  }, [pageInfo, ready]);

  return (
    <div className="flex flex-col h-full space-y-3">
      <div className="flex justify-between items-center shrink-0 gap-2">
        <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 truncate" style={fs(1)}>
          {t('randomAyahs')}{' '}
          {pageInfo > 0 && (
            <span className="text-[10px] font-normal text-slate-400" style={fs(0.65)}>
              ({t('pageInfo')} {pageInfo})
            </span>
          )}
        </h2>

        <div className="flex items-center gap-1 shrink-0">
          {pageInfo > 0 && (
            <>
              <button
                type="button"
                onClick={() => go(-1)}
                aria-label={t('prevPage')}
                className="p-1.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 transition"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={() => go(1)}
                aria-label={t('nextPage')}
                className="p-1.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 transition"
              >
                <ChevronRight size={16} />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => void loadRandomPage()}
            aria-label={t('randomPage')}
            className="p-1.5 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 rounded-full hover:bg-emerald-200 dark:hover:bg-emerald-900/50 transition"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      <div
        data-testid="quran-page"
        className="flex-1 relative overflow-hidden rounded-2xl bg-slate-50 dark:bg-slate-900/50 [touch-action:pan-y_pinch-zoom]"
        {...(pageInfo > 0 && handlers)}
      >
        {errorMsg ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 border-2 border-dashed border-red-200 dark:border-red-900/50 rounded-xl gap-3">
            <p className="text-xs text-red-500">{errorMsg}</p>
            <button
              type="button"
              onClick={() => void loadRandomPage()}
              className="bg-emerald-600 text-white px-4 py-2 rounded-full text-xs font-bold transition active:scale-95"
              style={fs(0.75)}
            >
              {t('tryAgain')}
            </button>
          </div>
        ) : pageInfo <= 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
            <BookOpen size={32} className="mx-auto text-slate-300 dark:text-slate-600 mb-3" />
            <button
              type="button"
              onClick={() => void loadRandomPage()}
              className="bg-emerald-600 text-white px-4 py-2 rounded-full text-xs font-bold transition transform active:scale-95"
              style={fs(0.75)}
            >
              {t('loadBtn')}
            </button>
          </div>
        ) : (
          <>
            <div ref={trackRef} className="relative h-full will-change-transform">
              {([-1, 0, 1] as const).map((side) => {
                const page = side === 0 ? pageInfo : pageAt(pageInfo, side);
                const current = side === 0;
                return (
                  <div
                    key={page}
                    ref={current ? pageRef : undefined}
                    data-testid={current ? 'quran-current' : undefined}
                    aria-hidden={!current}
                    className="absolute inset-0 overflow-y-auto no-scrollbar space-y-3 pb-12 pr-1"
                    style={{ transform: current ? undefined : `translateX(calc(${side * 100}% + ${side * PAGE_GAP}px))` }}
                    onScroll={current ? handleScroll : undefined}
                  >
                    {pages[page] ? <PageText ayahs={pages[page]} /> : <LoadingView />}
                  </div>
                );
              })}
            </div>

            {ready && showHint && (
              <div className="absolute bottom-0 left-0 right-0 h-16 bg-gradient-to-t from-slate-50 via-slate-50/80 to-transparent dark:from-slate-900 dark:via-slate-900/80 pointer-events-none flex justify-center items-end pb-2">
                <div className="animate-bounce text-emerald-500/50 dark:text-emerald-400/50">
                  <ChevronRight className="rotate-90" size={20} />
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
});
