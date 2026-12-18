import { describe, expect, it } from 'vitest';
import { dateOfDay, dayNumber, fastingTarget, formatHijri, HIJRI_TABLE, hijriOf, HOLY_DAY_TABLE, holyDayLeft, holyDayWhen, holyDaysOn, nextHolyDay } from '@/services/hijri';
import { computePrayerTimes } from '@/services/prayerTimes';
import { getLocalDateKey } from '@/utils/date';

const key = (day: number) => getLocalDateKey(dateOfDay(day));
const day = (text: string) => {
  const [y, m, d] = text.split('-').map(Number);
  return dayNumber(new Date(y, m - 1, d));
};

// Diyanet İşleri Başkanlığı, 2026 ve 2027 dinî günler listeleri
const MONTHS = `1447/7 2025-12-21,1447/8 2026-01-20,1447/9 2026-02-19,1447/10 2026-03-20,1447/11 2026-04-18,1447/12 2026-05-18,
1448/1 2026-06-16,1448/2 2026-07-15,1448/3 2026-08-14,1448/4 2026-09-12,1448/5 2026-10-12,1448/6 2026-11-10,1448/7 2026-12-10,
1448/8 2027-01-09,1448/9 2027-02-08,1448/10 2027-03-09,1448/11 2027-04-08,1448/12 2027-05-07,1449/1 2027-06-06,1449/2 2027-07-05,
1449/3 2027-08-03,1449/4 2027-09-02,1449/5 2027-10-01,1449/6 2027-10-31,1449/7 2027-11-29,1449/8 2027-12-29`;
const DAYS = `threeMonths 2026-12-10,regaip 2026-12-10,miraj 2027-01-04,berat 2027-01-22,ramadan 2027-02-08,qadr 2027-03-05,
arefeFitr 2027-03-08,eidFitr 2027-03-09,arefeAdha 2027-05-15,eidAdha 2027-05-16,newYear 2027-06-06,ashura 2027-06-15,
mawlid 2027-08-13,threeMonths 2027-11-29,regaip 2027-12-02,miraj 2027-12-24`;

describe('hicri takvim', () => {
  it('ay başlangıçları Diyanet listesiyle aynı', () => {
    const official = MONTHS.split(/,\s*/);
    expect(HIJRI_TABLE.slice(0, official.length).map((m) => `${m.year}/${m.month} ${key(m.start)}`)).toEqual(official);
    expect(HIJRI_TABLE.every((m, i) => i === 0 || m.start === HIJRI_TABLE[i - 1].start + HIJRI_TABLE[i - 1].length)).toBe(true);
  });

  it('tahmini Ramazanlar yeni ay hesabıyla aynı', () => {
    const starts = HIJRI_TABLE.filter((m) => m.month === 9 && m.year > 1448).map((m) => key(m.start));
    expect(starts).toEqual(['2028-01-28', '2029-01-16', '2030-01-05', '2030-12-26', '2031-12-15']);
  });

  it('mübarek günler Diyanet listesiyle aynı', () => {
    const from = day('2026-12-01');
    const to = day('2027-12-31');
    expect(HOLY_DAY_TABLE.filter((e) => e.day >= from && e.day <= to).map((e) => `${e.id} ${key(e.day)}`)).toEqual(DAYS.split(/,\s*/));
  });

  it('günü, kalan süreyi ve bayram günlerini doğru yazar', () => {
    const today = day('2026-12-18');
    expect(formatHijri(hijriOf(today)!, 'tr')).toBe('9 Recep 1448');
    expect(formatHijri(hijriOf(today)!, 'de')).toBe('9. Radschab 1448');
    const next = nextHolyDay(today)!;
    expect(holyDayLeft(next.id, next.day - today, 'tr')).toBe('Miraç Kandili’ne 17 gün');
    expect(holyDayLeft('miraj', 1, 'en')).toBe('1 day to Isra and Miraj');
    expect(holyDayLeft('miraj', 1, 'de')).toBe('Miradsch-Nacht in 1 Tag');
    expect(holyDayWhen(next, 'tr')).toBe('Pazartesi akşamı');
    expect(nextHolyDay(day('2026-12-10'))!.id).toBe('regaip');
    expect(holyDaysOn(day('2027-05-19')).map((e) => e.id)).toEqual(['eidAdha']);
    expect(hijriOf(day('2027-12-31'))!.official).toBe(true);
    expect(hijriOf(day('2028-01-01'))!.official).toBe(false);
  });

  it('iftara ve imsaka kalan süre: ilk sahurdan bayram gecesine', () => {
    const at = (text: string, hour: number) => {
      const d = dateOfDay(day(text));
      const times = computePrayerTimes({ lat: 41.0082, lng: 28.9784 }, 13, 0, { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 }, d);
      const now = new Date((times.times.dhuhr.getTime() + (hour - 13) * 3_600_000));
      return fastingTarget(times, now, day(text))?.kind ?? null;
    };
    expect(at('2027-02-07', 14)).toBeNull();
    expect(at('2027-02-07', 22)).toBe('imsak');
    expect(at('2027-02-08', 4)).toBe('imsak');
    expect(at('2027-02-08', 14)).toBe('iftar');
    expect(at('2027-03-08', 14)).toBe('iftar');
    expect(at('2027-03-08', 22)).toBeNull();
    expect(at('2027-03-09', 4)).toBeNull();
  });
});
