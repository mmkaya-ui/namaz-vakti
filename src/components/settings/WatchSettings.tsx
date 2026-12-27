import { memo, useEffect, useState } from 'react';
import { Watch } from 'lucide-react';
import { GuideButton } from '@/components/HelpModal';
import { useApp } from '@/context/AppContext';
import type { GuideId } from '@/data/guide';
import { getWatchStatus, type WatchStatus } from '@/services/nativeBridge';
import type { WatchSettings as Choices } from '@/types';

type Row = { key: keyof Choices; label: string; options: { value: string; label: string }[] };

const ROWS: Row[] = [
  { key: 'bigDay', label: 'watchBigDay', options: [{ value: 'hijri', label: 'watchHijri' }, { value: 'gregorian', label: 'watchGregorian' }] },
  { key: 'duha', label: 'duha', options: [{ value: 'false', label: 'watchHide' }, { value: 'true', label: 'watchShow' }] },
  { key: 'tile', label: 'watchTile', options: [{ value: 'next', label: 'watchTileNext' }, { value: 'all', label: 'watchTileAll' }] },
  {
    key: 'alarm',
    label: 'watchAlarm',
    options: [{ value: 'both', label: 'watchAlarmBoth' }, { value: 'vibrate', label: 'watchAlarmVibrate' }, { value: 'sound', label: 'watchAlarmSound' }]
  },
  {
    key: 'qibla',
    label: 'watchQibla',
    options: [{ value: 'auto', label: 'watchQiblaAuto' }, { value: 'sun', label: 'qiblaSun' }, { value: 'compass', label: 'qiblaCompass' }]
  }
];

/** Bağlı saatteki uygulamanın seçenekleri. Saat yoksa tek satırdır. */
export const WatchSettings = memo(function WatchSettings({ onGuide }: { onGuide: (section: GuideId) => void }) {
  const { t, fs, settings, updateSetting } = useApp();
  const [status, setStatus] = useState<WatchStatus | null>(null);

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      if (document.visibilityState === 'visible') void getWatchStatus().then((s) => alive && setStatus(s ?? null));
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  const name = status?.name;
  return (
    <div
      data-testid="watch-settings"
      className="bg-white dark:bg-slate-850 p-2.5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800 space-y-2"
    >
      <h3 className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 text-xs" style={fs(0.75)}>
        <Watch size={14} className="text-emerald-500 shrink-0" />
        <span className="flex-1 min-w-0">
          {t('watchTitle')}
          {status && (
            <span className="ml-1.5 font-normal text-slate-500 dark:text-slate-400" style={fs(0.65)}>
              {!name ? t('watchNone') : status.app ? name : t('watchNoApp', { name })}
            </span>
          )}
        </span>
        <GuideButton section="watch" onOpen={onGuide} />
      </h3>

      {status?.app && (
        <>
          {ROWS.map(({ key, label, options }) => (
            <div key={key} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <label htmlFor={`watch-${key}`} className="text-xs text-slate-700 dark:text-slate-300" style={fs(0.75)}>
                {t(label)}
              </label>
              <select
                id={`watch-${key}`}
                value={String(settings.watch[key])}
                onChange={(e) =>
                  updateSetting('watch', { ...settings.watch, [key]: key === 'duha' ? e.target.value === 'true' : e.target.value } as Choices)
                }
                className="ml-auto max-w-full bg-slate-50 dark:bg-slate-900 border dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs outline-none focus:border-emerald-500 text-slate-700 dark:text-slate-300"
                style={fs(0.7)}
              >
                {options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {t(o.label)}
                  </option>
                ))}
              </select>
            </div>
          ))}
          <p className="text-slate-500 dark:text-slate-400 leading-snug" style={fs(0.65)}>
            {t('watchFaceHint')}
          </p>
        </>
      )}
    </div>
  );
});
