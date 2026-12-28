import { describe, expect, it } from 'vitest';
import { disturbance, magneticField } from '@/services/magnetic';
import { firstMethod, kaabaDistanceKm, nextSunOnQibla, qiblaBearing, skyTarget } from '@/services/qibla';
import { moonAt, sunAt, turnTo } from '@/services/sky';

const ISTANBUL = { lat: 41.0082, lng: 28.9784 };

/** Beklenen değerler: PyEphem 4.2.1 (VSOP87 ve ELP2000), kırılma dahil. */
const SKY: ['sun' | 'moon', number, number, string, number, number][] = [
  ['sun', 41.0082, 28.9784, '2026-12-27T11:06Z', 195.32, 24.17],
  ['sun', 41.0082, 28.9784, '2027-06-21T05:30Z', 84.4, 30.67],
  ['sun', 52.52, 13.405, '2026-12-27T11:06Z', 179.67, 14.22],
  ['sun', 52.52, 13.405, '2027-05-17T17:20Z', 285.35, 12.8],
  ['sun', -6.2088, 106.8456, '2027-06-21T05:30Z', 343.92, 59.11],
  ['sun', -33.9249, 18.4241, '2028-09-03T14:00Z', 302.27, 28.32],
  ['sun', 40.7128, -74.006, '2028-09-03T14:00Z', 118.44, 38.68],
  ['moon', 41.0082, 28.9784, '2029-01-30T22:15Z', 162.97, 59.23],
  ['moon', 41.0082, 28.9784, '2027-05-17T17:20Z', 140.38, 25.16],
  ['moon', 52.52, 13.405, '2027-05-17T17:20Z', 129.14, 9.52],
  ['moon', -6.2088, 106.8456, '2028-09-03T14:00Z', 90.98, 52.22],
  ['moon', -33.9249, 18.4241, '2027-06-21T05:30Z', 258.36, 24.48],
  ['moon', 40.7128, -74.006, '2027-03-20T09:00Z', 274.23, 9.19]
];

describe('gökyüzü', () => {
  it.each(SKY)('%s %f,%f %s', (body, lat, lng, at, azimuth, altitude) => {
    const point = (body === 'sun' ? sunAt : moonAt)(new Date(at), { lat, lng });
    const limit = body === 'sun' ? 0.03 : 0.15;
    expect(Math.abs(turnTo(azimuth, point.azimuth))).toBeLessThan(limit / Math.cos((altitude * Math.PI) / 180));
    expect(Math.abs(point.altitude - altitude)).toBeLessThan(limit);
  });

  it('dolunaya yakın ayın aydınlık oranı', () => {
    expect(moonAt(new Date('2029-01-30T22:15Z'), ISTANBUL).light).toBeCloseTo(0.99, 1);
  });
});

describe('manyetik alan (WMM2025)', () => {
  // Beklenen değerler: geomagnetism 0.2.0, aynı modelin bağımsız uygulaması.
  it.each([
    [41.0082, 28.9784, 6.088, 48.158],
    [52.52, 13.405, 5.21, 50.107],
    [40.7128, -74.006, -12.455, 50.731],
    [-6.2088, 106.8456, 0.655, 44.408],
    [-33.9249, 18.4241, -26.854, 24.959],
    [69.65, 18.95, 11.319, 53.924]
  ])('%f,%f', (lat, lng, declination, strength) => {
    const field = magneticField({ lat, lng }, new Date('2026-12-27'));
    expect(Math.abs(field.declination - declination)).toBeLessThan(0.02);
    expect(Math.abs(field.strength - strength)).toBeLessThan(0.05);
  });
});

describe('manyetik alanın bozulması', () => {
  const field = magneticField(ISTANBUL, new Date('2026-12-27'));

  it('yatay ve aşağı parça gücü verir, eğim İstanbul için 58 derece civarıdır', () => {
    expect(Math.hypot(field.horizontal, field.down)).toBeCloseTo(field.strength, 3);
    expect((Math.atan2(field.down, field.horizontal) * 180) / Math.PI).toBeGreaterThan(57);
    expect((Math.atan2(field.down, field.horizontal) * 180) / Math.PI).toBeLessThan(60);
  });

  it('temiz alanda uyarmaz, gücü aynı ama yönü bozuk alanda uyarır', () => {
    const clean = disturbance(field, field.strength + 1, field.down + 1);
    expect(clean.metal).toBe(false);
    expect(clean.error).toBeLessThan(4);
    const bent = disturbance(field, field.strength, field.down - 8);
    expect(bent.metal).toBe(true);
    expect(bent.error).toBeGreaterThan(12);
    expect(disturbance(field, 71.6, 60).metal).toBe(true);
  });
});

