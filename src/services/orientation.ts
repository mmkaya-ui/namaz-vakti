import { addOrientationListener, isNativeAndroid, startOrientation, stopOrientation, type NativeLens } from '@/services/nativeBridge';
import { turn } from '@/services/sky';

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

/** Telefonun baktığı yön: yatarken ekranın üst kenarı, dik tutulurken kameranın yönü; arası kesintisiz. */
export function headingOf(m: Turn, angle: number): number {
  const { up } = screenAxes(angle);
  const top = toWorld(m, up);
  return azimuthOf([top[0] - m[2], top[1] - m[5], 0]);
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
      onPose({
        magnetic: abs ? headingOf(fromQuaternion(abs), angle) : null,
        error: error >= 0 ? error : null,
        field: field > 0 ? field : null,
        down: down ?? null,
        rel: rel ? fromQuaternion(rel) : null,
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
    onPose({ magnetic, error, field: null, down: null, rel: fromEuler(alpha, beta, gamma), angle: screenAngle(), at, run: 0 });
  };
  if (absolute) window.addEventListener('deviceorientationabsolute', onAbsolute);
  window.addEventListener('deviceorientation', onRelative);
  return () => {
    window.removeEventListener('deviceorientationabsolute', onAbsolute);
    window.removeEventListener('deviceorientation', onRelative);
  };
}
