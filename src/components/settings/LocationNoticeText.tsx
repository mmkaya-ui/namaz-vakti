import { useApp } from '@/context/AppContext';
import { isNativeAndroid, openAppDetailsSettings, openLocationSettings } from '@/services/nativeBridge';

const TEXT = {
  found: 'locationFound',
  notFound: 'locationNotFound',
  offline: 'locationOffline',
  denied: 'locationDenied',
  off: 'locationOff',
  timeout: 'locationTimeout',
  unsupported: 'locationUnsupported'
} as const;

/** Konum aramasının sonucu: bulunan yer ya da neden bulunamadığı ve düzeltecek ayar. */
export function LocationNoticeText() {
  const { t, fs, locationNotice } = useApp();
  if (!locationNotice) return null;
  const { kind, place = '' } = locationNotice;
  const settings = !isNativeAndroid()
    ? null
    : kind === 'denied'
      ? openAppDetailsSettings
      : kind === 'off'
        ? openLocationSettings
        : null;

  return (
    <div
      role="status"
      className={`mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] leading-snug ${
        kind === 'found' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-800 dark:text-amber-300'
      }`}
      style={fs(0.65)}
    >
      <span>{t(TEXT[kind], { place })}</span>
      {settings && (
        <button type="button" onClick={() => void settings()} className="font-semibold underline">
          {t('openSettings')}
        </button>
      )}
    </div>
  );
}
