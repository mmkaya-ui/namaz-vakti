import { SURAH_NAMES_INTL, SURAH_NAMES_TR } from '@/data/surahs';
import { TRANSLATIONS, ZIKR_DB } from '@/data/translations';
import {
  ackNativeTasks,
  getNativeTasks,
  isNativeAndroid,
  setNativeTasks,
  type NativeTasksState,
  type NativeWidgetData
} from '@/services/nativeBridge';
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

export function buildWidgetData(
  coords: Coords,
  location: string,
  settings: Pick<AppSettings, 'methodId' | 'asrMethod' | 'offsets'>,
  lang: Lang,
  now: Date = new Date(),
  dayCount: number = WIDGET_DAYS
): NativeWidgetData {
  const days: number[][] = [];
  for (let i = 0; i < dayCount; i++) {
    // Dün de yazılır: gece yarısından sonra içinde olunan vakit dünkü yatsıdır.
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1 + i);
    const { times } = computePrayerTimes(
      coords,
      settings.methodId,
      settings.asrMethod,
      settings.offsets,
      day
    );
    days.push(ORDER.map((key) => Math.round(times[key].getTime() / 60_000)));
  }
  const words = TRANSLATIONS[lang];
  return {
    days,
    location,
    lang,
    names: Object.fromEntries(ORDER.map((key) => [key, words[key]])),
    until: UNTIL[lang],
    duha: DUHA[lang],
    since: SINCE[lang],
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
