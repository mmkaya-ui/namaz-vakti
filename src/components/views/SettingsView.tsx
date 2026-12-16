import { memo, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Bell,
  ChevronRight,
  Download,
  Edit,
  ExternalLink,
  Globe,
  HelpCircle,
  Layers,
  Lock,
  MapPin,
  Minus,
  Moon,
  Navigation,
  Plus,
  RefreshCw,
  Settings,
  Smartphone,
  Sun,
  SunMoon,
  Trash2,
  Type,
  Vibrate,
  Volume2
} from 'lucide-react';
import { HelpModal } from '@/components/HelpModal';
import { useApp } from '@/context/AppContext';
import { useAndroidAppUpdate } from '@/hooks/useAndroidAppUpdate';
import { usePwaUpdateState } from '@/hooks/usePwaUpdate';
import {
  ANDROID_APK_DOWNLOAD_URL,
  addFloatingChangeListener,
  getFloatingState,
  isAndroidWebVisitor,
  isNativeAndroid,
  openAppDetailsSettings,
  syncLockscreenZikr,
  toggleFloatingWidget,
  updateFloatingConfig
} from '@/services/nativeBridge';
import { sendNotification } from '@/services/notifications';
import {
  clearQuranDb,
  downloadFullQuranForLang,
  getDownloadedPageCountForLang,
  TOTAL_QURAN_PAGES
} from '@/services/quranDb';
import type { CalcMethodId, Lang, PrayerKey, ThemeMode } from '@/types';
import { formatClockTime } from '@/utils/date';

const CALC_METHODS: { id: CalcMethodId; name: string }[] = [
  { id: 13, name: 'Diyanet' },
  { id: 3, name: 'Muslim World League' },
  { id: 2, name: 'ISNA' },
  { id: 5, name: 'Egypt' },
  { id: 4, name: 'Umm al-Qura' },
  { id: 1, name: 'Karachi' }
];

