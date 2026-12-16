import { describe, expect, it } from 'vitest';
import {
  formatCountdown,
  formatMmSs,
  getLocalDateKey,
  getSecureRandomInt
} from '@/utils/date';

describe('date & random utilities', () => {
  it('formats local date keys as YYYY-MM-DD in local time', () => {
    const d = new Date(2026, 0, 5, 0, 15, 0); // Jan 5, 2026 00:15 local
    expect(getLocalDateKey(d)).toBe('2026-01-05');
  });

  it('clamps negative countdowns and formats durations clearly', () => {
    expect(formatCountdown(-5000)).toBe('0s');
    expect(formatCountdown(45_000)).toBe('45s');
    expect(formatCountdown(125_000)).toBe('2m 05s');
    expect(formatCountdown(3_900_000)).toBe('1h 5m');
  });

  it('formats mm:ss cleanly', () => {
    expect(formatMmSs(-10)).toBe('0:00');
    expect(formatMmSs(5)).toBe('0:05');
    expect(formatMmSs(300)).toBe('5:00');
  });

  it('returns bounded random integers', () => {
    for (let i = 0; i < 100; i++) {
      const val = getSecureRandomInt(1, 604);
      expect(val).toBeGreaterThanOrEqual(1);
      expect(val).toBeLessThanOrEqual(604);
      expect(Number.isInteger(val)).toBe(true);
    }
    expect(getSecureRandomInt(42, 42)).toBe(42);
  });
});
