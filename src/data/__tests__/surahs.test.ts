import { describe, expect, it } from 'vitest';
import { getSurahName, SURAH_NAMES_INTL, SURAH_NAMES_TR } from '@/data/surahs';

describe('surahs metadata', () => {
  it('contains all 114 surahs in Turkish and International lists', () => {
    expect(SURAH_NAMES_TR).toHaveLength(114);
    expect(SURAH_NAMES_INTL).toHaveLength(114);
  });

  it('uses corrected Turkish spelling for Kureyş (Surah 106) and localized lookups', () => {
    expect(getSurahName(106, 'tr')).toBe('Kureyş');
    expect(getSurahName(1, 'tr')).toBe('Fatiha');
    expect(getSurahName(18, 'en')).toBe('Al-Kahf');
    expect(getSurahName(114, 'de')).toBe('An-Nas');
    expect(getSurahName(200, 'tr')).toBe('Surah 200');
  });
});
