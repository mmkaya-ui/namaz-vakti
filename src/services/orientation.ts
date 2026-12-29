import { addOrientationListener, isNativeAndroid, startOrientation, stopOrientation, type NativeLens } from '@/services/nativeBridge';
import { turn, turnTo } from '@/services/sky';

/** 3x3 dönüş (satır satır): telefonun eksenlerinden dünyaya (x doğu, y kuzey, z yukarı). */
export type Turn = number[];
export type Vec = [number, number, number];

const RAD = Math.PI / 180;

export function fromQuaternion([x, y, z, w]: number[]): Turn {
  return [
    1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
    2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
    2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)
  ];
}

/** Tarayıcının verdiği açılar (W3C: önce z, sonra x, sonra y). */
export function fromEuler(alpha: number, beta: number, gamma: number): Turn {
  const [ca, sa] = [Math.cos(alpha * RAD), Math.sin(alpha * RAD)];
  const [cb, sb] = [Math.cos(beta * RAD), Math.sin(beta * RAD)];
  const [cg, sg] = [Math.cos(gamma * RAD), Math.sin(gamma * RAD)];
  return [
    ca * cg - sa * sb * sg, -cb * sa, ca * sg + cg * sa * sb,
    cg * sa + ca * sb * sg, ca * cb, sa * sg - ca * cg * sb,
    -cb * sg, sb, cb * cg
  ];
}

export const toWorld = (m: Turn, [x, y, z]: Vec): Vec => [
  m[0] * x + m[1] * y + m[2] * z,
  m[3] * x + m[4] * y + m[5] * z,
  m[6] * x + m[7] * y + m[8] * z
];
export const toDevice = (m: Turn, [x, y, z]: Vec): Vec => [
  m[0] * x + m[3] * y + m[6] * z,
  m[1] * x + m[4] * y + m[7] * z,
  m[2] * x + m[5] * y + m[8] * z
];

/** Ekranın sağı ve yukarısı, telefonun kendi eksenlerinde. Telefon yan tutulunca ekran döner, sensör dönmez. */
export function screenAxes(angle: number): { right: Vec; up: Vec } {
  const s = Math.round(Math.sin(angle * RAD));
  const c = Math.round(Math.cos(angle * RAD));
  return { right: [c, -s, 0], up: [s, c, 0] };
}

export const screenAngle = (): number => (typeof screen !== 'undefined' && screen.orientation?.angle) || 0;

export const azimuthOf = ([x, y]: Vec) => turn(Math.atan2(x, y) / RAD);

/** a'da 0, b'de 1; arası yumuşak. */
function ramp(value: number, a: number, b: number): number {
  const x = Math.min(1, Math.max(0, (value - a) / (b - a)));
  return x * x * (3 - 2 * x);
}

/**
 * Telefonun baktığı yön. Yatarken uzun kenarının yönüdür: telefon o kenarın çevresinde yana yatsa da kenar
 * aynı yere bakar, öne arkaya eğilince de yalnızca yatay izi alınır; yani eğim yönü hiç kaydırmaz.
 * Telefon dikleşince (45-70 derece) kameranın yönüne kesintisiz geçer.
 */
export function headingOf(m: Turn, angle: number): number {
  const { up } = screenAxes(angle);
  const top = toWorld(m, up);
  // Üst kenarın ve kameranın ufuktan yüksekliği (sinüs).
  const upright = Math.max(ramp(top[2], Math.SQRT1_2, 0.94), ramp(-m[8], -0.45, -0.17));
  if (upright === 0) return azimuthOf(top);
  const camera: Vec = [-m[2], -m[5], 0];
  if (upright === 1) return azimuthOf(camera);
  const a = (1 - upright) / Math.hypot(top[0], top[1]);
  const b = upright / Math.hypot(camera[0], camera[1]);
  return azimuthOf([top[0] * a + camera[0] * b, top[1] * a + camera[1] * b, 0]);
}

/** Dünyanın yukarısı, ekranın eksenlerinde: sağ, üst, ekrandan dışarı. Yatan telefonda [0, 0, 1]. */
export function upOnScreen(m: Turn, angle: number): Vec {
  const { right, up } = screenAxes(angle);
  return [right[0] * m[6] + right[1] * m[7], up[0] * m[6] + up[1] * m[7], m[8]];
}

/** Telefonun eğimi (derece): kaç derece ve hangi kenar yukarıda. x: sağ kenar, y: üst kenar. */
export function tiltOf([x, y, z]: Vec): { x: number; y: number; total: number } {
  const side = Math.hypot(x, y);
  const total = Math.atan2(side, z) / RAD;
  return side < 1e-9 ? { x: 0, y: 0, total } : { x: (x / side) * total, y: (y / side) * total, total };
}

export interface Pose {
  /** Manyetik kuzeye göre yön; pusula yoksa null. */
  magnetic: number | null;
  /** Sensörün bildirdiği hata (derece); bildirmiyorsa null. */
  error: number | null;
  /** Ölçülen manyetik alan (mikrotesla); bilinmiyorsa null. */
  field: number | null;
  /** Alanın aşağı parçası (mikrotesla); bilinmiyorsa null. */
  down: number | null;
  /** Jiroskopla tutulan duruş: yönü rastgele başlar, sonra telefonla aynı döner. */
  rel: Turn | null;
  /** Dünyanın yukarısı, ekranın eksenlerinde (upOnScreen). */
  up: Vec | null;
  angle: number;
  /** Ölçüldüğü an (Unix, ms). */
  at: number;
  /** Sensör her yeniden açıldığında değişir; jiroskopun eski yönü o zaman geçersizdir. */
  run: number;
}

