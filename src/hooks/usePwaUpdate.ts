import { useEffect, useSyncExternalStore } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

export type PwaCheckStatus =
  | 'idle'
  | 'checking'
  | 'up_to_date'
  | 'update_ready'
  | 'offline'
  | 'unsupported';

export interface PwaUpdateStoreState {
  needRefresh: boolean;
  checkStatus: PwaCheckStatus;
}

let storeState: PwaUpdateStoreState = {
  needRefresh: false,
  checkStatus: 'idle'
};

let savedRegistration: ServiceWorkerRegistration | null = null;
let applyUpdateFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let setNeedRefreshFn: ((val: boolean) => void) | null = null;
let lastVisibilityCheckAt = 0;

const listeners = new Set<() => void>();

function setStoreState(patch: Partial<PwaUpdateStoreState>) {
  storeState = { ...storeState, ...patch };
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

function getSnapshot(): PwaUpdateStoreState {
  return storeState;
}

function waitForInstallingWorker(
  worker: ServiceWorker,
  timeoutMs = 4000
): Promise<void> {
  if (worker.state === 'installed' || worker.state === 'redundant') {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      worker.removeEventListener('statechange', onStateChange);
      resolve();
    };
    const onStateChange = () => {
      if (worker.state === 'installed' || worker.state === 'redundant') {
        finish();
      }
    };
    const timer = window.setTimeout(finish, timeoutMs);
    worker.addEventListener('statechange', onStateChange);
  });
}

export async function checkForPwaUpdate(): Promise<
  'update_ready' | 'up_to_date' | 'offline' | 'unsupported'
> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    setStoreState({ checkStatus: 'offline' });
    return 'offline';
  }
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    setStoreState({ checkStatus: 'unsupported' });
    return 'unsupported';
  }

  setStoreState({ checkStatus: 'checking' });
  try {
    const reg =
      savedRegistration ?? (await navigator.serviceWorker.getRegistration()) ?? null;
    if (!reg) {
      setStoreState({ checkStatus: 'unsupported' });
      return 'unsupported';
    }
    savedRegistration = reg;

    await reg.update();

    if (reg.installing) {
      await waitForInstallingWorker(reg.installing);
    }

    const hasWaiting = Boolean(reg.waiting) || storeState.needRefresh;
    if (hasWaiting) {
      setNeedRefreshFn?.(true);
      setStoreState({ needRefresh: true, checkStatus: 'update_ready' });
      return 'update_ready';
    }

    setStoreState({ checkStatus: 'up_to_date' });
    return 'up_to_date';
  } catch {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setStoreState({ checkStatus: 'offline' });
      return 'offline';
    }
    setStoreState({ checkStatus: 'up_to_date' });
    return 'up_to_date';
  }
}

export function applyPwaUpdate() {
  if (applyUpdateFn) {
    void applyUpdateFn(true);
  } else {
    window.location.reload();
  }
}

export function dismissPwaUpdate() {
  setNeedRefreshFn?.(false);
  setStoreState({ needRefresh: false });
}

export function usePwaUpdate() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        savedRegistration = registration;
        window.setInterval(() => {
          void registration.update();
        }, 60 * 60 * 1000);
      }
    }
  });

  useEffect(() => {
    setNeedRefreshFn = setNeedRefresh;
    applyUpdateFn = updateServiceWorker;
  }, [setNeedRefresh, updateServiceWorker]);

  useEffect(() => {
    setStoreState({
      needRefresh,
      checkStatus: needRefresh ? 'update_ready' : storeState.checkStatus
    });
  }, [needRefresh]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const now = Date.now();
      if (now - lastVisibilityCheckAt < 60_000) return;
      lastVisibilityCheckAt = now;

      if (savedRegistration) {
        void savedRegistration.update();
      } else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        void navigator.serviceWorker.getRegistration().then((reg) => {
          if (reg) {
            savedRegistration = reg;
            void reg.update();
          }
        });
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const snapshot = useSyncExternalStore(subscribe, getSnapshot);

  return {
    needRefresh: snapshot.needRefresh,
    checkStatus: snapshot.checkStatus,
    applyUpdate: applyPwaUpdate,
    close: dismissPwaUpdate
  };
}

export function usePwaUpdateState() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot);

  return {
    needRefresh: snapshot.needRefresh,
    checkStatus: snapshot.checkStatus,
    checkForPwaUpdate,
    applyUpdate: applyPwaUpdate,
    close: dismissPwaUpdate
  };
}
