// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ status: { name: '', app: false } }));
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' },
  registerPlugin: () => ({ getWatchStatus: async () => phone.status })
}));

import { WatchSettings } from '@/components/settings/WatchSettings';
import { AppProvider } from '@/context/AppContext';
import { normalizeStoredSettings } from '@/services/storage';
import { buildWidgetData } from '@/services/widgetSync';

const open = async () => {
  render(
    <AppProvider>
      <WatchSettings onGuide={() => {}} />
    </AppProvider>
  );
  await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
};
const saved = () => JSON.parse(localStorage.getItem('appSettings')!).watch;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('appLang', '"tr"');
});
afterEach(cleanup);

describe('Saat ayarları', () => {
  it('saat yokken veya uygulama yüklü değilken tek satırdır', async () => {
    phone.status = { name: '', app: false };
    await open();
    expect(screen.getByTestId('watch-settings').textContent).toContain('Bağlı saat yok');
    expect(screen.queryByRole('combobox')).toBeNull();
    cleanup();
    phone.status = { name: 'Pixel Watch', app: false };
    await open();
    expect(screen.getByTestId('watch-settings').textContent).toContain('Pixel Watch: uygulama yüklü değil');
  });

  it('seçimleri kaydeder', async () => {
    phone.status = { name: 'Pixel Watch', app: true };
    await open();
    fireEvent.change(screen.getByLabelText('Kuşluk'), { target: { value: 'true' } });
    fireEvent.change(screen.getByLabelText('Kutucuk'), { target: { value: 'all' } });
    fireEvent.change(screen.getByLabelText('Kıble açılınca'), { target: { value: 'sun' } });
    expect(saved()).toEqual({ bigDay: 'hijri', duha: true, tile: 'all', alarm: 'both', qibla: 'sun' });
  });

  it('eski kayıt ve bozuk değer varsayılana döner', () => {
    const defaults = { bigDay: 'hijri', duha: false, tile: 'next', alarm: 'both', qibla: 'auto' };
    expect(normalizeStoredSettings({}).watch).toEqual(defaults);
    expect(normalizeStoredSettings({ watch: { alarm: 'x', duha: 1, tile: null } } as never).watch).toEqual(defaults);
  });

  it('saat kıbleyi hesaplasın diye konum da yazılır', () => {
    const settings = normalizeStoredSettings({});
    expect(buildWidgetData({ lat: 41, lng: 29 }, 'İstanbul', settings, 'tr', new Date(2026, 11, 27), 2)).toMatchObject({ lat: 41, lng: 29 });
  });
});
