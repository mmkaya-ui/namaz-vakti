import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { ReminderSettings, WatchSettings } from '@/types';

export const ANDROID_APK_DOWNLOAD_URL = '/downloads/namaz-ve-zikir.apk';
export const APK_VERSION_CHECK_URL = 'https://namazvezikir.app/downloads/version.json';

export interface NativeAppInfo {
  versionName: string;
  versionCode: number;
  /** play: Google Play sürümü; güncelleme oradan gelir. */
  store?: 'site' | 'play';
}

export interface RemoteApkVersionInfo {
  version: string;
  versionCode: number;
  apkUrl: string;
  notes?: Partial<Record<'tr' | 'en' | 'de', string>>;
}

export interface ApkDownloadProgress {
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
}

export interface AndroidUpdateCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  currentVersionCode: number;
  latestVersion: string;
  latestVersionCode: number;
  apkUrl: string;
  notes?: Partial<Record<'tr' | 'en' | 'de', string>>;
}

export type ZikrSurface = 'lock' | 'floating';
export type FloatingShape = 'halka' | 'hap' | 'sade';
export type ZikrScreenMode = 'aod' | 'black' | 'lock';

/** Android tarafına gönderilen bir zikir adımı. */
export interface NativeZikrStep {
  kind: string;
  id: string;
  title: string;
  arabic: string;
  target: number;
  minTarget: number;
  duration: number;
  skippable: boolean;
  savedCount: number;
  /** Süreli adımda bugün kalan saniye; hiç başlamadıysa -1. */
  savedRemaining: number;
}

export interface NativeSessionInput {
  mode: string;
  lang: string;
  date: string;
  index: number;
  count: number;
  finished: boolean;
  queue: NativeZikrStep[];
}

/** Yüzen sayaç, bildirim ve siyah ekranın ortak durumu. Hiç oturum açılmadıysa mode yoktur. */
export interface NativeSessionState {
  running: boolean;
  lockOn: boolean;
  floatingOn: boolean;
  floatingVolumeKeys: boolean;
  mode?: string;
  index?: number;
  count?: number;
  finished?: boolean;
  date?: string;
  /** Yalnızca Android tarafındaki değişikliklerde artar. */
  rev?: number;
  /** Android tarafında, uygulamanın henüz kaydetmediği değişiklik var. */
  dirty?: boolean;
  steps?: { id: string; count: number; remaining: number }[];
  /** syncSession cevabı: gönderilen durum kabul edildi mi? */
  applied?: boolean;
}

export interface NativeZikrSettings {
  shape: FloatingShape;
  bgColor: string;
  bgOpacity: number;
  textColor: string;
  textOpacity: number;
  vibration: boolean;
  floatingVolumeKeys: boolean;
  lockVolumeKeys: boolean;
  screenMode: ZikrScreenMode;
}

export interface DeviceStatus {
  sdk: number;
  release: string;
  model: string;
  overlay: boolean;
  notifications: boolean;
  exactAlarm: boolean;
  liveSupported: boolean;
  liveAllowed: boolean;
  livePromoted: boolean;
  volumeScreenOn: number;
  volumeScreenOff: number;
}

export interface NativeWidgetData {
  days: number[][];
  /** Saatteki kıble için. */
  lat: number;
  lng: number;
  location: string;
  lang: string;
  names: Record<string, string>;
  until: Record<string, string>;
  duha: string;
  since: string;
  calendar: NativeCalendar;
  surahs: string[];
}

export interface NativeCalendar {
  /** [başlangıç günü, uzunluk, hicri yıl, hicri ay]. Günler 1 Ocak 1970'ten sayılır. */
  months: number[][];
  names: string[];
  /** d: gün, s: kaç gün sürdüğü, n: ad, w: ne zaman, l / l1: kalan gün cümlesi, t0 / t1: bugün / yarın cümlesi. */
  events: { d: number; s: number; id: string; n: string; w: string; l: string; l1: string; t0: string; t1: string }[];
  monthsLong: string[];
  monthsShort: string[];
  /** Pazartesi ile başlar. */
  weekdaysLong: string[];
  weekdaysShort: string[];
}

