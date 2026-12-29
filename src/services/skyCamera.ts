import { azimuthOf, screenAxes, toDevice, toWorld, type Pose, type Turn, type Vec } from '@/services/orientation';
import { turnTo, type SkyPoint } from '@/services/sky';

const RAD = Math.PI / 180;

/** Telefon odak bilgisini vermezse: ana kameralarda uzun kenarın yaklaşık dörtte üçü. */
export const DEFAULT_FOCAL = 0.75;
/** Güneş ekranın ortasına bu kadar yakınken ölçülür; böylece merceğin açısındaki belirsizlik sonucu etkilemez. */
const NEAR_CENTRE = 6;
/** Görüntüdeki yükseklik hesaplanandan bu kadar farklıysa o ışık güneş değildir (yansıma, lamba). */
const SAME_HEIGHT = 3;
const SAMPLES = 10;
const STEADY = 0.8;
/** Jiroskop kuzeyi bilmez; bir kez bulunan yönün hatası dakikada bu kadar büyüdü sayılır. */
const DRIFT_PER_MINUTE = 1;
export const LOCK_LIMIT = 8;

export interface Glow {
  x: number;
  y: number;
  /** Aynı alandaki dairenin yarıçapı (piksel). */
  radius: number;
}

/** Küçük bir kamera karesindeki en parlak lekeler. Işık her yerden aynı geliyorsa (kalın bulut) boş döner. */
export function findGlows(data: Uint8ClampedArray, width: number, height: number): Glow[] {
  const size = width * height;
  const light = new Uint8Array(size);
  let peak = 0;
  for (let i = 0; i < size; i++) {
    // Üç renk de doymuşsa ışık kaynağıdır; mavi gökte kırmızı düşük kalır.
    light[i] = Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
    if (light[i] > peak) peak = light[i];
  }
  if (peak < 215) return [];
  const limit = Math.max(210, peak - 8);
  const seen = new Uint8Array(size);
  const glows: Glow[] = [];
  const queue: number[] = [];
  for (let start = 0; start < size; start++) {
    if (seen[start] || light[start] < limit) continue;
    seen[start] = 1;
    queue.length = 0;
    queue.push(start);
    let [sumX, sumY, minX, maxX, minY, maxY] = [0, 0, width, 0, height, 0];
    for (let q = 0; q < queue.length; q++) {
      const x = queue[q] % width;
      const y = (queue[q] - x) / width;
      sumX += x;
      sumY += y;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        const next = ny * width + nx;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height || seen[next] || light[next] < limit) continue;
        seen[next] = 1;
        queue.push(next);
      }
    }
    const area = queue.length;
    const long = Math.max(maxX - minX, maxY - minY) + 1;
    const short = Math.min(maxX - minX, maxY - minY) + 1;
    const cut = minX === 0 || minY === 0 || maxX === width - 1 || maxY === height - 1;
    // Kenarda kesilen, uzun ince ya da göğün büyük bölümünü kaplayan parlaklık güneşin yerini söylemez.
    if (cut || area > size * 0.12 || long > short * 2.2) continue;
    glows.push({ x: sumX / area + 0.5, y: sumY / area + 0.5, radius: Math.sqrt(area / Math.PI) });
  }
  return glows.sort((a, b) => b.radius - a.radius).slice(0, 12);
}

/** Merceğin ortasının görüntünün ortasından kayması: telefonun sağına ve yukarısına, odak uzaklığına oranla. */
export type LensCentre = [number, number];
const CENTRED: LensCentre = [0, 0];

/** Karedeki noktanın telefonun eksenlerindeki yönü. focal: odak uzaklığı, piksel. */
export function pixelRay(x: number, y: number, width: number, height: number, focal: number, angle: number, centre = CENTRED): Vec {
  const { right, up } = screenAxes(angle);
  const dx = x - width / 2 - (centre[0] * right[0] + centre[1] * right[1]) * focal;
  const dy = height / 2 - y - (centre[0] * up[0] + centre[1] * up[1]) * focal;
  const length = Math.hypot(dx, dy, focal);
  return [(right[0] * dx + up[0] * dy) / length, (right[1] * dx + up[1] * dy) / length, -focal / length];
}

/** Görüntünün tam ortasına düşen yön, telefonun eksenlerinde. */
export const middleRay = (angle: number, centre = CENTRED): Vec => pixelRay(0.5, 0.5, 1, 1, 1, angle, centre);

