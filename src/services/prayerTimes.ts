import {
  CalculationMethod,
  Coordinates,
  HighLatitudeRule,
  Madhab,
  PrayerTimes,
  type CalculationParameters
} from 'adhan';
import { DEFAULTS } from '@/services/storage';
import type {
  AsrMethod,
  CalcMethodId,
  ComputedPrayerTimes,
  Coords,
  KerahatMinutes,
  PrayerKey,
  TimeOffsets
} from '@/types';
import { getLocalDateKey } from '@/utils/date';

function getCalculationParameters(methodId: CalcMethodId, asrMethod: AsrMethod): CalculationParameters {
  let params: CalculationParameters;
  switch (methodId) {
    case 13:
      params = CalculationMethod.Turkey();
      break;
    case 3:
      params = CalculationMethod.MuslimWorldLeague();
      break;
    case 2:
      params = CalculationMethod.NorthAmerica();
      break;
    case 5:
      params = CalculationMethod.Egyptian();
      break;
    case 4:
      params = CalculationMethod.UmmAlQura();
      break;
    case 1:
      params = CalculationMethod.Karachi();
      break;
    default:
      params = CalculationMethod.Turkey();
      break;
  }

  // Always preserve the selected method (including Diyanet/Turkey) and only change Asr juristic shadow rule
  params.madhab = asrMethod === 1 ? Madhab.Hanafi : Madhab.Shafi;
  return params;
}

function addMinutes(date: Date, minutes: number): Date {
  if (!minutes) return new Date(date.getTime());
  return new Date(date.getTime() + minutes * 60_000);
}

/**
 * Kutup dairesine yakın yerlerde güneşin doğmadığı veya batmadığı günler vardır; o zaman vakitler hesaplanamaz
 * ya da sırası bozulur. Böyle günlerde vakitlerin düzgün olduğu en yakın enlem kullanılır (akrabü'l-bilâd).
 */
function prayerTimesOn(coordinates: Coordinates, date: Date, params: CalculationParameters): PrayerTimes {
  let latitude = coordinates.latitude;
  for (;;) {
    const pt = new PrayerTimes(new Coordinates(latitude, coordinates.longitude), date, params);
    const order = [pt.fajr, pt.sunrise, pt.dhuhr, pt.asr, pt.maghrib, pt.isha].map((time) => time.getTime());
    if (order.every((ms, i) => (i === 0 ? !Number.isNaN(ms) : ms > order[i - 1])) || !(Math.abs(latitude) >= 50)) return pt;
    latitude -= Math.sign(latitude) * 0.5;
  }
}

export function computePrayerTimes(
  coords: Coords,
  methodId: CalcMethodId,
  asrMethod: AsrMethod,
  offsets: TimeOffsets,
  referenceDate: Date = new Date(),
  kerahat: KerahatMinutes = DEFAULTS.SETTINGS.kerahat
): ComputedPrayerTimes {
  const coordinates = new Coordinates(coords.lat, coords.lng);
  const params = getCalculationParameters(methodId, asrMethod);
  params.highLatitudeRule = HighLatitudeRule.recommended(coordinates);

  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const day = referenceDate.getDate();

  const todayDate = new Date(year, month, day);
  const yesterdayDate = new Date(year, month, day - 1);
  const tomorrowDate = new Date(year, month, day + 1);

  const todayPt = prayerTimesOn(coordinates, todayDate, params);
  const yesterdayPt = prayerTimesOn(coordinates, yesterdayDate, params);
  const tomorrowPt = prayerTimesOn(coordinates, tomorrowDate, params);

  const times: Record<PrayerKey, Date> = {
    fajr: addMinutes(todayPt.fajr, offsets.fajr),
    sunrise: addMinutes(todayPt.sunrise, offsets.sunrise),
    dhuhr: addMinutes(todayPt.dhuhr, offsets.dhuhr),
    asr: addMinutes(todayPt.asr, offsets.asr),
    maghrib: addMinutes(todayPt.maghrib, offsets.maghrib),
    isha: addMinutes(todayPt.isha, offsets.isha)
  };

  const tomorrowFajr = addMinutes(tomorrowPt.fajr, offsets.fajr);
  const yesterdayMaghrib = addMinutes(yesterdayPt.maghrib, offsets.maghrib);

  return {
    dateKey: getLocalDateKey(todayDate),
    times,
    tomorrowFajr,
    yesterdayMaghrib,
    kerahat: {
      ishraqEnd: addMinutes(times.sunrise, kerahat.ishraq),
      istiwaStart: addMinutes(times.dhuhr, -kerahat.istiwa),
      isfirarStart: addMinutes(times.maghrib, -kerahat.isfirar)
    }
  };
}

export function getNextPrayer(
  computed: ComputedPrayerTimes,
  now: Date
): { key: PrayerKey; time: Date } {
  const nowMs = now.getTime();
  const order: PrayerKey[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
  for (const key of order) {
    if (nowMs < computed.times[key].getTime()) {
      return { key, time: computed.times[key] };
    }
  }
  return { key: 'fajr', time: computed.tomorrowFajr };
}

export function getActiveTeheccudWindow(
  computed: ComputedPrayerTimes,
  now: Date
): { start: Date; end: Date } {
  const nowMs = now.getTime();
  if (nowMs < computed.times.fajr.getTime()) {
    const startNight = computed.yesterdayMaghrib.getTime();
    const endNight = computed.times.fajr.getTime();
    const start = new Date(endNight - (endNight - startNight) / 3);
    return { start, end: computed.times.fajr };
  }
  const startNight = computed.times.maghrib.getTime();
  const endNight = computed.tomorrowFajr.getTime();
  const start = new Date(endNight - (endNight - startNight) / 3);
  return { start, end: computed.tomorrowFajr };
}

export function isDaytimeForAutoTheme(now: Date, computed: ComputedPrayerTimes): boolean {
  const nowMs = now.getTime();
  return nowMs >= computed.times.sunrise.getTime() && nowMs < computed.times.maghrib.getTime();
}
