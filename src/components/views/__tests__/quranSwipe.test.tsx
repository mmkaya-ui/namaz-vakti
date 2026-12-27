// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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

/** jsdom animasyon çalıştırmaz; bittiği haberini test verir. */
const settle = () =>
  act(async () => {
    const track = screen.queryByTestId('quran-current')?.parentElement;
    if (track) fireEvent.transitionEnd(track);
    await new Promise((r) => setTimeout(r, 20));
  });
const shown = (page: number) => within(screen.getByTestId('quran-current')).queryByText(`sayfa ${page}`) !== null;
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
    expect(shown(51)).toBe(true);
    await swipe([120, 200], [300, 190]);
    await swipe([120, 200], [300, 190]);
    expect(shown(49)).toBe(true);
  });

  it('bırakınca hareket aynı yönde tamamlanır, sayfa ancak sonra değişir', async () => {
    const page = screen.getByTestId('quran-page');
    const track = screen.getByTestId('quran-current').parentElement!;
    fireEvent.touchStart(page, { touches: [at(300, 200)] });
    fireEvent.touchMove(page, { touches: [at(200, 200)] });
    expect(track.style.transform).toBe('translateX(-100px)');
    expect(within(track).getByText('sayfa 51')).toBeTruthy();
    fireEvent.touchEnd(page, { touches: [] });
    expect(track.style.transform).toContain('-100%');
    expect(shown(50)).toBe(true);
    await settle();
    expect(shown(51)).toBe(true);
    expect(track.style.transform).toBe('');
  });

  it('oklara art arda basınca hiçbir sayfa atlanmaz ya da yutulmaz', async () => {
    const next = screen.getByRole('button', { name: 'Sonraki sayfa' });
    fireEvent.click(next);
    fireEvent.click(next);
    fireEvent.click(next);
    await settle();
    expect(shown(53)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Önceki sayfa' }));
    await settle();
    expect(shown(52)).toBe(true);
  });

  it('"hareketi azalt" açıkken oklar kaydırmadan çevirir, parmakla kaydırma yine kayar', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    fireEvent.click(screen.getByRole('button', { name: 'Sonraki sayfa' }));
    expect(shown(51)).toBe(true);
    const page = screen.getByTestId('quran-page');
    fireEvent.touchStart(page, { touches: [at(300, 200)] });
    fireEvent.touchMove(page, { touches: [at(150, 200)] });
    fireEvent.touchEnd(page, { touches: [] });
    expect(screen.getByTestId('quran-current').parentElement!.style.transition).toContain('380ms');
    await settle();
    expect(shown(52)).toBe(true);
    vi.unstubAllGlobals();
  });

  it('animasyonun bittiği haberi gelmezse de sayfa çevrilir', async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Sonraki sayfa' }));
    await act(async () => void (await new Promise((r) => setTimeout(r, 600))));
    expect(shown(50)).toBe(true);
    await act(async () => void (await new Promise((r) => setTimeout(r, 700))));
    expect(shown(51)).toBe(true);
  });

  it('okurken aşağı kaydırma, kısa hareket ve ekran kenarı sayfayı değiştirmez', async () => {
    await swipe([300, 500], [200, 200]);
    await swipe([300, 200], [262, 200]);
    await swipe([5, 200], [250, 200]);
    expect(shown(50)).toBe(true);
  });

  it('iki parmak hareketi sayfayı değiştirmez', async () => {
    const page = screen.getByTestId('quran-page');
    fireEvent.touchStart(page, { touches: [at(300, 200)] });
    fireEvent.touchMove(page, { touches: [at(250, 200)] });
    fireEvent.touchMove(page, { touches: [at(150, 200), at(320, 300)] });
    fireEvent.touchEnd(page, { touches: [] });
    await settle();
    expect(shown(50)).toBe(true);
  });
});
