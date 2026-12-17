import type { ComputedPrayerTimes, ZikrMode } from '@/types';

/**
 * Günün vaktine uyan tesbihat listesi. Sabah listesi imsaktan öğleye, ikindi listesi ikindiden akşama,
 * yatsı listesi yatsıdan imsaka kadar açılır; aradaki vakitlerde günlük liste.
 * key her vakit aralığında farklıdır: liste aynı aralıkta yalnızca bir kez kendiliğinden seçilir.
 */
export function zikrSlot(prayerTimes: ComputedPrayerTimes, now: Date): { mode: ZikrMode; key: string } {
  const { fajr, dhuhr, asr, maghrib, isha } = prayerTimes.times;
  const slots: { mode: ZikrMode; start: Date }[] = [
    { mode: 'morning', start: fajr },
    { mode: 'ek', start: dhuhr },
    { mode: 'ikindi', start: asr },
    { mode: 'ek', start: maghrib },
    { mode: 'night', start: isha }
  ];
  const at = slots.filter((slot) => slot.start <= now).pop();
  // İmsaktan önce dünkü yatsı sürer.
  if (!at) return { mode: 'night', key: `night_before_${fajr.toDateString()}` };
  return { mode: at.mode, key: `${at.mode}_${at.start.toDateString()}_${slots.indexOf(at)}` };
}
