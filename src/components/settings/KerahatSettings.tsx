import { AlertTriangle } from 'lucide-react';
import { MinuteStepper } from '@/components/settings/MinuteStepper';
import { useApp } from '@/context/AppContext';
import { DEFAULTS, KERAHAT_MAX, KERAHAT_MIN } from '@/services/storage';
import type { KerahatMinutes } from '@/types';
import { formatClockTime } from '@/utils/date';

/** Üç kerahat vaktinin kaç dakika süreceği. Kuşluk, ilkinin bitiminde başlar. */
export function KerahatSettings() {
  const { t, fs, settings, updateSetting, prayerTimes } = useApp();
  const { times, kerahat } = prayerTimes;
  const rows: { key: keyof KerahatMinutes; name: string; hint: string; from: Date; to: Date }[] = [
    { key: 'ishraq', name: t('kerahatMorning'), hint: t('kerahatMorningHint'), from: times.sunrise, to: kerahat.ishraqEnd },
    { key: 'istiwa', name: t('kerahatNoon'), hint: t('kerahatNoonHint'), from: kerahat.istiwaStart, to: times.dhuhr },
    { key: 'isfirar', name: t('kerahatEvening'), hint: t('kerahatEveningHint'), from: kerahat.isfirarStart, to: times.maghrib }
  ];

  return (
    <div
      data-testid="kerahat-settings"
      className="bg-white dark:bg-slate-850 p-2.5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800"
    >
      <div className="flex justify-between items-center mb-2">
        <h3 className="font-semibold text-slate-700 dark:text-slate-300 flex items-center text-xs" style={fs(0.75)}>
          <AlertTriangle size={14} className="mr-1.5 text-emerald-500 shrink-0" />
          {t('kerahatSettings')}
        </h3>
        <button
          type="button"
          onClick={() => updateSetting('kerahat', { ...DEFAULTS.SETTINGS.kerahat })}
          className="text-[10px] text-emerald-600 dark:text-emerald-400 hover:underline"
          style={fs(0.65)}
        >
          {t('reset')}
        </button>
      </div>
      <div className="space-y-2">
        {rows.map(({ key, name, hint, from, to }) => (
          <div key={key} className="flex items-center justify-between gap-3">
            <label htmlFor={`kerahat-${key}`} className="min-w-0 leading-snug">
              <span className="block text-xs text-slate-700 dark:text-slate-300" style={fs(0.75)}>
                {name}{' '}
                <span className="font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap" style={fs(0.65)}>
                  {formatClockTime(from)} - {formatClockTime(to)}
                </span>
              </span>
              <span className="block text-[10px] text-slate-500 dark:text-slate-400" style={fs(0.65)}>
                {hint}
              </span>
            </label>
            <MinuteStepper
              id={`kerahat-${key}`}
              label={name}
              value={settings.kerahat[key]}
              min={KERAHAT_MIN}
              max={KERAHAT_MAX}
              onChange={(value) => updateSetting('kerahat', { ...settings.kerahat, [key]: value })}
              className="w-28 shrink-0"
            />
          </div>
        ))}
      </div>
      <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug mt-2" style={fs(0.65)}>
        {t('kerahatSettingsHint')}
      </p>
    </div>
  );
}
