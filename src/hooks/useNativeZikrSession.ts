import { useCallback, useEffect, useRef, useState } from 'react';
import {
  addSessionListener,
  checkOverlayPermission,
  getSession,
  isNativeAndroid,
  requestOverlayPermission,
  startSession,
  stopSurface,
  syncSession,
  type NativeSessionInput,
  type NativeSessionState,
  type ZikrSurface
} from '@/services/nativeBridge';
import { FREE_MODE, persistNativeSession, toNativeSettings } from '@/services/zikrSession';
import type { AppSettings } from '@/types';
import { getLocalDateKey } from '@/utils/date';

interface Options {
  /** Bu ekranın oturum adı; "free" ise sayaç uygulama ekranına bağlı değildir. */
  mode: string;
  settings: AppSettings;
  /** O anki ekran durumu; gönderilecek bir şey yoksa null. */
  snapshot: () => NativeSessionInput | null;
  /** Android tarafında yapılan değişiklik bu ekrana yansıtılır. */
  onNativeChange: (state: NativeSessionState) => void;
  permissionHint: { lock: string; floating: string };
}

/**
 * Zikir ekranı ile Android'deki oturumu (kilit ekranı, yüzen sayaç, siyah ekran) eşit tutar.
 * Android tarafı her değişiklikte sıra numarasını (rev) artırır. Ekran yalnızca daha yeni bir
 * numara görünce değişir; kendi gönderdiğinin yankısı sayıyı geri almaz.
 */
export function useNativeZikrSession({ mode, settings, snapshot, onNativeChange, permissionHint }: Options) {
  const native = isNativeAndroid();
  const [state, setState] = useState<NativeSessionState | null>(null);
  const lastRef = useRef<NativeSessionState | null>(null);
  const seenRevRef = useRef(-1);
  const readyRef = useRef(false);

  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const onChangeRef = useRef(onNativeChange);
  onChangeRef.current = onNativeChange;

  const matches = useCallback(
    (s: NativeSessionState | null): s is NativeSessionState => Boolean(s?.running && s.mode === mode),
    [mode]
  );

  const receive = useCallback(
    (s: NativeSessionState) => {
      const saved = persistNativeSession(s);
      const rev = s.rev ?? 0;
      const isNews = saved || rev > seenRevRef.current;
      lastRef.current = s;
      seenRevRef.current = Math.max(seenRevRef.current, rev);
      setState(s);
      if (!isNews || s.mode !== mode || s.date !== getLocalDateKey()) return;
      // Çalışmayan oturumun eski durumu, uygulamada sonradan yapılanların üzerine yazılmaz.
      if (s.running || saved) onChangeRef.current(s);
    },
    [mode]
  );

  const push = useCallback(
    async (session: NativeSessionInput | null = snapshotRef.current()) => {
      if (!native || mode === FREE_MODE || !session || !matches(lastRef.current)) return;
      const result = await syncSession(session, seenRevRef.current);
      // Reddedildiyse telefonda daha yeni bir sayı var; onu alırız.
      if (result && result.running && result.applied === false) receive(result);
    },
    [native, mode, matches, receive]
  );

  useEffect(() => {
    if (!native) return;
    let alive = true;
    const pull = () => {
      void getSession().then((s) => {
        if (!alive || !s) return;
        receive(s);
        readyRef.current = true;
        // Dünden kalan oturum, uygulama açılınca bugünün durumuna döner. Arka plandayken dokunmayız:
        // gece yarısı zikir çekmeye devam eden birinin sayısı silinmesin.
        if (matches(s) && s.date !== getLocalDateKey() && document.visibilityState === 'visible') {
          void push();
        }
      });
    };
    pull();
    const unsubscribe = addSessionListener((s) => {
      if (alive) receive(s);
    });
    const onVisible = () => {
      if (document.visibilityState === 'visible') pull();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [native, receive, matches, push]);

  /** Ekrandaki sayı değişince çağrılır; Android'de aynı durum varsa bir şey göndermez. */
  const pushIfChanged = useCallback(
    (force = false) => {
      const last = lastRef.current;
      if (!readyRef.current || !matches(last)) return;
      const current = snapshotRef.current();
      if (!current) return;
      const same =
        last.date === current.date &&
        last.index === current.index &&
        last.count === current.count &&
        Boolean(last.finished) === current.finished;
      if (same && !force) return;
      lastRef.current = {
        ...last,
        date: current.date,
        index: current.index,
        count: current.count,
        finished: current.finished
      };
      void push();
    },
    [matches, push]
  );

  const toggle = useCallback(
    async (surface: ZikrSurface, session: NativeSessionInput | null) => {
      const last = lastRef.current;
      const active = matches(last) && (surface === 'lock' ? last.lockOn : last.floatingOn);
      if (active) {
        const s = await stopSurface(surface);
        if (s) receive(s);
        return;
      }
      if (!session) return;
      if (surface === 'floating' && !(await checkOverlayPermission())) {
        globalThis.alert?.(permissionHint.floating);
        await requestOverlayPermission();
        return;
      }
      try {
        const s = await startSession(surface, session, toNativeSettings(settings));
        if (s) receive(s);
      } catch {
        globalThis.alert?.(permissionHint.lock);
      }
    },
    [matches, receive, settings, permissionHint.floating, permissionHint.lock]
  );

  return {
    lockOn: matches(state) && state.lockOn,
    floatingOn: matches(state) && state.floatingOn,
    /** Serbest sayaç yeniden açılınca kaldığı yerden sürer. */
    freeCount: state?.mode === FREE_MODE && state.date === getLocalDateKey() ? state.count ?? 0 : 0,
    toggle,
    push,
    pushIfChanged
  };
}