const OFFSET_KEYS: PrayerKey[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
const LANGUAGES: Lang[] = ['tr', 'en', 'de'];
const FLOATING_COLOR_SWATCHES = ['#059669', '#000000', '#1E293B', '#0D9488', '#4F46E5', '#D97706', '#E11D48'];

export const SettingsView = memo(function SettingsView() {
  const {
    t,
    lang,
    setLang,
    themeMode,
    setThemeMode,
    prayerTimes,
    settings,
    updateSetting,
    fs,
    locationName,
    locationLoading,
    suggestions,
    setSuggestions,
    getUserLocation,
    searchLocation,
    liveSearch,
    selectSuggestion
  } = useApp();

  const timerRef = useRef<number | null>(null);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [showVibHint, setShowVibHint] = useState(false);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );
  const [showHelp, setShowHelp] = useState(false);

  const [downloading, setDownloading] = useState(false);
  const [downloadStepKey, setDownloadStepKey] = useState('');
  const [downloadPct, setDownloadPct] = useState(0);
  const [cachedPagesCount, setCachedPagesCount] = useState(0);
  const [offsetDrafts, setOffsetDrafts] = useState<Partial<Record<PrayerKey, string>>>({});
  const [floatingRunning, setFloatingRunning] = useState(false);

  const nativeAndroid = isNativeAndroid();
  const androidWebVisitor = isAndroidWebVisitor();
  const {
    updateInfo: androidUpdateInfo,
    status: androidUpdateStatus,
    errorKind: androidUpdateErrorKind,
    progress: androidUpdateProgress,
    checkForUpdates: checkAndroidUpdates,
    startUpdate: startAndroidUpdate,
    openInstallPermissionSettings
  } = useAndroidAppUpdate();
  const {
    needRefresh: pwaNeedRefresh,
    checkStatus: pwaCheckStatus,
    checkForPwaUpdate,
    applyUpdate: applyPwaUpdate
  } = usePwaUpdateState();

  const clampOffset = (val: number) => Math.max(-180, Math.min(180, val));

  const clearOffsetDraft = (key: PrayerKey) => {
    setOffsetDrafts((prev) => {
      if (prev[key] === undefined) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const stepOffset = (key: PrayerKey, delta: number) => {
    clearOffsetDraft(key);
    updateSetting('offsets', {
      ...settings.offsets,
      [key]: clampOffset(settings.offsets[key] + delta)
    });
  };

  useEffect(() => {
    let cancelled = false;
    void getDownloadedPageCountForLang(lang).then((cnt) => {
      if (!cancelled) setCachedPagesCount(cnt);
    });
    return () => {
      cancelled = true;
    };
  }, [lang, downloading]);

  useEffect(() => {
    if (!nativeAndroid) return;
    const syncState = () => {
      void getFloatingState().then((s) => {
        if (s) setFloatingRunning(s.running);
      });
    };
    syncState();
    const unsub = addFloatingChangeListener((s) => setFloatingRunning(s.running));
    const onVis = () => {
      if (document.visibilityState === 'visible') syncState();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      unsub();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [nativeAndroid]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setSuggestions([]);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [setSuggestions]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleSearchChange = (value: string) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      void liveSearch(value);
    }, 500);
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const val = searchInputRef.current?.value ?? '';
    void searchLocation(val);
  };

  const handleDownloadQuran = async () => {
    if (downloading || !navigator.onLine) {
      if (!navigator.onLine) window.alert(t('connectionError'));
      return;
    }
    setDownloading(true);
    setDownloadPct(5);
    setDownloadStepKey('downloading');
    try {
      await downloadFullQuranForLang(lang, (stepKey, pct) => {
        setDownloadStepKey(stepKey);
        setDownloadPct(pct);
      });
      const cnt = await getDownloadedPageCountForLang(lang);
      setCachedPagesCount(cnt);
      setDownloadStepKey('downloadComplete');
      setDownloadPct(100);
    } catch {
      window.alert(t('connectionError'));
      setDownloadStepKey('');
    } finally {
      setDownloading(false);
    }
  };

  const handleNotifClick = async () => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') {
      globalThis.alert?.(t('notificationsUnsupported'));
      return;
    }
    if (notifPermission === 'granted') {
      window.alert(t('notificationGranted'));
      return;
    }
    try {
      const p = await Notification.requestPermission();
      setNotifPermission(p);
      if (p === 'granted') {
        await sendNotification(t('appName'), { body: t('notificationGranted') });
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      window.alert(`${t('error')}: ${message}`);
    }
  };

  const handleResetAllData = async () => {
    if (!window.confirm(t('areYouSure'))) return;
    try {
      localStorage.clear();
      await clearQuranDb();
      if ('caches' in window) {
        const names = await caches.keys();
        await Promise.all(names.map((n) => caches.delete(n)));
      }
    } catch {
      // Reload anyway
    }
    window.location.reload();
  };

  const isFullCached = cachedPagesCount >= TOTAL_QURAN_PAGES;

  return (
    <div className="h-full overflow-y-auto no-scrollbar space-y-1.5 pb-4">
      {/* Location Search & GPS */}
      <div className="bg-white dark:bg-slate-850 p-2.5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800">
        <div className="flex justify-between items-center mb-1">
          <h3 className="font-semibold text-slate-700 dark:text-slate-300 flex items-center text-xs" style={fs(0.75)}>
            <MapPin size={14} className="mr-1.5 text-emerald-500" />
            {t('location')}
          </h3>
          <span className="text-[9px] text-slate-400 max-w-[140px] truncate" style={fs(0.65)}>
            {locationName}
          </span>
        </div>

        <div className="relative z-50" ref={searchContainerRef}>
          <form onSubmit={handleSearchSubmit} className="flex space-x-1">
            <input
              ref={searchInputRef}
              name="q"
              placeholder={t('searchCity')}
              onChange={(e) => handleSearchChange(e.target.value)}
              autoComplete="off"
              className="flex-1 border dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs outline-none focus:border-emerald-500 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 min-w-0"
              style={fs(0.75)}
            />
            <button
              type="submit"
              aria-label={t('search')}
              className="bg-slate-800 dark:bg-slate-700 text-white px-2 rounded-lg flex items-center justify-center"
            >
              <RefreshCw size={14} />
            </button>
            <button
              type="button"
              onClick={() => void getUserLocation(true)}
              aria-label={t('detectLocation')}
              className="bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 px-2 rounded-lg flex items-center justify-center"
            >
              <Navigation size={14} className={locationLoading ? 'animate-spin' : ''} />
            </button>
          </form>

          {suggestions.length > 0 && (
            <ul className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-slate-800 border dark:border-slate-700 rounded-lg shadow-xl max-h-40 overflow-y-auto z-50">
              {suggestions.map((item, idx) => (
                <li
                  key={idx}
                  onClick={() => selectSuggestion(item)}
                  className="px-3 py-2 text-xs border-b dark:border-slate-700 last:border-0 hover:bg-emerald-50 dark:hover:bg-slate-700 cursor-pointer text-slate-700 dark:text-slate-200 flex justify-between items-center gap-2"
                >
                  <span style={fs(0.75)}>{item.display_name.split(',')[0]}</span>
                  <span className="text-[9px] text-slate-400 truncate" style={fs(0.65)}>
                    {item.display_name.split(',').slice(1, 2).join('')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Offline Full Quran Downloader */}
      <div className="bg-white dark:bg-slate-850 p-2.5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800">
        <button
          type="button"
          onClick={() => void handleDownloadQuran()}
          disabled={downloading}
          data-testid="download-quran-btn"
          className={`w-full flex items-center justify-between p-1 rounded-lg transition-colors ${
            downloading ? 'opacity-70 cursor-not-allowed' : 'hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <div className="flex items-center min-w-0">
            <Download size={14} className="mr-2 text-emerald-500 shrink-0" />
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 truncate" style={fs(0.75)}>
              {downloading ? t(downloadStepKey || 'downloading') : t('downloadFull')}
            </span>
          </div>
          <div
            data-testid="quran-offline-badge"
            className={`text-[9px] font-bold px-2 py-0.5 rounded shrink-0 ml-2 ${
              isFullCached
                ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {downloading
              ? `${downloadPct}%`
              : isFullCached
                ? t('offlineReady')
                : `${cachedPagesCount}/${TOTAL_QURAN_PAGES}`}
          </div>
        </button>

        {downloading && (
          <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-1.5 mt-2">
            <div
              className="bg-emerald-600 h-1.5 rounded-full transition-all duration-300"
              style={{ width: `${downloadPct}%` }}
            />
          </div>
        )}
      </div>

      {/* Sound & Vibration */}
      <div className="grid grid-cols-2 gap-1.5">
        <div className="bg-white dark:bg-slate-850 p-2.5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800 flex justify-between items-center">
          <h3 className="font-semibold text-slate-700 dark:text-slate-300 flex items-center text-xs" style={fs(0.75)}>
            <Volume2 size={14} className="mr-1.5 text-emerald-500" />
            {t('sound')}
          </h3>
          <button
            type="button"
            role="switch"
            aria-checked={settings.soundEnabled}
            aria-label={t('sound')}
            onClick={() => updateSetting('soundEnabled', !settings.soundEnabled)}
            className={`w-8 h-4 rounded-full p-0.5 transition-colors ${
              settings.soundEnabled ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'
            }`}
          >
            <div
              className={`w-3 h-3 bg-white rounded-full shadow transition-transform ${
                settings.soundEnabled ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="bg-white dark:bg-slate-850 p-2.5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800 flex justify-between items-center overflow-visible relative">
          <h3 className="font-semibold text-slate-700 dark:text-slate-300 flex items-center text-xs" style={fs(0.75)}>
            <span className="flex items-center">
              <Vibrate size={14} className="mr-1.5 text-emerald-500" />
              {t('vibration')}
              <span className="relative ml-1 inline-block">
                <button
                  type="button"
                  aria-label="iOS vibration info"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowVibHint((v) => !v);
                  }}
                  className="text-slate-400 hover:text-emerald-500 focus:outline-none flex"
                >
                  <HelpCircle size={12} />
                </button>
                {showVibHint && (
                  <div
                    className="absolute top-full right-[-8px] mt-2 w-36 p-2 bg-slate-700 text-white text-[9px] rounded-lg shadow-xl z-50 text-center leading-snug animate-fade-in pointer-events-none"
                    style={fs(0.65)}
                  >
                    {t('iosVibrationWarning')}
                    <div className="absolute bottom-full right-2 border-4 border-transparent border-b-slate-700" />
                  </div>
                )}
              </span>
            </span>
          </h3>
          <button
            type="button"
            role="switch"
            aria-checked={settings.vibrationEnabled}
            aria-label={t('vibration')}
            onClick={() => {
              const nextVal = !settings.vibrationEnabled;
              updateSetting('vibrationEnabled', nextVal);
              if (nativeAndroid) {
                void updateFloatingConfig({ vibrationEnabled: nextVal });
                void syncLockscreenZikr({ vibrationEnabled: nextVal });
              }
            }}
            className={`w-8 h-4 rounded-full p-0.5 transition-colors ${
              settings.vibrationEnabled ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'
            }`}
          >
            <div
              className={`w-3 h-3 bg-white rounded-full shadow transition-transform ${
                settings.vibrationEnabled ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Wake Lock */}
      <div className="bg-white dark:bg-slate-850 p-2.5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800 flex justify-between items-center">
        <h3 className="font-semibold text-slate-700 dark:text-slate-300 flex items-center text-xs" style={fs(0.75)}>
          <Lock size={14} className="mr-1.5 text-emerald-500" />
          {t('wakeLock')}
        </h3>
        <button
          type="button"
          role="switch"
          aria-checked={settings.wakeLockEnabled}
          aria-label={t('wakeLock')}
          onClick={() => updateSetting('wakeLockEnabled', !settings.wakeLockEnabled)}
          className={`w-8 h-4 rounded-full p-0.5 transition-colors ${
            settings.wakeLockEnabled ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'
          }`}
        >
          <div
            className={`w-3 h-3 bg-white rounded-full shadow transition-transform ${
              settings.wakeLockEnabled ? 'translate-x-4' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Calculation Method & Asr Method */}
      <div className="bg-white dark:bg-slate-850 p-2.5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800 space-y-2">
        <div className="flex flex-col space-y-1">
          <label
            htmlFor="calc-method-select"
            className="font-semibold text-slate-700 dark:text-slate-300 flex items-center text-xs"
            style={fs(0.75)}
          >
            <Settings size={14} className="mr-1.5 text-emerald-500" />
            {t('calcMethod')}
          </label>
          <select
            id="calc-method-select"
            value={settings.methodId}
            onChange={(e) => updateSetting('methodId', parseInt(e.target.value, 10) as CalcMethodId)}
            className="w-full bg-slate-50 dark:bg-slate-900 border dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs outline-none focus:border-emerald-500 text-slate-700 dark:text-slate-300"
            style={fs(0.75)}
          >
            {CALC_METHODS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div className="h-px bg-slate-100 dark:bg-slate-800" />

        <div className="flex justify-between items-center">
          <h3 className="font-semibold text-slate-700 dark:text-slate-300 flex items-center text-xs" style={fs(0.75)}>
            {t('asrMethod')}
          </h3>
          <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
            <button
              type="button"
              data-testid="asr-standard-btn"
              onClick={() => updateSetting('asrMethod', 0)}
              className={`px-2 py-1 rounded-md text-[10px] transition ${
                settings.asrMethod === 0
                  ? 'bg-white dark:bg-slate-600 shadow text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
              style={fs(0.65)}
            >
              {t('standard')}
            </button>
            <button
              type="button"
              data-testid="asr-hanafi-btn"
              onClick={() => updateSetting('asrMethod', 1)}
              className={`px-2 py-1 rounded-md text-[10px] transition ${
                settings.asrMethod === 1
                  ? 'bg-white dark:bg-slate-600 shadow text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
              style={fs(0.65)}
            >
              {t('hanafi')}
            </button>
          </div>
        </div>
      </div>

      {/* Time Offsets */}
      <div className="bg-white dark:bg-slate-850 p-2.5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800">
        <div className="flex justify-between items-center mb-2">
          <h3 className="font-semibold text-slate-700 dark:text-slate-300 flex items-center text-xs" style={fs(0.75)}>
            <Edit size={14} className="mr-1.5 text-emerald-500" />
            {t('timeAdjustments')}
          </h3>
          <button
            type="button"
            onClick={() => {
              setOffsetDrafts({});
              updateSetting('offsets', { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 });
            }}
            className="text-[10px] text-emerald-600 dark:text-emerald-400 hover:underline"
            style={fs(0.65)}
          >
            {t('reset')}
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {OFFSET_KEYS.map((k) => {
            const displayVal = offsetDrafts[k] !== undefined ? offsetDrafts[k] : String(settings.offsets[k]);
            return (
              <div key={k} className="flex flex-col">
                <label
                  htmlFor={`offset-${k}`}
                  className="text-[9px] text-slate-500 dark:text-slate-400 mb-0.5 capitalize"
                  style={fs(0.65)}
                >
                  {t(k)}
                </label>
                <div className="flex items-center bg-slate-50 dark:bg-slate-900 border dark:border-slate-700 rounded-lg overflow-hidden">
                  <button
                    type="button"
                    aria-label={`${t(k)} -1`}
                    onClick={() => stepOffset(k, -1)}
                    className="px-2 py-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 active:scale-95 transition shrink-0"
                  >
                    <Minus size={12} />
                  </button>
                  <input
                    id={`offset-${k}`}
                    type="text"
                    inputMode="text"
                    value={displayVal}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (!/^-?\d*$/.test(raw)) return;
                      setOffsetDrafts((prev) => ({ ...prev, [k]: raw }));
                      if (/^-?\d+$/.test(raw)) {
                        const parsed = clampOffset(parseInt(raw, 10));
                        updateSetting('offsets', {
                          ...settings.offsets,
                          [k]: parsed
                        });
                      }
                    }}
                    onBlur={() => {
                      const raw = offsetDrafts[k];
                      if (raw === '' || raw === '-') {
                        updateSetting('offsets', {
                          ...settings.offsets,
                          [k]: 0
                        });
                      }
                      clearOffsetDraft(k);
                    }}
                    className="w-full min-w-0 bg-transparent px-1 py-1 text-xs font-mono text-center outline-none text-slate-700 dark:text-slate-300"
                    style={fs(0.75)}
                  />
                  <button
                    type="button"
                    aria-label={`${t(k)} +1`}
                    onClick={() => stepOffset(k, 1)}
                    className="px-2 py-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 active:scale-95 transition shrink-0"
                  >
                    <Plus size={12} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Language & Font Size */}
      <div className="grid grid-cols-2 gap-1.5">
        <div className="bg-white dark:bg-slate-850 p-2.5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800">
          <h3 className="font-semibold text-slate-700 dark:text-slate-300 mb-2 flex items-center text-xs" style={fs(0.75)}>
            <Globe size={14} className="mr-1.5 text-emerald-500" />
            {t('language')}
          </h3>
          <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
            {LANGUAGES.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                className={`flex-1 py-1 rounded-md text-[10px] uppercase font-bold transition ${
                  lang === l
                    ? 'bg-white dark:bg-slate-600 shadow text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
                style={fs(0.65)}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-850 p-2.5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800">
          <label
            htmlFor="font-size-range"
            className="font-semibold text-slate-700 dark:text-slate-300 mb-2 flex items-center text-xs"
            style={fs(0.75)}
          >
            <Type size={14} className="mr-1.5 text-emerald-500" />
            {t('fontSize')}
          </label>
          <input
            id="font-size-range"
            type="range"
            min="0.8"
            max="2.0"
            step="0.1"
            value={settings.fontSize}
            onChange={(e) => updateSetting('fontSize', parseFloat(e.target.value))}
            className="w-full accent-emerald-600 h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer"
          />
        </div>
      </div>

      {/* Theme Mode Selector (Light / OLED Dark / Sunrise-Sunset Auto) */}
      <div className="bg-white dark:bg-slate-850 p-2.5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800 space-y-1.5">
        <div className="flex justify-between items-center gap-2">
          <h3 className="font-semibold text-slate-700 dark:text-slate-300 flex items-center text-xs" style={fs(0.75)}>
            <SunMoon size={14} className="mr-1.5 text-emerald-500" />
            {t('themeTitle')}
          </h3>
          <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
            {(
              [
                { id: 'light' as ThemeMode, label: t('themeLight'), Icon: Sun },
                { id: 'dark' as ThemeMode, label: t('themeDark'), Icon: Moon },
                { id: 'auto' as ThemeMode, label: t('themeAuto'), Icon: SunMoon }
              ]
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setThemeMode(id)}
                className={`px-2 py-1 rounded-md text-[10px] font-medium transition flex items-center gap-1 ${
                  themeMode === id
                    ? 'bg-white dark:bg-slate-600 shadow text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
                style={fs(0.65)}
              >
                <Icon size={11} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
        {themeMode === 'auto' && (
          <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug" style={fs(0.65)}>
            {t('themeAutoDesc', {
              sunrise: formatClockTime(prayerTimes.times.sunrise),
              maghrib: formatClockTime(prayerTimes.times.maghrib)
            })}
          </p>
        )}
      </div>

      {/* Android Native Features (Volume Keys + Lockscreen + Floating Overlay Config) */}
      {nativeAndroid && (
        <div className="bg-white dark:bg-slate-850 p-2.5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800 space-y-2.5">
          <h3 className="font-semibold text-slate-700 dark:text-slate-300 flex items-center text-xs" style={fs(0.75)}>
            <Smartphone size={14} className="mr-1.5 text-emerald-500" />
            {t('androidNativeFeatures')}
          </h3>

          <div className="flex justify-between items-center">
            <span className="text-xs text-slate-700 dark:text-slate-300" style={fs(0.75)}>
              {t('volumeButtonZikr')}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={settings.volumeButtonZikr}
              aria-label={t('volumeButtonZikr')}
              onClick={() => updateSetting('volumeButtonZikr', !settings.volumeButtonZikr)}
              className={`w-8 h-4 rounded-full p-0.5 transition-colors ${
                settings.volumeButtonZikr ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'
              }`}
            >
              <div
                className={`w-3 h-3 bg-white rounded-full shadow transition-transform ${
                  settings.volumeButtonZikr ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div>
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-700 dark:text-slate-300" style={fs(0.75)}>
                {t('lockscreenVolumeKeys')}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={settings.lockscreenVolumeKeys}
                aria-label={t('lockscreenVolumeKeys')}
                onClick={() => {
                  const nextVal = !settings.lockscreenVolumeKeys;
                  updateSetting('lockscreenVolumeKeys', nextVal);
                  void syncLockscreenZikr({ volumeKeysEnabled: nextVal });
                }}
                className={`w-8 h-4 rounded-full p-0.5 transition-colors ${
                  settings.lockscreenVolumeKeys ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'
                }`}
              >
                <div
                  className={`w-3 h-3 bg-white rounded-full shadow transition-transform ${
                    settings.lockscreenVolumeKeys ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
              {t('lockscreenVolumeKeysHint')}
            </p>
          </div>

          <div className="h-px bg-slate-100 dark:bg-slate-800" />

          <div className="flex justify-between items-center">
            <span className="text-xs text-slate-700 dark:text-slate-300 flex items-center gap-1.5" style={fs(0.75)}>
              <Layers size={13} className="text-emerald-500" />
              {t('floatingWidget')}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={floatingRunning}
              aria-label={t('floatingWidget')}
              onClick={() => {
                void toggleFloatingWidget({
                  currentlyRunning: floatingRunning,
                  opacity: settings.floatingOpacity,
                  color: settings.floatingColor,
                  vibrationEnabled: settings.vibrationEnabled,
                  permissionHint: t('floatingPermissionHint')
                }).then((running) => setFloatingRunning(running));
              }}
              className={`w-8 h-4 rounded-full p-0.5 transition-colors ${
                floatingRunning ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'
              }`}
            >
              <div
                className={`w-3 h-3 bg-white rounded-full shadow transition-transform ${
                  floatingRunning ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Pixel / Android 13+ Restricted Settings Unlock Shortcut */}
          <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-lg p-2 space-y-1">
            <button
              type="button"
              onClick={() => void openAppDetailsSettings()}
              className="w-full flex items-center justify-between text-xs font-semibold text-amber-800 dark:text-amber-200"
            >
              <span>{t('openAppSettings')}</span>
              <ExternalLink size={12} />
            </button>
            <p className="text-[10px] text-amber-700/90 dark:text-amber-300/80 leading-snug">
              {t('floatingRestrictedHelp')}
            </p>
          </div>

          <div>
            <div className="flex justify-between items-center mb-1">
              <label
                htmlFor="floating-opacity-range"
                className="text-[11px] text-slate-600 dark:text-slate-400"
                style={fs(0.7)}
              >
                {t('floatingOpacity')}
              </label>
              <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                {Math.round(settings.floatingOpacity * 100)}%
              </span>
            </div>
            <input
              id="floating-opacity-range"
              type="range"
              min="0.15"
              max="1.0"
              step="0.05"
              value={settings.floatingOpacity}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                updateSetting('floatingOpacity', val);
                void updateFloatingConfig({ opacity: val });
              }}
              className="w-full accent-emerald-600 h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer"
            />
          </div>

          <div>
            <span className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1.5" style={fs(0.7)}>
              {t('floatingColor')}
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              {FLOATING_COLOR_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`${t('floatingColor')} ${hex}`}
                  onClick={() => {
                    updateSetting('floatingColor', hex);
                    void updateFloatingConfig({ color: hex });
                  }}
                  className={`w-6 h-6 rounded-full border-2 transition-transform ${
                    settings.floatingColor.toLowerCase() === hex.toLowerCase()
                      ? 'border-emerald-500 scale-110 ring-2 ring-emerald-400/50'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
              <input
                type="color"
                aria-label={t('floatingColor')}
                value={settings.floatingColor}
                onChange={(e) => {
                  const hex = e.target.value;
                  updateSetting('floatingColor', hex);
                  void updateFloatingConfig({ color: hex });
                }}
                className="w-6 h-6 p-0 border-0 rounded-full overflow-hidden cursor-pointer bg-transparent"
              />
            </div>
          </div>

          <div className="h-px bg-slate-100 dark:bg-slate-800" />

          {/* In-App APK Update Checker (Option B) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Download size={13} className="text-emerald-500 shrink-0" />
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300" style={fs(0.75)}>
                    {t('appUpdateTitle')}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">v{__APP_VERSION__}</span>
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                  {androidUpdateStatus === 'checking' && t('checkingUpdate')}
                  {androidUpdateStatus === 'up_to_date' && t('appUpToDate')}
                  {androidUpdateStatus === 'downloading' &&
                    t('downloadingUpdate', { pct: androidUpdateProgress })}
                  {androidUpdateStatus === 'permission_needed' && t('installPermissionNeeded')}
                  {androidUpdateStatus === 'error' &&
                    (androidUpdateErrorKind === 'install'
                      ? t('updateInstallFailed')
                      : t('updateCheckFailed'))}
                  {(androidUpdateStatus === 'available' ||
                    (androidUpdateStatus === 'idle' && androidUpdateInfo?.hasUpdate)) &&
                    androidUpdateInfo &&
                    t('newVersionAvailable', { version: androidUpdateInfo.latestVersion })}
                </p>
              </div>

              {androidUpdateStatus === 'permission_needed' ? (
                <button
                  type="button"
                  onClick={() => void openInstallPermissionSettings()}
                  className="bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold px-2.5 py-1.5 rounded-lg shrink-0 transition"
                >
                  {t('openInstallPermission')}
                </button>
              ) : androidUpdateInfo?.hasUpdate && androidUpdateStatus !== 'downloading' ? (
                <button
                  type="button"
                  onClick={() => void startAndroidUpdate()}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 shrink-0 transition"
                >
                  <Download size={12} />
                  <span>{t('updateNow')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={androidUpdateStatus === 'checking' || androidUpdateStatus === 'downloading'}
                  onClick={() => void checkAndroidUpdates(true)}
                  className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-60 text-slate-700 dark:text-slate-200 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 shrink-0 transition"
                >
                  <RefreshCw
                    size={12}
                    className={androidUpdateStatus === 'checking' ? 'animate-spin' : ''}
                  />
                  <span>{t('checkForUpdate')}</span>
                </button>
              )}
            </div>

            {androidUpdateStatus === 'downloading' && (
              <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-emerald-600 h-1.5 rounded-full transition-all duration-150"
                  style={{ width: `${androidUpdateProgress}%` }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Android Web/PWA Visitor APK Download Card */}
      {androidWebVisitor && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 p-2.5 rounded-xl shadow-sm border border-emerald-200 dark:border-emerald-800 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Smartphone size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <h3 className="font-semibold text-emerald-900 dark:text-emerald-200 text-xs" style={fs(0.75)}>
                  {t('androidAppTitle')}
                </h3>
                <p className="text-[10px] text-emerald-700 dark:text-emerald-400 leading-tight">
                  {t('androidAppDesc')}
                </p>
              </div>
            </div>
            <a
              href={ANDROID_APK_DOWNLOAD_URL}
              download="namaz-ve-zikir.apk"
              className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 shrink-0 transition"
            >
              <Download size={13} />
              <span>{t('downloadApk')}</span>
            </a>
          </div>
          <p className="text-[10px] text-emerald-700/80 dark:text-emerald-300/80 leading-snug">
            {t('androidAppInstallHint')}
          </p>
        </div>
      )}

      {/* PWA Update Check Card (Web / iOS / Android Browser) */}
      {!nativeAndroid && (
        <div className="bg-white dark:bg-slate-850 p-2.5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <RefreshCw size={14} className="text-emerald-500 shrink-0" />
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300" style={fs(0.75)}>
                  {t('appUpdateTitle')}
                </span>
                <span className="text-[10px] font-mono text-slate-400">v{__APP_VERSION__}</span>
              </div>
              {pwaCheckStatus !== 'idle' && (
                <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                  {pwaCheckStatus === 'checking' && t('checkingUpdate')}
                  {(pwaCheckStatus === 'up_to_date' || pwaCheckStatus === 'unsupported') && t('appUpToDate')}
                  {pwaCheckStatus === 'update_ready' && t('updateAvailable')}
                  {pwaCheckStatus === 'offline' && t('offlineMode')}
                </p>
              )}
            </div>
            {pwaNeedRefresh ? (
              <button
                type="button"
                onClick={applyPwaUpdate}
                className="bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold px-2.5 py-1.5 rounded-lg shrink-0 transition"
              >
                {t('updateNow')}
              </button>
            ) : (
              <button
                type="button"
                disabled={pwaCheckStatus === 'checking'}
                onClick={() => void checkForPwaUpdate()}
                className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-60 text-slate-700 dark:text-slate-200 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 shrink-0 transition"
              >
                <RefreshCw
                  size={12}
                  className={pwaCheckStatus === 'checking' ? 'animate-spin' : ''}
                />
                <span>{t('checkForUpdate')}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Help */}
      <div className="bg-white dark:bg-slate-850 p-2.5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800">
        <button type="button" onClick={() => setShowHelp(true)} className="w-full flex items-center justify-between">
          <div className="flex items-center">
            <HelpCircle size={14} className="mr-2 text-emerald-500" />
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300" style={fs(0.75)}>
              {t('help')}
            </span>
          </div>
          <div className="px-2 py-0.5">
            <ChevronRight size={14} />
          </div>
        </button>
      </div>

      {/* Notifications */}
      <div className="bg-white dark:bg-slate-850 p-2.5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800">
        <button type="button" onClick={() => void handleNotifClick()} className="w-full flex items-center justify-between">
          <div className="flex items-center">
            <Bell size={14} className="mr-2 text-emerald-500" />
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300" style={fs(0.75)}>
              {t('enableNotifications')}
            </span>
          </div>
          <div
            className={`px-2 py-0.5 rounded text-[9px] font-bold ${
              notifPermission === 'granted'
                ? 'bg-emerald-100 text-emerald-600'
                : 'bg-slate-100 text-slate-500'
            }`}
          >
            {notifPermission === 'granted' ? 'ON' : 'OFF'}
          </div>
        </button>
      </div>

      {/* Reset All Data */}
      <div className="bg-white dark:bg-slate-850 p-2.5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800">
        <button
          type="button"
          onClick={() => void handleResetAllData()}
          className="w-full flex items-center justify-center space-x-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 p-2 rounded-lg transition-colors"
        >
          <Trash2 size={16} />
          <span className="font-bold text-xs" style={fs(0.75)}>
            {t('resetAllData')}
          </span>
        </button>
      </div>

      <div className="text-center pb-2">
        <p className="text-[9px] text-slate-400 dark:text-slate-600" style={fs(0.65)}>
          v{__APP_VERSION__} • {t('appName')}
        </p>
      </div>

      <HelpModal open={showHelp} onClose={() => setShowHelp(false)} />
    </div>
  );
});
