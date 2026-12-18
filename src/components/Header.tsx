import { memo, useEffect, useState, type CSSProperties } from 'react';
import { Moon, Sun, SunMoon, WifiOff } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { formatClockTime } from '@/utils/date';

const HeaderClock = memo(function HeaderClock() {
  const { fs } = useApp();
  const [timeStr, setTimeStr] = useState<string>(() => formatClockTime(new Date()));

  useEffect(() => {
    const sync = () => setTimeStr(formatClockTime(new Date()));
    sync();
    const timer = window.setInterval(sync, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div
      className="text-sm font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded"
      // Büyük yazıda saat, dar ekranda uygulama adına yer bıraksın.
      style={{ ...fs(0.875), fontSize: `min(${fs(0.875).fontSize}, 5.4vw)` }}
    >
      {timeStr}
    </div>
  );
});

export const Header = memo(function Header() {
  const { t, themeMode, toggleTheme, isOffline, fs } = useApp();

  return (
    <header className="fixed top-0 left-0 right-0 mx-auto max-w-md z-50 pt-safe transition-colors duration-300">
      <div
        className={`mx-4 mt-2 h-14 bg-white dark:bg-slate-850 rounded-2xl shadow-sm border flex justify-between items-center px-4 transition-all duration-300 relative overflow-hidden ${
          isOffline
            ? 'border-orange-200 dark:border-orange-900/50'
            : 'border-slate-100 dark:border-slate-800'
        }`}
      >
        {isOffline && (
          <>
            <div className="absolute top-0 left-0 right-0 h-1 bg-orange-400/80 z-20" />
            <div className="absolute inset-0 bg-orange-50/30 dark:bg-orange-900/10 pointer-events-none z-0" />
          </>
        )}

        <div className="flex flex-1 items-center space-x-2 relative z-10 min-w-0 mr-2">
          <div className="w-8 h-8 bg-emerald-600 rounded-lg flex items-center justify-center text-white shrink-0">
            <Moon size={18} />
          </div>
          <div className="app-title-box flex flex-1 flex-col justify-center min-w-0">
            <span
              className="app-title font-bold tracking-tight text-slate-800 dark:text-slate-100 truncate"
              style={{ '--app-title-size': fs(1).fontSize } as CSSProperties}
            >
              {t('appName')}
            </span>
            {isOffline && (
              <span className="inline-flex items-center gap-1 text-[9px] text-orange-600 dark:text-orange-400 font-bold uppercase tracking-wider leading-none mt-0.5">
                <WifiOff size={10} />
                {t('offlineMode')}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center space-x-2 relative z-10 shrink-0">
          <HeaderClock />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`${t('themeToggle')}: ${themeMode}`}
            title={themeMode.toUpperCase()}
            className="text-slate-500 dark:text-slate-400 px-1.5 py-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors relative flex items-center gap-1"
          >
            {themeMode === 'light' && <Sun size={17} />}
            {themeMode === 'dark' && <Moon size={17} />}
            {themeMode === 'auto' && (
              <>
                <SunMoon size={16} className="text-emerald-600 dark:text-emerald-400" />
                <span className="text-[9px] font-bold uppercase tracking-tight leading-none">
                  {t('themeAutoShort')}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
});
