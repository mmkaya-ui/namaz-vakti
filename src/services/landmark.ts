import type { SkyLock } from '@/services/skyCamera';
import { STORAGE_KEYS, StorageService } from '@/services/storage';
import { turn, turnTo } from '@/services/sky';
import type { Coords } from '@/types';

const RAD = Math.PI / 180;
const EARTH_M = 40_075_016.7;

/** Web Mercator: dünya 0..1 karesi. */
export const toMap = ({ lat, lng }: Coords) => ({
  x: (lng + 180) / 360,
  y: (1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2
});
export const toCoords = ({ x, y }: { x: number; y: number }): Coords => ({
  lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / RAD,
  lng: x * 360 - 180
});

/** Haritada görülen bir yerin yönü (gerçek kuzeyden, derece) ve uzaklığı (metre). Görüş mesafesinde harita açıları doğrudur. */
export function sightOf(here: Coords, mark: Coords): { bearing: number; metres: number } {
  const [a, b] = [toMap(here), toMap(mark)];
  // 180. boylamın iki yanı komşudur.
  const dx = b.x - a.x - Math.round(b.x - a.x);
  const dy = b.y - a.y;
  return {
    bearing: turn(Math.atan2(dx, -dy) / RAD),
    metres: Math.hypot(dx, dy) * EARTH_M * Math.cos(here.lat * RAD)
  };
}

/** Telefonu doğrultmanın hatası (derece): uzun kenarı boyunca bakarak ve kameradaki çizgiyle. */
export const AIM = { edge: 3, camera: 1 };
/** İki noktanın haritadaki yerinin toplam hatası (metre). */
const SPOT_M = 8;

/** Seçilen yerden alınan yönün hatası; yer yakınsa haritadaki birkaç metre büyük bir açı eder. */
export const sightError = (metres: number, aim: number) => Math.hypot(aim, Math.atan2(SPOT_M, metres) / RAD);

/** Bundan yakın yer seçilince uyarılır. */
export const NEAR_M = 50;

export type SightLock = SkyLock & { run: number };

/** Telefon seçilen yere bakarken (heading: jiroskopun yönü, aim: doğrultmanın hatası) gerçek yönü kilitler. */
export function lockOn(here: Coords, mark: Coords, heading: number, aim: number, run: number, now: number): SightLock {
  const { bearing, metres } = sightOf(here, mark);
  return { offset: turnTo(heading, bearing), error: sightError(metres, aim), at: now, run };
}

/** Kıblesi bir kez bulunmuş yer. near: o sırada uygulamanın bildiği konum. */
export interface Spot {
  near: Coords;
  here: Coords;
  mark: Coords;
}

/** Konum bu kadar oynasa da aynı yer sayılır; yine de kullanıcıya sorulur. */
const SAME_M = 150;
const KEEP = 5;

const isCoords = (c: unknown): c is Coords => {
  const { lat, lng } = (c ?? {}) as Partial<Coords>;
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat!) <= 85 && Math.abs(lng!) <= 180;
};

function readSpots(): Spot[] {
  const raw = StorageService.get<unknown>(STORAGE_KEYS.QIBLA_SPOTS, []);
  return Array.isArray(raw) ? raw.filter((s): s is Spot => isCoords(s?.near) && isCoords(s?.here) && isCoords(s?.mark)) : [];
}

export function spotNear(coords: Coords): Spot | null {
  const close = readSpots()
    .map((spot) => ({ spot, metres: sightOf(coords, spot.near).metres }))
    .filter(({ metres }) => metres <= SAME_M);
  return close.length > 0 ? close.reduce((a, b) => (b.metres < a.metres ? b : a)).spot : null;
}

/** Aynı yerin eski kaydının yerine geçer; en yeni birkaç yer saklanır. */
export function saveSpot(spot: Spot): void {
  const others = readSpots().filter((s) => sightOf(spot.near, s.near).metres > SAME_M);
  StorageService.set(STORAGE_KEYS.QIBLA_SPOTS, [spot, ...others].slice(0, KEEP));
}
