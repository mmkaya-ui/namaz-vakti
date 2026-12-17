// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  NativeSessionInput,
  NativeSessionState,
  NativeTasksState,
  NativeZikrStep
} from '@/services/nativeBridge';

/**
 * Android tarafının (ZikrNativePlugin.kt + ZikrSessionController.kt) kurallarını taklit eden sahte katman.
 * Olaylar gerçekte olduğu gibi gecikmeli gelir.
 */
const phone = vi.hoisted(() => {
  type Listener = (data: unknown) => void;
  const listeners = new Map<string, Set<Listener>>();
  const p = {
    session: null as null | (NativeSessionInput & { rev: number; dirty: boolean; counts: number[] }),
    running: false,
    lockOn: false,
    floatingOn: false,
    tasks: { date: '', checked: [], rev: 0, dirty: false } as NativeTasksState,
    calls: [] as string[],
    emit(name: string, data: unknown) {
      const frozen = JSON.parse(JSON.stringify(data));
      setTimeout(() => listeners.get(name)?.forEach((l) => l(frozen)), 5);
    },
    state(): NativeSessionState {
      const base = {
        running: p.running,
        lockOn: p.running && p.lockOn,
        floatingOn: p.running && p.floatingOn,
        floatingVolumeKeys: true
      };
      if (!p.session) return base;
      const { mode, index, count, finished, date, rev, dirty, queue, counts } = p.session;
      return {
        ...base,
        mode,
        index,
        count,
        finished,
        date,
        rev,
        dirty,
        steps: queue.map((q: NativeZikrStep, i: number) => ({
          id: q.id,
          count: counts[i] ?? 0,
          remaining: q.duration > 0 ? Math.max(q.savedRemaining, -1) : -1
        }))
      };
    },
    replace(input: NativeSessionInput) {
      p.session = {
        ...input,
        rev: p.session?.rev ?? 0,
        dirty: false,
        counts: input.queue.map((q, i) => (i === input.index ? input.count : q.savedCount))
      };
      p.emit('sessionChanged', p.state());
    },
    /** Kilit ekranında veya yüzen sayaçta bir dokunuş */
    tap(times = 1) {
      for (let i = 0; i < times; i++) {
        const s = p.session;
        if (!s || s.finished) return;
        const step = s.queue[s.index];
        s.count += 1;
        s.counts[s.index] = s.count;
        if (step.target > 0 && s.count >= step.target) {
          if (s.index === s.queue.length - 1) s.finished = true;
          else {
            s.index += 1;
            s.count = s.queue[s.index].savedCount;
          }
        }
        s.date = p.today();
        s.rev += 1;
        s.dirty = true;
        p.emit('sessionChanged', p.state());
      }
    },
    today() {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    },
    reset() {
      listeners.clear();
      p.session = null;
      p.running = p.lockOn = p.floatingOn = false;
      p.tasks = { date: p.today(), checked: [], rev: 0, dirty: false };
      p.calls = [];
    }
  };
  const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  const methods: Record<string, (o: never) => unknown> = {
    addListener: ((name: string, l: Listener) => {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name)!.add(l);
      return { remove: async () => void listeners.get(name)!.delete(l) };
    }) as never,
    getSession: () => p.state(),
    startSession: ((o: NativeSessionInput & { surface: string }) => {
      if (!p.running) p.lockOn = p.floatingOn = false;
      if (o.surface === 'floating') p.floatingOn = true;
      else p.lockOn = true;
      p.running = true;
      p.replace(o);
      return p.state();
    }) as never,
    syncSession: ((o: NativeSessionInput & { baseRev: number }) => {
      const s = p.session;
      if (!p.running) return { ...p.state(), applied: false };
      if (s && s.mode === o.mode && s.date === o.date && o.baseRev < s.rev) {
        return { ...p.state(), applied: false };
      }
      p.replace(o);
      return { ...p.state(), applied: true };
    }) as never,
    stopSurface: ((o: { surface: string }) => {
      if (o.surface === 'floating') p.floatingOn = false;
      else p.lockOn = false;
      p.running = p.lockOn || p.floatingOn;
      return p.state();
    }) as never,
    ackSession: ((o: { rev: number }) => {
      if (p.session && p.session.rev === o.rev) p.session.dirty = false;
    }) as never,
    checkOverlayPermission: () => ({ granted: true }),
    getTasks: () => p.tasks,
    setTasks: ((o: { date: string; checked: number[]; baseRev: number }) => {
      if (!(p.tasks.dirty && p.tasks.date === o.date && o.baseRev < p.tasks.rev)) {
        p.tasks = { ...p.tasks, date: o.date, checked: o.checked, dirty: false };
      }
      return p.tasks;
    }) as never,
    ackTasks: ((o: { rev: number }) => {
      if (p.tasks.rev === o.rev) p.tasks.dirty = false;
    }) as never
  };
  const plugin = new Proxy(
    {},
    {
      get: (_, name: string) => async (...args: unknown[]) => {
        p.calls.push(name);
        if (name === 'addListener') return (methods.addListener as unknown as (...a: unknown[]) => unknown)(...args);
        const result = methods[name]?.(copy(args[0] ?? {}) as never);
        return result === undefined ? undefined : copy(result);
      }
    }
  );
  return Object.assign(p, { plugin });
});

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' },
  registerPlugin: () => phone.plugin
}));