describe('kıble', () => {
  it('İstanbul: elipsoitte 151,51 derece ve 2.405 km', () => {
    // Beklenen yönler jeodezik denklemleri adım adım yürütülerek ayrıca doğrulandı.
    expect(qiblaBearing(ISTANBUL)).toBeCloseTo(151.514, 2);
    expect(qiblaBearing({ lat: 52.52, lng: 13.405 })).toBeCloseTo(136.577, 2);
    expect(qiblaBearing({ lat: 40.7128, lng: -74.006 })).toBeCloseTo(58.396, 2);
    expect(qiblaBearing({ lat: -6.2088, lng: 106.8456 })).toBeCloseTo(295.025, 2);
    expect(kaabaDistanceKm(ISTANBUL)).toBeCloseTo(2405, -1);
  });

  it('her yerde sayı verir: Kâbe, tam karşısı, kutuplar', () => {
    for (const lat of [-90, -21.4225241, 0, 21.4225241, 90]) {
      for (const lng of [-180, -140.1738182, 0, 39.8261818, 180]) expect(qiblaBearing({ lat, lng })).toBeGreaterThanOrEqual(0);
    }
    expect(qiblaBearing({ lat: 21.52, lng: 39.8261818 })).toBeCloseTo(180, 1);
  });

  it('güneşin kıbleye geldiği an: o anda azimutu kıbleyle aynı', () => {
    const next = nextSunOnQibla(new Date('2026-12-27T11:06Z'), ISTANBUL);
    expect(next?.toward).toBe(true);
    expect(next?.at.toISOString().slice(0, 16)).toBe('2026-12-28T08:08');
    expect(Math.abs(turnTo(151.514, sunAt(next!.at, ISTANBUL).azimuth))).toBeLessThan(0.05);
  });

  it('kutup gecesinde böyle bir an yok', () => {
    expect(nextSunOnQibla(new Date('2026-12-27T11:06Z'), { lat: 78.2, lng: 15.6 })).toBeNull();
  });
});

describe('açılacak yöntem', () => {
  const all = { auto: true, sun: true, shadow: true, map: true, last: 'compass' as const };
  const day = new Date('2026-12-27T11:06Z');
  const newMoonNight = new Date('2027-01-07T20:00Z');
  const phone = { camera: true, online: true };

  it('gündüz güneş, ayın olmadığı gecede harita, internetsiz gecede pusula', () => {
    expect(firstMethod(all, ISTANBUL, day, phone)).toBe('sun');
    expect(firstMethod(all, ISTANBUL, newMoonNight, phone)).toBe('map');
    expect(firstMethod(all, ISTANBUL, newMoonNight, { ...phone, online: false })).toBe('compass');
  });

  it('kapalı yöntemler ve kamerasız cihaz atlanır', () => {
    expect(firstMethod({ ...all, sun: false }, ISTANBUL, day, phone)).toBe('map');
    expect(firstMethod({ ...all, map: false }, ISTANBUL, day, { ...phone, camera: false })).toBe('shadow');
  });

  it('otomatik kapalıysa son kullanılan, o da kapatıldıysa pusula', () => {
    expect(firstMethod({ ...all, auto: false, last: 'shadow' }, ISTANBUL, day, phone)).toBe('shadow');
    expect(firstMethod({ ...all, auto: false, last: 'map', map: false }, ISTANBUL, day, phone)).toBe('compass');
  });

  it('gece dolunaya yakın ay kullanılır', () => {
    expect(skyTarget(new Date('2029-01-30T22:15Z'), ISTANBUL)?.body).toBe('moon');
    expect(skyTarget(day, ISTANBUL)?.body).toBe('sun');
  });
});
