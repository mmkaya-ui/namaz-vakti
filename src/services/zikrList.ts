import { ZIKR_DB } from '@/data/translations';
import type { NativeZikrStep } from '@/services/nativeBridge';
import { StorageService } from '@/services/storage';
import type { CustomZikr, Lang, ZikrItem, ZikrMode } from '@/types';

export function personalProgressKey(id: string): string {
  return `tasbeeh_progress_personal_id_${id}`;
}

export function timerKey(id: string, dateKey: string): string {
  return `timer_${id}_${dateKey}`;
}

/** Kişisel zikrin bugün kayıtlı sayısı; başka güne aitse 0. */
export function savedPersonalCount(id: string, dateKey: string): number {
  const p = StorageService.getNullable<{ date?: string; cnt?: number }>(personalProgressKey(id));
  return p && p.date === dateKey ? p.cnt ?? 0 : 0;
}

export function customZikrToItem(z: CustomZikr): ZikrItem {
  const base = { id: z.id, title: z.title, text: z.text, arabic: z.arabic, isCustom: true };
  if (z.type === 'timer') return { ...base, kind: 'timer', duration: z.duration };
  if (z.type === 'min_timer') {
    return { ...base, kind: 'min_timer', duration: z.duration, minTarget: z.minTarget || 1 };
  }
  if (z.type === 'infinite') return { ...base, kind: 'infinite', minTarget: z.minTarget || 0 };
  return { ...base, kind: 'standard', target: z.target || 33 };
}

export function buildZikrList(
  mode: ZikrMode,
  lang: Lang,
  t: (key: string) => string,
  customZikrs: CustomZikr[]
): ZikrItem[] {
  const g = (k: 'fatiha' | 'estag' | 'salavatM' | 'salavatA' | 'salavatI' | 'salavatB' | 'kuddus') =>
    ZIKR_DB[k][lang] ?? ZIKR_DB[k].en;

  const fatiha: Extract<ZikrItem, { kind: 'standard' }> = {
    kind: 'standard',
    target: 19,
    title: 'Fatiha',
    text: g('fatiha').t,
    arabic: 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ',
    skippable: true
  };
  const estag: Extract<ZikrItem, { kind: 'timer' }> = {
    kind: 'timer',
    id: 'estag',
    duration: 300,
    title: 'Estağfirullah (5 dk)',
    text: g('estag').t,
    arabic: 'أَسْتَغْفِرُ اللّٰهَ'
  };
  const salavatM: Extract<ZikrItem, { kind: 'standard' }> = {
    kind: 'standard',
    target: 10,
    title: t('salavatMuhammed'),
    text: g('salavatM').t,
    arabic: 'اللَّهُمَّ صَلِّ عَلَى سَيِّدِنَا مُحَمَّدٍ وَعَلَى آلِ سَيِّدِنَا مُحَمَّدٍ',
    skippable: true
  };
  const salavatA: Extract<ZikrItem, { kind: 'standard' }> = {
    kind: 'standard',
    target: 10,
    title: t('salavatAdam'),
    text: g('salavatA').t,
    arabic: 'اللَّهُمَّ صَلِّ عَلَى سَيِّدِنَا آدَمَ',
    skippable: true
  };
  const salavatI: Extract<ZikrItem, { kind: 'standard' }> = {
    kind: 'standard',
    target: 10,
    title: t('salavatIsa'),
    text: g('salavatI').t,
    arabic: 'اللَّهُمَّ صَلِّ عَلَى سَيِّدِنَا عِيسَى',
    skippable: true
  };
  const kehf1: Extract<ZikrItem, { kind: 'reading_special' }> = {
    kind: 'reading_special',
    id: 'kehf_first_10',
    readingType: 'kehf_first_10',
    target: 10,
    title: t('readFirst10')
  };
  const kehf2: Extract<ZikrItem, { kind: 'reading_special' }> = {
    kind: 'reading_special',
    id: 'kehf_last_10',
    readingType: 'kehf_last_10',
    target: 10,
    title: t('readLast10')
  };
  const salavatB: Extract<ZikrItem, { kind: 'infinite' }> = {
    kind: 'infinite',
    minTarget: 3,
    title: t('salavatBedr'),
    text: g('salavatB').t
  };
  const kuddus: Extract<ZikrItem, { kind: 'infinite' }> = {
    kind: 'infinite',
    minTarget: 3,
    title: 'El-Kuddüs',
    text: g('kuddus').t,
    arabic: 'القدوس'
  };
  const randomPage: Extract<ZikrItem, { kind: 'reading_page' }> = {
    kind: 'reading_page',
    id: 'random15',
    title: t('read15Random'),
    target: 1
  };
  const amena: Extract<ZikrItem, { kind: 'reading_special' }> = {
    kind: 'reading_special',
    id: 'amenarresulu',
    readingType: 'amenarresulu',
    target: 11,
    title: t('amenarresulu')
  };
  const ekTasks: Extract<ZikrItem, { kind: 'checklist' }> = {
    kind: 'checklist',
    id: 'ek_tasks',
    title: t('ekHeader'),
    list: ZIKR_DB.ek_list[lang] ?? ZIKR_DB.ek_list.en
  };

  if (mode === 'morning') return [fatiha, estag, salavatA, salavatI, salavatM, kehf1, salavatB];
  if (mode === 'ikindi') {
    return [{ ...fatiha, target: 21 }, { ...salavatM, target: 11 }, kuddus, kehf2, randomPage];
  }
  if (mode === 'ek') return [ekTasks];
  if (mode === 'personal') return customZikrs.map(customZikrToItem);
  return [amena];
}

/** Listeyi, bugünkü kişisel sayılar ve kalan sürelerle birlikte Android'in anladığı biçime çevirir. */
export function buildNativeQueue(
  items: ZikrItem[],
  mode: ZikrMode,
  dateKey: string
): NativeZikrStep[] {
  return items
    .filter((item) => item.kind !== 'checklist')
    .map((item, i) => {
      const id = item.id ?? `step_${i}`;
      const duration = item.kind === 'timer' || item.kind === 'min_timer' ? item.duration : 0;
      const savedTime = duration > 0 ? StorageService.getNullable<number>(timerKey(id, dateKey)) : null;
      const hasSavedTime = typeof savedTime === 'number' && savedTime >= 0 && savedTime <= duration;
      const target =
        item.kind === 'standard' || item.kind === 'reading_special' || item.kind === 'reading_page'
          ? item.target
          : 0;
      const minTarget =
        item.kind === 'infinite' || item.kind === 'min_timer' ? item.minTarget ?? 0 : 0;
      return {
        kind: item.kind,
        id,
        title: item.title,
        arabic: 'arabic' in item ? item.arabic ?? '' : '',
        target,
        minTarget,
        duration,
        skippable: item.kind === 'standard' && (item.skippable === true || item.isCustom === true),
        savedCount: mode === 'personal' ? savedPersonalCount(id, dateKey) : 0,
        savedRemaining: hasSavedTime ? (savedTime as number) : -1
      };
    });
}