import { TasbeehView } from '@/components/views/TasbeehView';
import { AppProvider } from '@/context/AppContext';
import { pullChecklist } from '@/services/widgetSync';

const today = phone.today();
const store = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));
const read = (key: string) => JSON.parse(localStorage.getItem(key) ?? 'null');
const settle = (ms = 40) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const open = async () => {
  const view = render(
    <AppProvider>
      <TasbeehView />
    </AppProvider>
  );
  await settle();
  return view;
};
const lockButton = () => screen.getByRole('button', { name: /Kilit Ekranı/ });
const floatButton = () => screen.getByRole('button', { name: /Yüzen Zikir/ });
const progress = (mode = 'morning') => read(`tasbeeh_progress_${mode}`);

const reading = (title: string): NativeZikrStep => ({
  kind: 'standard',
  id: title,
  title,
  arabic: '',
  target: 19,
  minTarget: 0,
  duration: 0,
  skippable: true,
  savedCount: 0,
  savedRemaining: -1
});

beforeEach(() => {
  localStorage.clear();
  phone.reset();
  store('appLang', 'tr');
  store('coords', { lat: 41, lng: 29 });
  store('lastZikrMode', 'morning');
  // Bu testler listeyi kendileri seçer; vakte göre açılış zikrTime.test.tsx içinde denenir.
  store('appSettings', { autoZikrMode: false });
});
afterEach(cleanup);

describe('3.1.0 hataları', () => {
  it('A: kilit modu hiç açılmadıysa uygulama açılışı ilerlemeyi sıfırlamaz', async () => {
    store('tasbeeh_progress_morning', { date: today, idx: 2, cnt: 5 });
    await open();
    expect(progress()).toEqual({ date: today, idx: 2, cnt: 5 });
  });

  it('B: dünkü "tamamlandı" bugünü bitmiş göstermez', async () => {
    phone.session = {
      mode: 'morning', lang: 'tr', date: '2020-01-01', index: 0, count: 0, finished: true,
      queue: [reading('a')], rev: 9, dirty: true, counts: [19]
    };
    await open();
    expect(read('tasbeeh_status_morning')).toBeNull();
    expect(screen.queryByText('Tamamlandı')).toBeNull();
    expect(progress()).toEqual({ date: today, idx: 0, cnt: 0 });
  });

  it('C: uygulamadaki her dokunuş bildirime gider', async () => {
    await open();
    fireEvent.click(lockButton());
    await settle();
    expect(phone.running).toBe(true);
    const ring = screen.getAllByText('0')[0];
    for (let i = 1; i <= 8; i++) {
      fireEvent.click(ring);
      await settle(i % 2 ? 1 : 12);
    }
    await settle();
    expect(progress().cnt).toBe(8);
    expect(phone.session?.count).toBe(8);
  });

  it('D: kilit modu kapatıldıktan sonra sayı eskiye dönmez', async () => {
    await open();
    fireEvent.click(lockButton());
    await settle();
    phone.tap(4);
    await settle();
    expect(progress().cnt).toBe(4);
    fireEvent.click(lockButton());
    await settle();
    expect(phone.running).toBe(false);
    const ring = screen.getAllByText('4')[0];
    for (let i = 0; i < 6; i++) {
      fireEvent.click(ring);
      await settle(5);
    }
    expect(progress().cnt).toBe(10);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    await settle();
    expect(progress().cnt).toBe(10);
    cleanup();
    await open();
    expect(progress().cnt).toBe(10);
  });
});

