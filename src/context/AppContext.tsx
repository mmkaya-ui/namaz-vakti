import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode
} from 'react';
import { TRANSLATIONS } from '@/data/translations';
import { findLocation, hasMoved, type LocationProblem } from '@/services/location';
import { isNativeAndroid, setDarkTheme } from '@/services/nativeBridge';
import { computePrayerTimes, isDaytimeForAutoTheme } from '@/services/prayerTimes';
import {
  cleanupLegacyStorageKeys,
  DEFAULTS,
  dropOldDayKeys,
  normalizeCoords,
  normalizeStoredSettings,
  normalizeStoredTheme,
  savedPlace,
  STORAGE_KEYS,
  StorageService
} from '@/services/storage';
import type {
  AppSettings,
  ComputedPrayerTimes,
  Coords,
  Lang,
  NominatimResult,
  ThemeMode
} from '@/types';
import { getLocalDateKey } from '@/utils/date';

const NOMINATIM_API = 'https://nominatim.openstreetmap.org';

/** Uygulama sık sık açılınca konuma her seferinde bakılmaz. */
const RECHECK_MS = 10 * 60_000;

/** İnternet yokken yer adının yerine geçen yazı. */
const coordsName = ({ lat, lng }: Coords): string => `${lat.toFixed(2)}, ${lng.toFixed(2)}`;

/** Konum aramasının sonucu; Ayarlar'da konum kutusunun altında yazar. */
export interface LocationNotice {
  kind: LocationProblem | 'found' | 'notFound' | 'offline';
  place?: string;
}

