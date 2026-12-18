import {
  BEGINNINGS,
  HIJRI_FIRST,
  HIJRI_LENGTHS,
  HIJRI_MONTHS,
  HIJRI_OFFICIAL_UNTIL,
  HOLY_DAYS,
  ONE_DAY,
  type HolyDayId
} from '@/data/hijri';
import type { ComputedPrayerTimes, Lang } from '@/types';

const DAY_MS = 86_400_000;
const RAMADAN = 9;

/** Yerel takvim gününün sıra numarası (1 Ocak 1970 = 0). Saat dilimi ve yaz saati etkilemez. */
export const dayNumber = (date: Date): number =>
  Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS);

export function dateOfDay(day: number): Date {
  const utc = new Date(day * DAY_MS);
  return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate());
}

const dayOf = ([y, m, d]: readonly [number, number, number]) => Math.round(Date.UTC(y, m - 1, d) / DAY_MS);

export interface HijriMonth {
  year: number;
  /** 1 = Muharrem, 9 = Ramazan. */
  month: number;
  start: number;
  length: number;
}

export interface HijriDate extends HijriMonth {
  day: number;
  /** Diyanet'in yayımladığı listeden mi, yoksa hesapla tahmin mi? */
  official: boolean;
}

const OFFICIAL_UNTIL = dayOf(HIJRI_OFFICIAL_UNTIL);

