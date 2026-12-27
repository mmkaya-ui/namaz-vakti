// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Listener = (data: unknown) => void;
const phone = vi.hoisted(() => ({ listeners: {} as Record<string, Listener>, calls: [] as string[] }));
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' },
  registerPlugin: () => ({
    addListener: async (name: string, listener: Listener) => {
      phone.listeners[name] = listener;
      return { remove: async () => void delete phone.listeners[name] };
    },
    startOrientation: async () => {
      phone.calls.push('start');
      return { compass: true, focal: 0.75 };
    },
    stopOrientation: async () => void phone.calls.push('stop')
  })
}));

import { QiblaView } from '@/components/views/QiblaView';
import { AppProvider } from '@/context/AppContext';

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
/** Yatan telefon; üst kenarı manyetik kuzeyden saat yönünde deg kadar dönük. */
const flat = (deg: number) => [0, 0, Math.sin((-deg * Math.PI) / 360), Math.cos((-deg * Math.PI) / 360)];
const send = async (deg: number, field = 48) => {
  for (let i = 0; i < 40; i++) {
    act(() => phone.listeners.orientation({ abs: flat(deg), rel: flat(deg + 70), error: 6, field, run: 1 }));
  }
  await settle();
};
const title = () => screen.getByTestId('qibla-title').textContent;
const saved = () => JSON.parse(localStorage.getItem('appSettings')!).qibla;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('appLang', '"tr"');
  localStorage.setItem('coords', '{"lat":41.0082,"lng":28.9784}');
  localStorage.setItem('appSettings', JSON.stringify({ qibla: { auto: false, last: 'compass' } }));
  phone.calls = [];
});
afterEach(cleanup);

const show = async () => {
  render(
    <AppProvider>
      <QiblaView onClose={() => {}} />
    </AppProvider>
  );
  await settle();
};

describe('Kıble ekranı', () => {
  it('pusulaya manyetik sapmayı ekler ve ne kadar döneceğini söyler', async () => {
    await show();
    // İstanbul: kıble 151,6; sapma 6,1 doğu. Pusula 121,5 iken gerçek yön 127,6.
    await send(121.5);
    expect(title()).toBe('24° sağa dön');
    await send(145.5);
    expect(title()).toBe('Kıble burada');
    await send(170);
    expect(title()).toBe('24° sola dön');
    expect(screen.getByText(/Hata payı ±6°/)).toBeTruthy();
  });

  it('manyetik alan bozulunca uyarır', async () => {
    await show();
    await send(100, 47);
    expect(screen.queryByText(/pusula şaşıyor/)).toBeNull();
    await send(100, 90);
    expect(screen.getByText(/pusula şaşıyor/)).toBeTruthy();
  });

  it('gölge ve haritada sensör dinlenmez', async () => {
    await show();
    fireEvent.click(screen.getByRole('tab', { name: 'Gölge' }));
    await settle();
    expect(phone.calls).toEqual(['start', 'stop']);
    expect(saved().last).toBe('shadow');
  });

  it('kapatılan yöntem sekmelerden kalkar ve ayar saklanır', async () => {
    await show();
    fireEvent.click(screen.getByRole('button', { name: 'Kıble ayarları' }));
    fireEvent.click(screen.getByRole('switch', { name: /^Harita/ }));
    await settle();
    expect(screen.queryByRole('tab', { name: 'Harita' })).toBeNull();
    expect(screen.getAllByRole('tab')).toHaveLength(3);
    expect(saved().map).toBe(false);
  });
});
