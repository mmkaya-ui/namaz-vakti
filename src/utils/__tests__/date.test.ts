import { describe, expect, it } from 'vitest';
import {
  countdownParts,
  formatClockTime,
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
    const units = { hour: 'sa', minute: 'dk', second: 'sn' };
    const text = (ms: number) =>
      countdownParts(ms, units)
        .map(({ value, unit }) => `${value} ${unit}`)
        .join(' ');
    expect(text(-5000)).toBe('0 sn');
    expect(text(45_000)).toBe('45 sn');
    expect(text(125_000)).toBe('2 dk 05 sn');
    expect(text(3_900_000)).toBe('1 sa 5 dk');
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

  it('writes clock times with 24 hours and never as 24:05', () => {
    expect(formatClockTime(new Date(2026, 0, 5, 0, 5))).toBe('00:05');
    expect(formatClockTime(new Date(2026, 0, 5, 17, 40))).toBe('17:40');
  });
});
