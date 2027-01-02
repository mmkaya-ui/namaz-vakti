import type {
  AppSettings,
  Coords,
  KerahatMinutes,
  Lang,
  QiblaMethod,
  QiblaSettings,
  WatchSettings,
  ReminderKey,
  ReminderSettings,
  ReminderSound,
  ThemeMode
} from '@/types';

export const STORAGE_KEYS = {
  LANG: 'appLang',
  COORDS: 'coords',
  LOC_NAME: 'locName',
  THEME: 'isDarkMode',
  LAST_AUTO_DARK: 'lastAutoDark',
  SETTINGS: 'appSettings',
  CUSTOM_ZIKRS: 'customZikrs',
  LAST_ZIKR_MODE: 'lastZikrMode',
  ZIKR_SLOT: 'zikrSlot',
  LAST_QURAN_PAGE: 'last_quran_page',
  LAST_PICKED_QURAN_PAGE: 'last_picked_quran_page',
  LAST_PICKED_ASR_PAGE: 'last_picked_asr_page',
  MIGRATED_IDB_V3: 'migrated_to_idb_v3',
  APK_BANNER_DISMISSED: 'apkBannerDismissed',
  QIBLA_CAMERA: 'qiblaCamera',
  QIBLA_SPOTS: 'qiblaSpots'
} as const;

export const DEFAULTS: {
  COORDS: Coords;
  LOC_NAME: string;
  LANG: Lang;
  SETTINGS: AppSettings;
} = {
  COORDS: { lat: 41.0082, lng: 28.9784 },
  LOC_NAME: 'İstanbul',
  LANG: 'tr',
  SETTINGS: {
    methodId: 13,
    asrMethod: 0,
    offsets: { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
    kerahat: { ishraq: 45, istiwa: 45, isfirar: 45 },
    fontSize: 1.35,
    soundEnabled: true,
    vibrationEnabled: true,
    wakeLockEnabled: false,
    volumeButtonZikr: true,
    lockscreenVolumeKeys: true,
    floatingOpacity: 0.85,
    floatingColor: '#059669',
    floatingTextColor: '#FFFFFF',
    floatingTextOpacity: 1,
    floatingShape: 'halka',
    floatingVolumeKeys: true,
    zikrScreenMode: 'aod',
    autoZikrMode: true,
    reminders: { minutes: {}, vibrate: true, sound: 'ney', holyDays: 'off' },
    qibla: { auto: true, sun: true, shadow: true, map: true, last: 'compass' },
    watch: { bigDay: 'hijri', duha: false, tile: 'next', alarm: 'both', qibla: 'auto' }
  }
};

export class StorageService {
  static get<T>(key: string, fallback: T): T {
    try {
      const item = localStorage.getItem(key);
      if (item === null) return fallback;
      return JSON.parse(item) as T;
    } catch {
      return fallback;
    }
  }

  static getNullable<T>(key: string): T | null {
    try {
      const item = localStorage.getItem(key);
      if (item === null) return null;
      return JSON.parse(item) as T;
    } catch {
      return null;
    }
  }

  static set<T>(key: string, value: T): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota / private browsing errors safely
    }
  }

  static remove(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore
    }
  }
}

export function normalizeStoredTheme(raw: unknown): ThemeMode {
  if (raw === 'dark' || raw === true) return 'dark';
  if (raw === 'light' || raw === false) return 'light';
  return 'auto';
}

const REMINDER_KEYS: ReminderKey[] = ['fajr', 'sunrise', 'duha', 'dhuhr', 'asr', 'maghrib', 'isha'];
const REMINDER_SOUNDS: ReminderSound[] = ['ney', 'kanun', 'water', 'chime', 'system', 'none'];

