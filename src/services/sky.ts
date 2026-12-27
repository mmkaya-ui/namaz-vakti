import type { Coords } from '@/types';

const RAD = Math.PI / 180;
const sin = (deg: number) => Math.sin(deg * RAD);
const cos = (deg: number) => Math.cos(deg * RAD);
const tan = (deg: number) => Math.tan(deg * RAD);
export const turn = (deg: number) => ((deg % 360) + 360) % 360;
/** İki yön arasındaki işaretli fark (-180..180): artı sağa, eksi sola. */
export const turnTo = (from: number, to: number) => turn(to - from + 180) - 180;

/** Gökte bir yer: gerçek kuzeyden saat yönünde azimut ve ufuktan yükseklik, derece. */
export interface SkyPoint {
  azimuth: number;
  altitude: number;
}

const daysSince2000 = (at: Date) => at.getTime() / 86_400_000 + 2440587.5 - 2451545;

/** Ekliptik boylam ve enlemden gözlemcinin göğüne. */
function toHorizon(lon: number, lat: number, days: number, { lat: phi, lng }: Coords): SkyPoint {
  const tilt = 23.4393 - 3.563e-7 * days;
  const x = cos(lat) * cos(lon);
  const y = cos(lat) * sin(lon) * cos(tilt) - sin(lat) * sin(tilt);
  const z = cos(lat) * sin(lon) * sin(tilt) + sin(lat) * cos(tilt);
  const rightAscension = Math.atan2(y, x) / RAD;
  const declination = Math.asin(z) / RAD;
  const hour = turn(280.46061837 + 360.98564736629 * days) + lng - rightAscension;
  const altitude = Math.asin(sin(phi) * sin(declination) + cos(phi) * cos(declination) * cos(hour)) / RAD;
  const azimuth = Math.atan2(-sin(hour), tan(declination) * cos(phi) - sin(phi) * cos(hour)) / RAD;
  return { azimuth: turn(azimuth), altitude };
}

/** Havanın ışığı kırması: cisim ufka yakınken olduğundan yukarıda görünür (Sæmundsson). */
const refraction = (altitude: number) =>
  altitude < -1 ? 0 : 1.02 / tan(altitude + 10.3 / (altitude + 5.11)) / 60;

const sunLongitude = (days: number) => {
  const anomaly = 357.5291 + 0.98560028 * days;
  return turn(280.4665 + 0.98564736 * days + 1.9146 * sin(anomaly) + 0.02 * sin(2 * anomaly) - 0.0057);
};

/** Güneşin yeri; hata 0,02 dereceden azdır. */
export function sunAt(at: Date, coords: Coords): SkyPoint {
  const days = daysSince2000(at);
  const point = toHorizon(sunLongitude(days), 0, days, coords);
  return { ...point, altitude: point.altitude + refraction(point.altitude) };
}

/** Ayın yeri (en büyük tedirginlik terimleri, Meeus 47) ve aydınlık oranı (0..1). */
export function moonAt(at: Date, coords: Coords): SkyPoint & { light: number } {
  const days = daysSince2000(at);
  const L = 218.3164 + 13.17639648 * days;
  const D = 297.8502 + 12.19074912 * days;
  const M = 357.5291 + 0.98560028 * days;
  const m = 134.9634 + 13.06499295 * days;
  const F = 93.2721 + 13.2293502 * days;
  const lon =
    L + 6.2888 * sin(m) + 1.274 * sin(2 * D - m) + 0.6583 * sin(2 * D) + 0.2136 * sin(2 * m) - 0.1851 * sin(M) -
    0.1143 * sin(2 * F) + 0.0588 * sin(2 * D - 2 * m) + 0.0571 * sin(2 * D - M - m) + 0.0533 * sin(2 * D + m) +
    0.0458 * sin(2 * D - M) - 0.0409 * sin(M - m) - 0.0347 * sin(D) - 0.0304 * sin(M + m) + 0.0153 * sin(2 * D - 2 * F) -
    0.0125 * sin(m + 2 * F) + 0.011 * sin(m - 2 * F) + 0.0107 * sin(4 * D - m) + 0.01 * sin(3 * m);
  const lat =
    5.1281 * sin(F) + 0.2806 * sin(m + F) + 0.2777 * sin(m - F) + 0.1732 * sin(2 * D - F) + 0.0554 * sin(2 * D - m + F) +
    0.0463 * sin(2 * D - m - F) + 0.0326 * sin(2 * D + F) + 0.0172 * sin(2 * m + F) + 0.0093 * sin(2 * D + m - F);
  const distance = 385_001 - 20_905 * cos(m) - 3_699 * cos(2 * D - m) - 2_956 * cos(2 * D) - 570 * cos(2 * m);
  const point = toHorizon(lon, lat, days, coords);
  // Ay yakındır: yeryüzünden bakınca Dünya'nın merkezinden göründüğünden bir dereceye kadar aşağıdadır.
  const altitude = point.altitude - Math.asin((6378 / distance) * cos(point.altitude)) / RAD;
  const elongation = Math.acos(cos(lat) * cos(lon - sunLongitude(days))) / RAD;
  return { azimuth: point.azimuth, altitude: altitude + refraction(altitude), light: (1 - cos(elongation)) / 2 };
}