export const HIJRI_TABLE: readonly HijriMonth[] = (() => {
  const out: HijriMonth[] = [];
  let { year, month } = HIJRI_FIRST;
  let start = dayOf(HIJRI_FIRST.date);
  for (const digit of HIJRI_LENGTHS) {
    const length = digit === '0' ? 30 : 29;
    out.push({ year, month, start, length });
    start += length;
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return out;
})();

export const FIRST_DAY = HIJRI_TABLE[0].start;
export const LAST_DAY = HIJRI_TABLE[HIJRI_TABLE.length - 1].start + HIJRI_TABLE[HIJRI_TABLE.length - 1].length - 1;

/** Tablonun dışındaki günlerde null. */
export function hijriOf(day: number): HijriDate | null {
  if (day < FIRST_DAY || day > LAST_DAY) return null;
  const m = HIJRI_TABLE.find((x) => day < x.start + x.length);
  return m ? { ...m, day: day - m.start + 1, official: day <= OFFICIAL_UNTIL } : null;
}

export const isRamadan = (day: number): boolean => hijriOf(day)?.month === RAMADAN;

/** Verilen günde süren ya da ondan sonraki ilk Ramazan. */
export const ramadanFrom = (day: number): HijriMonth | null =>
  HIJRI_TABLE.find((m) => m.month === RAMADAN && m.start + m.length > day) ?? null;

export interface HolyDay {
  id: HolyDayId;
  day: number;
  /** Bayramlarda kaç gün sürdüğü, diğerlerinde 1. */
  span: number;
  /** Kandiller o günün akşamı başlar. */
  evening: boolean;
}

const EVENINGS: HolyDayId[] = ['regaip', 'miraj', 'berat', 'qadr', 'mawlid'];
const WEEKDAY_THURSDAY = 4;
const weekday = (day: number) => (((day + 4) % 7) + 7) % 7;

export const HOLY_DAY_TABLE: readonly HolyDay[] = HIJRI_TABLE.flatMap((m) => {
  const at = (id: HolyDayId, hijriDay: number, span = 1): HolyDay => ({
    id,
    day: m.start + hijriDay - 1,
    span,
    evening: EVENINGS.includes(id)
  });
  switch (m.month) {
    case 1:
      return [at('newYear', 1), at('ashura', 10)];
    case 3:
      return [at('mawlid', 11)];
    case 7:
      // Regaip, Recep'in ilk cuma gecesidir: ayın ilk perşembesinin akşamı.
      return [
        at('threeMonths', 1),
        at('regaip', ((WEEKDAY_THURSDAY - weekday(m.start) + 7) % 7) + 1),
        at('miraj', 26)
      ];
    case 8:
      return [at('berat', 14)];
    case RAMADAN:
      return [at('ramadan', 1), at('qadr', 26), at('arefeFitr', m.length)];
    case 10:
      return [at('eidFitr', 1, 3)];
    case 12:
      return [at('arefeAdha', 9), at('eidAdha', 10, 4)];
    default:
      return [];
  }
});

const isMinor = (e: HolyDay) => e.id === 'arefeFitr' || e.id === 'arefeAdha';

/** O güne denk gelenler; bayramın ikinci ve sonraki günleri de sayılır. */
export const holyDaysOn = (day: number): HolyDay[] =>
  HOLY_DAY_TABLE.filter((e) => day >= e.day && day < e.day + e.span);

/** Bugün sürenler ve sıradakiler; arefeler listede yer almaz. */
export const upcomingHolyDays = (day: number, count: number): HolyDay[] =>
  HOLY_DAY_TABLE.filter((e) => !isMinor(e) && e.day + e.span > day).slice(0, count);

/** Tarih satırında gösterilecek tek gün. Regaip üç ayların ilk gününe denk gelirse Regaip yazılır. */
export function nextHolyDay(day: number): HolyDay | null {
  const [first, second] = upcomingHolyDays(day, 2);
  if (!first) return null;
  return second && second.day === first.day ? second : first;
}

// ---- Yazılar ----------------------------------------------------------------

const LOCALE: Record<Lang, string> = { tr: 'tr-TR', en: 'en-GB', de: 'de-DE' };

export const hijriMonthName = (month: number, lang: Lang): string => HIJRI_MONTHS[lang][month - 1];

const ordinal = (day: number, lang: Lang) => (lang === 'de' ? `${day}.` : String(day));

export const formatHijri = (h: HijriDate, lang: Lang, withYear = true): string =>
  `${ordinal(h.day, lang)} ${hijriMonthName(h.month, lang)}${withYear ? ` ${h.year}` : ''}`;

const part = (date: Date, lang: Lang, options: Intl.DateTimeFormatOptions) =>
  date.toLocaleDateString(LOCALE[lang], options);

export const monthName = (date: Date, lang: Lang, style: 'long' | 'short' = 'long'): string =>
  part(date, lang, { month: style }).replace(/\.$/, '');

export const weekdayName = (date: Date, lang: Lang, style: 'long' | 'short' = 'long'): string =>
  part(date, lang, { weekday: style }).replace(/\.$/, '');

/** "4 Ocak Pazartesi", "Monday, 4 January", "Montag, 4. Januar". */
export function formatDay(date: Date, lang: Lang, style: 'long' | 'short' = 'long'): string {
  const day = `${ordinal(date.getDate(), lang)} ${monthName(date, lang, style)}`;
  const name = weekdayName(date, lang);
  return lang === 'tr' ? `${day} ${name}` : `${name}, ${day}`;
}

export const holyDayName = (id: HolyDayId, lang: Lang): string => HOLY_DAYS[lang][id].name;

export function holyDayLeft(id: HolyDayId, days: number, lang: Lang): string {
  const text = HOLY_DAYS[lang][id].left.replace('{n}', String(days));
  return days === 1 ? text.replace(...ONE_DAY[lang]) : text;
}

const ANNOUNCE: Record<Lang, { today: string; tomorrow: string }> = {
  tr: { today: 'Bugün', tomorrow: 'Yarın' },
  en: { today: 'Today:', tomorrow: 'Tomorrow:' },
  de: { today: 'Heute:', tomorrow: 'Morgen:' }
};

/** "Bugün Miraç Kandili", "Ramazan yarın başlıyor". */
export const holyDayAnnounce = (id: HolyDayId, when: 'today' | 'tomorrow', lang: Lang): string =>
  BEGINNINGS[lang][id]?.[when] ?? `${ANNOUNCE[lang][when]} ${holyDayName(id, lang)}`;

const SPAN_WORDS: Record<Lang, Record<number, string>> = {
  tr: { 3: 'üç gün', 4: 'dört gün' },
  en: { 3: 'three days', 4: 'four days' },
  de: { 3: 'drei Tage', 4: 'vier Tage' }
};

/** "Pazartesi akşamı", "Salı, üç gün", "Pazar". */
export function holyDayWhen(e: HolyDay, lang: Lang): string {
  const name = weekdayName(dateOfDay(e.day), lang);
  if (e.span > 1) return `${name}, ${SPAN_WORDS[lang][e.span]}`;
  if (!e.evening) return name;
  return lang === 'tr' ? `${name} akşamı` : lang === 'en' ? `${name} evening` : `${name}abend`;
}

// ---- Oruç -------------------------------------------------------------------

export interface FastingTarget {
  kind: 'iftar' | 'imsak';
  from: Date;
  to: Date;
}

/** Ramazan'da gündüz iftara, gece imsaka kalan süre. Bayram gecesinden itibaren null. */
export function fastingTarget(times: ComputedPrayerTimes, now: Date, today: number): FastingTarget | null {
  const { fajr, maghrib } = times.times;
  if (now >= maghrib) {
    return isRamadan(today + 1) ? { kind: 'imsak', from: maghrib, to: times.tomorrowFajr } : null;
  }
  if (!isRamadan(today)) return null;
  return now < fajr
    ? { kind: 'imsak', from: times.yesterdayMaghrib, to: fajr }
    : { kind: 'iftar', from: fajr, to: maghrib };
}
