import {
  ackSession,
  type NativeSessionState,
  type NativeZikrSettings,
  type ZikrSurface
} from '@/services/nativeBridge';
import { StorageService } from '@/services/storage';
import { personalProgressKey, timerKey } from '@/services/zikrList';
import type { AppSettings } from '@/types';
import { getLocalDateKey } from '@/utils/date';

/** Listeye bağlı olmayan düz sayaç; "ek" sekmesinde ve boş kişisel listede açılır. */
export const FREE_MODE = 'free';

export function toNativeSettings(settings: AppSettings): NativeZikrSettings {
  return {
    shape: settings.floatingShape,
    bgColor: settings.floatingColor,
    bgOpacity: settings.floatingOpacity,
    textColor: settings.floatingTextColor,
    textOpacity: settings.floatingTextOpacity,
    vibration: settings.vibrationEnabled,
    floatingVolumeKeys: settings.floatingVolumeKeys,
    lockVolumeKeys: settings.lockscreenVolumeKeys,
    screenMode: settings.zikrScreenMode
  };
}

/** Bugüne ait ve uygulamanın henüz bilmediği bir ilerleme mi? */
function hasUnsavedProgress(state: NativeSessionState): boolean {
  return Boolean(state.mode) && state.dirty === true && state.date === getLocalDateKey();
}

/**
 * Kilit ekranında veya yüzen sayaçta çekilenleri uygulamanın kaydına yazar. Hangi sekme açık
 * olursa olsun çalışır. Başka güne ait veya zaten bilinen durum kayda dokunmaz.
 */
export function persistNativeSession(state: NativeSessionState): boolean {
  if (!hasUnsavedProgress(state)) return false;
  const date = state.date as string;
  const { mode, index = 0, count = 0, finished = false, steps = [] } = state;

  for (const step of steps) {
    if (step.remaining >= 0) StorageService.set(timerKey(step.id, date), step.remaining);
  }
  if (mode === 'personal') {
    for (const step of steps) {
      StorageService.set(personalProgressKey(step.id), { date, cnt: step.count });
    }
  } else if (mode !== FREE_MODE) {
    if (finished) {
      StorageService.set(`tasbeeh_status_${mode}`, { date, finished: true });
      StorageService.remove(`tasbeeh_progress_${mode}`);
    } else {
      StorageService.remove(`tasbeeh_status_${mode}`);
      StorageService.set(`tasbeeh_progress_${mode}`, { date, idx: index, cnt: count });
    }
  }
  if (state.rev !== undefined) void ackSession(state.rev);
  return true;
}

/** Ayarlar ekranı, oturumu zikir ekranındaki listeyle başlatabilsin diye. */
let sessionStarter: ((surface: ZikrSurface) => void) | null = null;

export function registerSessionStarter(start: (surface: ZikrSurface) => void): () => void {
  sessionStarter = start;
  return () => {
    if (sessionStarter === start) sessionStarter = null;
  };
}

export function startFromCurrentList(surface: ZikrSurface): void {
  sessionStarter?.(surface);
}
