import { Download, ExternalLink, ShieldAlert, X } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useAndroidAppUpdate } from '@/hooks/useAndroidAppUpdate';
import { isNativeAndroid } from '@/services/nativeBridge';

export function AndroidUpdateToast() {
  const { t, lang } = useApp();
  const {
    updateInfo,
    status,
    errorKind,
    progress,
    dismissed,
    startUpdate,
    openInstallPermissionSettings,
    dismiss
  } = useAndroidAppUpdate();

  if (!isNativeAndroid() || !updateInfo?.hasUpdate || dismissed) return null;

  const isDownloading = status === 'downloading';
  const note = updateInfo.notes?.[lang] || updateInfo.notes?.tr || '';

  return (
    <div
      role="status"
      className="fixed bottom-20 left-0 right-0 mx-auto max-w-md px-4 z-[65] animate-fade-in"
    >
      <div className="bg-slate-900 dark:bg-slate-800 text-white rounded-xl shadow-xl border border-emerald-700/60 px-3 py-2.5 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            <Download size={16} className="text-emerald-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate">
                {t('newVersionAvailable', { version: updateInfo.latestVersion })}
              </p>
              {note && <p className="text-[10px] text-slate-300 leading-snug mt-0.5">{note}</p>}
            </div>
          </div>
          {!isDownloading && (
            <button
              type="button"
              onClick={dismiss}
              aria-label={t('dismiss')}
              className="text-slate-400 hover:text-white p-1 rounded shrink-0"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {isDownloading && (
          <div className="space-y-1">
            <div className="flex justify-between items-center text-[10px] text-emerald-300 font-medium">
              <span>{t('downloadingUpdate', { pct: progress })}</span>
            </div>
            <div className="w-full bg-slate-700 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-emerald-500 h-1.5 rounded-full transition-all duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {status === 'permission_needed' && (
          <div className="bg-amber-950/60 border border-amber-700/60 rounded-lg px-2 py-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <ShieldAlert size={13} className="text-amber-400 shrink-0" />
              <span className="text-[10px] text-amber-200 leading-snug">
                {t('installPermissionNeeded')}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void openInstallPermissionSettings()}
              className="bg-amber-600 hover:bg-amber-500 text-white text-[10px] font-bold px-2 py-1 rounded-md shrink-0 transition"
            >
              {t('openInstallPermission')}
            </button>
          </div>
        )}

        {status === 'error' && errorKind === 'install' && (
          <div className="flex items-center justify-between gap-2 text-[10px] text-red-300">
            <span>{t('updateInstallFailed')}</span>
            <a
              href={updateInfo.apkUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-emerald-300 hover:underline shrink-0"
            >
              <span>{t('downloadApkShort')}</span>
              <ExternalLink size={10} />
            </a>
          </div>
        )}

        {!isDownloading && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void startUpdate()}
              className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition inline-flex items-center gap-1.5"
            >
              <Download size={13} />
              <span>{t('updateNow')}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
