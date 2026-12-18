// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TasbeehView } from '@/components/views/TasbeehView';
import { AppProvider } from '@/context/AppContext';
import { computePrayerTimes } from '@/services/prayerTimes';
import { DEFAULTS, normalizeStoredSettings, StorageService } from '@/services/storage';
import { zikrSlot } from '@/services/zikrTime';

const { methodId, asrMethod, offsets } = DEFAULTS.SETTINGS;
const timesOf = (day: Date) => computePrayerTimes(DEFAULTS.COORDS, methodId, asrMethod, offsets, day);
const mode = () => StorageService.get<string>('lastZikrMode', '');
const view = (active: boolean) => (
  <AppProvider>
    <TasbeehView isActive={active} />
  </AppProvider>
);
const settle = () => act(async () => void (await Promise.resolve()));
/** Vaktin girmesinden 10 dakika sonrası. */
const after = (key: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha') =>
  new Date(timesOf(new Date(2026, 11, 17, 12)).times[key].getTime() + 10 * 60_000);

describe('Vaktin tesbihatı', () => {
  beforeEach(() => {
    localStorage.clear();
    StorageService.set('appLang', 'tr');
    StorageService.set('coords', DEFAULTS.COORDS);
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('her vakit aralığına doğru liste düşer', () => {
    const day = timesOf(after('dhuhr'));
    const at = (key: Parameters<typeof after>[0]) => zikrSlot(day, after(key)).mode;
    expect([at('fajr'), at('dhuhr'), at('asr'), at('maghrib'), at('isha')]).toEqual([
      'morning', 'ek', 'ikindi', 'ek', 'night'
    ]);
    expect(zikrSlot(day, new Date(2026, 11, 17, 1)).mode).toBe('night');
    expect(zikrSlot(day, after('dhuhr')).key).not.toBe(zikrSlot(day, after('maghrib')).key);
  });

  it('sayfaya geçince vaktin listesi açılır, elle seçilen liste o vakitte kalır', async () => {
    StorageService.set('lastZikrMode', 'morning');
    vi.setSystemTime(after('asr'));
    const page = render(view(false));
    await settle();
    expect(mode()).not.toBe('ikindi');
    page.rerender(view(true));
    await settle();
    expect(mode()).toBe('ikindi');
    fireEvent.click(screen.getByRole('button', { name: 'Kişisel' }));
    await settle();
    page.rerender(view(false));
    page.rerender(view(true));
    await settle();
    expect(mode()).toBe('personal');
  });

  it('ayar kapalıysa son liste kalır', async () => {
    StorageService.set('appSettings', { autoZikrMode: false });
    StorageService.set('lastZikrMode', 'morning');
    vi.setSystemTime(after('isha'));
    render(view(true));
    await settle();
    expect(mode()).toBe('morning');
  });
});

describe('Hatırlatma ayarı', () => {
  it('bozuk kayıt düzeltilir', () => {
    const { reminders } = normalizeStoredSettings({
      reminders: { minutes: { fajr: 30, asr: -5, isha: 'x' }, vibrate: false, sound: 'yok' }
    } as never);
    expect(reminders).toEqual({ minutes: { fajr: 30 }, holyDays: 'off', vibrate: false, sound: 'ney' });
    expect(normalizeStoredSettings(null).reminders.minutes).toEqual({});
  });
});
