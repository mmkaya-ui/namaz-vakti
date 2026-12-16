import { useEffect } from 'react';
import { sendNotification } from '@/services/notifications';
import { StorageService } from '@/services/storage';
import type { ComputedPrayerTimes, PrayerKey, ZikrMode } from '@/types';
import { getLocalDateKey } from '@/utils/date';
import { useApp } from '@/context/AppContext';

function isModeFinishedToday(mode: ZikrMode, today: string): boolean {
  const status = StorageService.getNullable<{ date?: string; finished?: boolean }>(
    `tasbeeh_status_${mode}`
  );
  return Boolean(status && status.date === today && status.finished);
}

export function useZikrReminder(prayerTimes: ComputedPrayerTimes): void {
  const { t } = useApp();

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;

    const checkReminders = () => {
      if (Notification.permission !== 'granted') return;

      const now = Date.now();
      const today = getLocalDateKey();

      const targets: { key: PrayerKey; time: Date; prevMode: ZikrMode | null }[] = [
        { key: 'dhuhr', time: prayerTimes.times.dhuhr, prevMode: 'morning' },
        { key: 'asr', time: prayerTimes.times.asr, prevMode: null },
        { key: 'maghrib', time: prayerTimes.times.maghrib, prevMode: 'ikindi' },
        { key: 'isha', time: prayerTimes.times.isha, prevMode: null }
      ];

      for (const target of targets) {
        const targetMs = target.time.getTime();
        const diff = targetMs - now;
        if (diff > 0 && diff <= 30 * 60_000) {
          const sentKey = `notif_sent_${today}_${target.key}`;
          if (!StorageService.get<boolean>(sentKey, false)) {
            const prayerLabel = t(target.key);
            let body = t('notifTimeLeftTemplate', { prayer: prayerLabel });
            if (target.prevMode && !isModeFinishedToday(target.prevMode, today)) {
              body += ` ${t('notifUnfinished')}`;
            }
            void sendNotification(t('appName'), { body, tag: sentKey });
            StorageService.set(sentKey, true);
          }
        }
      }
    };

    checkReminders();
    const timer = window.setInterval(checkReminders, 30_000);
    return () => window.clearInterval(timer);
  }, [prayerTimes, t]);
}
