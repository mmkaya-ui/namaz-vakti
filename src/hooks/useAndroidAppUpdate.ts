import { useEffect, useSyncExternalStore } from 'react';
import {
  addApkDownloadProgressListener,
  canRequestPackageInstalls,
  checkForAndroidAppUpdate,
  downloadAndInstallApk,
  getNativeAppInfo,
  isNativeAndroid,
  openUnknownAppSourcesSettings,
  type AndroidUpdateCheckResult
} from '@/services/nativeBridge';

export type AndroidUpdateStatus =
  | 'idle'
  | 'checking'
  | 'up_to_date'
  | 'available'
  | 'downloading'
  | 'permission_needed'
  /** Google Play sürümü: denetim de kurulum da Play'indir. */
  | 'store'
  | 'error';

export interface AndroidUpdateState {
  updateInfo: AndroidUpdateCheckResult | null;
  status: AndroidUpdateStatus;
  errorKind: 'check' | 'install' | null;
  progress: number;
  dismissed: boolean;
}

let state: AndroidUpdateState = {
  updateInfo: null,
  status: 'idle',
  errorKind: null,
  progress: 0,
  dismissed: false
};

let autoChecked = false;
let watchingPermissionReturn = false;
const listeners = new Set<() => void>();

function setState(patch: Partial<AndroidUpdateState>) {
  state = { ...state, ...patch };
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): AndroidUpdateState {
  return state;
}

export async function checkForUpdates(
  manual = false
): Promise<'available' | 'up_to_date' | 'offline' | 'error'> {
  if (!isNativeAndroid() || state.status === 'store') return 'up_to_date';
  if ((await getNativeAppInfo())?.store === 'play') {
    setState({ status: 'store', errorKind: null });
    return 'up_to_date';
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 'offline';
  if (state.status === 'checking' || state.status === 'downloading') {
    return state.updateInfo?.hasUpdate ? 'available' : 'up_to_date';
  }

  setState({ status: 'checking', errorKind: null });
  try {
    const result = await checkForAndroidAppUpdate();
    if (!result) {
      setState(manual ? { status: 'error', errorKind: 'check' } : { status: 'idle', errorKind: null });
      return 'error';
    }
    if (result.hasUpdate) {
      setState({
        updateInfo: result,
        status: 'available',
        errorKind: null,
        dismissed: false
      });
      return 'available';
    } else {
      setState({
        updateInfo: result,
        status: 'up_to_date',
        errorKind: null
      });
      return 'up_to_date';
    }
  } catch {
    setState(manual ? { status: 'error', errorKind: 'check' } : { status: 'idle', errorKind: null });
    return 'error';
  }
}

function watchPermissionReturn() {
  if (typeof document === 'undefined' || watchingPermissionReturn) return;
  watchingPermissionReturn = true;
  const onVis = () => {
    if (document.visibilityState !== 'visible') return;
    watchingPermissionReturn = false;
    document.removeEventListener('visibilitychange', onVis);
    void canRequestPackageInstalls().then((granted) => {
      if (granted && state.updateInfo?.hasUpdate) {
        setState({ status: 'available', errorKind: null });
      }
    });
  };
  document.addEventListener('visibilitychange', onVis);
}

export async function startUpdate(): Promise<void> {
  if (!isNativeAndroid() || !state.updateInfo || state.status === 'downloading') return;

  const granted = await canRequestPackageInstalls();
  if (!granted) {
    setState({ status: 'permission_needed', errorKind: null, dismissed: false });
    watchPermissionReturn();
    await openUnknownAppSourcesSettings();
    return;
  }

  setState({ status: 'downloading', errorKind: null, progress: 0 });
  const unsubProgress = addApkDownloadProgressListener((p) => {
    setState({ progress: Math.max(0, Math.min(100, p.percent)) });
  });

  try {
    await downloadAndInstallApk(state.updateInfo.apkUrl);
    setState({ progress: 100, status: 'available', errorKind: null });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('INSTALL_PERMISSION_REQUIRED')) {
      setState({ status: 'permission_needed', errorKind: null });
      watchPermissionReturn();
      await openUnknownAppSourcesSettings();
    } else {
      setState({ status: 'error', errorKind: 'install' });
    }
  } finally {
    unsubProgress();
  }
}

export async function openInstallPermissionSettings(): Promise<void> {
  watchPermissionReturn();
  await openUnknownAppSourcesSettings();
}

export function dismissUpdateToast(): void {
  if (state.status === 'downloading') return;
  setState({ dismissed: true });
}

export function useAndroidAppUpdate() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot);

  useEffect(() => {
    if (!isNativeAndroid() || autoChecked) return;
    autoChecked = true;
    void checkForUpdates(false);
  }, []);

  return {
    ...snapshot,
    checkForUpdates,
    startUpdate,
    openInstallPermissionSettings,
    dismiss: dismissUpdateToast
  };
}