interface AppleOrientation extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
}
type AskPermission = { requestPermission?: () => Promise<'granted' | 'denied'> };

/** iPhone'da hareket sensörü, kullanıcı bir düğmeye basınca sorulur. */
export const needsOrientationPermission = (): boolean =>
  !isNativeAndroid() &&
  typeof DeviceOrientationEvent !== 'undefined' &&
  typeof (DeviceOrientationEvent as unknown as AskPermission).requestPermission === 'function';

export async function askOrientationPermission(): Promise<boolean> {
  try {
    return (await (DeviceOrientationEvent as unknown as AskPermission).requestPermission?.()) === 'granted';
  } catch {
    return false;
  }
}

/** Yakın iki duruşun arası; kamera karesinin çekildiği an için. Verilen an aralığın dışındaysa null. */
export function relAt(history: Pose[], at: number): Turn | null {
  for (let i = history.length - 1; i > 0; i--) {
    const [a, b] = [history[i - 1], history[i]];
    if (at < a.at || at > b.at) continue;
    if (!a.rel || !b.rel || a.run !== b.run || a.angle !== b.angle) return null;
    const part = b.at > a.at ? (at - a.at) / (b.at - a.at) : 1;
    // Aradaki dönüş en çok birkaç derecedir; satırların arası almak yeter.
    return a.rel.map((v, k) => v + (b.rel![k] - v) * part);
  }
  return null;
}

/**
 * Verilen aralıktaki yönlerin ortası ve ortadan en büyük sapma (derece). read: duruştan yön.
 * Aralık ölçümle dolu değilse ya da sensör arada yeniden açıldıysa null.
 */
export function steadyHeading(history: Pose[], read: (pose: Pose) => number | null, from: number, to: number): { heading: number; spread: number } | null {
  const inside = history.filter((pose) => pose.at >= from && pose.at <= to);
  const run = inside[0]?.run;
  if (inside.length < 4 || inside[inside.length - 1].at - inside[0].at < (to - from) * 0.6) return null;
  const headings = inside.map((pose) => (pose.run === run ? read(pose) : null));
  if (headings.some((h) => h === null)) return null;
  const gaps = headings.map((h) => turnTo(headings[0]!, h!));
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  return { heading: turn(headings[0]! + mean), spread: Math.max(...gaps.map((g) => Math.abs(g - mean))) };
}

export interface PoseDevice {
  lens: NativeLens | null;
  /** Bir tur dönerek ayar yapılabilir. */
  canTurn: boolean;
}

/** Duruşu dinler. Dönen işlev dinlemeyi bitirir. onDevice: telefonun kamerası ve sensörleri (biliniyorsa). */
export function watchPose(onPose: (pose: Pose) => void, onDevice?: (device: PoseDevice) => void): () => void {
  if (isNativeAndroid()) {
    const unsubscribe = addOrientationListener(({ abs, rel, error, field, down, at, run }) => {
      const angle = screenAngle();
      const [byCompass, byGyro] = [abs, rel].map((q) => (q ? fromQuaternion(q) : null));
      const any = byGyro ?? byCompass;
      onPose({
        magnetic: byCompass && headingOf(byCompass, angle),
        error: error >= 0 ? error : null,
        field: field > 0 ? field : null,
        down: down ?? null,
        rel: byGyro,
        up: any && upOnScreen(any, angle),
        angle,
        at: at ?? Date.now(),
        run
      });
    });
    void startOrientation().then((info) => info && onDevice?.({ lens: info.lens ?? null, canTurn: info.turn === true }));
    return () => {
      unsubscribe();
      void stopOrientation();
    };
  }
  if (typeof window === 'undefined') return () => {};

  let magnetic: number | null = null;
  let error: number | null = null;
  const absolute = 'ondeviceorientationabsolute' in window;
  const onAbsolute = (event: Event) => {
    const { alpha, beta, gamma } = event as DeviceOrientationEvent;
    if (alpha !== null && beta !== null && gamma !== null) magnetic = headingOf(fromEuler(alpha, beta, gamma), screenAngle());
  };
  const onRelative = (event: AppleOrientation) => {
    const { alpha, beta, gamma } = event;
    if (alpha === null || beta === null || gamma === null) return;
    if (typeof event.webkitCompassHeading === 'number') {
      const accuracy = event.webkitCompassAccuracy ?? -1;
      magnetic = accuracy < 0 ? null : event.webkitCompassHeading;
      error = accuracy < 0 ? null : accuracy;
    }
    const at = Date.now() - Math.min(200, Math.max(0, performance.now() - event.timeStamp));
    const rel = fromEuler(alpha, beta, gamma);
    const angle = screenAngle();
    onPose({ magnetic, error, field: null, down: null, rel, up: upOnScreen(rel, angle), angle, at, run: 0 });
  };
  if (absolute) window.addEventListener('deviceorientationabsolute', onAbsolute);
  window.addEventListener('deviceorientation', onRelative);
  return () => {
    window.removeEventListener('deviceorientationabsolute', onAbsolute);
    window.removeEventListener('deviceorientation', onRelative);
  };
}
