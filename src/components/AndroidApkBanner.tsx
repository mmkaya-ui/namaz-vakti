import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { ANDROID_APK_DOWNLOAD_URL, isAndroidWebVisitor } from '@/services/nativeBridge';
import { STORAGE_KEYS, StorageService } from '@/services/storage';

export function AndroidApkBanner() {
  const { t } = useApp();
  // Kapatılan sürüm saklanır; yeni APK çıkınca şerit bir kez daha görünür.
  // Önceden burada yalnızca `true` saklanırdı; o kayıtlar da eski sürüm sayılır.
  const [dismissed, setDismissed] = useState<boolean>(
    () => StorageService.get<string | boolean>(STORAGE_KEYS.APK_BANNER_DISMISSED, false) === __APK_VERSION__
  );

  if (dismissed || !isAndroidWebVisitor()) return null;

  const handleDismiss = () => {
    setDismissed(true);
    StorageService.set(STORAGE_KEYS.APK_BANNER_DISMISSED, __APK_VERSION__);
  };

  return (
    <div className="fixed bottom-20 left-0 right-0 mx-auto max-w-md px-4 z-[60] animate-fade-in">
      <div className="bg-emerald-900 dark:bg-emerald-950 text-white rounded-xl shadow-lg border border-emerald-700/60 px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Smartphone size={16} className="text-emerald-300 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-bold leading-tight truncate">{t('androidAppTitle')}</p>
            <p className="text-[11px] font-semibold text-emerald-300 leading-tight truncate">
              {t('latestApkVersion', { version: __APK_VERSION__ })}
            </p>
            <p className="text-[10px] text-emerald-100/80 leading-tight truncate">
              {t('androidAppDesc')}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <a
            href={ANDROID_APK_DOWNLOAD_URL}
            download="namaz-ve-zikir.apk"
            className="bg-white text-emerald-800 hover:bg-emerald-50 text-[11px] font-bold px-2.5 py-1 rounded-lg inline-flex items-center gap-1 transition"
          >
            <Download size={12} />
            <span>{t('downloadApkShort')}</span>
          </a>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label={t('dismiss')}
            className="text-emerald-200 hover:text-white p-1 rounded"
          >
            <X size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
