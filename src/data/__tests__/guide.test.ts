import { describe, expect, it } from 'vitest';
import { GUIDE } from '@/data/guide';
import { TRANSLATIONS } from '@/data/translations';
import type { Lang } from '@/types';

const LANGS: Lang[] = ['tr', 'en', 'de'];
const shape = (lang: Lang) => GUIDE[lang].map((s) => [s.id, s.only, s.items.map((i) => i.only)]);

describe('Kullanım kılavuzu', () => {
  it('üç dilde aynı bölümleri ve aynı sayıda maddeyi anlatır', () => {
    expect(shape('en')).toEqual(shape('tr'));
    expect(shape('de')).toEqual(shape('tr'));
  });

  it('düğme adları ekrandaki yazılardan gelir', () => {
    for (const lang of LANGS) {
      const text = JSON.stringify(GUIDE[lang]);
      for (const [, key] of text.matchAll(/\{(\w+)\}/g)) expect(TRANSLATIONS[lang][key], `${lang}: ${key}`).toBeTruthy();
    }
  });
});
