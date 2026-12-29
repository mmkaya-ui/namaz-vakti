import { describe, expect, it } from 'vitest';
import { fromEuler, fromQuaternion, headingOf, relAt, toWorld, type Pose, type Turn } from '@/services/orientation';
import { findGlows, project, SkySearch, skyRay } from '@/services/skyCamera';
import { turn, turnTo } from '@/services/sky';

const W = 160;
const H = 284;
const FOCAL = 0.75 * H;

/** Gök, bina ve parlak daireler; [x, y, yarıçap]. */
function frame(circles: [number, number, number][], sky = [90, 140, 200]): Uint8ClampedArray {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const lit = circles.some(([cx, cy, r]) => (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r);
      const color = lit ? [255, 255, 252] : y > H * 0.8 ? [40, 45, 50] : sky;
      data.set([...color, 255], (y * W + x) * 4);
    }
  }
  return data;
}

/** Dik tutulan telefon: kamera azimuta ve yüksekliğe bakar. */
const facing = (azimuth: number, altitude: number): Turn => fromEuler(-azimuth, 90 + altitude, 0);
const pose = (rel: Turn, angle = 0, at = 0): Pose => ({ magnetic: null, error: null, field: null, down: null, rel, up: null, angle, at, run: 0 });

describe('telefonun duruşu', () => {
  it('yatarken ve dik tutulurken aynı yönü verir', () => {
    for (const azimuth of [0, 90, 152, 300]) {
      for (const beta of [0, 30, 60, 90]) expect(headingOf(fromEuler(-azimuth, beta, 0), 0)).toBeCloseTo(azimuth, 5);
    }
  });

  it('telefon yan çevrilince ekranın yukarısı esas alınır', () => {
    // Telefon saat yönünün tersine çeyrek döndü: üst kenarı batıda, ekranın yukarısı kuzeyde.
    expect(turn(headingOf(fromEuler(90, 0, 0), 90) + 0.001)).toBeCloseTo(0, 1);
  });

  it('Android dördeyi ve tarayıcı açıları aynı duruşu anlatır', () => {
    // z çevresinde 90 derece: telefonun üstü batıya bakar.
    const q = fromQuaternion([0, 0, Math.SQRT1_2, Math.SQRT1_2]);
    fromEuler(90, 0, 0).forEach((v, i) => expect(q[i]).toBeCloseTo(v, 6));
    expect(toWorld(q, [0, 1, 0])[0]).toBeCloseTo(-1, 6);
  });
});

describe('güneşi görüntüde bulma', () => {
  it('parlak dairenin ortasını bulur', () => {
    const [glow] = findGlows(frame([[70, 120, 9]]), W, H);
    expect(glow.x).toBeCloseTo(70, 0);
    expect(glow.y).toBeCloseTo(120, 0);
    expect(glow.radius).toBeCloseTo(9, 0);
  });

  it('kapalı havada ve kenarda kesilince bir şey bulmaz', () => {
    expect(findGlows(frame([], [150, 152, 155]), W, H)).toEqual([]);
    expect(findGlows(frame([], [250, 250, 250]), W, H)).toEqual([]);
    expect(findGlows(frame([[2, 100, 12]]), W, H)).toEqual([]);
  });

  const sun = { azimuth: 195.3, altitude: 24.2 };
  /** Jiroskopun kuzeyi rastgeledir: rel yönü gerçekten "drift" kadar farklı. */
  const search = (drift: number, lookAz: number, lookAlt: number, extra: [number, number, number][] = [], angle = 0) => {
    const rel = facing(lookAz - drift, lookAlt);
    const at = project(skyRay(sun), rel, drift, W, H, FOCAL, angle)!;
    const glows = findGlows(frame([[at.x, at.y, 6], ...extra]), W, H);
    const finder = new SkySearch();
    for (let i = 0; i < 30; i++) {
      const lock = finder.add(glows, { width: W, height: H, focal: FOCAL }, pose(rel, angle), sun, i * 100);
      if (lock) return lock;
    }
    return null;
  };

  it.each([0, 77, -140])('jiroskop kuzeyden %f derece şaşıkken gerçek yönü verir', (drift) => {
    const lock = search(drift, 197, 23);
    expect(Math.abs(turnTo(drift, lock!.offset))).toBeLessThan(0.5);
    expect(lock!.error).toBeLessThan(2);
  });

  it('merceğin açısı %10 yanlış bilinse de hata yarım dereceyi geçmez', () => {
    const rel = facing(198, 24.2);
    const at = project(skyRay(sun), rel, 0, W, H, FOCAL * 1.1, 0)!;
    const finder = new SkySearch();
    let lock = null;
    for (let i = 0; i < 12 && !lock; i++) {
      lock = finder.add([{ x: at.x, y: at.y, radius: 5 }], { width: W, height: H, focal: FOCAL }, pose(rel), sun, 0);
    }
    expect(Math.abs(turnTo(0, lock!.offset))).toBeLessThan(0.5);
  });

  it.each([0, 90])('merceğin ortası kaymışsa düzeltilir (ekran %f derece dönük)', (angle) => {
    const centre: [number, number] = [0.03, -0.02];
    const rel = facing(196, 23.5);
    const at = project(skyRay(sun), rel, 0, W, H, FOCAL, angle, centre)!;
    const find = (known?: [number, number]) => {
      const finder = new SkySearch();
      for (let i = 0; i < 12; i++) {
        const lock = finder.add([{ x: at.x, y: at.y, radius: 5 }], { width: W, height: H, focal: FOCAL, centre: known, base: 0.6 }, pose(rel, angle), sun, 0);
        if (lock) return lock;
      }
      return null;
    };
    expect(Math.abs(turnTo(0, find(centre)!.offset))).toBeLessThan(0.02);
    expect(Math.abs(turnTo(0, find()!.offset))).toBeGreaterThan(1);
  });

  it('karenin çekildiği andaki duruş, önceki ve sonraki ölçümün arasıdır', () => {
    const history = [pose(facing(100, 10), 0, 1000), pose(facing(102, 10), 0, 1030), pose(facing(106, 10), 0, 1060)];
    expect(headingOf(relAt(history, 1045)!, 0)).toBeCloseTo(104, 2);
    expect(relAt(history, 990)).toBeNull();
    expect(relAt(history, 1070)).toBeNull();
    expect(relAt([], 0)).toBeNull();
  });

  it('başka yükseklikteki ışığı güneş sanmaz', () => {
    const rel = facing(100, 5);
    const finder = new SkySearch();
    for (let i = 0; i < 30; i++) {
      expect(finder.add([{ x: W / 2, y: H / 2, radius: 6 }], { width: W, height: H, focal: FOCAL }, pose(rel), sun, 0)).toBeNull();
    }
  });

  it('yakındaki lambaya rağmen doğru yüksekliktekini seçer', () => {
    const lock = search(30, 195.3, 24.2, [[W / 2 + 18, H / 2 + 20, 5]]);
    expect(Math.abs(turnTo(30, lock!.offset))).toBeLessThan(0.5);
  });

  it('ekrana çizilen yer, görüntüden okunan yönle aynı', () => {
    const p = project(skyRay({ azimuth: 152, altitude: 0 }), facing(150, 2), 0, W, H, FOCAL, 0)!;
    expect(p.x).toBeGreaterThan(W / 2);
    expect(p.y).toBeGreaterThan(H / 2);
    expect(project(skyRay({ azimuth: 330, altitude: 0 }), facing(150, 2), 0, W, H, FOCAL, 0)).toBeNull();
  });
});
