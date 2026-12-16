import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export const ANDROID_APK_DOWNLOAD_URL = '/downloads/namaz-ve-zikir.apk';
export const APK_VERSION_CHECK_URL = 'https://namazvezikir.app/downloads/version.json';

export interface NativeAppInfo {
  versionName: string;
  versionCode: number;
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

export interface FloatingStateResult {
  running: boolean;
  count: number;
  opacity: number;
  color: string;
  hasPermission: boolean;
}

export interface LockscreenQueueStep {
  title: string;
  target: number;
}

export interface LockscreenStateResult {
  running: boolean;
  mode: string;
  index: number;
  count: number;
  finished: boolean;
}

interface ZikrNativePluginInterface {
  setVolumeCaptureActive(options: { active: boolean }): Promise<void>;
  checkOverlayPermission(): Promise<{ granted: boolean }>;
  requestOverlayPermission(): Promise<void>;
  openAppDetailsSettings(): Promise<void>;
  startFloating(options: {
    opacity: number;
    color: string;
    vibrationEnabled: boolean;
    count?: number;
  }): Promise<{ running: boolean; count: number }>;
  updateFloatingConfig(options: {
    opacity?: number;
    color?: string;
    vibrationEnabled?: boolean;
    count?: number;
  }): Promise<{ running: boolean; count: number }>;
  stopFloating(): Promise<{ running: boolean }>;
  getFloatingState(): Promise<FloatingStateResult>;
  startLockscreenZikr(options: {
    mode: string;
    queue: LockscreenQueueStep[];
    index: number;
    count: number;
    finished: boolean;
    vibrationEnabled: boolean;
    volumeKeysEnabled: boolean;
    lang: string;
  }): Promise<LockscreenStateResult>;
  syncLockscreenZikr(options: {
    mode?: string;
    queue?: LockscreenQueueStep[];
    index?: number;
    count?: number;
    finished?: boolean;
    vibrationEnabled?: boolean;
    volumeKeysEnabled?: boolean;
    lang?: string;
  }): Promise<{ running: boolean }>;
  stopLockscreenZikr(): Promise<{ running: boolean }>;
  getLockscreenZikrState(): Promise<LockscreenStateResult>;
  getAppInfo(): Promise<NativeAppInfo>;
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

export async function startFloating(options: {
  opacity: number;
  color: string;
  vibrationEnabled: boolean;
  count?: number;
}): Promise<{ running: boolean; count: number }> {
  if (!isNativeAndroid()) return { running: false, count: 0 };
  return ZikrNative.startFloating(options);
}

export async function updateFloatingConfig(options: {
  opacity?: number;
  color?: string;
  vibrationEnabled?: boolean;
  count?: number;
}): Promise<{ running: boolean; count: number }> {
  if (!isNativeAndroid()) return { running: false, count: 0 };
  try {
    return await ZikrNative.updateFloatingConfig(options);
  } catch {
    return { running: false, count: 0 };
  }
}

export async function stopFloating(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await ZikrNative.stopFloating();
  } catch {
    // Ignore
  }
}

export async function getFloatingState(): Promise<FloatingStateResult | null> {
  if (!isNativeAndroid()) return null;
  try {
    return await ZikrNative.getFloatingState();
  } catch {
    return null;
  }
}

export function addFloatingChangeListener(
  callback: (state: { running: boolean; count: number }) => void
): () => void {
  return subscribeNativeEvent<{ running: boolean; count: number }>('floatingZikrChanged', callback);
}

export async function toggleFloatingWidget(options: {
  currentlyRunning: boolean;
  opacity: number;
  color: string;
  vibrationEnabled: boolean;
  permissionHint: string;
}): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  if (options.currentlyRunning) {
    await stopFloating();
    return false;
  }
  const granted = await checkOverlayPermission();
  if (!granted) {
    globalThis.alert?.(options.permissionHint);
    await requestOverlayPermission();
    return false;
  }
  const res = await startFloating({
    opacity: options.opacity,
    color: options.color,
    vibrationEnabled: options.vibrationEnabled
  });
  return res.running;
}

export async function startLockscreenZikr(options: {
  mode: string;
  queue: LockscreenQueueStep[];
  index: number;
  count: number;
  finished: boolean;
  vibrationEnabled: boolean;
  volumeKeysEnabled: boolean;
  lang: string;
}): Promise<LockscreenStateResult | null> {
  if (!isNativeAndroid()) return null;
  return ZikrNative.startLockscreenZikr(options);
}

export async function syncLockscreenZikr(options: {
  mode?: string;
  queue?: LockscreenQueueStep[];
  index?: number;
  count?: number;
  finished?: boolean;
  vibrationEnabled?: boolean;
  volumeKeysEnabled?: boolean;
  lang?: string;
}): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await ZikrNative.syncLockscreenZikr(options);
  } catch {
    // Ignore if service not running
  }
}

export async function stopLockscreenZikr(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await ZikrNative.stopLockscreenZikr();
  } catch {
    // Ignore
  }
}

export async function getLockscreenZikrState(): Promise<LockscreenStateResult | null> {
  if (!isNativeAndroid()) return null;
  try {
    return await ZikrNative.getLockscreenZikrState();
  } catch {
    return null;
  }
}

export function addLockscreenChangeListener(
  callback: (state: LockscreenStateResult) => void
): () => void {
  return subscribeNativeEvent<LockscreenStateResult>('lockscreenZikrChanged', callback);
}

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

  const res = await fetch(`${APK_VERSION_CHECK_URL}?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Version check failed: HTTP ${res.status}`);
  }
  const json: unknown = await res.json();
  return evaluateApkUpdate(local, json);
}
