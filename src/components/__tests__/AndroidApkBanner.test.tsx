// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AndroidApkBanner } from '@/components/AndroidApkBanner';
import { STORAGE_KEYS, StorageService } from '@/services/storage';

vi.mock('@/context/AppContext', () => ({
  useApp: () => ({
    t: (key: string, vars?: Record<string, string>) => (vars ? `${key} ${vars.version}` : key)
  })
}));

const phone = (agent: string) => vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(agent);
const latest = () => screen.queryByText(`latestApkVersion ${__APK_VERSION__}`);

describe('Android indirme şeridi', () => {
  beforeEach(() => {
    localStorage.clear();
    phone('Mozilla/5.0 (Linux; Android 16; Pixel 9) Chrome/143');
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('en yeni sürümü yazar ve sitedeki sabit APK adresine götürür', () => {
    render(<AndroidApkBanner />);
    expect(latest()).toBeTruthy();
    expect(screen.getByRole('link').getAttribute('href')).toBe('/downloads/namaz-ve-zikir.apk');
  });

  it('kapatılınca aynı sürümde bir daha çıkmaz', () => {
    render(<AndroidApkBanner />);
    fireEvent.click(screen.getByLabelText('dismiss'));
    expect(latest()).toBeNull();
    cleanup();
    render(<AndroidApkBanner />);
    expect(latest()).toBeNull();
  });

  it.each([['eski kayıt biçimi', true], ['önceki sürüm', '3.1.0-eski']])(
    'yeni sürüm çıkınca yeniden çıkar: %s',
    (_name, stored) => {
      StorageService.set(STORAGE_KEYS.APK_BANNER_DISMISSED, stored);
      render(<AndroidApkBanner />);
      expect(latest()).toBeTruthy();
    }
  );

  it('Android dışında çıkmaz', () => {
    phone('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Safari');
    render(<AndroidApkBanner />);
    expect(latest()).toBeNull();
  });
});