describe('ortak oturum', () => {
  it('kilit ekranında biten zikir uygulamada da sonrakine geçer', async () => {
    await open();
    fireEvent.click(lockButton());
    await settle();
    phone.tap(19);
    await settle();
    expect(phone.session?.index).toBe(1);
    expect(progress()).toEqual({ date: today, idx: 1, cnt: 0 });
    expect(screen.getByText(/Estağfirullah \(5 dk\)/)).toBeTruthy();
  });

  it('telefon ve uygulama art arda sayınca dokunuş kaybolmaz', async () => {
    await open();
    fireEvent.click(floatButton());
    await settle();
    const ring = screen.getAllByText('0')[0];
    fireEvent.click(ring);
    await settle();
    phone.tap(3);
    await settle();
    fireEvent.click(ring);
    await settle();
    expect(progress().cnt).toBe(5);
    expect(phone.session?.count).toBe(5);
  });

  it('çok hızlı dokunuşta kendi yankısı sayıyı geri almaz', async () => {
    await open();
    fireEvent.click(floatButton());
    await settle();
    const ring = screen.getAllByText('0')[0];
    for (let i = 0; i < 18; i++) {
      fireEvent.click(ring);
      await settle(3);
    }
    await settle();
    expect(progress().cnt).toBe(18);
    expect(phone.session?.count).toBe(18);
  });

  it('uygulama kapalıyken çekilenler açılınca kaydedilir, başka sekme açık olsa da', async () => {
    const view = await open();
    fireEvent.click(lockButton());
    await settle();
    view.unmount();
    phone.tap(7);
    store('lastZikrMode', 'ikindi');
    await open();
    expect(progress()).toEqual({ date: today, idx: 0, cnt: 7 });
    expect(progress('ikindi')).toEqual({ date: today, idx: 0, cnt: 0 });
    expect(phone.session?.dirty).toBe(false);
  });

  it('kilit ekranında hepsi bitince uygulama tamamlandı gösterir, sıfırlayınca telefon da sıfırlanır', async () => {
    store('lastZikrMode', 'night');
    await open();
    fireEvent.click(lockButton());
    await settle();
    phone.tap(11);
    await settle();
    expect(read('tasbeeh_status_night')).toEqual({ date: today, finished: true });
    fireEvent.click(screen.getByRole('button', { name: 'Sıfırla' }));
    await settle();
    expect(phone.session?.finished).toBe(false);
    expect(phone.session?.count).toBe(0);
  });

  it('dünden kalan oturum uygulama açılınca bugünden başlar', async () => {
    phone.running = phone.lockOn = true;
    phone.session = {
      mode: 'morning', lang: 'tr', date: '2020-01-01', index: 3, count: 6, finished: false,
      queue: [reading('a'), reading('b'), reading('c'), reading('d')], rev: 4, dirty: true, counts: [19, 19, 19, 6]
    };
    await open();
    await settle();
    expect(phone.session?.date).toBe(today);
    expect(phone.session?.index).toBe(0);
    expect(phone.session?.count).toBe(0);
  });
});

