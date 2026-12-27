import { Coordinates, Qibla } from 'adhan';
import { moonAt, sunAt, turnTo, type SkyPoint } from '@/services/sky';
import type { Coords, QiblaMethod, QiblaSettings } from '@/types';

const KAABA: Coords = { lat: 21.4225241, lng: 39.8261818 };
const RAD = Math.PI / 180;

/** Kâbe'nin gerçek kuzeyden saat yönünde yönü (derece). */
export const qiblaBearing = ({ lat, lng }: Coords): number => Qibla(new Coordinates(lat, lng));

export function kaabaDistanceKm({ lat, lng }: Coords): number {
  const dLat = (KAABA.lat - lat) * RAD;
  const dLng = (KAABA.lng - lng) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat * RAD) * Math.cos(KAABA.lat * RAD) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** Güneş bu yükseklikten aşağıdayken gölge ve kamera kullanılmaz. */
export const LOW_SUN = 5;

/** Kameranın arayacağı cisim: gündüz güneş, gece yeterince parlak ve yüksekse ay. */
export function skyTarget(at: Date, coords: Coords): (SkyPoint & { body: 'sun' | 'moon' }) | null {
  const sun = sunAt(at, coords);
  if (sun.altitude >= LOW_SUN) return { ...sun, body: 'sun' };
  const moon = moonAt(at, coords);
  // Alacakaranlıkta parlak gökte ay seçilemez.
  if (sun.altitude < -4 && moon.altitude >= 10 && moon.light >= 0.3) {
    return { azimuth: moon.azimuth, altitude: moon.altitude, body: 'moon' };
  }
  return null;
}

/** Kıble açılınca gelecek yöntem: koşula göre en hassası ya da en son kullanılan. */
export function firstMethod(
  settings: QiblaSettings,
  coords: Coords,
  at: Date,
  device: { camera: boolean; online: boolean }
): QiblaMethod {
  const { auto, last } = settings;
  if (!auto) return last === 'compass' || settings[last] ? last : 'compass';
  if (settings.sun && device.camera && skyTarget(at, coords)) return 'sun';
  if (settings.map && device.online) return 'map';
  if (settings.shadow && sunAt(at, coords).altitude >= LOW_SUN) return 'shadow';
  return 'compass';
}

/** Güneşin gölge verecek kadar yükseleceği ilk an; iki gün içinde yoksa null. */
export function nextUsableSun(from: Date, coords: Coords): Date | null {
  for (let ms = from.getTime(); ms < from.getTime() + 48 * 3_600_000; ms += 5 * 60_000) {
    if (sunAt(new Date(ms), coords).altitude >= LOW_SUN) return new Date(ms);
  }
  return null;
}

/**
 * Güneşin tam kıble yönünde (toward) ya da tam ters yönünde olacağı ilk an. İkincisinde gölge kıbleyi gösterir.
 * İki gün içinde yoksa null.
 */
export function nextSunOnQibla(from: Date, coords: Coords): { at: Date; toward: boolean } | null {
  const qibla = qiblaBearing(coords);
  const gap = (ms: number, target: number) => turnTo(target, sunAt(new Date(ms), coords).azimuth);
  const STEP = 5 * 60_000;
  const start = from.getTime();
  for (let ms = start; ms < start + 48 * 3_600_000; ms += STEP) {
    for (const toward of [true, false]) {
      const target = toward ? qibla : qibla + 180;
      const a = gap(ms, target);
      const b = gap(ms + STEP, target);
      if (a * b > 0 || Math.abs(a) > 60 || Math.abs(b) > 60) continue;
      let lo = ms;
      let hi = ms + STEP;
      while (hi - lo > 1000) {
        const mid = (lo + hi) / 2;
        if (gap(mid, target) * a > 0) lo = mid;
        else hi = mid;
      }
      const at = new Date(hi);
      if (sunAt(at, coords).altitude >= LOW_SUN) return { at, toward };
    }
  }
  return null;
}
