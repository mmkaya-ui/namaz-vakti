// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/quranDb', () => ({
  TOTAL_QURAN_PAGES: 604,
  getQuranPage: async (page: number) => [
    { arabic: 'ا', trans: 'okunuş', text: `sayfa ${page}`, info: String(page), surahNumber: 1, numberInSurah: 1 }
  ],
  getRandomAvailableOfflinePage: async () => null
}));

import { QuranView } from '@/components/views/QuranView';
import { AppProvider } from '@/context/AppContext';

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 10))));
const at = (x: number, y: number) => ({ clientX: x, clientY: y });
const swipe = async (from: [number, number], to: [number, number]) => {
  const page = screen.getByTestId('quran-page');
  const middle: [number, number] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  fireEvent.touchStart(page, { touches: [at(...from)] });
  fireEvent.touchMove(page, { touches: [at(...middle)] });
  fireEvent.touchMove(page, { touches: [at(...to)] });
  fireEvent.touchEnd(page, { touches: [] });
  await settle();
};

describe("Kur'an'da kaydırma", () => {
  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem('appLang', '"tr"');
    localStorage.setItem('coords', '{"lat":41,"lng":29}');
    localStorage.setItem('last_quran_page', '50');
    render(
      <AppProvider>
        <QuranView />
      </AppProvider>
    );
    await settle();
  });
  afterEach(cleanup);

  it('sola kaydırınca sonraki, sağa kaydırınca önceki sayfa açılır', async () => {
    await swipe([300, 200], [120, 210]);
    expect(screen.getByText('sayfa 51')).toBeTruthy();
    await swipe([120, 200], [300, 190]);
    await swipe([120, 200], [300, 190]);
    expect(screen.getByText('sayfa 49')).toBeTruthy();
  });

  it('okurken aşağı kaydırma, kısa hareket ve ekran kenarı sayfayı değiştirmez', async () => {
    await swipe([300, 500], [200, 200]);
    await swipe([300, 200], [262, 200]);
    await swipe([5, 200], [250, 200]);
    expect(screen.getByText('sayfa 50')).toBeTruthy();
  });

  it('iki parmak hareketi sayfayı değiştirmez', async () => {
    const page = screen.getByTestId('quran-page');
    fireEvent.touchStart(page, { touches: [at(300, 200)] });
    fireEvent.touchMove(page, { touches: [at(250, 200)] });
    fireEvent.touchMove(page, { touches: [at(150, 200), at(320, 300)] });
    fireEvent.touchEnd(page, { touches: [] });
    await settle();
    expect(screen.getByText('sayfa 50')).toBeTruthy();
  });
});
