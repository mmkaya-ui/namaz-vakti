import { getNativeLocation, isNativeAndroid } from '@/services/nativeBridge';
import { distanceKm } from '@/services/qibla';
import type { Coords } from '@/types';

/** denied: izin yok, off: konum kapalı, timeout: açık ama yer bulunamadı, unsupported: tarayıcıda konum yok. */
export type LocationProblem = 'denied' | 'off' | 'timeout' | 'unsupported';
/** accuracy: hata payı (metre); bilinmiyorsa yok. */
export type FoundPlace = { coords: Coords; accuracy?: number };
export type LocationResult = FoundPlace | { problem: LocationProblem };

/** Bundan yakında vakitler en çok birkaç saniye değişir. */
const MOVED_KM = 5;

/** Hata payı düşüldükten sonra da başka bir yerde mi? Kaba konum yüzünden yer gidip gelmesin. */
export const hasMoved = (from: Coords, { coords, accuracy = 0 }: FoundPlace): boolean =>
  distanceKm(from, coords) - accuracy / 1000 > MOVED_KM;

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

/** ask: gerekirse izin istenir (yalnızca Android uygulamasında kapatılabilir). */
export async function findLocation(ask = true): Promise<LocationResult> {
  if (isNativeAndroid()) {
    const found = await getNativeLocation(ask);
    if (found?.lat !== undefined && found.lng !== undefined) {
      return { coords: { lat: found.lat, lng: found.lng }, accuracy: found.accuracy };
    }
    return { problem: found?.problem ?? 'timeout' };
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation) return { problem: 'unsupported' };
  // Şehir düzeyinde yer yeter ve çabuk gelir; bulunamazsa bir kez de uyduyla denenir.
  const quick = await askBrowser({ timeout: 12_000, maximumAge: 10 * 60_000 });
  if ('coords' in quick || quick.problem === 'denied') return quick;
  return askBrowser({ timeout: 20_000, maximumAge: 60 * 60_000, enableHighAccuracy: true });
}