export type WidgetType = 'prayer' | 'next' | 'ayah' | 'tasks' | 'ramadan' | 'calendar' | 'clock';

/** Ana ekranda duran bir widget. Boyut dp, bgOpacity 0..1. */
export interface PlacedWidget {
  id: number;
  type: WidgetType;
  width: number;
  height: number;
  bg: string;
  bgOpacity: number;
  text: string;
}

export interface NativeTasksState {
  date: string;
  checked: number[];
  rev: number;
  dirty: boolean;
}

export interface NativeLocation {
  lat?: number;
  lng?: number;
  /** Hata payı (metre); bilinmiyorsa yok. */
  accuracy?: number;
  problem?: 'denied' | 'off' | 'timeout';
}

/** Telefonun duruşu, dördey (x, y, z, w). abs manyetik kuzeye göre, rel yalnızca jiroskopla. Bilinmeyen değer -1. */
export interface NativeOrientation {
  abs?: number[];
  rel?: number[];
  error: number;
  field: number;
  /** Alanın aşağı parçası (mikrotesla); bilinmiyorsa yok. */
  down?: number;
  /** Duruşun ölçüldüğü an (Unix, ms). */
  at?: number;
  run: number;
}

/** Bir tur dönerek ayarın gidişi. Bitince north ve error gelir (derece). */
export interface NativeTurn {
  progress: number;
  north?: number;
  error?: number;
  run: number;
}

/** Arka kamera. focal: odak uzaklığı / uzun kenar. x, y: merceğin ortası, telefonun sağına ve yukarısına (odak uzaklığına oranla). */
export interface NativeLens {
  focal: number;
  x: number;
  y: number;
  /** Değerler üreticinin ölçümünden geliyorsa true. */
  exact: boolean;
}

/** name: bağlı saatin adı, yoksa boş. app: uygulama o saatte yüklü. */
export interface WatchStatus {
  name: string;
  app: boolean;
}

export interface LaunchTarget {
  tab?: string;
  mode?: string;
  page?: number;
}

interface ZikrNativePluginInterface {
  setVolumeCaptureActive(options: { active: boolean }): Promise<void>;
  checkOverlayPermission(): Promise<{ granted: boolean }>;
  requestOverlayPermission(): Promise<void>;
  openAppDetailsSettings(): Promise<void>;
  getLocation(options: { ask: boolean }): Promise<NativeLocation>;
  openLocationSettings(): Promise<void>;
  startOrientation(): Promise<{ compass: boolean; turn?: boolean; lens?: NativeLens }>;
  measureTurn(options: { on: boolean; horizontal?: number; down?: number }): Promise<void>;
  stopOrientation(): Promise<void>;
  startSession(
    options: NativeSessionInput & { surface: ZikrSurface; settings: NativeZikrSettings }
  ): Promise<NativeSessionState>;
  syncSession(options: NativeSessionInput & { baseRev: number }): Promise<NativeSessionState>;
  updateZikrSettings(options: NativeZikrSettings): Promise<NativeSessionState>;
  stopSurface(options: { surface: ZikrSurface }): Promise<NativeSessionState>;
  getSession(): Promise<NativeSessionState>;
  ackSession(options: { rev: number }): Promise<void>;
  openZikrScreen(): Promise<void>;
  zikrPageOpened(): Promise<void>;
  getDeviceStatus(): Promise<DeviceStatus>;
  openLiveUpdateSettings(): Promise<void>;
  setWidgetData(options: NativeWidgetData): Promise<void>;
  setReminders(options: ReminderSettings): Promise<void>;
  setWatchSettings(options: WatchSettings): Promise<void>;
  getWatchStatus(): Promise<WatchStatus>;
  testReminder(): Promise<void>;
  requestNotifications(): Promise<{ granted: boolean }>;
  /** Tasarım ekranı: type ile yeni widget, id ile ana ekrandaki widget. */
  designWidget(options: { type: WidgetType } | { id: number }): Promise<void>;
  listWidgets(): Promise<{ widgets: PlacedWidget[] }>;
  setTasks(options: {
    date: string;
    items: { text: string; arabic: string }[];
    checked: number[];
    baseRev: number;
  }): Promise<NativeTasksState>;
  getTasks(): Promise<NativeTasksState>;
  ackTasks(options: { rev: number }): Promise<void>;
  getLaunchTarget(): Promise<LaunchTarget>;
  saveTextFile(options: { name: string; text: string }): Promise<{ saved: boolean }>;
  openTextFile(): Promise<{ text?: string }>;
  exportWidgetDesigns(): Promise<{ designs: Record<string, Record<string, unknown>> }>;
  importWidgetDesigns(options: { designs: Record<string, Record<string, unknown>> }): Promise<void>;
  getAppInfo(): Promise<NativeAppInfo>;
  setDarkTheme(options: { dark: boolean }): Promise<void>;
  canRequestPackageInstalls(): Promise<{ granted: boolean }>;
  openUnknownAppSourcesSettings(): Promise<void>;
  downloadAndInstallApk(options: { url: string }): Promise<{ started: boolean }>;
  addListener<T>(eventName: string, listenerFunc: (data: T) => void): Promise<PluginListenerHandle>;
}

