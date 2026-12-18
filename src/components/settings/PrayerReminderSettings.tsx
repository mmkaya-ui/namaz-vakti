import { memo, useCallback, useEffect, useState, type ReactNode } from 'react';
import { Bell, CalendarHeart, MoonStar } from 'lucide-react';
import { GuideButton } from '@/components/HelpModal';
import { useApp } from '@/context/AppContext';
import type { GuideId } from '@/data/guide';
import {
  getDeviceStatus,
  openAppDetailsSettings,
  requestNotificationPermission,
  setReminders,
  testReminder,
  type DeviceStatus
} from '@/services/nativeBridge';
import type { ReminderKey, ReminderSettings, ReminderSound } from '@/types';

const PRAYERS: ReminderKey[] = ['fajr', 'sunrise', 'duha', 'dhuhr', 'asr', 'maghrib', 'isha'];
const MINUTES = [0, 5, 10, 15, 20, 30, 45, 60, 90];
const SUHOOR_MINUTES = [15, 20, 30, 45, 60, 75, 90, 120];
const IFTAR_MINUTES = [0, 5, 10, 15, 20, 30, 45, 60];
const CARD = 'bg-white dark:bg-slate-850 p-2.5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800 space-y-2';
const SOUNDS: { id: ReminderSound; label: string }[] = [
  { id: 'ney', label: 'soundNey' },
  { id: 'kanun', label: 'soundKanun' },
  { id: 'water', label: 'soundWater' },
  { id: 'chime', label: 'soundChime' },
  { id: 'system', label: 'soundSystem' },
  { id: 'none', label: 'soundNone' }
];
const SELECT =
  'max-w-full bg-slate-50 dark:bg-slate-900 border dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs outline-none focus:border-emerald-500 text-slate-700 dark:text-slate-300';
const BUTTON =
  'bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold px-2.5 py-1.5 rounded-lg shrink-0 transition';

