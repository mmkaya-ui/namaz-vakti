import { describe, expect, it } from 'vitest';
import {
  computePrayerTimes,
  getActiveTeheccudWindow,
  getNextPrayer,
  isDaytimeForAutoTheme
} from '@/services/prayerTimes';
import type { TimeOffsets } from '@/types';

const ISTANBUL = { lat: 41.0082, lng: 28.9784 };
const ZERO_OFFSETS: TimeOffsets = { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 };

function fmtIstanbul(d: Date): string {
  return d.toLocaleTimeString('en-GB', {
    timeZone: 'Europe/Istanbul',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
}

function minutesDiff(actual: Date, targetHHMMIstanbul: string, baseDate: Date): number {
  const [th, tm] = targetHHMMIstanbul.split(':').map(Number);
  const actualParts = fmtIstanbul(actual).split(':').map(Number);
  const actualMins = actualParts[0] * 60 + actualParts[1];
  const targetMins = th * 60 + tm;
  void baseDate;
  return Math.abs(actualMins - targetMins);
}

describe('prayerTimes service', () => {
  it('only changes Asr between Standard (0) and Hanafi (1) under Diyanet method 13', () => {
    const dates = [new Date(2026, 11, 16), new Date(2026, 5, 21)];

    for (const date of dates) {
      const std = computePrayerTimes(ISTANBUL, 13, 0, ZERO_OFFSETS, date);
      const han = computePrayerTimes(ISTANBUL, 13, 1, ZERO_OFFSETS, date);

      expect(han.times.fajr.getTime()).toBe(std.times.fajr.getTime());
      expect(han.times.sunrise.getTime()).toBe(std.times.sunrise.getTime());
      expect(han.times.dhuhr.getTime()).toBe(std.times.dhuhr.getTime());
      expect(han.times.maghrib.getTime()).toBe(std.times.maghrib.getTime());
      expect(han.times.isha.getTime()).toBe(std.times.isha.getTime());
      expect(han.tomorrowFajr.getTime()).toBe(std.tomorrowFajr.getTime());
      expect(han.yesterdayMaghrib.getTime()).toBe(std.yesterdayMaghrib.getTime());

      const asrDiffMinutes = (han.times.asr.getTime() - std.times.asr.getTime()) / 60_000;
      expect(asrDiffMinutes).toBeGreaterThanOrEqual(25);
      expect(asrDiffMinutes).toBeLessThanOrEqual(75);
    }
  });

  it('matches Aladhan Diyanet method=13 Istanbul 2026-12-16 within +/-2 minutes', () => {
    const refDate = new Date(2026, 11, 16);
    const std = computePrayerTimes(ISTANBUL, 13, 0, ZERO_OFFSETS, refDate);
    const han = computePrayerTimes(ISTANBUL, 13, 1, ZERO_OFFSETS, refDate);

    expect(minutesDiff(std.times.fajr, '06:43', refDate)).toBeLessThanOrEqual(2);
    expect(minutesDiff(std.times.sunrise, '08:15', refDate)).toBeLessThanOrEqual(2);
    expect(minutesDiff(std.times.dhuhr, '13:05', refDate)).toBeLessThanOrEqual(2);
    expect(minutesDiff(std.times.asr, '15:23', refDate)).toBeLessThanOrEqual(2);
    expect(minutesDiff(han.times.asr, '16:00', refDate)).toBeLessThanOrEqual(2);
    expect(minutesDiff(std.times.maghrib, '17:44', refDate)).toBeLessThanOrEqual(2);
    expect(minutesDiff(std.times.isha, '19:11', refDate)).toBeLessThanOrEqual(2);
  });

  it('applies manual minute offsets consistently to times, kerahat, teheccud, and auto-theme', () => {
    const refDate = new Date(2026, 11, 16);
    const base = computePrayerTimes(ISTANBUL, 13, 0, ZERO_OFFSETS, refDate);
    const shifted = computePrayerTimes(
      ISTANBUL,
      13,
      0,
      { fajr: 10, sunrise: 5, dhuhr: -3, asr: 4, maghrib: 7, isha: -6 },
      refDate
    );

    expect(shifted.times.fajr.getTime() - base.times.fajr.getTime()).toBe(10 * 60_000);
    expect(shifted.times.sunrise.getTime() - base.times.sunrise.getTime()).toBe(5 * 60_000);
    expect(shifted.times.dhuhr.getTime() - base.times.dhuhr.getTime()).toBe(-3 * 60_000);
    expect(shifted.times.asr.getTime() - base.times.asr.getTime()).toBe(4 * 60_000);
    expect(shifted.times.maghrib.getTime() - base.times.maghrib.getTime()).toBe(7 * 60_000);
    expect(shifted.times.isha.getTime() - base.times.isha.getTime()).toBe(-6 * 60_000);

    expect(shifted.kerahat.ishraqEnd.getTime() - shifted.times.sunrise.getTime()).toBe(45 * 60_000);
    expect(shifted.times.dhuhr.getTime() - shifted.kerahat.istiwaStart.getTime()).toBe(45 * 60_000);
    expect(shifted.times.maghrib.getTime() - shifted.kerahat.isfirarStart.getTime()).toBe(45 * 60_000);

    const beforeSunrise = new Date(shifted.times.sunrise.getTime() - 60_000);
    const atSunrise = new Date(shifted.times.sunrise.getTime());
    const beforeSunset = new Date(shifted.times.maghrib.getTime() - 60_000);
    const atSunset = new Date(shifted.times.maghrib.getTime());
    expect(isDaytimeForAutoTheme(beforeSunrise, shifted)).toBe(false);
    expect(isDaytimeForAutoTheme(atSunrise, shifted)).toBe(true);
    expect(isDaytimeForAutoTheme(beforeSunset, shifted)).toBe(true);
    expect(isDaytimeForAutoTheme(atSunset, shifted)).toBe(false);
  });

  it('produces valid non-NaN Date objects at high latitudes in summer', () => {
    const locations = [
      { lat: 52.52, lng: 13.405 }, // Berlin
      { lat: 59.3293, lng: 18.0686 } // Stockholm
    ];
    const summer = new Date(2026, 5, 21);

    for (const loc of locations) {
      const pt = computePrayerTimes(loc, 13, 1, ZERO_OFFSETS, summer);
      for (const dt of Object.values(pt.times)) {
        expect(Number.isFinite(dt.getTime())).toBe(true);
      }
      expect(Number.isFinite(pt.tomorrowFajr.getTime())).toBe(true);
      expect(Number.isFinite(pt.yesterdayMaghrib.getTime())).toBe(true);
    }
  });

  it('uses yesterday Maghrib before today Fajr and today Maghrib at night for teheccud and next prayer', () => {
    const refDate = new Date(2026, 11, 16);
    const pt = computePrayerTimes(ISTANBUL, 13, 0, ZERO_OFFSETS, refDate);

    // 00:30 local relative to today's Fajr (2 hours before Fajr)
    const preFajr = new Date(pt.times.fajr.getTime() - 2 * 3600_000);
    const preTeheccud = getActiveTeheccudWindow(pt, preFajr);
    expect(preTeheccud.end.getTime()).toBe(pt.times.fajr.getTime());
    expect(preTeheccud.start.getTime()).toBeGreaterThan(pt.yesterdayMaghrib.getTime());
    expect(preTeheccud.start.getTime()).toBeLessThan(pt.times.fajr.getTime());
    expect(getNextPrayer(pt, preFajr)).toEqual({ key: 'fajr', time: pt.times.fajr });

    // Night after Isha
    const afterIsha = new Date(pt.times.isha.getTime() + 60 * 60_000);
    const nightTeheccud = getActiveTeheccudWindow(pt, afterIsha);
    expect(nightTeheccud.end.getTime()).toBe(pt.tomorrowFajr.getTime());
    expect(nightTeheccud.start.getTime()).toBeGreaterThan(pt.times.maghrib.getTime());
    expect(getNextPrayer(pt, afterIsha)).toEqual({ key: 'fajr', time: pt.tomorrowFajr });
  });

  it('güneşin doğmadığı ya da batmadığı yerlerde bütün yıl geçerli ve sıralı vakit verir', () => {
    for (const coords of [
      { lat: 69.65, lng: 18.96 }, // Tromsø
      { lat: 66.5, lng: 25.73 }, // Rovaniemi
      { lat: 78.22, lng: 15.65 }, // Longyearbyen
      { lat: -77.85, lng: 166.67 } // McMurdo
    ]) {
      for (let day = 1; day <= 365; day += 14) {
        const { times, tomorrowFajr, yesterdayMaghrib } = computePrayerTimes(coords, 13, 0, ZERO_OFFSETS, new Date(2026, 0, day));
        const ms = [times.fajr, times.sunrise, times.dhuhr, times.asr, times.maghrib, times.isha].map((d) => d.getTime());
        expect(ms.every((m, i) => Number.isFinite(m) && (i === 0 || m > ms[i - 1]))).toBe(true);
        expect(tomorrowFajr.getTime()).toBeGreaterThan(times.maghrib.getTime());
        expect(yesterdayMaghrib.getTime()).toBeLessThan(times.sunrise.getTime());
      }
    }
  });

  it('bozuk konumda takılıp kalmaz', () => {
    expect(computePrayerTimes({ lat: NaN, lng: NaN }, 13, 0, ZERO_OFFSETS, new Date(2026, 0, 1)).times.fajr.getTime()).toBeNaN();
  });
});