const ZikrNative = registerPlugin<ZikrNativePluginInterface>('ZikrNative');

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function isAndroidWebVisitor(): boolean {
  if (isNativeAndroid()) return false;
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent);
}

function subscribeNativeEvent<T>(eventName: string, callback: (data: T) => void): () => void {
  if (!isNativeAndroid()) return () => {};
  let handle: PluginListenerHandle | null = null;
  let removed = false;

  void ZikrNative.addListener<T>(eventName, (data) => {
    if (!removed) callback(data);
  })
    .then((h) => {
      if (removed) {
        void h.remove();
      } else {
        handle = h;
      }
    })
    .catch(() => {});

  return () => {
    removed = true;
    if (handle) void handle.remove();
  };
}

export async function setVolumeCaptureActive(active: boolean): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await ZikrNative.setVolumeCaptureActive({ active });
  } catch {
    // Safe fallback
  }
}

export function addVolumeTapListener(callback: (direction: 'up' | 'down') => void): () => void {
  return subscribeNativeEvent<{ direction: 'up' | 'down' }>('volumeKeyTap', (data) =>
    callback(data.direction)
  );
}

export async function checkOverlayPermission(): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const res = await ZikrNative.checkOverlayPermission();
    return Boolean(res.granted);
  } catch {
    return false;
  }
}

export async function requestOverlayPermission(): Promise<void> {
  if (!isNativeAndroid()) return;
  await ZikrNative.requestOverlayPermission();
}

export async function openAppDetailsSettings(): Promise<void> {
  if (!isNativeAndroid()) return;
  await ZikrNative.openAppDetailsSettings();
}

/** Yeni yöntemler 3.2.0 APK'sıyla geldi; hata olursa uygulama ekranı çalışmayı sürdürür. */
async function quietly<T>(work: () => Promise<T>): Promise<T | null> {
  if (!isNativeAndroid()) return null;
  try {
    return await work();
  } catch {
    return null;
  }
}

// ---- Konum ------------------------------------------------------------------

/** ask: izin yoksa sorar; false ise sormadan "denied" döner. */
export const getNativeLocation = (ask: boolean) => quietly(() => ZikrNative.getLocation({ ask }));

/** Telefonun konumu açıp kapatma ekranı. */
export const openLocationSettings = () => quietly(() => ZikrNative.openLocationSettings());

// ---- Kıble ------------------------------------------------------------------

export const startOrientation = () => quietly(() => ZikrNative.startOrientation());

export const stopOrientation = () => quietly(() => ZikrNative.stopOrientation());

/** Bir tur dönerek ayarı başlatır ya da bırakır. Beklenen yatay ve aşağı alan mikrotesladır. */
export const measureTurn = (on: boolean, field?: { horizontal: number; down: number }) =>
  quietly(() => ZikrNative.measureTurn({ on, horizontal: field?.horizontal, down: field?.down }));