/** Namaz vakti hatırlatmaları. Yalnızca Android uygulamasında: site, kapalıyken telefonu uyandıramaz. */
export const PrayerReminderSettings = memo(function PrayerReminderSettings({
  onGuide
}: {
  onGuide: (section: GuideId) => void;
}) {
  const { t, fs, settings, updateSetting } = useApp();
  const { reminders } = settings;
  const [status, setStatus] = useState<DeviceStatus | null>(null);
  const anyOn =
    Object.keys(reminders.minutes).length > 0 ||
    reminders.suhoor !== undefined ||
    reminders.iftar !== undefined ||
    reminders.holyDays !== 'off';

  const refresh = useCallback(() => void getDeviceStatus().then(setStatus), []);
  useEffect(() => {
    refresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  const change = (patch: Partial<ReminderSettings>) => updateSetting('reminders', { ...reminders, ...patch });

  const setMinutes = (key: ReminderKey, value: string) => {
    const minutes = { ...reminders.minutes };
    if (value === 'off') delete minutes[key];
    else minutes[key] = parseInt(value, 10);
    change({ minutes });
    askPermission(value);
  };

  const askPermission = (value: string) => {
    if (value !== 'off' && !status?.notifications) void requestNotificationPermission().then(refresh);
  };

  const setFasting = (key: 'suhoor' | 'iftar', value: string) => {
    change({ [key]: value === 'off' ? undefined : parseInt(value, 10) });
    askPermission(value);
  };

  const test = async () => {
    if (!(await requestNotificationPermission())) {
      refresh();
      return;
    }
    refresh();
    await setReminders(reminders);
    await testReminder();
  };

  const when = (n: number) => (n === 0 ? t('reminderAtTime') : t('reminderBefore', { n }));

  return (
    <>
    <div className={CARD}>
      <h3 className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 text-xs" style={fs(0.75)}>
        <Bell size={14} className="text-emerald-500" />
        <span className="flex-1">{t('remindersTitle')}</span>
        <GuideButton section="reminders" onOpen={onGuide} />
      </h3>

      {PRAYERS.map((key) => (
        <div key={key} className="flex items-center justify-between gap-3">
          <label htmlFor={`reminder-${key}`} className="text-xs text-slate-700 dark:text-slate-300" style={fs(0.75)}>
            {t(key)}
          </label>
          <select
            id={`reminder-${key}`}
            value={reminders.minutes[key] ?? 'off'}
            onChange={(e) => setMinutes(key, e.target.value)}
            className={`${SELECT} ${reminders.minutes[key] === undefined ? '' : 'border-emerald-500 font-semibold'}`}
            style={fs(0.7)}
          >
            <option value="off">{t('reminderOff')}</option>
            {MINUTES.map((n) => (
              <option key={n} value={n}>
                {when(n)}
              </option>
            ))}
          </select>
        </div>
      ))}

      {anyOn && (
        <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <label htmlFor="reminder-sound" className="text-xs text-slate-700 dark:text-slate-300" style={fs(0.75)}>
              {t('reminderSound')}
            </label>
            <select
              id="reminder-sound"
              value={reminders.sound}
              onChange={(e) => change({ sound: e.target.value as ReminderSound })}
              className={SELECT}
              style={fs(0.7)}
            >
              {SOUNDS.map(({ id, label }) => (
                <option key={id} value={id}>
                  {t(label)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300" style={fs(0.75)}>
              <input
                type="checkbox"
                checked={reminders.vibrate}
                onChange={(e) => change({ vibrate: e.target.checked })}
                className="w-4 h-4 accent-emerald-600"
              />
              {t('reminderVibrate')}
            </label>
            <button type="button" onClick={() => void test()} className={BUTTON}>
              {t('reminderTest')}
            </button>
          </div>
          {status && !status.notifications && (
            <div className="flex items-center justify-between gap-3 text-[11px] text-amber-700 dark:text-amber-400">
              <span>{t('reminderNoPermission')}</span>
              <button type="button" onClick={() => void openAppDetailsSettings()} className={BUTTON}>
                {t('openSettings')}
              </button>
            </div>
          )}
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">{t('reminderHint')}</p>
        </div>
      )}
    </div>

    <div className={CARD}>
      <CardTitle icon={<MoonStar size={14} className="text-emerald-500" />}>{t('ramadanTitle')}</CardTitle>
      {(
        [
          ['suhoor', 'remindSuhoor', 'remindSuhoorHint', SUHOOR_MINUTES],
          ['iftar', 'iftar', 'remindIftarHint', IFTAR_MINUTES]
        ] as const
      ).map(([key, label, hint, options]) => (
        <ReminderRow key={key} id={`reminder-${key}`} label={t(label)} hint={t(hint)}>
          <select
            id={`reminder-${key}`}
            value={reminders[key] ?? 'off'}
            onChange={(e) => setFasting(key, e.target.value)}
            className={`${SELECT} ${reminders[key] === undefined ? '' : 'border-emerald-500 font-semibold'}`}
            style={fs(0.7)}
          >
            <option value="off">{t('reminderOff')}</option>
            {options.map((n) => (
              <option key={n} value={n}>
                {when(n)}
              </option>
            ))}
          </select>
        </ReminderRow>
      ))}
      <p className="text-slate-500 dark:text-slate-400 leading-snug" style={fs(0.6)}>
        {t('remindRamadanOnly')}
      </p>
    </div>

    <div className={CARD}>
      <CardTitle icon={<CalendarHeart size={14} className="text-emerald-500" />}>{t('calDays')}</CardTitle>
      <ReminderRow id="reminder-holy" label={t('remindHoly')} hint={t('remindHolyHint')}>
        <select
          id="reminder-holy"
          value={reminders.holyDays}
          onChange={(e) => {
            change({ holyDays: e.target.value as ReminderSettings['holyDays'] });
            askPermission(e.target.value);
          }}
          className={`${SELECT} ${reminders.holyDays === 'off' ? '' : 'border-emerald-500 font-semibold'}`}
          style={fs(0.7)}
        >
          <option value="off">{t('reminderOff')}</option>
          <option value="before">{t('remindDayBefore')}</option>
          <option value="morning">{t('remindMorning')}</option>
        </select>
      </ReminderRow>
    </div>
    </>
  );
});

function CardTitle({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  const { fs } = useApp();
  return (
    <h3 className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 text-xs" style={fs(0.75)}>
      {icon}
      {children}
    </h3>
  );
}

function ReminderRow({ id, label, hint, children }: { id: string; label: string; hint: string; children: ReactNode }) {
  const { fs } = useApp();
  return (
    // Büyük yazıda seçim kutusu, açıklamayı sıkıştırmadan alt satıra geçer.
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <span className="flex-1 basis-[42%] min-w-[7.5em] leading-snug" style={fs(0.75)}>
        <label htmlFor={id} className="block text-slate-700 dark:text-slate-300" style={fs(0.75)}>
          {label}
        </label>
        <span className="block text-slate-500 dark:text-slate-400" style={fs(0.6)}>
          {hint}
        </span>
      </span>
      <span className="ml-auto max-w-full">{children}</span>
    </div>
  );
}
