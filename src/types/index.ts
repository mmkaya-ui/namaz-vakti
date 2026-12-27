export type Lang = 'tr' | 'en' | 'de';

export type ThemeMode = 'light' | 'dark' | 'auto';

export type AsrMethod = 0 | 1;

export type CalcMethodId = 13 | 3 | 2 | 5 | 4 | 1;

export type PrayerKey = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export type TimeOffsets = Record<PrayerKey, number>;

/** Kerahat vakitlerinin dakikası: güneşten sonra, öğleden önce, akşamdan önce. */
export interface KerahatMinutes {
  ishraq: number;
  istiwa: number;
  isfirar: number;
}

/** Hatırlatma kurulabilen vakitler: altı vakit ve kuşluk. */
export type ReminderKey = PrayerKey | 'duha';

export type ReminderSound = 'ney' | 'kanun' | 'water' | 'chime' | 'system' | 'none';

export interface ReminderSettings {
  /** Yalnızca açık olan vakitler; değer kaç dakika önce (0: vakit girince). */
  minutes: Partial<Record<ReminderKey, number>>;
  vibrate: boolean;
  sound: ReminderSound;
  /** Yalnızca Ramazan'da: imsaktan ve akşamdan kaç dakika önce. Yoksa kapalı. */
  suhoor?: number;
  iftar?: number;
  /** Kandiller, Ramazan ve bayramlar: bir gün önce akşam veya o günün sabahı. */
  holyDays: 'off' | 'before' | 'morning';
}

export type QiblaMethod = 'compass' | 'sun' | 'shadow' | 'map';

/** Kıble ekranı: açık yöntemler. Pusula hep açıktır. */
export interface QiblaSettings {
  /** Açılınca koşula göre en hassası; kapalıysa en son kullanılan yöntem gelir. */
  auto: boolean;
  sun: boolean;
  shadow: boolean;
  map: boolean;
  last: QiblaMethod;
}

/** Saat uygulamasının telefondan seçilen yanları. Kadranın görünümü ve rengi saatte seçilir. */
export interface WatchSettings {
  /** Takvimde büyük yazılan gün; öbürü altında küçük durur. */
  bigDay: 'hijri' | 'gregorian';
  duha: boolean;
  tile: 'next' | 'all';
  alarm: 'both' | 'vibrate' | 'sound';
  qibla: 'auto' | 'sun' | 'compass';
}

export interface AppSettings {
  methodId: CalcMethodId;
  asrMethod: AsrMethod;
  offsets: TimeOffsets;
  kerahat: KerahatMinutes;
  fontSize: number;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  wakeLockEnabled: boolean;
  volumeButtonZikr: boolean;
  lockscreenVolumeKeys: boolean;
  /** Yüzen sayacın yalnızca arka planının opaklığı (0..1). */
  floatingOpacity: number;
  floatingColor: string;
  floatingTextColor: string;
  floatingTextOpacity: number;
  floatingShape: 'halka' | 'hap' | 'sade';
  floatingVolumeKeys: boolean;
  /** Ekran kapalıyken: her zaman açık ekran, siyah ekran veya yalnızca kilit ekranı. */
  zikrScreenMode: 'aod' | 'black' | 'lock';
  /** Tesbihat sayfasına geçince günün vaktine uyan liste açılır. */
  autoZikrMode: boolean;
  reminders: ReminderSettings;
  qibla: QiblaSettings;
  watch: WatchSettings;
}

export interface Coords {
  lat: number;
  lng: number;
}

export interface NominatimResult {
  lat: string;
  lon: string;
  display_name: string;
  address?: {
    city?: string;
    town?: string;
    district?: string;
    county?: string;
    state?: string;
  };
}

export interface ComputedPrayerTimes {
  dateKey: string;
  times: Record<PrayerKey, Date>;
  tomorrowFajr: Date;
  yesterdayMaghrib: Date;
  kerahat: {
    ishraqEnd: Date;
    istiwaStart: Date;
    isfirarStart: Date;
  };
}

export type ZikrMode = 'morning' | 'ikindi' | 'night' | 'ek' | 'personal';

export type SpecialReadingType =
  | 'kehf_first_10'
  | 'kehf_last_10'
  | 'qaf_first_10'
  | 'qaf_last_10'
  | 'amenarresulu';

export interface ChecklistItem {
  id: string;
  text: string;
  sub?: string;
  arabic?: string;
}

export interface CustomZikr {
  id: string;
  title: string;
  type: 'standard' | 'infinite' | 'timer' | 'min_timer';
  target: number;
  duration: number;
  minTarget: number;
  text: string;
  arabic?: string;
}

export type ZikrItem =
  | {
      kind: 'standard';
      id?: string;
      title: string;
      text?: string;
      arabic?: string;
      target: number;
      skippable?: boolean;
      isCustom?: boolean;
    }
  | {
      kind: 'timer';
      id: string;
      title: string;
      text?: string;
      arabic?: string;
      duration: number;
      isCustom?: boolean;
    }
  | {
      kind: 'infinite';
      id?: string;
      title: string;
      text?: string;
      arabic?: string;
      minTarget?: number;
      isCustom?: boolean;
    }
  | {
      kind: 'min_timer';
      id: string;
      title: string;
      text?: string;
      arabic?: string;
      duration: number;
      minTarget: number;
      isCustom?: boolean;
    }
  | {
      kind: 'reading_special';
      id: SpecialReadingType;
      title: string;
      target: number;
      readingType: SpecialReadingType;
    }
  | {
      kind: 'reading_page';
      id: 'random15';
      title: string;
      target: 1;
    }
  | {
      kind: 'checklist';
      id: 'ek_tasks';
      title: string;
      list: ChecklistItem[];
    };

export interface QuranAyah {
  arabic: string;
  trans: string;
  text: string;
  info: string;
  surahNumber: number;
  numberInSurah: number;
}

export interface SpecialAyah {
  arabic: string;
  trans: string;
  mean: string;
  number: number;
}

export interface StoredAyahEntry {
  numberInSurah: number;
  surahNumber: number;
  text: string;
}

export interface EditionStatus {
  edition: string;
  downloadedAt: number;
  pageCount: number;
  isFull: boolean;
}
