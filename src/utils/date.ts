export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getSecureRandomInt(min: number, max: number): number {
  const low = Math.ceil(min);
  const high = Math.floor(max);
  if (high <= low) return low;
  const range = high - low + 1;

  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    // Rejection sampling avoids modulo bias cleanly
    const maxUnbiased = Math.floor(0xffffffff / range) * range;
    const array = new Uint32Array(1);
    let value = 0;
    do {
      window.crypto.getRandomValues(array);
      value = array[0];
    } while (value >= maxUnbiased);
    return low + (value % range);
  }
  return Math.floor(Math.random() * range) + low;
}

/** Her dilde 24 saat. Bazı telefonların kendi biçimlendirmesi gece yarısını "24:05" yazar. */
export function formatClockTime(date: Date): string {
  return [date.getHours(), date.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':');
}

export interface CountdownUnits {
  hour: string;
  minute: string;
  second: string;
}

/** Kalan süre, birimleri ayrı: "1 sa 5 dk". Birimler ekranda sayılardan küçük yazılır. */
export function countdownParts(ms: number, units: CountdownUnits): { value: string; unit: string }[] {
  const safeMs = Math.max(0, ms);
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return [
      { value: String(hours), unit: units.hour },
      { value: String(minutes), unit: units.minute }
    ];
  }
  if (minutes > 0) {
    return [
      { value: String(minutes), unit: units.minute },
      { value: String(seconds).padStart(2, '0'), unit: units.second }
    ];
  }
  return [{ value: String(seconds), unit: units.second }];
}

export function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}
