// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ android: true }));
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => phone.android, getPlatform: () => (phone.android ? 'android' : 'web') },
  registerPlugin: () => new Proxy({}, { get: () => async () => ({ remove: async () => {} }) })
}));

import { TasbeehView } from '@/components/views/TasbeehView';
import { AppProvider } from '@/context/AppContext';
import { useBackButton } from '@/hooks/useBackButton';

function Screen({ active = true }: { active?: boolean }) {
  useBackButton(() => false);
  return <TasbeehView isActive={active} />;
}
const app = (active = true) => (
  <AppProvider>
    <Screen active={active} />
  </AppProvider>
);
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 30))));
const isOpen = () => screen.queryByText('Geri') !== null;
const inList = () => screen.queryByText('İkinci') !== null && !isOpen();

const zikr = (id: string, title: string) => ({ id, title, type: 'standard', target: 33, duration: 0, minTarget: 0, text: '' });

describe('Kişisel zikirde geri tuşu', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState({ tab: 'tasbeeh' }, '', '#tasbeeh');
    const values = {
      appLang: 'tr',
      coords: { lat: 41, lng: 29 },
      lastZikrMode: 'personal',
      appSettings: { autoZikrMode: false },
      customZikrs: [zikr('a', 'Birinci'), zikr('b', 'İkinci')]
    };
    for (const [key, value] of Object.entries(values)) localStorage.setItem(key, JSON.stringify(value));
  });
  afterEach(cleanup);

  it('uygulamada listeye döner, listedeyken karar uygulamaya kalır', async () => {
    phone.android = true;
    const page = render(app());
    await settle();
    expect(window.namazVeZikirBack?.()).toBe(false);
    fireEvent.click(screen.getByText('Birinci'));
    await settle();
    expect(isOpen()).toBe(true);
    page.rerender(app(false));
    expect(window.namazVeZikirBack?.()).toBe(false);
    page.rerender(app());
    act(() => expect(window.namazVeZikirBack?.()).toBe(true));
    await settle();
    expect(inList()).toBe(true);
    expect(window.namazVeZikirBack?.()).toBe(false);
  });

  it('sitede tarayıcının geri hareketi ve ekrandaki Geri düğmesi listeye döner', async () => {
    phone.android = false;
    render(app());
    await settle();
    fireEvent.click(screen.getByText('Birinci'));
    await settle();
    expect(isOpen()).toBe(true);
    act(() => window.history.back());
    await settle();
    expect(inList()).toBe(true);
    fireEvent.click(screen.getByText('Birinci'));
    await settle();
    fireEvent.click(screen.getByText('Geri'));
    await settle();
    expect(inList()).toBe(true);
    expect(window.history.state).toEqual({ tab: 'tasbeeh' });
  });
});