function normalizeReminders(raw: Partial<ReminderSettings> | undefined): ReminderSettings {
  const minutes: ReminderSettings['minutes'] = {};
  for (const key of REMINDER_KEYS) {
    const value = raw?.minutes?.[key];
    if (typeof value === 'number' && value >= 0 && value <= 180) minutes[key] = Math.round(value);
  }
  const before = (value: unknown) =>
    typeof value === 'number' && value >= 0 && value <= 180 ? Math.round(value) : undefined;
  const suhoor = before(raw?.suhoor);
  const iftar = before(raw?.iftar);
  return {
    minutes,
    ...(suhoor !== undefined && { suhoor }),
    ...(iftar !== undefined && { iftar }),
    holyDays: raw?.holyDays === 'before' || raw?.holyDays === 'morning' ? raw.holyDays : 'off',
    vibrate: raw?.vibrate !== false,
    sound: REMINDER_SOUNDS.includes(raw?.sound as ReminderSound) ? (raw?.sound as ReminderSound) : 'ney'
  };
}

export const KERAHAT_MIN = 1;
export const KERAHAT_MAX = 120;

function normalizeKerahat(raw: Partial<KerahatMinutes> | undefined): KerahatMinutes {
  const minutes = (key: keyof KerahatMinutes) => {
    const value = raw?.[key];
    return typeof value === 'number' && value >= KERAHAT_MIN && value <= KERAHAT_MAX
      ? Math.round(value)
      : DEFAULTS.SETTINGS.kerahat[key];
  };
  return { ishraq: minutes('ishraq'), istiwa: minutes('istiwa'), isfirar: minutes('isfirar') };
}

const QIBLA_METHODS: QiblaMethod[] = ['compass', 'sun', 'shadow', 'map'];

function normalizeQibla(raw: Partial<QiblaSettings> | undefined): QiblaSettings {
  return {
    auto: raw?.auto !== false,
    sun: raw?.sun !== false,
    shadow: raw?.shadow !== false,
    map: raw?.map !== false,
    last: QIBLA_METHODS.includes(raw?.last as QiblaMethod) ? (raw?.last as QiblaMethod) : 'compass'
  };
}

function normalizeWatch(raw: Partial<WatchSettings> | undefined): WatchSettings {
  const one = <T extends string>(value: unknown, options: readonly T[]): T => (options.includes(value as T) ? (value as T) : options[0]);
  return {
    bigDay: one(raw?.bigDay, ['hijri', 'gregorian']),
    duha: raw?.duha === true,
    tile: one(raw?.tile, ['next', 'all']),
    alarm: one(raw?.alarm, ['both', 'vibrate', 'sound']),
    qibla: one(raw?.qibla, ['auto', 'sun', 'compass'])
  };
}