export function addTurnListener(callback: (turn: NativeTurn) => void): () => void {
  return subscribeNativeEvent<NativeTurn>('turn', callback);
}

export function addOrientationListener(callback: (orientation: NativeOrientation) => void): () => void {
  return subscribeNativeEvent<NativeOrientation>('orientation', callback);
}

// ---- Zikir oturumu ----------------------------------------------------------

/** İzin verilmezse hata fırlatır; çağıran ekran açıklama gösterir. */
export async function startSession(
  surface: ZikrSurface,
  session: NativeSessionInput,
  settings: NativeZikrSettings
): Promise<NativeSessionState | null> {
  if (!isNativeAndroid()) return null;
  return ZikrNative.startSession({ ...session, surface, settings });
}

export const syncSession = (session: NativeSessionInput, baseRev: number) =>
  quietly(() => ZikrNative.syncSession({ ...session, baseRev }));

export const updateZikrSettings = (settings: NativeZikrSettings) =>
  quietly(() => ZikrNative.updateZikrSettings(settings));

export const stopSurface = (surface: ZikrSurface) =>
  quietly(() => ZikrNative.stopSurface({ surface }));

export const getSession = () => quietly(() => ZikrNative.getSession());

export const ackSession = (rev: number) => quietly(() => ZikrNative.ackSession({ rev }));

export const openZikrScreen = () => quietly(() => ZikrNative.openZikrScreen());

export function addSessionListener(callback: (state: NativeSessionState) => void): () => void {
  return subscribeNativeEvent<NativeSessionState>('sessionChanged', callback);
}

// ---- Telefon durumu ---------------------------------------------------------

export const getDeviceStatus = () => quietly(() => ZikrNative.getDeviceStatus());

export const openLiveUpdateSettings = () => quietly(() => ZikrNative.openLiveUpdateSettings());

// ---- Widget'lar -------------------------------------------------------------

export const setWidgetData = (data: NativeWidgetData) =>
  quietly(() => ZikrNative.setWidgetData(data));

export const setReminders = (reminders: ReminderSettings) => quietly(() => ZikrNative.setReminders(reminders));

export const setWatchSettings = (settings: WatchSettings) => quietly(() => ZikrNative.setWatchSettings(settings));

export const getWatchStatus = () => quietly(() => ZikrNative.getWatchStatus());

/** Tesbihat sayfasına girildi; "Kapat" ile kapatılan siyah ekran yeniden görünebilir. */
export const zikrPageOpened = () => quietly(() => ZikrNative.zikrPageOpened());

export const testReminder = () => quietly(() => ZikrNative.testReminder());

/** İzin verilmemişse sorar; bildirimler açıksa true döner. */
export async function requestNotificationPermission(): Promise<boolean> {
  return (await quietly(() => ZikrNative.requestNotifications()))?.granted ?? false;
}

export const designNewWidget = (type: WidgetType) => quietly(() => ZikrNative.designWidget({ type }));

export const editWidget = (id: number) => quietly(() => ZikrNative.designWidget({ id }));

export async function listWidgets(): Promise<PlacedWidget[]> {
  const res = await quietly(() => ZikrNative.listWidgets());
  return res?.widgets ?? [];
}

export const setNativeTasks = (options: {
  date: string;
  items: { text: string; arabic: string }[];
  checked: number[];
  baseRev: number;
}) => quietly(() => ZikrNative.setTasks(options));

export const getNativeTasks = () => quietly(() => ZikrNative.getTasks());

export const ackNativeTasks = (rev: number) => quietly(() => ZikrNative.ackTasks({ rev }));

export function addTasksListener(callback: (state: NativeTasksState) => void): () => void {
  return subscribeNativeEvent<NativeTasksState>('tasksChanged', callback);
}

// ---- Yedekleme --------------------------------------------------------------

/** Telefonun "Kaydet" penceresini açar. Kullanıcı vazgeçerse false; yazılamazsa hata fırlatır. */
export async function saveTextFile(name: string, text: string): Promise<boolean> {
  return (await ZikrNative.saveTextFile({ name, text })).saved;
}

