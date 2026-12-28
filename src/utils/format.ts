import type { Lang } from '@/types';

const LOCALES: Record<Lang, string> = { tr: 'tr-TR', en: 'en-GB', de: 'de-DE' };
export const formatKm = (km: number, lang: Lang) => Math.round(km).toLocaleString(LOCALES[lang]);
