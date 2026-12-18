// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { backupZikrs, createBackup, parseBackup, restoreBackup } from '@/services/backup';
import { StorageService } from '@/services/storage';
import { getLocalDateKey } from '@/utils/date';

const zikr = (id: string) => ({ id, title: id, type: 'standard', target: 33, duration: 0, minTarget: 0, text: '' });

describe('yedekleme', () => {
  beforeEach(() => localStorage.clear());

  it('yeni telefonda ayarları, zikirleri ve sayıları geri getirir', async () => {
    const today = getLocalDateKey();
    StorageService.set('appLang', 'de');
    StorageService.set('appSettings', { fontSize: 1.6 });
    StorageService.set('customZikrs', [zikr('a'), zikr('b')]);
    StorageService.set('tasbeeh_progress_morning', { date: today, idx: 2, cnt: 12 });
    StorageService.set('checklist_ek_2020-01-01', { 0: true });
    StorageService.set('apkBannerDismissed', '3.2.0');
    const text = JSON.stringify(await createBackup());
    localStorage.clear();

    const backup = parseBackup(text)!;
    expect(backupZikrs(backup)).toHaveLength(2);
    await restoreBackup(backup);
    expect(StorageService.get('appLang', '')).toBe('de');
    expect(StorageService.get('appSettings', {})).toEqual({ fontSize: 1.6 });
    expect(StorageService.get<{ cnt: number }>('tasbeeh_progress_morning', { cnt: 0 }).cnt).toBe(12);
    expect(localStorage.getItem('checklist_ek_2020-01-01')).toBeNull();
    expect(localStorage.getItem('apkBannerDismissed')).toBeNull();
  });

  it('telefondaki zikirleri ve bugünün sayılarını silmez', async () => {
    StorageService.set('customZikrs', [zikr('a'), zikr('b')]);
    StorageService.set('tasbeeh_progress_morning', { cnt: 5 });
    const backup = parseBackup(JSON.stringify(await createBackup()))!;
    StorageService.set('customZikrs', [zikr('b'), zikr('c')]);
    StorageService.set('tasbeeh_progress_morning', { cnt: 40 });
    await restoreBackup(backup);
    expect(StorageService.get<{ id: string }[]>('customZikrs', []).map((z) => z.id)).toEqual(['b', 'c', 'a']);
    expect(StorageService.get('tasbeeh_progress_morning', {})).toEqual({ cnt: 40 });
  });

  it('başka dosyaları kabul etmez, tanımadığı kayıtları yazmaz', async () => {
    for (const text of ['', 'merhaba', '[]', '{"app":"baska","format":1,"data":{}}', '{"app":"namaz-ve-zikir","format":99,"data":{},"createdAt":"2026-12-18"}']) {
      expect(parseBackup(text)).toBeNull();
    }
    const backup = parseBackup('{"app":"namaz-ve-zikir","format":1,"createdAt":"2026-12-18T10:00:00Z","data":{"zararli":"x","customZikrs":["y"]}}')!;
    await restoreBackup(backup);
    expect(localStorage.getItem('zararli')).toBeNull();
    expect(StorageService.get('customZikrs', null)).toEqual([]);
  });
});
