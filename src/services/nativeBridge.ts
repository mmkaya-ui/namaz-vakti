import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export const ANDROID_APK_DOWNLOAD_URL = '/downloads/namaz-ve-zikir.apk';

export interface FloatingStateResult {
  running: boolean;
  count: number;
  opacity: number;
  color: string;
  hasPermission: boolean;
}

interface ZikrNativePluginInterface {
  setVolumeCaptureActive(options: { active: boolean }): Promise<void>;
  checkOverlayPermission(): Promise<{ granted: boolean }>;
  requestOverlayPermission(): Promise<void>;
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
  addListener(
    eventName: 'volumeKeyTap',
    listenerFunc: (data: { direction: 'up' | 'down' }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'floatingZikrChanged',
    listenerFunc: (data: { running: boolean; count: number }) => void
  ): Promise<PluginListenerHandle>;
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

export async function setVolumeCaptureActive(active: boolean): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await ZikrNative.setVolumeCaptureActive({ active });
  } catch {
    // Safe fallback
  }
}

export function addVolumeTapListener(
  callback: (direction: 'up' | 'down') => void
): () => void {
  if (!isNativeAndroid()) return () => {};
  let handle: PluginListenerHandle | null = null;
  let removed = false;

  void ZikrNative.addListener('volumeKeyTap', (data) => {
    if (!removed) callback(data.direction);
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
  if (!isNativeAndroid()) return () => {};
  let handle: PluginListenerHandle | null = null;
  let removed = false;

  void ZikrNative.addListener('floatingZikrChanged', (data) => {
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
