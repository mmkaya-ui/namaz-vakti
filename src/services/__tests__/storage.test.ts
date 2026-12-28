// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { dropOldDayKeys, normalizeCoords } from '@/services/storage';

beforeEach(() => localStorage.clear());

describe('Kayıtlar', () => {
  it('eski günlerin kayıtlarını siler, bugünkülere ve ötekilere dokunmaz', () => {
    const keep = ['timer_x_2026-12-28', 'checklist_ek_2026-12-28', 'notif_sent_2026-12-28_fajr', 'coords', 'tasbeeh_progress_morning'];
    const old = ['timer_my_id_2026-12-27', 'checklist_ek_2026-12-01', 'notif_sent_2026-12-27_fajr', 'tasbeeh_read_page_2025-01-02'];
    [...keep, ...old].forEach((key) => localStorage.setItem(key, '1'));
    dropOldDayKeys('2026-12-28');
    expect(Object.keys(localStorage).sort()).toEqual([...keep].sort());
  });

  it('konumu denetler', () => {
    expect(normalizeCoords({ lat: 41, lng: 29 })).toEqual({ lat: 41, lng: 29 });
    for (const bad of [null, {}, { lat: '41', lng: 29 }, { lat: 91, lng: 0 }, { lat: 1, lng: null }]) expect(normalizeCoords(bad)).toBeNull();
  });
});
