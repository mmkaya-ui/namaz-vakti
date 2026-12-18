import { exportWidgetDesigns, importWidgetDesigns, isNativeAndroid, openTextFile, saveTextFile } from '@/services/nativeBridge';
import { STORAGE_KEYS, StorageService } from '@/services/storage';
import type { CustomZikr } from '@/types';
import { getLocalDateKey } from '@/utils/date';

const APP = 'namaz-ve-zikir';
const FORMAT = 1;
const LAST_BACKUP = 'lastBackupAt';
const MAX_BYTES = 2_000_000;

/** Yeni telefona aynen yazılanlar. Geçici kayıtlar ve indirilen Kur'an sayfaları yedeğe girmez. */
const SETTING_KEYS: string[] = [
  STORAGE_KEYS.LANG,
  STORAGE_KEYS.COORDS,
  STORAGE_KEYS.LOC_NAME,
  STORAGE_KEYS.THEME,
  STORAGE_KEYS.SETTINGS,
  STORAGE_KEYS.LAST_ZIKR_MODE,
  STORAGE_KEYS.LAST_QURAN_PAGE
];

/** Günün sayıları ve işaretleri. Telefonda aynı kayıt varsa ona dokunulmaz. */
const COUNT_KEYS = /^(tasbeeh_progress_|tasbeeh_status_|checklist_|timer_)/;

export interface Backup {
  app: typeof APP;
  format: number;
  version: string;
  createdAt: string;
  from: 'android' | 'web';
  data: Record<string, unknown>;
  widgets?: Record<string, Record<string, unknown>>;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export async function createBackup(now: Date = new Date()): Promise<Backup> {
  const data: Record<string, unknown> = {};
  const today = getLocalDateKey(now);
  const isOld = (key: string) => {
    const date = /_(\d{4}-\d{2}-\d{2})$/.exec(key)?.[1];
    return date !== undefined && date !== today;
  };
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key || !(SETTING_KEYS.includes(key) || key === STORAGE_KEYS.CUSTOM_ZIKRS || (COUNT_KEYS.test(key) && !isOld(key)))) continue;
    const value = StorageService.getNullable<unknown>(key);
    if (value !== null) data[key] = value;
  }
  const widgets = await exportWidgetDesigns();
  return {
    app: APP,
    format: FORMAT,
    version: __APP_VERSION__,
    createdAt: now.toISOString(),
    from: isNativeAndroid() ? 'android' : 'web',
    data,
    ...(widgets && Object.keys(widgets).length > 0 ? { widgets } : {})
  };
}

/** Başka bir dosya veya bozuk yedek seçildiyse null. */
export function parseBackup(text: string): Backup | null {
  if (text.length > MAX_BYTES) return null;
  try {
    const raw: unknown = JSON.parse(text);
    if (!isRecord(raw) || raw.app !== APP || typeof raw.format !== 'number' || raw.format > FORMAT) return null;
    if (!isRecord(raw.data) || typeof raw.createdAt !== 'string' || Number.isNaN(Date.parse(raw.createdAt))) return null;
    return raw as unknown as Backup;
  } catch {
    return null;
  }
}

const isZikr = (value: unknown): value is CustomZikr =>
  isRecord(value) && typeof value.id === 'string' && typeof value.title === 'string' && typeof value.type === 'string';

export const backupZikrs = (backup: Backup): CustomZikr[] => {
  const list = backup.data[STORAGE_KEYS.CUSTOM_ZIKRS];
  return Array.isArray(list) ? list.filter(isZikr) : [];
};

/** Ayarlar yedekteki hâline döner; kişisel zikirler listeye eklenir, bugünün sayıları ezilmez. */
export async function restoreBackup(backup: Backup): Promise<void> {
  for (const [key, value] of Object.entries(backup.data)) {
    if (SETTING_KEYS.includes(key)) StorageService.set(key, value);
    else if (COUNT_KEYS.test(key) && localStorage.getItem(key) === null) StorageService.set(key, value);
  }
  const mine = StorageService.get<CustomZikr[]>(STORAGE_KEYS.CUSTOM_ZIKRS, []);
  const known = new Set(mine.map((z) => z.id));
  const added = backupZikrs(backup).filter((z) => !known.has(z.id));
  StorageService.set(STORAGE_KEYS.CUSTOM_ZIKRS, [...mine, ...added]);
  if (isRecord(backup.widgets)) await importWidgetDesigns(backup.widgets);
}

export const lastBackupAt = (): Date | null => {
  const raw = StorageService.getNullable<string>(LAST_BACKUP);
  return raw && !Number.isNaN(Date.parse(raw)) ? new Date(raw) : null;
};

function isAppleTouch(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

/** Yedeği dosyaya yazar. Kullanıcı vazgeçerse false döner. */
export async function saveBackup(now: Date = new Date()): Promise<boolean> {
  const text = JSON.stringify(await createBackup(now), null, 1);
  const name = `namaz-ve-zikir-yedek-${getLocalDateKey(now)}.json`;
  if (isNativeAndroid()) {
    if (!(await saveTextFile(name, text))) return false;
  } else {
    const file = new File([text], name, { type: 'application/json' });
    if (isAppleTouch() && navigator.canShare?.({ files: [file] })) {
      // iPhone'da ana ekrana eklenen uygulama dosya indiremez; "Dosyalara Kaydet" paylaşım penceresindedir.
      try {
        await navigator.share({ files: [file] });
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return false;
        throw error;
      }
    } else {
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    }
  }
  StorageService.set(LAST_BACKUP, now.toISOString());
  return true;
}

/** Dosya seçtirir ve içindeki metni okur. Kullanıcı vazgeçerse null döner. */
export function pickBackupText(): Promise<string | null> {
  if (isNativeAndroid()) return openTextFile();
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) resolve(null);
      else if (file.size > MAX_BYTES) resolve('');
      else file.text().then(resolve, reject);
    });
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}
