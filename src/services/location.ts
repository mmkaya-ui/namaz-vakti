import { getNativeLocation, isNativeAndroid } from '@/services/nativeBridge';
import type { Coords } from '@/types';

/** denied: izin yok, off: konum kapalı, timeout: açık ama yer bulunamadı, unsupported: tarayıcıda konum yok. */
export type LocationProblem = 'denied' | 'off' | 'timeout' | 'unsupported';
export type LocationResult = { coords: Coords } | { problem: LocationProblem };

const PROBLEMS: Record<number, LocationProblem> = { 1: 'denied', 2: 'off', 3: 'timeout' };

function askBrowser(options: PositionOptions): Promise<LocationResult> {
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ coords: { lat: coords.latitude, lng: coords.longitude } }),
      (error) => resolve({ problem: PROBLEMS[error.code] ?? 'timeout' }),
      options
    );
  });
}

export async function findLocation(): Promise<LocationResult> {
  if (isNativeAndroid()) {
    const found = await getNativeLocation();
    if (found?.lat !== undefined && found.lng !== undefined) return { coords: { lat: found.lat, lng: found.lng } };
    return { problem: found?.problem ?? 'timeout' };
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation) return { problem: 'unsupported' };
  // Şehir düzeyinde yer yeter ve çabuk gelir; bulunamazsa bir kez de uyduyla denenir.
  const quick = await askBrowser({ timeout: 12_000, maximumAge: 10 * 60_000 });
  if ('coords' in quick || quick.problem === 'denied') return quick;
  return askBrowser({ timeout: 20_000, maximumAge: 60 * 60_000, enableHighAccuracy: true });
}
