import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '@/data/translations';

const flat = (value: unknown, path = ''): [string, string][] =>
  typeof value === 'string'
    ? [[path, value]]
    : Object.entries(value as Record<string, unknown>).flatMap(([key, v]) => flat(v, path ? `${path}.${key}` : key));
const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

describe('çeviriler', () => {
  const tr = new Map(flat(TRANSLATIONS.tr));
  it.each(['en', 'de'] as const)('%s: her metin var, boş değil ve aynı yer tutucuları taşıyor', (lang) => {
    const other = new Map(flat(TRANSLATIONS[lang]));
    expect([...other.keys()].sort()).toEqual([...tr.keys()].sort());
    for (const [key, text] of tr) {
      expect(other.get(key)?.trim(), key).toBeTruthy();
      expect(holes(other.get(key) ?? ''), key).toEqual(holes(text));
    }
  });

  it('ekranlarda kullanılan her anahtar çevrilmiş', () => {
    const files = import.meta.glob<string>('/src/**/*.tsx', { query: '?raw', import: 'default', eager: true });
    const missing = Object.entries(files).flatMap(([file, code]) =>
      [...code.matchAll(/\bt\(\s*'([^']+)'/g)].filter(([, key]) => !tr.has(key)).map(([, key]) => `${file}: ${key}`)
    );
    expect(missing).toEqual([]);
  });
});
