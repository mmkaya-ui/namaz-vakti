import { memo, useCallback, useState } from 'react';
import { ArchiveRestore, Check, Trash2 } from 'lucide-react';
import { Sheet, SheetButton } from '@/components/Sheet';
import { useApp } from '@/context/AppContext';
import { backupZikrs, lastBackupAt, parseBackup, pickBackupText, restoreBackup, saveBackup, type Backup } from '@/services/backup';
import { monthName } from '@/services/hijri';
import { clearQuranDb } from '@/services/quranDb';
import type { Lang } from '@/types';

const CARD = 'bg-white dark:bg-slate-850 p-2.5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800';

const longDate = (date: Date, lang: Lang) =>
  `${date.getDate()}${lang === 'de' ? '.' : ''} ${monthName(date, lang)} ${date.getFullYear()}`;

/** Yedekleme kartı ve bütün verileri sıfırlama. Sıfırlamadan önce yedek önerilir. */
export const BackupSettings = memo(function BackupSettings() {
  const { t, fs, lang } = useApp();
  const [last, setLast] = useState(lastBackupAt);
  const [found, setFound] = useState<Backup | null>(null);
  const [resetting, setResetting] = useState(false);

  const save = async () => {
    try {
      if (await saveBackup()) setLast(lastBackupAt());
    } catch {
      window.alert(t('backupFailed'));
    }
  };

  const pick = async () => {
    try {
      const text = await pickBackupText();
      if (text === null) return;
      const backup = parseBackup(text);
      if (backup) setFound(backup);
      else window.alert(t('backupWrongFile'));
    } catch {
      window.alert(t('backupWrongFile'));
    }
  };

  const restore = async () => {
    if (!found) return;
    await restoreBackup(found);
    window.location.reload();
  };

  const reset = async () => {
    try {
      localStorage.clear();
      await clearQuranDb();
      if ('caches' in window) {
        const names = await caches.keys();
        await Promise.all(names.map((n) => caches.delete(n)));
      }
    } catch {
      // Yine de yeniden açılır.
    }
    window.location.reload();
  };

  const closeFound = useCallback(() => setFound(null), []);
  const closeReset = useCallback(() => setResetting(false), []);
  const zikrs = found ? backupZikrs(found).length : 0;
  const designs = Object.keys(found?.widgets ?? {}).length;
  const contents = found
    ? [
        t(zikrs > 0 ? 'backupHasZikrs' : 'backupHasCounts', { n: zikrs }),
        t('backupHasPlace'),
        t('backupHasSettings'),
        ...(designs > 0 ? [t('backupHasWidgets', { n: designs })] : [])
      ]
    : [];

  return (
    <>
      <div className={CARD}>
        <h3 className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 text-xs" style={fs(0.75)}>
          <ArchiveRestore size={14} className="text-emerald-500" />
          {t('backupTitle')}
        </h3>
        <p className="text-slate-500 dark:text-slate-400 leading-snug mt-1" style={fs(0.65)}>
          {t('backupDesc')}
        </p>
        <div className="flex flex-wrap gap-2 mt-2.5">
          <SheetButton kind="primary" onClick={() => void save()} className="flex-1 whitespace-nowrap">
            {t('backupSave')}
          </SheetButton>
          <SheetButton kind="plain" onClick={() => void pick()} className="flex-1 whitespace-nowrap">
            {t('backupRestore')}
          </SheetButton>
        </div>
        {last && (
          <p className="text-slate-500 dark:text-slate-400 mt-2" style={fs(0.6)}>
            {t('backupLast', { date: longDate(last, lang) })}
          </p>
        )}
      </div>

      <div className={CARD}>
        <button
          type="button"
          onClick={() => setResetting(true)}
          className="w-full flex items-center justify-center space-x-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 p-2 rounded-lg transition-colors"
        >
          <Trash2 size={16} />
          <span className="font-bold text-xs" style={fs(0.75)}>
            {t('resetAllData')}
          </span>
        </button>
      </div>

      {found && (
        <Sheet title={t('backupFound')} onClose={closeFound}>
          <p className="text-slate-500 dark:text-slate-400 mt-0.5" style={fs(0.69)}>
            {t(found.from === 'android' ? 'backupFromApp' : 'backupFromWeb', {
              date: longDate(new Date(found.createdAt), lang)
            })}
          </p>
          <ul className="mt-3 space-y-2">
            {contents.map((line) => (
              <li key={line} className="flex items-start gap-2.5 text-slate-700 dark:text-slate-200" style={fs(0.75)}>
                <Check size={18} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                {line}
              </li>
            ))}
          </ul>
          <p className="my-4 rounded-xl bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 px-3 py-2.5 leading-snug" style={fs(0.69)}>
            {t('backupNote')}
          </p>
          <div className="space-y-2 mb-5">
            <SheetButton kind="primary" onClick={() => void restore()}>
              {t('backupApply')}
            </SheetButton>
            <SheetButton kind="plain" onClick={closeFound}>
              {t('cancel')}
            </SheetButton>
          </div>
        </Sheet>
      )}

      {resetting && (
        <Sheet title={t('resetTitle')} onClose={closeReset}>
          <p className="text-slate-600 dark:text-slate-300 leading-snug mt-2 mb-4" style={fs(0.75)}>
            {t('resetDesc')}
          </p>
          {last && (
            <p className="text-slate-500 dark:text-slate-400 -mt-2 mb-4" style={fs(0.69)}>
              {t('backupLast', { date: longDate(last, lang) })}
            </p>
          )}
          <div className="space-y-2 mb-5">
            <SheetButton kind="primary" onClick={() => void save()}>
              {t('resetBackupFirst')}
            </SheetButton>
            <SheetButton kind="danger" onClick={() => void reset()}>
              {t('resetNow')}
            </SheetButton>
            <SheetButton kind="plain" onClick={closeReset}>
              {t('cancel')}
            </SheetButton>
          </div>
        </Sheet>
      )}
    </>
  );
});