/** Gökteki veya yerdeki bir yönün kare üzerindeki yeri; kameranın arkasındaysa null. offset: gerçek azimut - rel azimutu. */
export function project(ray: Vec, rel: Turn, offset: number, width: number, height: number, focal: number, angle: number, centre = CENTRED) {
  const s = Math.sin(offset * RAD);
  const c = Math.cos(offset * RAD);
  const d = toDevice(rel, [ray[0] * c - ray[1] * s, ray[1] * c + ray[0] * s, ray[2]]);
  if (d[2] > -0.02) return null;
  const { right, up } = screenAxes(angle);
  const k = focal / -d[2];
  const dx = (d[0] * right[0] + d[1] * right[1]) * k + (centre[0] * right[0] + centre[1] * right[1]) * focal;
  const dy = (d[0] * up[0] + d[1] * up[1]) * k + (centre[0] * up[0] + centre[1] * up[1]) * focal;
  return { x: width / 2 + dx, y: height / 2 - dy };
}

export const skyRay = ({ azimuth, altitude }: SkyPoint): Vec => [
  Math.sin(azimuth * RAD) * Math.cos(altitude * RAD),
  Math.cos(azimuth * RAD) * Math.cos(altitude * RAD),
  Math.sin(altitude * RAD)
];

export interface SkyLock {
  /** Jiroskopun yönüne eklenince gerçek yön çıkar. */
  offset: number;
  error: number;
  at: number;
}

/** Kilidin şu anki hatası: bulunduğu andaki hata ve jiroskopun kayması. */
export const lockError = (lock: SkyLock, now: number) => lock.error + ((now - lock.at) / 60_000) * DRIFT_PER_MINUTE;

/** İncelenen kare. centre: merceğin ortası. base: ölçümün kendi hata tabanı (derece). */
export interface SkyFrame {
  width: number;
  height: number;
  focal: number;
  centre?: LensCentre;
  base?: number;
}

/** Art arda gelen karelerden güneşin (veya ayın) yerini doğrular. */
export class SkySearch {
  private samples: { offset: number; height: number; radius: number }[] = [];

  reset() {
    this.samples = [];
  }

  /** Kaçta kaçı bitti (0..1). */
  get progress() {
    return Math.min(1, this.samples.length / SAMPLES);
  }

  add(glows: Glow[], frame: SkyFrame, pose: Pick<Pose, 'rel' | 'angle'>, target: SkyPoint, now: number): SkyLock | null {
    const { rel, angle } = pose;
    if (!rel) return null;
    const degrees = (pixels: number) => Math.atan(pixels / frame.focal) / RAD;
    const seen = glows
      .map((glow) => {
        const ray = toWorld(rel, pixelRay(glow.x, glow.y, frame.width, frame.height, frame.focal, angle, frame.centre));
        return {
          offset: turnTo(azimuthOf(ray), target.azimuth),
          height: Math.asin(Math.max(-1, Math.min(1, ray[2]))) / RAD - target.altitude,
          radius: degrees(glow.radius),
          centre: degrees(Math.hypot(glow.x - frame.width / 2, glow.y - frame.height / 2))
        };
      })
      .filter((s) => s.centre <= NEAR_CENTRE && Math.abs(s.height) <= SAME_HEIGHT)
      .sort((a, b) => Math.abs(a.height) - Math.abs(b.height))[0];
    if (!seen) {
      this.samples = this.samples.slice(2);
      return null;
    }
    this.samples = [...this.samples, seen].slice(-SAMPLES);
    if (this.samples.length < SAMPLES) return null;

    const first = this.samples[0].offset;
    const gaps = this.samples.map((s) => turnTo(first, s.offset));
    const mean = gaps.reduce((a, b) => a + b, 0) / SAMPLES;
    const spread = Math.sqrt(gaps.reduce((a, b) => a + (b - mean) ** 2, 0) / SAMPLES);
    const flat = Math.cos(target.altitude * RAD);
    // Güneş tepeye yaklaştıkça aynı ölçüm hatası yönü daha çok bozar.
    if (spread * flat > STEADY) return null;
    const average = (key: 'height' | 'radius') => this.samples.reduce((a, b) => a + b[key], 0) / SAMPLES;
    const error = Math.hypot(frame.base ?? 1, average('height'), spread, average('radius') * 0.2) / flat;
    this.reset();
    return { offset: turnTo(0, first + mean), error, at: now };
  }
}
