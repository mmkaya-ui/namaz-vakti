// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { AIM, lockOn, saveSpot, sightError, sightOf, spotNear, toCoords, toMap } from '@/services/landmark';
import { turn } from '@/services/sky';

const HOME = { lat: 41.0082, lng: 28.9784 };
/** Doğuya ve kuzeye metre kadar öteki yer. */
const away = (east: number, north: number, from = HOME) => ({
  lat: from.lat + north / 111_050,
  lng: from.lng + east / (111_320 * Math.cos((from.lat * Math.PI) / 180))
});

beforeEach(() => localStorage.clear());

describe('Görülen yerden yön', () => {
  it('dört yöndeki yerin yönünü ve uzaklığını bulur', () => {
    for (const [east, north, bearing] of [[0, 500, 0], [500, 0, 90], [0, -500, 180], [-500, 0, 270], [300, 300, 45]]) {
      const sight = sightOf(HOME, away(east, north));
      expect(Math.abs(((sight.bearing - bearing + 540) % 360) - 180)).toBeLessThan(0.3);
      expect(sight.metres / Math.hypot(east, north)).toBeCloseTo(1, 1);
    }
  });

  it('180. boylamın öte yanındaki yer yakındır', () => {
    const sight = sightOf({ lat: -17, lng: 179.999 }, { lat: -17, lng: -179.999 });
    expect(sight.bearing).toBeCloseTo(90, 3);
    expect(sight.metres).toBeLessThan(250);
  });

  it('harita karesine gidip gelmek yeri değiştirmez', () => {
    const back = toCoords(toMap(HOME));
    expect(back.lat).toBeCloseTo(HOME.lat, 9);
    expect(back.lng).toBeCloseTo(HOME.lng, 9);
  });

  it('jiroskopun rastgele yönünü gerçek yöne bağlar; yakın yerin hatası büyüktür', () => {
    const lock = lockOn(HOME, away(400, 0), 200, AIM.edge, 3, 1000);
    expect(turn(200 + lock.offset)).toBeCloseTo(90, 0);
    expect(lock.run).toBe(3);
    expect(sightError(1000, AIM.edge)).toBeLessThan(3.1);
    expect(sightError(1000, AIM.camera)).toBeLessThan(1.2);
    expect(sightError(30, AIM.edge)).toBeGreaterThan(14);
  });
});

describe('Hatırlanan yer', () => {
  it('150 metre içinde bulunur, uzakta bulunmaz', () => {
    const spot = { near: HOME, here: away(10, 0), mark: away(500, 0) };
    saveSpot(spot);
    expect(spotNear(away(100, 0))).toEqual(spot);
    expect(spotNear(away(400, 0))).toBeNull();
  });

  it('aynı yerin yenisi eskisinin yerine geçer, en çok beş yer kalır', () => {
    saveSpot({ near: HOME, here: HOME, mark: away(500, 0) });
    saveSpot({ near: away(20, 0), here: HOME, mark: away(0, 500) });
    expect(JSON.parse(localStorage.getItem('qiblaSpots')!)).toHaveLength(1);
    for (let i = 1; i < 8; i++) saveSpot({ near: away(1000 * i, 0), here: HOME, mark: HOME });
    expect(JSON.parse(localStorage.getItem('qiblaSpots')!)).toHaveLength(5);
    expect(spotNear(HOME)).toBeNull();
  });

  it('bozuk kayıt yok sayılır', () => {
    for (const bad of ['{"a":1}', '[null,{"near":{}},3]', 'x']) {
      localStorage.setItem('qiblaSpots', bad);
      expect(spotNear(HOME)).toBeNull();
    }
  });
});
