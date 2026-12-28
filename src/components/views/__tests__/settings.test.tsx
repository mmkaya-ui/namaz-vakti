// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ location: {} as Record<string, unknown>, calls: [] as string[] }));
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' },
  registerPlugin: () =>
    new Proxy(
      {},
      {
        get: (_, name: string) => async () => {
          phone.calls.push(name);
          if (name === 'getLocation') return phone.location;
          return name === 'addListener' ? { remove: async () => {} } : undefined;
        }
      }
    )
}));

vi.mock('@/services/quranDb', async (original) => ({
  ...(await original<typeof import('@/services/quranDb')>()),
  getDownloadedPageCountForLang: async () => 0,
  isFullQuranDownloadedForLang: async () => false
}));

import { KerahatSettings } from '@/components/settings/KerahatSettings';
import { SettingsView } from '@/components/views/SettingsView';
import { AppProvider } from '@/context/AppContext';

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const read = (key: string) => JSON.parse(localStorage.getItem(key) ?? 'null');

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('appLang', '"tr"');
  localStorage.setItem('coords', '{"lat":41,"lng":29}');
  phone.calls = [];
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Konum', () => {
  const show = async () => {
    render(
      <AppProvider>
        <SettingsView />
      </AppProvider>
    );
    await settle();
  };
  const locate = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Bul' }));
    await settle();
  };

  it.each([
    ['denied', /Konum izni kapalı/, 'openAppDetailsSettings'],
    ['off', /Konum kapalı görünüyor/, 'openLocationSettings']
  ])('%s: nedeni yazar ve doğru ayarı açar', async (problem, text, opens) => {
    phone.location = { problem };
    await show();
    await locate();
    const notice = screen.getByRole('status');
    expect(notice.textContent).toMatch(text);
    fireEvent.click(within(notice).getByRole('button'));
    expect(phone.calls).toContain(opens);
    expect(read('coords')).toEqual({ lat: 41, lng: 29 });
  });

  it('bulunan yer kaydedilir ve adı yazar', async () => {
    phone.location = { lat: 40.19, lng: 29.06 };
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({ display_name: 'x', address: { city: 'Bursa' } }) }));
    await show();
    await locate();
    expect(screen.getByRole('status').textContent).toBe('Konum: Bursa');
    expect(read('coords')).toEqual({ lat: 40.19, lng: 29.06 });
    expect(read('locName')).toBe('Bursa');
  });

  it('arama: boşken kutuya geçer, sonuç yoksa ve internet yoksa söyler', async () => {
    await show();
    const box = screen.getByPlaceholderText('Şehir...') as HTMLInputElement;
    const search = screen.getByRole('button', { name: 'Ara' });
    fireEvent.click(search);
    expect(document.activeElement).toBe(box);
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => [] }));
    box.value = 'Qwxz';
    fireEvent.click(search);
    await settle();
    expect(screen.getByRole('status').textContent).toContain('“Qwxz” bulunamadı');
    vi.stubGlobal('fetch', async () => Promise.reject(new TypeError('offline')));
    fireEvent.click(search);
    await settle();
    expect(screen.getByRole('status').textContent).toContain('İnternet bağlantısı yok');
  });

  it('kendiliğinden başlayan arama, sonradan elle seçilen şehrin üzerine yazmaz', async () => {
    localStorage.removeItem('coords');
    let arrive: (value: unknown) => void = () => {};
    phone.location = new Promise((resolve) => (arrive = resolve)) as never;
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => [{ lat: '40.19', lon: '29.06', display_name: 'Bursa, Türkiye' }] }));
    await show();
    const box = screen.getByPlaceholderText('Şehir...') as HTMLInputElement;
    fireEvent.change(box, { target: { value: 'Bursa' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ara' }));
    await settle();
    arrive({ lat: 52.5, lng: 13.4 });
    await settle();
    expect(read('locName')).toBe('Bursa');
    expect(read('coords')).toEqual({ lat: 40.19, lng: 29.06 });
    // Yazarken bekleyen öneri isteği listeyi sonradan açmaz.
    await act(async () => void (await new Promise((r) => setTimeout(r, 600))));
    expect(screen.queryByRole('listitem')).toBeNull();
  });

  it('bozuk kayıtlı konum yerine varsayılan kullanılır', async () => {
    localStorage.setItem('coords', '{"lat":"x"}');
    phone.location = { problem: 'denied' };
    await show();
    expect(document.body.textContent).not.toContain('NaN');
  });
});

describe('Kerahat süreleri', () => {
  it('yazarak ve düğmeyle değişir, sınırda durur, sıfırlanır', async () => {
    render(
      <AppProvider>
        <KerahatSettings />
      </AppProvider>
    );
    await settle();
    const saved = () => read('appSettings').kerahat;
    const box = screen.getByLabelText(/İstiva/, { selector: 'input' }) as HTMLInputElement;
    fireEvent.change(box, { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'İşrak -1' }));
    expect(saved()).toEqual({ ishraq: 44, istiwa: 10, isfirar: 45 });
    fireEvent.change(box, { target: { value: '' } });
    fireEvent.blur(box);
    expect(box.value).toBe('10');
    fireEvent.change(box, { target: { value: '999' } });
    fireEvent.blur(box);
    expect(box.value).toBe('120');
    fireEvent.click(screen.getByRole('button', { name: 'Sıfırla' }));
    expect(saved()).toEqual({ ishraq: 45, istiwa: 45, isfirar: 45 });
  });
});
