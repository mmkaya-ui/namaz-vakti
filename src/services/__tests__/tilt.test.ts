import { describe, expect, it } from 'vitest';
import { fromEuler, headingOf, steadyHeading, tiltOf, toWorld, upOnScreen, type Pose, type Turn, type Vec } from '@/services/orientation';
import { shadowAngle } from '@/services/qibla';
import { turn, turnTo } from '@/services/sky';

const RAD = Math.PI / 180;
const times = (a: Turn, b: Turn): Turn => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]));
/** Uzun kenarı azimuta bakan telefon: üst kenarı raised, sonra uzun kenarının çevresinde side derece yana yatık. */
const held = (azimuth: number, raised: number, side: number) => times(fromEuler(-azimuth, raised, 0), fromEuler(0, 0, side));

describe('eğik telefonun yönü', () => {
  it('yana yatırmak ve üst kenarı kaldırmak yönü değiştirmez', () => {
    for (const azimuth of [0, 77, 152, 301]) {
      for (const raised of [-30, 0, 15, 30, 45]) {
        for (const side of [-50, -20, -5, 0, 3, 10, 35, 50]) {
          expect(Math.abs(turnTo(azimuth, headingOf(held(azimuth, raised, side), 0)))).toBeLessThan(1e-6);
        }
      }
    }
  });

  it('dik tutulunca kameranın yönüdür; yan yatmak ve yukarı bakmak değiştirmez', () => {
    // Kamera azimuta bakar, kendi ekseni çevresinde roll derece döner.
    // Kamera ufkun 15 derece altına bakarken telefon hem dik hem yatık sayılır; orada yalnız az dönüklükte kesindir.
    for (const altitude of [-15, -9, 0, 30, 46, 60, 75]) {
      for (const roll of altitude < -10 ? [-12, 0, 12] : [-40, -12, 0, 30, 40]) {
        const m = times(fromEuler(-152, 90 + altitude, 0), fromEuler(roll, 0, 0));
        expect(Math.abs(turnTo(152, headingOf(m, 0)))).toBeLessThan(1e-6);
      }
    }
  });

  it('yatıştan dikilişe geçerken yön sıçramaz', () => {
    for (const side of [0, 8, 20]) {
      let before = headingOf(held(100, 0, side), 0);
      for (let raised = 0.5; raised <= 90; raised += 0.5) {
        const now = headingOf(held(100, raised, side), 0);
        expect(Math.abs(turnTo(before, now))).toBeLessThan(1.6);
        before = now;
      }
    }
  });

  it('su terazisi yüksekte kalan kenarı gösterir', () => {
    const tilt = (raised: number, side: number) => tiltOf(upOnScreen(held(40, raised, side), 0));
    expect(tilt(0, 0).total).toBeCloseTo(0, 6);
    expect(tilt(12, 0)).toMatchObject({ x: expect.closeTo(0, 6), y: expect.closeTo(12, 6) });
    // Pozitif yan dönüş sağ kenarı indirir.
    expect(tilt(0, 7).x).toBeCloseTo(-7, 6);
    expect(tilt(90, 0).total).toBeCloseTo(90, 6);
  });
});

describe('eğik ekranda gölge', () => {
  const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const back = (m: Turn, v: Vec): Vec => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];

  /** Kalemin gölgesini ışını izleyerek çizer, telefonu gölge ekranın yukarısına gelene kadar çevirir. */
  function aligned(sun: { azimuth: number; altitude: number }, lean: number, toward: number): Turn {
    const ray: Vec = [Math.sin(sun.azimuth * RAD) * Math.cos(sun.altitude * RAD), Math.cos(sun.azimuth * RAD) * Math.cos(sun.altitude * RAD), Math.sin(sun.altitude * RAD)];
    // Masa toward yönünde lean derece kalkık; telefon masanın üstünde döner.
    const table = times(times(fromEuler(-toward, 0, 0), fromEuler(0, lean, 0)), fromEuler(toward, 0, 0));
    const off = (yaw: number) => {
      const s = back(times(table, fromEuler(-yaw, 0, 0)), ray);
      return Math.atan2(-s[0], -s[1]) / RAD;
    };
    let yaw = sun.azimuth + 180;
    for (let i = 0; i < 60; i++) yaw += off(yaw);
    expect(Math.abs(off(yaw))).toBeLessThan(1e-6);
    return times(table, fromEuler(-yaw, 0, 0));
  }

  it('kıbleyi eğimden bağımsız gösterir; düzeltme olmasaydı kayardı', () => {
    let worst = 0;
    for (const sun of [{ azimuth: 195, altitude: 24 }, { azimuth: 120, altitude: 50 }, { azimuth: 260, altitude: 12 }]) {
      for (const lean of [0, 4, 10, 20]) {
        for (const toward of [0, 70, 160, 250]) {
          const m = aligned(sun, lean, toward);
          const real = (angle: number) => {
            const v = toWorld(m, [Math.sin(angle * RAD), Math.cos(angle * RAD), 0]);
            return turn(Math.atan2(v[0], v[1]) / RAD);
          };
          expect(Math.abs(turnTo(151.5, real(shadowAngle(151.5, sun, upOnScreen(m, 0)))))).toBeLessThan(1e-4);
          if (lean === 10) worst = Math.max(worst, Math.abs(turnTo(151.5, real(shadowAngle(151.5, sun, null)))));
        }
      }
    }
    expect(worst).toBeGreaterThan(5);
  });

  it('telefon elde dikse ya da eğim bilinmiyorsa düz hesap kalır', () => {
    const sun = { azimuth: 195, altitude: 24 };
    expect(shadowAngle(151.5, sun, null)).toBeCloseTo(turn(151.5 - 375), 6);
    expect(shadowAngle(151.5, sun, [0, 1, 0])).toBeCloseTo(turn(151.5 - 375), 6);
    expect(dot(upOnScreen(fromEuler(0, 0, 0), 0), [0, 0, 1])).toBeCloseTo(1, 9);
  });
});

describe('sakin an', () => {
  const pose = (at: number, heading: number, run = 1): Pose => ({ magnetic: heading, error: null, field: null, down: null, rel: null, up: null, angle: 0, at, run });
  const read = (p: Pose) => p.magnetic;

  it('titremenin ortasını alır, kuzeyin iki yanında da', () => {
    const history = Array.from({ length: 20 }, (_, i) => pose(i * 30, turn(i % 2 ? 0.4 : -0.4)));
    const found = steadyHeading(history, read, 0, 570)!;
    expect(Math.abs(turnTo(0, found.heading))).toBeLessThan(0.01);
    expect(found.spread).toBeCloseTo(0.4, 2);
  });

  it('saniyede on ölçüm veren yavaş sensörde de bulunur', () => {
    const history = Array.from({ length: 12 }, (_, i) => pose(i * 100, 42));
    expect(steadyHeading(history, read, 330, 830)).toEqual({ heading: 42, spread: 0 });
  });

  it('ölçüm azsa ya da sensör arada yeniden açıldıysa vermez', () => {
    expect(steadyHeading([pose(0, 1), pose(30, 1)], read, 0, 500)).toBeNull();
    expect(steadyHeading(Array.from({ length: 20 }, (_, i) => pose(i * 5, 1)), read, 0, 500)).toBeNull();
    expect(steadyHeading(Array.from({ length: 20 }, (_, i) => pose(i * 30, 1, i < 10 ? 1 : 2)), read, 0, 570)).toBeNull();
  });
});