interface AppContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  isOffline: boolean;
  settings: AppSettings;
  updateSetting: <K extends keyof AppSettings>(key: K, val: AppSettings[K]) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  fs: (baseRem: number) => CSSProperties;
  coords: Coords;
  locationName: string;
  locationLoading: boolean;
  locationNotice: LocationNotice | null;
  suggestions: NominatimResult[];
  setSuggestions: (items: NominatimResult[]) => void;
  getUserLocation: (isManual?: boolean) => Promise<void>;
  searchLocation: (query: string) => Promise<void>;
  liveSearch: (query: string) => Promise<void>;
  selectSuggestion: (item: NominatimResult) => void;
  localDateKey: string;
  prayerTimes: ComputedPrayerTimes;
  refreshAppState: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function extractPlaceName(item: NominatimResult): string {
  const addr = item.address;
  if (addr) {
    return (
      addr.city ||
      addr.town ||
      addr.district ||
      addr.county ||
      addr.state ||
      item.display_name.split(',')[0]
    );
  }
  return item.display_name.split(',')[0] || DEFAULTS.LOC_NAME;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    const raw = StorageService.get<string>(STORAGE_KEYS.LANG, DEFAULTS.LANG);
    return raw === 'en' || raw === 'de' || raw === 'tr' ? raw : DEFAULTS.LANG;
  });

  const [themeMode, setThemeModeState] = useState<ThemeMode>(() =>
    normalizeStoredTheme(StorageService.getNullable<unknown>(STORAGE_KEYS.THEME))
  );

  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  const [settings, setSettings] = useState<AppSettings>(() =>
    normalizeStoredSettings(StorageService.getNullable<Partial<AppSettings>>(STORAGE_KEYS.SETTINGS))
  );

  const [coords, setCoords] = useState<Coords>(
    () => normalizeCoords(StorageService.getNullable(STORAGE_KEYS.COORDS)) ?? DEFAULTS.COORDS
  );
  const hadSavedCoords = useRef<boolean>(coords !== DEFAULTS.COORDS);
  const [locationName, setLocationName] = useState<string>(() =>
    StorageService.get<string>(STORAGE_KEYS.LOC_NAME, DEFAULTS.LOC_NAME)
  );
  const [locationLoading, setLocationLoading] = useState<boolean>(false);
  const [locationNotice, setLocationNotice] = useState<LocationNotice | null>(null);
  const [suggestions, setSuggestions] = useState<NominatimResult[]>([]);
  const [localDateKey, setLocalDateKey] = useState<string>(() => getLocalDateKey());

  // One-time cleanup of legacy v2 localStorage entries
  useEffect(() => {
    cleanupLegacyStorageKeys();
  }, []);

  useEffect(() => dropOldDayKeys(localDateKey), [localDateKey]);

  // Midnight local-date rollover check (without causing 1s global re-renders)
  useEffect(() => {
    const syncDate = () => {
      const nextKey = getLocalDateKey();
      setLocalDateKey((prev) => (prev === nextKey ? prev : nextKey));
    };
    const timer = window.setInterval(syncDate, 15_000);
    const onVis = () => {
      if (document.visibilityState === 'visible') syncDate();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Offline status listeners (properly cleaned up on unmount)
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setIsOffline(!navigator.onLine);
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Persist settings
  useEffect(() => {
    StorageService.set(STORAGE_KEYS.SETTINGS, settings);
  }, [settings]);

  // Screen Wake Lock management when enabled
  useEffect(() => {
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    const requestLock = async () => {
      if (!settings.wakeLockEnabled || typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
        return;
      }
      if (document.visibilityState !== 'visible') return;
      try {
        sentinel = await navigator.wakeLock.request('screen');
        if (cancelled && sentinel) {
          void sentinel.release();
          sentinel = null;
        }
      } catch {
        // Ignore browser permission/battery-saver rejections
      }
    };

    const handleVis = () => {
      if (document.visibilityState === 'visible' && settings.wakeLockEnabled) {
        void requestLock();
      }
    };

    void requestLock();
    document.addEventListener('visibilitychange', handleVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVis);
      if (sentinel) {
        void sentinel.release();
      }
    };
  }, [settings.wakeLockEnabled]);

  const setLang = useCallback((nextLang: Lang) => {
    setLangState(nextLang);
    StorageService.set(STORAGE_KEYS.LANG, nextLang);
  }, []);

  // Document language & title sync (never injects base64 manifest)
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = TRANSLATIONS[lang]?.appName ?? 'Namaz ve Zikir';
  }, [lang]);

  // Computed offline astronomical prayer times (recalculates instantly & accurately)
  const prayerTimes = useMemo<ComputedPrayerTimes>(() => {
    const [y, m, d] = localDateKey.split('-').map(Number);
    const refDate = new Date(y, m - 1, d);
    return computePrayerTimes(coords, settings.methodId, settings.asrMethod, settings.offsets, refDate, settings.kerahat);
  }, [coords, settings.methodId, settings.asrMethod, settings.offsets, settings.kerahat, localDateKey]);

  // Theme selection, cycling & DOM application
  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
    StorageService.set(STORAGE_KEYS.THEME, mode);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeModeState((prev) => {
      const next: ThemeMode = prev === 'light' ? 'dark' : prev === 'dark' ? 'auto' : 'light';
      StorageService.set(STORAGE_KEYS.THEME, next);
      return next;
    });
  }, []);

  useEffect(() => {
    const apply = (isDark: boolean) => {
      document.documentElement.classList.toggle('dark', isDark);
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', isDark ? '#000000' : '#f8fafc');
      document
        .querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')
        ?.setAttribute('content', isDark ? 'black-translucent' : 'default');
      void setDarkTheme(isDark);
    };

    if (themeMode === 'light') {
      apply(false);
      return;
    }
    if (themeMode === 'dark') {
      apply(true);
      return;
    }

    let boundaryTimer: number | null = null;

    const syncAutoTheme = () => {
      const now = new Date();
      const isDark = !isDaytimeForAutoTheme(now, prayerTimes);
      StorageService.set(STORAGE_KEYS.LAST_AUTO_DARK, isDark);
      apply(isDark);

      if (boundaryTimer !== null) window.clearTimeout(boundaryTimer);
      const nowMs = now.getTime();
      const sunriseMs = prayerTimes.times.sunrise.getTime();
      const maghribMs = prayerTimes.times.maghrib.getTime();
      let nextBoundaryMs: number | null = null;
      if (nowMs < sunriseMs) nextBoundaryMs = sunriseMs;
      else if (nowMs < maghribMs) nextBoundaryMs = maghribMs;

      if (nextBoundaryMs !== null) {
        const waitMs = Math.min(Math.max(1000, nextBoundaryMs - nowMs + 1000), 2_147_000_000);
        boundaryTimer = window.setTimeout(syncAutoTheme, waitMs);
      }
    };

    const onVis = () => {
      if (document.visibilityState === 'visible') syncAutoTheme();
    };

    syncAutoTheme();
    const intervalId = window.setInterval(syncAutoTheme, 30_000);
    document.addEventListener('visibilitychange', onVis);

    return () => {
      if (boundaryTimer !== null) window.clearTimeout(boundaryTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [themeMode, prayerTimes]);

  // Geolocation actions
  const locatingRef = useRef(false);
  const askedRef = useRef(false);
  /** Konum her değiştiğinde artar; geç gelen cevap, kullanıcının sonradan seçtiği yerin üzerine yazılmaz. */
  const placeRef = useRef(0);
  const checkedAtRef = useRef(0);
  const setPlace = useCallback((next: Coords, name: string, auto = false) => {
    placeRef.current++;
    setCoords(next);
    setLocationName(name);
    StorageService.set(STORAGE_KEYS.COORDS, auto ? { ...next, auto } : next);
    StorageService.set(STORAGE_KEYS.LOC_NAME, name);
  }, []);
  /** quiet: izin sormaz, hiçbir şey göstermez ve yer belirgin değişmediyse kaydı olduğu gibi bırakır. */
  const getUserLocation = useCallback(async (isManual = false, quiet = false) => {
    // Kendiliğinden başlayan arama sürerken düğmeye basıldıysa onun sonucu da yazılır.
    if (isManual) askedRef.current = true;
    if (!quiet) {
      setLocationLoading(true);
      setLocationNotice(null);
    }
    if (locatingRef.current) return;
    locatingRef.current = true;
    let place = placeRef.current;
    try {
      const found = await findLocation(!quiet);
      if ('problem' in found) {
        if (askedRef.current) setLocationNotice({ kind: found.problem });
        return;
      }
      checkedAtRef.current = Date.now();
      if (place !== placeRef.current) return;
      const nextCoords = found.coords;
      if (quiet && !askedRef.current) {
        const saved = savedPlace()?.coords;
        // Adı internet yokken bulunamamış yerin adı, yer aynı kalsa da tamamlanır.
        const named = saved && StorageService.get<string>(STORAGE_KEYS.LOC_NAME, '') !== coordsName(saved);
        if (named && !hasMoved(saved, found)) return;
      }
      let name = coordsName(nextCoords);
      // Vakitler yer adını beklemez.
      setPlace(nextCoords, name, true);
      place = placeRef.current;
      try {
        const res = await fetch(
          // Yer adı için bir kilometrelik konum yeter; tam konum telefondan çıkmaz.
          `${NOMINATIM_API}/reverse?format=json&zoom=12&lat=${nextCoords.lat.toFixed(2)}&lon=${nextCoords.lng.toFixed(2)}`,
          { signal: AbortSignal.timeout?.(10_000) }
        );
        if (res.ok) name = extractPlaceName((await res.json()) as NominatimResult);
      } catch {
        // Keep coordinate fallback name when reverse geocode is offline
      }
      if (place !== placeRef.current) return;
      setPlace(nextCoords, name, true);
      if (askedRef.current) setLocationNotice({ kind: 'found', place: name });
    } finally {
      locatingRef.current = false;
      askedRef.current = false;
      setLocationLoading(false);
    }
  }, [setPlace]);

  useEffect(() => {
    if (!hadSavedCoords.current && typeof navigator !== 'undefined' && navigator.onLine) {
      void getUserLocation(false);
    }
  }, [getUserLocation]);

  // Yeri telefon bulduysa uygulama her öne geldiğinde yeniden bakılır; widget'lar ve saat yeni yeri buradan alır.
  useEffect(() => {
    if (!isNativeAndroid()) return;
    const check = () => {
      if (document.visibilityState !== 'visible' || Date.now() - checkedAtRef.current < RECHECK_MS) return;
      if (savedPlace()?.auto) void getUserLocation(false, true);
    };
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [getUserLocation]);

  /** Yazarken gelen önerilerden yalnızca son istenenler gösterilir; arama veya seçim bekleyenleri düşürür. */
  const suggestRef = useRef(0);

  const searchLocation = useCallback(async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    suggestRef.current++;
    setLocationLoading(true);
    setLocationNotice(null);
    try {
      const res = await fetch(
        `${NOMINATIM_API}/search?format=json&addressdetails=1&q=${encodeURIComponent(trimmed)}`,
        { signal: AbortSignal.timeout?.(15_000) }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as NominatimResult[];
      if (data.length === 0) {
        setLocationNotice({ kind: 'notFound', place: trimmed });
        return;
      }
      const first = data[0];
      const nextCoords: Coords = {
        lat: parseFloat(first.lat),
        lng: parseFloat(first.lon)
      };
      const name = first.display_name.split(',')[0];
      setPlace(nextCoords, name);
      setSuggestions([]);
      setLocationNotice({ kind: 'found', place: name });
    } catch {
      setLocationNotice({ kind: 'offline' });
    } finally {
      setLocationLoading(false);
    }
  }, [setPlace]);

  const liveSearch = useCallback(async (query: string) => {
    const turn = ++suggestRef.current;
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setSuggestions([]);
      return;
    }
    try {
      const res = await fetch(
        `${NOMINATIM_API}/search?format=json&limit=5&q=${encodeURIComponent(trimmed)}`
      );
      if (res.ok) {
        const data = (await res.json()) as NominatimResult[];
        if (turn === suggestRef.current) setSuggestions(data);
      }
    } catch {
      // Ignore live search failures offline
    }
  }, []);

  const selectSuggestion = useCallback((item: NominatimResult) => {
    const nextCoords: Coords = {
      lat: parseFloat(item.lat),
      lng: parseFloat(item.lon)
    };
    const name = item.display_name.split(',')[0];
    suggestRef.current++;
    setPlace(nextCoords, name);
    setSuggestions([]);
    setLocationNotice({ kind: 'found', place: name });
  }, [setPlace]);

  const updateSetting = useCallback(<K extends keyof AppSettings>(key: K, val: AppSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: val }));
  }, []);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>): string => {
      let text = TRANSLATIONS[lang]?.[key] ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          // İşlevle verilir: yer adındaki "$" gibi işaretler özel sayılmasın.
          text = text.replace(`{${k}}`, () => String(v));
        }
      }
      return text;
    },
    [lang]
  );

  const fs = useCallback(
    (baseRem: number): CSSProperties => ({
      fontSize: `${baseRem * settings.fontSize}rem`,
      lineHeight: '1.4'
    }),
    [settings.fontSize]
  );

  const refreshAppState = useCallback(() => {
    const nextKey = getLocalDateKey();
    setLocalDateKey((prev) => (prev === nextKey ? prev : nextKey));
    if (typeof navigator !== 'undefined') {
      setIsOffline(!navigator.onLine);
    }
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      lang,
      setLang,
      themeMode,
      setThemeMode,
      toggleTheme,
      isOffline,
      settings,
      updateSetting,
      t,
      fs,
      coords,
      locationName,
      locationLoading,
      locationNotice,
      suggestions,
      setSuggestions,
      getUserLocation,
      searchLocation,
      liveSearch,
      selectSuggestion,
      localDateKey,
      prayerTimes,
      refreshAppState
    }),
    [
      lang,
      setLang,
      themeMode,
      setThemeMode,
      toggleTheme,
      isOffline,
      settings,
      updateSetting,
      t,
      fs,
      coords,
      locationName,
      locationLoading,
      locationNotice,
      suggestions,
      getUserLocation,
      searchLocation,
      liveSearch,
      selectSuggestion,
      localDateKey,
      prayerTimes,
      refreshAppState
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