/** Telefonun dosya penceresini açar. Kullanıcı vazgeçerse null. */
export async function openTextFile(): Promise<string | null> {
  return (await ZikrNative.openTextFile()).text ?? null;
}

export async function exportWidgetDesigns(): Promise<Record<string, Record<string, unknown>> | null> {
  return (await quietly(() => ZikrNative.exportWidgetDesigns()))?.designs ?? null;
}

export const importWidgetDesigns = (designs: Record<string, Record<string, unknown>>) =>
  quietly(() => ZikrNative.importWidgetDesigns({ designs }));

export const getLaunchTarget = () => quietly(() => ZikrNative.getLaunchTarget());

export function addLaunchTargetListener(callback: () => void): () => void {
  return subscribeNativeEvent<unknown>('launchTarget', callback);
}

/** Durum ve gezinme çubukları uygulamanın temasına uysun. */
export const setDarkTheme = (dark: boolean) => quietly(() => ZikrNative.setDarkTheme({ dark }));

export async function getNativeAppInfo(): Promise<NativeAppInfo | null> {
  if (!isNativeAndroid()) return null;
  try {
    return await ZikrNative.getAppInfo();
  } catch {
    return null;
  }
}

export async function canRequestPackageInstalls(): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const res = await ZikrNative.canRequestPackageInstalls();
    return Boolean(res.granted);
  } catch {
    return false;
  }
}

export async function openUnknownAppSourcesSettings(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await ZikrNative.openUnknownAppSourcesSettings();
  } catch {
    // Safe fallback
  }
}

export async function downloadAndInstallApk(url: string): Promise<{ started: boolean }> {
  if (!isNativeAndroid()) return { started: false };
  return ZikrNative.downloadAndInstallApk({ url });
}

export function addApkDownloadProgressListener(
  callback: (progress: ApkDownloadProgress) => void
): () => void {
  return subscribeNativeEvent<ApkDownloadProgress>('apkDownloadProgress', callback);
}

const ALLOWED_APK_URL_PREFIX = 'https://namazvezikir.app/';

export function evaluateApkUpdate(
  local: NativeAppInfo,
  remote: unknown
): AndroidUpdateCheckResult | null {
  if (!remote || typeof remote !== 'object') return null;
  const candidate = remote as Record<string, unknown>;

  if (typeof candidate.version !== 'string' || !candidate.version.trim()) return null;
  if (
    typeof candidate.versionCode !== 'number' ||
    !Number.isInteger(candidate.versionCode) ||
    candidate.versionCode <= 0
  ) {
    return null;
  }
  if (
    typeof candidate.apkUrl !== 'string' ||
    !candidate.apkUrl.startsWith(ALLOWED_APK_URL_PREFIX)
  ) {
    return null;
  }

  let notes: Partial<Record<'tr' | 'en' | 'de', string>> | undefined;
  if (candidate.notes && typeof candidate.notes === 'object') {
    const rawNotes = candidate.notes as Record<string, unknown>;
    notes = {};
    if (typeof rawNotes.tr === 'string') notes.tr = rawNotes.tr;
    if (typeof rawNotes.en === 'string') notes.en = rawNotes.en;
    if (typeof rawNotes.de === 'string') notes.de = rawNotes.de;
  }

  return {
    hasUpdate: candidate.versionCode > local.versionCode,
    currentVersion: local.versionName,
    currentVersionCode: local.versionCode,
    latestVersion: candidate.version.trim(),
    latestVersionCode: candidate.versionCode,
    apkUrl: candidate.apkUrl,
    notes
  };
}

export async function checkForAndroidAppUpdate(): Promise<AndroidUpdateCheckResult | null> {
  if (!isNativeAndroid()) return null;
  const local = await getNativeAppInfo();
  if (!local) return null;

  const res = await fetch(`${APK_VERSION_CHECK_URL}?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout?.(15_000) });
  if (!res.ok) {
    throw new Error(`Version check failed: HTTP ${res.status}`);
  }
  const json: unknown = await res.json();
  return evaluateApkUpdate(local, json);
}