describe('kişisel liste', () => {
  const zikr = (id: string, target: number) => ({
    id, title: id, type: 'standard', target, duration: 0, minTarget: 0, text: ''
  });

  beforeEach(() => {
    store('lastZikrMode', 'personal');
    store('customZikrs', [zikr('Subhanallah', 3), zikr('Elhamdulillah', 3), zikr('Allahuekber', 4)]);
  });

  it('bitmemiş ilk zikirden başlar, her zikrin sayısı ayrı saklanır', async () => {
    store('tasbeeh_progress_personal_id_Subhanallah', { date: today, cnt: 3 });
    store('tasbeeh_progress_personal_id_Elhamdulillah', { date: today, cnt: 1 });
    await open();
    fireEvent.click(floatButton());
    await settle();
    expect(phone.session?.index).toBe(1);
    expect(phone.session?.count).toBe(1);
    phone.tap(3);
    await settle();
    expect(read('tasbeeh_progress_personal_id_Elhamdulillah')).toEqual({ date: today, cnt: 3 });
    expect(read('tasbeeh_progress_personal_id_Allahuekber')).toEqual({ date: today, cnt: 1 });
    expect(screen.getByText('1/4')).toBeTruthy();
  });

  it('uygulamada biten zikirden sonra telefon listedeki sonrakine geçer', async () => {
    await open();
    fireEvent.click(screen.getByText('Subhanallah'));
    await settle();
    fireEvent.click(floatButton());
    await settle();
    const ring = screen.getAllByText('0')[0];
    for (let i = 0; i < 3; i++) {
      fireEvent.click(ring);
      await settle(10);
    }
    await settle(300);
    expect(read('tasbeeh_progress_personal_id_Subhanallah').cnt).toBe(3);
    expect(phone.session?.index).toBe(1);
    expect(phone.session?.count).toBe(0);
  });

  it('zamanı sıfırla telefondaki oturumu da başa alır', async () => {
    store('tasbeeh_progress_personal_id_Subhanallah', { date: today, cnt: 3 });
    await open();
    fireEvent.click(floatButton());
    await settle();
    phone.tap(2);
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Başa Dön' }));
    fireEvent.click(screen.getByRole('button', { name: 'Emin misin?' }));
    await settle();
    expect(phone.session?.index).toBe(0);
    expect(phone.session?.count).toBe(0);
    expect(phone.session?.queue.every((q) => q.savedCount === 0)).toBe(true);
  });

  it('liste boşsa serbest sayaç açılır ve uygulama kaydına karışmaz', async () => {
    store('customZikrs', []);
    await open();
    fireEvent.click(floatButton());
    await settle();
    expect(phone.session?.mode).toBe('free');
    phone.tap(12);
    await settle();
    expect(phone.session?.count).toBe(12);
    expect(Object.keys(localStorage).filter((k) => k.includes('free'))).toEqual([]);
    fireEvent.click(floatButton());
    await settle();
    expect(phone.running).toBe(false);
    fireEvent.click(floatButton());
    await settle();
    expect(phone.session?.count).toBe(12);
  });
});

describe('Günlük Ödevler widget', () => {
  it("widget'tan işaretlenen görev uygulamada da işaretli olur, uygulamadaki işaret widget'a gider", async () => {
    store('lastZikrMode', 'ek');
    await open();
    phone.tasks = { date: today, checked: [1], rev: 1, dirty: true };
    await act(() => pullChecklist());
    expect(read(`checklist_ek_${today}`)).toEqual({ 1: true });
    expect(phone.tasks.dirty).toBe(false);
    fireEvent.click(screen.getByText(/"Kaf" "Nun" "Mim"/));
    await waitFor(() => expect(phone.tasks.checked).toEqual([0, 1]));
  });
});
