import { SURAH_NAMES_INTL, SURAH_NAMES_TR } from '@/data/surahs';
import { TRANSLATIONS, ZIKR_DB } from '@/data/translations';
import {
  ackNativeTasks,
  getNativeTasks,
  isNativeAndroid,
  setNativeTasks,
  type NativeCalendar,
  type NativeTasksState,
  type NativeWidgetData
} from '@/services/nativeBridge';
import {
  dayNumber,
  dateOfDay,
  HIJRI_TABLE,
  HOLY_DAY_TABLE,
  hijriMonthName,
  holyDayAnnounce,
  holyDayLeft,
  holyDayName,
  holyDayWhen,
  monthName,
  weekdayName
} from '@/services/hijri';
import { computePrayerTimes } from '@/services/prayerTimes';
import { StorageService } from '@/services/storage';
import type { AppSettings, Coords, Lang, PrayerKey } from '@/types';
import { getLocalDateKey } from '@/utils/date';

const ORDER: PrayerKey[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

/** Uygulama hiç açılmasa da widget'ların bir yıldan uzun süre doğru kalması için. */
const WIDGET_DAYS = 400;

/** "Akşama kalan" gibi Türkçe ekler ada göre değiştiği için hazır yazılır. */
const UNTIL: Record<Lang, Record<PrayerKey, string>> = {
  tr: {
    fajr: 'İmsaka kalan',
    sunrise: 'Güneşe kalan',
    dhuhr: 'Öğleye kalan',
    asr: 'İkindiye kalan',
    maghrib: 'Akşama kalan',
    isha: 'Yatsıya kalan'
  },
  en: {
    fajr: 'Until Fajr',
    sunrise: 'Until sunrise',
    dhuhr: 'Until Dhuhr',
    asr: 'Until Asr',
    maghrib: 'Until Maghrib',
    isha: 'Until Isha'
  },
  de: {
    fajr: 'Bis Fadschr',
    sunrise: 'Bis Sonnenaufgang',
    dhuhr: 'Bis Dhuhur',
    asr: 'Bis Assr',
    maghrib: 'Bis Maghrib',
    isha: 'Bis Ischa'
  }
};

const DUHA: Record<Lang, string> = { tr: 'Kuşluk', en: 'Duha', de: 'Duha' };
const SINCE: Record<Lang, string> = { tr: 'Başladı', en: 'Since', de: 'Seit' };

/** Hicri aylar ve mübarek günler, widget'ların ve hatırlatmaların kullandığı hâliyle. Bütün yazılar seçili dildedir. */
export function buildCalendar(lang: Lang, now: Date, dayCount: number): NativeCalendar {
  const today = dayNumber(now);
  // Ay görünümünde önceki aylar da gezilebilsin.
  const from = today - 70;
  const to = today + dayCount + 40;
  const year = (month: number) => new Date(2027, month, 1);
  const monday = dayNumber(new Date(2027, 0, 4));
  return {
    months: HIJRI_TABLE.filter((m) => m.start + m.length > from && m.start <= to).map((m) => [m.start, m.length, m.year, m.month]),
    names: Array.from({ length: 12 }, (_, i) => hijriMonthName(i + 1, lang)),
    events: HOLY_DAY_TABLE.filter((e) => e.day + e.span > from && e.day <= to).map((e) => ({
      d: e.day,
      s: e.span,
      id: e.id,
      n: holyDayName(e.id, lang),
      w: holyDayWhen(e, lang),
      l: holyDayLeft(e.id, 99, lang).replace('99', '{n}'),
      l1: holyDayLeft(e.id, 1, lang),
      t0: holyDayAnnounce(e.id, 'today', lang),
      t1: holyDayAnnounce(e.id, 'tomorrow', lang)
    })),
    monthsLong: Array.from({ length: 12 }, (_, i) => monthName(year(i), lang)),
    monthsShort: Array.from({ length: 12 }, (_, i) => monthName(year(i), lang, 'short')),
    weekdaysLong: Array.from({ length: 7 }, (_, i) => weekdayName(dateOfDay(monday + i), lang)),
    weekdaysShort: Array.from({ length: 7 }, (_, i) => weekdayName(dateOfDay(monday + i), lang, 'short'))
  };
}

export function buildWidgetData(
  coords: Coords,
  location: string,
  settings: Pick<AppSettings, 'methodId' | 'asrMethod' | 'offsets' | 'kerahat'>,
  lang: Lang,
  now: Date = new Date(),
  dayCount: number = WIDGET_DAYS
): NativeWidgetData {
  const days: number[][] = [];
  for (let i = 0; i < dayCount; i++) {
    // Dün de yazılır: gece yarısından sonra içinde olunan vakit dünkü yatsıdır.
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1 + i);
    const { times, kerahat } = computePrayerTimes(
      coords,
      settings.methodId,
      settings.asrMethod,
      settings.offsets,
      day,
      settings.kerahat
    );
    // Yedinci sütun kuşluktur: güneşten sonraki kerahat bitince başlar.
    days.push([...ORDER.map((key) => times[key]), kerahat.ishraqEnd].map((time) => Math.round(time.getTime() / 60_000)));
  }
  const words = TRANSLATIONS[lang];
  return {
    days,
    lat: coords.lat,
    lng: coords.lng,
    location,
    lang,
    names: Object.fromEntries(ORDER.map((key) => [key, words[key]])),
    until: UNTIL[lang],
    duha: DUHA[lang],
    since: SINCE[lang],
    calendar: buildCalendar(lang, now, dayCount),
    surahs: [...(lang === 'tr' ? SURAH_NAMES_TR : SURAH_NAMES_INTL)]
  };
}

// ---- Günlük ödevler ---------------------------------------------------------

const checklistListeners = new Set<() => void>();
let seenTaskRev = -1;

export function addChecklistListener(callback: () => void): () => void {
  checklistListeners.add(callback);
  return () => {
    checklistListeners.delete(callback);
  };
}

function checklistKey(dateKey: string): string {
  return `checklist_ek_${dateKey}`;
}

/** Widget'tan işaretlenenleri uygulamanın kaydına alır. */
export function receiveTasks(state: NativeTasksState): void {
  seenTaskRev = Math.max(seenTaskRev, state.rev);
  if (!state.dirty || state.date !== getLocalDateKey()) return;
  StorageService.set(
    checklistKey(state.date),
    Object.fromEntries(state.checked.map((i) => [i, true]))
  );
  void ackNativeTasks(state.rev);
  checklistListeners.forEach((notify) => notify());
}

export async function pullChecklist(): Promise<void> {
  const state = await getNativeTasks();
  if (state) receiveTasks(state);
}

/** Uygulamadaki listeyi ve işaretleri widget'a gönderir. */
export async function pushChecklist(lang: Lang): Promise<void> {
  if (!isNativeAndroid()) return;
  const date = getLocalDateKey();
  const items = ZIKR_DB.ek_list[lang] ?? ZIKR_DB.ek_list.en;
  const marks = StorageService.get<Record<string, boolean>>(checklistKey(date), {});
  const state = await setNativeTasks({
    date,
    items: items.map((item) => ({ text: item.text, arabic: item.arabic ?? '' })),
    checked: items.map((_, i) => i).filter((i) => marks[i]),
    baseRev: seenTaskRev
  });
  // Bu arada widget'tan işaretlendiyse onu alırız.
  if (state) receiveTasks(state);
}
