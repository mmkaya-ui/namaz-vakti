import { describe, expect, it } from 'vitest';
import { computePrayerTimes } from '@/services/prayerTimes';
import { DEFAULTS, normalizeStoredSettings } from '@/services/storage';
import { buildWidgetData } from '@/services/widgetSync';

const { methodId, asrMethod, offsets } = DEFAULTS.SETTINGS;
const kerahat = { ishraq: 30, istiwa: 10, isfirar: 60 };
const day = new Date(2026, 11, 27, 12);
const minutes = (from: Date, to: Date) => (to.getTime() - from.getTime()) / 60_000;

describe('kerahat süreleri', () => {
  it('üç vakit seçilen dakikalara uyar, namaz vakitleri değişmez', () => {
    const pt = computePrayerTimes(DEFAULTS.COORDS, methodId, asrMethod, offsets, day, kerahat);
    expect(minutes(pt.times.sunrise, pt.kerahat.ishraqEnd)).toBe(30);
    expect(minutes(pt.kerahat.istiwaStart, pt.times.dhuhr)).toBe(10);
    expect(minutes(pt.kerahat.isfirarStart, pt.times.maghrib)).toBe(60);
    expect(pt.times).toEqual(computePrayerTimes(DEFAULTS.COORDS, methodId, asrMethod, offsets, day).times);
  });

  it("widget'lar ve hatırlatma kuşluğu aynı süreyle alır", () => {
    const { days } = buildWidgetData(DEFAULTS.COORDS, 'İstanbul', { methodId, asrMethod, offsets, kerahat }, 'tr', day, 3);
    for (const row of days) {
      expect(row).toHaveLength(7);
      expect(row[6] - row[1]).toBe(30);
    }
  });

  it('eski kayıtta ve bozuk değerde 45 dakika kalır', () => {
    expect(normalizeStoredSettings({}).kerahat).toEqual({ ishraq: 45, istiwa: 45, isfirar: 45 });
    const broken = { ishraq: 0, istiwa: 500, isfirar: 20 };
    expect(normalizeStoredSettings({ kerahat: broken }).kerahat).toEqual({ ishraq: 45, istiwa: 45, isfirar: 20 });
  });
});