export function normalizeStoredSettings(raw: Partial<AppSettings> | null): AppSettings {
  const base = DEFAULTS.SETTINGS;
  if (!raw || typeof raw !== 'object') {
    return { ...base, offsets: { ...base.offsets }, kerahat: { ...base.kerahat }, reminders: normalizeReminders(undefined), qibla: normalizeQibla(undefined), watch: normalizeWatch(undefined) };
  }
  const methodId = [13, 3, 2, 5, 4, 1].includes(Number(raw.methodId))
    ? (Number(raw.methodId) as AppSettings['methodId'])
    : base.methodId;
  const asrMethod = raw.asrMethod === 1 ? 1 : 0;
  return {
    methodId,
    asrMethod,
    offsets: {
      fajr: Number(raw.offsets?.fajr) || 0,
      sunrise: Number(raw.offsets?.sunrise) || 0,
      dhuhr: Number(raw.offsets?.dhuhr) || 0,
      asr: Number(raw.offsets?.asr) || 0,
      maghrib: Number(raw.offsets?.maghrib) || 0,
      isha: Number(raw.offsets?.isha) || 0
    },
    kerahat: normalizeKerahat(raw.kerahat),
    fontSize: typeof raw.fontSize === 'number' ? Math.min(2.0, Math.max(0.8, raw.fontSize)) : base.fontSize,
    soundEnabled: typeof raw.soundEnabled === 'boolean' ? raw.soundEnabled : base.soundEnabled,
    vibrationEnabled: typeof raw.vibrationEnabled === 'boolean' ? raw.vibrationEnabled : base.vibrationEnabled,
    autoZikrMode: raw.autoZikrMode !== false,
    reminders: normalizeReminders(raw.reminders),
    qibla: normalizeQibla(raw.qibla),
    watch: normalizeWatch(raw.watch),
    wakeLockEnabled: typeof raw.wakeLockEnabled === 'boolean' ? raw.wakeLockEnabled : base.wakeLockEnabled,
    volumeButtonZikr:
      typeof raw.volumeButtonZikr === 'boolean' ? raw.volumeButtonZikr : base.volumeButtonZikr,
    lockscreenVolumeKeys:
      typeof raw.lockscreenVolumeKeys === 'boolean'
        ? raw.lockscreenVolumeKeys
        : base.lockscreenVolumeKeys,
    floatingOpacity:
      typeof raw.floatingOpacity === 'number'
        ? Math.min(1.0, Math.max(0, raw.floatingOpacity))
        : base.floatingOpacity,
    floatingColor:
      typeof raw.floatingColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.floatingColor)
        ? raw.floatingColor
        : base.floatingColor,
    floatingTextColor:
      typeof raw.floatingTextColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.floatingTextColor)
        ? raw.floatingTextColor
        : base.floatingTextColor,
    floatingTextOpacity:
      typeof raw.floatingTextOpacity === 'number'
        ? Math.min(1.0, Math.max(0.2, raw.floatingTextOpacity))
        : base.floatingTextOpacity,
    floatingShape:
      raw.floatingShape === 'hap' || raw.floatingShape === 'sade' || raw.floatingShape === 'halka'
        ? raw.floatingShape
        : base.floatingShape,
    floatingVolumeKeys:
      typeof raw.floatingVolumeKeys === 'boolean' ? raw.floatingVolumeKeys : base.floatingVolumeKeys,
    zikrScreenMode:
      raw.zikrScreenMode === 'black' || raw.zikrScreenMode === 'lock' || raw.zikrScreenMode === 'aod'
        ? raw.zikrScreenMode
        : base.zikrScreenMode
  };
}

/** Kayıtlı konum bozuksa null: vakitler hesaplanamaz ve uygulama boş kalırdı. */
export function normalizeCoords(raw: unknown): Coords | null {
  const { lat, lng } = (raw ?? {}) as Partial<Coords>;
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat!) <= 90 && Math.abs(lng!) <= 180
    ? { lat: lat!, lng: lng! }
    : null;
}

/** Kayıtlı yer. auto: yeri telefon buldu; elle seçilen şehir kendiliğinden değiştirilmez. */
export function savedPlace(): { coords: Coords; auto: boolean } | null {
  const raw = StorageService.getNullable<{ auto?: unknown }>(STORAGE_KEYS.COORDS);
  const coords = normalizeCoords(raw);
  return coords && { coords, auto: raw?.auto === true };
}

/** Yalnızca gününde işe yarayan kayıtlar (kalan süreler, işaretler, gönderilen bildirimler) birikmesin. */
const DAY_KEYS = /^(?:notif_sent_|checklist_|timer_|tasbeeh_read_page_)(?:.*_)?(\d{4}-\d{2}-\d{2})(?:_|$)/;

export function dropOldDayKeys(today: string): void {
  try {
    Object.keys(localStorage)
      .filter((key) => (DAY_KEYS.exec(key)?.[1] ?? today) < today)
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    // Ignore
  }
}

export function cleanupLegacyStorageKeys(): void {
  try {
    if (StorageService.get(STORAGE_KEYS.MIGRATED_IDB_V3, false)) return;
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (
        k &&
        (k.startsWith('page_') ||
          k.startsWith('prayer_calendar_') ||
          k.startsWith('zikr_data_') ||
          k === 'offlineQuranPool' ||
          k === 'offlinePoolLastUpdate' ||
          k === 'migrated_to_sw_v2')
      ) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
    StorageService.set(STORAGE_KEYS.MIGRATED_IDB_V3, true);
  } catch {
    // Ignore storage cleanup failures
  }
}
