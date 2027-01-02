import { moonAt, sunAt, turn, turnTo, type SkyPoint } from '@/services/sky';
import type { Coords, QiblaMethod, QiblaSettings } from '@/types';

const KAABA: Coords = { lat: 21.4225241, lng: 39.8261818 };
const RAD = Math.PI / 180;

function sphereBearing({ lat, lng }: Coords): number {
  const d = (KAABA.lng - lng) * RAD;
  const [here, there] = [lat * RAD, KAABA.lat * RAD];
  return turn(Math.atan2(Math.sin(d), Math.cos(here) * Math.tan(there) - Math.sin(here) * Math.cos(d)) / RAD);
}

/**
 * Kâbe'nin gerçek kuzeyden saat yönünde yönü (derece): en kısa yolun başlangıcı.
 * Dünya küre değil elipsoittir (WGS84, Vincenty); küreye göre 0,1 derece kadar fark eder.
 */
export function qiblaBearing(coords: Coords): number {
  const flat = 1 / 298.257223563;
  const wide = (KAABA.lng - coords.lng) * RAD;
  const here = Math.atan((1 - flat) * Math.tan(coords.lat * RAD));
  const there = Math.atan((1 - flat) * Math.tan(KAABA.lat * RAD));
  const [s1, c1, s2, c2] = [Math.sin(here), Math.cos(here), Math.sin(there), Math.cos(there)];
  let l = wide;
  for (let i = 0; i < 100; i++) {
    const sinA = Math.hypot(c2 * Math.sin(l), c1 * s2 - s1 * c2 * Math.cos(l));
    // Kâbe'nin yanında ya da tam karşısında yön belirsizdir; küre hesabı yeter.
    if (sinA < 1e-9) break;
    const cosA = s1 * s2 + c1 * c2 * Math.cos(l);
    const sinB = (c1 * c2 * Math.sin(l)) / sinA;
    const cos2 = 1 - sinB * sinB;
    const middle = cos2 < 1e-12 ? 0 : cosA - (2 * s1 * s2) / cos2;
    const k = (flat / 16) * cos2 * (4 + flat * (4 - 3 * cos2));
    const next = wide + (1 - k) * flat * sinB * (Math.atan2(sinA, cosA) + k * sinA * (middle + k * cosA * (2 * middle * middle - 1)));
    if (Math.abs(next) > Math.PI + 0.1) break;
    if (Math.abs(next - l) < 1e-11) return turn(Math.atan2(c2 * Math.sin(next), c1 * s2 - s1 * c2 * Math.cos(next)) / RAD);
    l = next;
  }
  return sphereBearing(coords);
}

export function distanceKm(from: Coords, to: Coords): number {
  const dLat = (to.lat - from.lat) * RAD;
  const dLng = (to.lng - from.lng) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(from.lat * RAD) * Math.cos(to.lat * RAD) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export const kaabaDistanceKm = (coords: Coords): number => distanceKm(coords, KAABA);

/** Güneş bu yükseklikten aşağıdayken gölge ve kamera kullanılmaz. */
export const LOW_SUN = 5;

/** Telefon bundan eğikse (derece) masada değildir; gölge için eğim hesabı yapılmaz. */
const TABLE = 25;

/**
 * Kalemin gölgesi ekranın yukarısına düşerken kıblenin ekrandaki yönü (yukarıdan saat yönünde, derece).
 * Kalem ekrana diktir. Eğik ekranda gölge de kıble de kayar; up (dünyanın yukarısı, ekranın eksenlerinde)
 * biliniyorsa ikisi de hesaba katılır.
 */
export function shadowAngle(bearing: number, sun: SkyPoint, up: [number, number, number] | null): number {
  const plain = turn(bearing - (sun.azimuth + 180));
  if (!up || up[2] < Math.cos(TABLE * RAD)) return plain;
  // Gölge yukarıdaysa güneş ekranın dikey düzlemindedir: s = (0, -sin a, cos a) ve s · up = sin(yükseklik).
  const tall = Math.sin(sun.altitude * RAD);
  const reach = tall / Math.hypot(up[1], up[2]);
  if (Math.abs(reach) >= 1) return plain;
  const a = Math.acos(reach) - Math.atan2(up[1], up[2]);
  const s = [0, -Math.sin(a), Math.cos(a)];
  const level = s.map((v, i) => v - tall * up[i]);
  // Güneşin yatay yönünü yukarıdan bakınca saat yönünde kıbleye çevir.
  const side = [level[1] * up[2] - level[2] * up[1], level[2] * up[0] - level[0] * up[2], level[0] * up[1] - level[1] * up[0]];
  const by = (bearing - sun.azimuth) * RAD;
  const q = level.map((v, i) => v * Math.cos(by) + side[i] * Math.sin(by));
  // Ekranda, yatay izi kıbleye bakan çizgi.
  const lift = -q[2] / up[2];
  return turn(Math.atan2(q[0] + lift * up[0], q[1] + lift * up[1]) / RAD);
}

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
