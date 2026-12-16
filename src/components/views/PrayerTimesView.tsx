import { memo, useEffect, useState } from 'react';
import { AlertTriangle, MapPin, Moon, Sun } from 'lucide-react';
import { LoadingView } from '@/components/LoadingView';
import { useApp } from '@/context/AppContext';
import { getActiveTeheccudWindow, getNextPrayer } from '@/services/prayerTimes';
import type { ComputedPrayerTimes, PrayerKey } from '@/types';
import { formatClockTime, formatCountdown } from '@/utils/date';

const NextPrayerHero = memo(function NextPrayerHero({
  prayerTimes,
  locationName,
  onBoundaryReached
}: {
  prayerTimes: ComputedPrayerTimes;
  locationName: string;
  onBoundaryReached: (nextKey: PrayerKey) => void;
}) {
  const { t, fs } = useApp();
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const sync = () => setNow(new Date());
    sync();
    const timer = window.setInterval(sync, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const next = getNextPrayer(prayerTimes, now);
  const diffMs = next.time.getTime() - now.getTime();

  useEffect(() => {
    onBoundaryReached(next.key);
  }, [next.key, onBoundaryReached]);

  return (
    <div className="bg-gradient-to-br from-emerald-600 to-teal-800 rounded-2xl p-3 min-h-[100px] text-white shadow-lg relative overflow-hidden transition-colors duration-300">
      <div className="absolute top-0 right-0 opacity-10 transform translate-x-4 -translate-y-4">
        <Moon size={100} />
      </div>
      <div className="relative z-10 flex justify-between items-start mb-2">
        <div>
          <h2
            className="text-emerald-100 text-xs font-medium uppercase tracking-wider"
            style={fs(0.75)}
          >
            {t('nextPrayer')}
          </h2>
          <h1 className="text-2xl font-bold mt-1" style={fs(1.5)}>
            {t(next.key)}
          </h1>
        </div>
        <div className="text-right">
          <p className="text-emerald-100 text-xs" style={fs(0.75)}>
            {t('remaining')}
          </p>
          <p className="text-2xl font-mono font-semibold mt-1" style={fs(1.5)}>
            {formatCountdown(diffMs)}
          </p>
        </div>
      </div>
      <div className="flex items-center space-x-2 text-xs text-emerald-100 bg-emerald-900/30 w-fit px-2 py-1 rounded-full backdrop-blur-sm relative z-10">
        <MapPin size={12} />
        <span style={fs(0.75)}>{locationName}</span>
      </div>
    </div>
  );
});

const PRAYER_ROWS: { key: PrayerKey; isSun: boolean }[] = [
  { key: 'fajr', isSun: false },
  { key: 'sunrise', isSun: true },
  { key: 'dhuhr', isSun: true },
  { key: 'asr', isSun: true },
  { key: 'maghrib', isSun: false },
  { key: 'isha', isSun: false }
];

export const PrayerTimesView = memo(function PrayerTimesView() {
  const { t, fs, prayerTimes, locationName, locationLoading } = useApp();
  const [nextKey, setNextKey] = useState<PrayerKey>(() =>
    getNextPrayer(prayerTimes, new Date()).key
  );

  if (locationLoading && !prayerTimes) {
    return <LoadingView />;
  }

  const teheccud = getActiveTeheccudWindow(prayerTimes, new Date());

  return (
    <div className="h-full overflow-y-auto no-scrollbar space-y-1.5 pb-4 animate-fade-in">
      <NextPrayerHero
        prayerTimes={prayerTimes}
        locationName={locationName}
        onBoundaryReached={setNextKey}
      />

      <div className="bg-white dark:bg-slate-850 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800 overflow-hidden transition-colors duration-300">
        {PRAYER_ROWS.map(({ key, isSun }) => {
          const isNext = nextKey === key;
          return (
            <div
              key={key}
              data-prayer-row={key}
              className={`flex items-center justify-between px-3 py-1 border-b border-slate-50 dark:border-slate-800 last:border-0 transition-colors ${
                isNext
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/40'
                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              <div className="flex items-center space-x-3 text-slate-700 dark:text-slate-300 font-medium">
                <span className="text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30 p-1.5 rounded-lg">
                  {isSun ? <Sun size={18} /> : <Moon size={18} />}
                </span>
                <span
                  className={`text-sm ${
                    isNext ? 'font-bold text-emerald-700 dark:text-emerald-300' : ''
                  }`}
                  style={fs(0.875)}
                >
                  {t(key)}
                </span>
              </div>
              <span
                data-prayer-time={key}
                className={`font-mono font-bold text-base ${
                  isNext
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-slate-800 dark:text-slate-200'
                }`}
                style={fs(1)}
              >
                {formatClockTime(prayerTimes.times[key])}
              </span>
            </div>
          );
        })}
      </div>

      <div className="space-y-2">
        <div className="bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-100 dark:border-indigo-800 rounded-xl p-2 flex justify-between items-center transition-colors duration-300">
          <div className="flex items-center space-x-3">
            <div className="bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300 p-1.5 rounded-lg">
              <Moon size={16} />
            </div>
            <div>
              <p
                className="text-indigo-900 dark:text-indigo-200 font-bold text-sm"
                style={fs(0.875)}
              >
                {t('teheccud')}
              </p>
              <p
                className="text-[10px] text-indigo-600 dark:text-indigo-400 max-w-[160px] leading-tight"
                style={fs(0.65)}
              >
                {t('bestTimeTeheccud')}
              </p>
            </div>
          </div>
          <span
            className="font-mono font-bold text-indigo-800 dark:text-indigo-300 text-xs"
            style={fs(0.75)}
          >
            {formatClockTime(teheccud.start)} - {formatClockTime(teheccud.end)}
          </span>
        </div>

        <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-100 dark:border-amber-800 rounded-xl overflow-hidden transition-colors duration-300">
          <div
            className="p-1.5 bg-amber-100/50 dark:bg-amber-900/60 border-b border-amber-100 dark:border-amber-800 text-amber-800 dark:text-amber-200 font-semibold text-xs flex items-center"
            style={fs(0.75)}
          >
            <span className="mr-2">
              <AlertTriangle size={14} />
            </span>
            {t('kerahatHeader')}
          </div>
          <div className="divide-y divide-amber-100 dark:divide-amber-800">
            <div className="p-1.5 flex justify-between text-xs text-amber-900 dark:text-amber-100">
              <span style={fs(0.75)}>{t('kerahatMorning')}</span>
              <span className="font-mono font-medium" style={fs(0.75)}>
                {formatClockTime(prayerTimes.times.sunrise)} -{' '}
                {formatClockTime(prayerTimes.kerahat.ishraqEnd)}
              </span>
            </div>
            <div className="p-1.5 flex justify-between text-xs text-amber-900 dark:text-amber-100">
              <span style={fs(0.75)}>{t('kerahatNoon')}</span>
              <span className="font-mono font-medium" style={fs(0.75)}>
                {formatClockTime(prayerTimes.kerahat.istiwaStart)} -{' '}
                {formatClockTime(prayerTimes.times.dhuhr)}
              </span>
            </div>
            <div className="p-1.5 flex justify-between text-xs text-amber-900 dark:text-amber-100">
              <span style={fs(0.75)}>{t('kerahatEvening')}</span>
              <span className="font-mono font-medium" style={fs(0.75)}>
                {formatClockTime(prayerTimes.kerahat.isfirarStart)} -{' '}
                {formatClockTime(prayerTimes.times.maghrib)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
