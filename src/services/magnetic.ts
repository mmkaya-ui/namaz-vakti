import { WMM_DG, WMM_DH, WMM_EPOCH, WMM_G, WMM_H } from '@/data/wmm';
import type { Coords } from '@/types';

const RAD = Math.PI / 180;
const DEGREE = 12;

export interface MagneticField {
  /** Pusulanın gösterdiği kuzeyin gerçek kuzeyden sapması (derece, doğu artı). */
  declination: number;
  /** Bozulmamış alanın gücü (mikrotesla). Telefonun ölçtüğü bundan çok farklıysa yakında metal vardır. */
  strength: number;
  /** Alanın yatay ve aşağı parçası (mikrotesla). */
  horizontal: number;
  down: number;
}

/** Yerin deniz seviyesindeki manyetik alanı. İnternet gerekmez. */
export function magneticField({ lat, lng }: Coords, at: Date): MagneticField {
  const years = at.getTime() / 31_557_600_000 + 1970 - WMM_EPOCH;
  // WGS84 elipsoidinden küresel koordinata.
  const a = 6378.137;
  const e2 = 0.00669437999014;
  const s = Math.sin(lat * RAD);
  const c = Math.max(1e-6, Math.cos(lat * RAD));
  const n = a / Math.sqrt(1 - e2 * s * s);
  const p = n * c;
  const z = n * (1 - e2) * s;
  const r = Math.hypot(p, z);
  const st = p / r;
  const ct = z / r;

  // Schmidt yarı normalleştirilmiş Legendre işlevleri ve türevleri.
  const at2 = (deg: number, order: number) => (deg * (deg + 1)) / 2 + order;
  const P = [1];
  const dP = [0];
  for (let deg = 1; deg <= DEGREE; deg++) {
    for (let order = 0; order <= deg; order++) {
      const i = at2(deg, order);
      if (order === deg) {
        const k = deg === 1 ? 1 : Math.sqrt(1 - 1 / (2 * deg));
        const j = at2(deg - 1, deg - 1);
        P[i] = k * st * P[j];
        dP[i] = k * (st * dP[j] + ct * P[j]);
      } else {
        const j = at2(deg - 1, order);
        const root = Math.sqrt(deg * deg - order * order);
        const back = order <= deg - 2 ? Math.sqrt((deg - 1) ** 2 - order * order) : 0;
        const l = order <= deg - 2 ? at2(deg - 2, order) : 0;
        P[i] = ((2 * deg - 1) * ct * P[j] - back * (back ? P[l] : 0)) / root;
        dP[i] = ((2 * deg - 1) * (ct * dP[j] - st * P[j]) - back * (back ? dP[l] : 0)) / root;
      }
    }
  }

  let north = 0;
  let east = 0;
  let down = 0;
  for (let deg = 1; deg <= DEGREE; deg++) {
    const scale = (6371.2 / r) ** (deg + 2);
    for (let order = 0; order <= deg; order++) {
      const i = at2(deg, order);
      const g = WMM_G[i] + years * WMM_DG[i];
      const h = WMM_H[i] + years * WMM_DH[i];
      const cm = Math.cos(order * lng * RAD);
      const sm = Math.sin(order * lng * RAD);
      north += scale * (g * cm + h * sm) * dP[i];
      east += (scale * order * (g * sm - h * cm) * P[i]) / st;
      down -= scale * (deg + 1) * (g * cm + h * sm) * P[i];
    }
  }
  // Küresel düşeyden yerin gerçek düşeyine (elipsoit).
  const tilt = Math.atan2(z, p) - lat * RAD;
  const flatNorth = north * Math.cos(tilt) - down * Math.sin(tilt);
  const flatDown = down * Math.cos(tilt) + north * Math.sin(tilt);
  return {
    declination: Math.atan2(east, flatNorth) / RAD,
    strength: Math.hypot(north, east, down) / 1000,
    horizontal: Math.hypot(flatNorth, east) / 1000,
    down: flatDown / 1000
  };
}

/** Güç bu oranda ya da eğim bu kadar derece farklıysa yakında metal vardır. */
const STRENGTH_LIMIT = 0.25;
const DIP_LIMIT = 10;

export interface Disturbance {
  metal: boolean;
  /** Bozulmanın pusulada yapması beklenen hata (derece). */
  error: number;
}

/**
 * Ölçülen alan (güç ve aşağı parçası, mikrotesla) beklenenden ne kadar uzak. Fazlalığın yalnızca iki yönü görülebilir;
 * pusulayı saptıran üçüncü yönde de benzer büyüklükte olduğu varsayılır.
 */
export function disturbance(expected: MagneticField, strength: number, down: number): Disturbance {
  const flat = Math.sqrt(Math.max(0, strength ** 2 - down ** 2));
  const dip = (h: number, z: number) => Math.atan2(z, h) / RAD;
  const extra = Math.hypot(flat - expected.horizontal, down - expected.down) / Math.SQRT2;
  return {
    metal: Math.abs(strength / expected.strength - 1) > STRENGTH_LIMIT || Math.abs(dip(flat, down) - dip(expected.horizontal, expected.down)) > DIP_LIMIT,
    error: Math.atan(extra / expected.horizontal) / RAD
  };
}
