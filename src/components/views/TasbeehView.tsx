import { memo, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { BookOpen, CheckCircle, ChevronRight, Layers, Lock, Plus, RotateCw, Trash2 } from 'lucide-react';
import { LoadingView } from '@/components/LoadingView';
import { AddZikrModal } from '@/components/tasbeeh/AddZikrModal';
import { ChecklistCard } from '@/components/tasbeeh/ChecklistCard';
import { CounterCard } from '@/components/tasbeeh/CounterCard';
import { FetchableZikrCard } from '@/components/tasbeeh/FetchableZikrCard';
import { MultiAyahReadingCard } from '@/components/tasbeeh/MultiAyahReadingCard';
import { useApp } from '@/context/AppContext';
import { useBackStep } from '@/hooks/useBackButton';
import { useNativeZikrSession } from '@/hooks/useNativeZikrSession';
import { AudioService, triggerVibrate } from '@/services/audio';
import {
  addVolumeTapListener,
  getSession,
  isNativeAndroid,
  setVolumeCaptureActive,
  zikrPageOpened,
  type NativeSessionInput,
  type NativeSessionState
} from '@/services/nativeBridge';
import { sendNotification } from '@/services/notifications';
import { STORAGE_KEYS, StorageService } from '@/services/storage';
import { addChecklistListener, pushChecklist } from '@/services/widgetSync';
import {
  buildNativeQueue,
  buildZikrList,
  personalProgressKey,
  savedPersonalCount,
  timerKey
} from '@/services/zikrList';
import { FREE_MODE, registerSessionStarter } from '@/services/zikrSession';
import { zikrSlot } from '@/services/zikrTime';
import type { AppSettings, CustomZikr, ZikrItem, ZikrMode } from '@/types';
import { formatMmSs, getLocalDateKey } from '@/utils/date';

const MODES: ZikrMode[] = ['morning', 'ikindi', 'night', 'ek', 'personal'];

/** Uygulama bu kadar arkada kaldıysa dönüşte liste yeniden vakte göre seçilir. */
const AWAY_MS = 15 * 60_000;

function provideTapFeedback(
  isFinish: boolean,
  isSilentReading: boolean,
  settings: AppSettings
): void {
  if (isFinish) {
    triggerVibrate(400, settings.vibrationEnabled);
    if (settings.soundEnabled) AudioService.play('finish');
  } else {
    triggerVibrate(40, settings.vibrationEnabled);
    if (settings.soundEnabled && !isSilentReading) AudioService.play('tick');
  }
}

const TasbeehContent = memo(function TasbeehContent({
  mode,
  setModeParent,
  isActive
}: {
  mode: ZikrMode;
  setModeParent: (mode: ZikrMode) => void;
  isActive: boolean;
}) {
  const { t, lang, settings, fs, localDateKey } = useApp();

  const [customZikrs, setCustomZikrs] = useState<CustomZikr[]>(() =>
    StorageService.get<CustomZikr[]>(STORAGE_KEYS.CUSTOM_ZIKRS, [])
  );

  const [index, setIndex] = useState<number>(() => {
    const p = StorageService.getNullable<{ date?: string; idx?: number }>(`tasbeeh_progress_${mode}`);
    return p && p.date === localDateKey ? p.idx ?? 0 : 0;
  });

  const [count, setCount] = useState<number>(() => {
    const p = StorageService.getNullable<{ date?: string; cnt?: number }>(`tasbeeh_progress_${mode}`);
    return p && p.date === localDateKey ? p.cnt ?? 0 : 0;
  });

  const [isFinishedToday, setIsFinishedToday] = useState<boolean>(() => {
    const s = StorageService.getNullable<{ date?: string; finished?: boolean }>(
      `tasbeeh_status_${mode}`
    );
    return Boolean(s && s.date === localDateKey && s.finished);
  });

  const [checklistState, setChecklistState] = useState<Record<number, boolean>>(() =>
    StorageService.get<Record<number, boolean>>(`checklist_${mode}_${localDateKey}`, {})
  );

  const [activePersonalId, setActivePersonalId] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [resetConfirm, setResetConfirm] = useState(false);
  const [timerEpoch, setTimerEpoch] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const [showAddModal, setShowAddModal] = useState(false);
  // Kilit ekranında çekilen kişisel zikirler listede de güncel görünsün.
  const [, refreshList] = useReducer((n: number) => n + 1, 0);
  const nativeAndroid = isNativeAndroid();

  const countRef = useRef(count);
  countRef.current = count;
  const timeLeftRef = useRef(timeLeft);
  timeLeftRef.current = timeLeft;
  const activePersonalIdRef = useRef(activePersonalId);
  activePersonalIdRef.current = activePersonalId;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const cooldownTimerRef = useRef<number | null>(null);
  const resetConfirmTimerRef = useRef<number | null>(null);
  const autoAdvanceTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (cooldownTimerRef.current) window.clearTimeout(cooldownTimerRef.current);
      if (resetConfirmTimerRef.current) window.clearTimeout(resetConfirmTimerRef.current);
      if (autoAdvanceTimerRef.current) window.clearTimeout(autoAdvanceTimerRef.current);
    };
  }, []);

  const triggerCooldown = useCallback(() => {
    setCooldown(true);
    if (cooldownTimerRef.current) window.clearTimeout(cooldownTimerRef.current);
    cooldownTimerRef.current = window.setTimeout(() => setCooldown(false), 450);
  }, []);

  const zikrList = useMemo<ZikrItem[]>(
    () => buildZikrList(mode, lang, t, customZikrs),
    [mode, t, lang, customZikrs]
  );

  const activePersonalIdx = useMemo(
    () => (activePersonalId ? zikrList.findIndex((z) => z.id === activePersonalId) : -1),
    [activePersonalId, zikrList]
  );

  const current: ZikrItem | null =
    mode === 'personal'
      ? activePersonalIdx >= 0
        ? zikrList[activePersonalIdx]
        : null
      : zikrList[index] ?? zikrList[0] ?? null;

  // ---- Android: kilit ekranı, yüzen sayaç ve siyah ekranla ortak oturum ----

  const sessionMode =
    mode === 'ek' || (mode === 'personal' && customZikrs.length === 0) ? FREE_MODE : mode;

  /** Ekrandaki durum; kişisel listede açık bir zikir yoksa null. */
  const nativeSnapshot = useCallback((): NativeSessionInput | null => {
    if (sessionMode === FREE_MODE) return null;
    const personal = mode === 'personal';
    if (personal && activePersonalIdx < 0) return null;
    const date = getLocalDateKey();
    return {
      mode,
      lang,
      date,
      index: personal ? activePersonalIdx : index,
      count,
      finished: !personal && isFinishedToday,
      queue: buildNativeQueue(zikrList, mode, date)
    };
  }, [sessionMode, mode, lang, activePersonalIdx, index, count, isFinishedToday, zikrList]);

  /** Listenin verilen adımından başlayan oturum (kişisel liste ve sıfırlama için). */
  const sessionAt = useCallback(
    (at: number): NativeSessionInput => {
      const date = getLocalDateKey();
      const queue = buildNativeQueue(zikrList, mode, date);
      const step = queue[at];
      const done = Boolean(step && step.target > 0 && step.savedCount >= step.target);
      return {
        mode,
        lang,
        date,
        index: at,
        count: step && !done ? step.savedCount : 0,
        finished: !step,
        queue
      };
    },
    [zikrList, mode, lang]
  );

  const applyNativeState = useCallback(
    (s: NativeSessionState) => {
      if (sessionMode === FREE_MODE) return;
      const step = s.steps?.[s.index ?? 0];
      if (mode === 'personal') {
        refreshList();
        if (!activePersonalIdRef.current) return;
        if (s.finished || !step) {
          setActivePersonalId(null);
          setCount(0);
          return;
        }
        setActivePersonalId(step.id);
        setCount(s.count ?? 0);
      } else {
        setIndex(s.index ?? 0);
        setCount(s.count ?? 0);
        setIsFinishedToday(Boolean(s.finished));
      }
      if (!s.finished && step && step.remaining >= 0 && Math.abs(step.remaining - timeLeftRef.current) > 2) {
        StorageService.set(timerKey(step.id, getLocalDateKey()), step.remaining);
        setTimerEpoch((e) => e + 1);
      }
    },
    [sessionMode, mode]
  );

  const {
    lockOn,
    floatingOn,
    freeCount,
    toggle: toggleNative,
    push: pushNative,
    pushIfChanged
  } = useNativeZikrSession({
    mode: sessionMode,
    settings,
    snapshot: nativeSnapshot,
    onNativeChange: applyNativeState,
    permissionHint: { lock: t('lockscreenPermissionHint'), floating: t('floatingPermissionHint') }
  });

  useEffect(() => {
    pushIfChanged();
  }, [pushIfChanged, index, count, isFinishedToday, activePersonalId]);

  // Sayı aynı kalsa da süre sıfırlanınca, dil veya liste değişince bildirim yenilenir.
  const firstPushRef = useRef(true);
  useEffect(() => {
    if (firstPushRef.current) {
      firstPushRef.current = false;
      return;
    }
    pushIfChanged(true);
  }, [pushIfChanged, timerEpoch, lang, customZikrs]);

  const handleToggleNative = useCallback(
    (surface: 'lock' | 'floating') => {
      let session: NativeSessionInput;
      if (sessionMode === FREE_MODE) {
        session = {
          mode: FREE_MODE,
          lang,
          date: getLocalDateKey(),
          index: 0,
          count: freeCount,
          finished: false,
          queue: [
            {
              kind: 'infinite',
              id: FREE_MODE,
              title: t('freeCounter'),
              arabic: '',
              target: 0,
              minTarget: 0,
              duration: 0,
              skippable: false,
              savedCount: 0,
              savedRemaining: -1
            }
          ]
        };
      } else {
        const current = nativeSnapshot();
        if (current) {
          session = current;
        } else {
          // Kişisel listede zikir açılmadıysa bugün bitmemiş ilk zikirden başla.
          const queue = buildNativeQueue(zikrList, mode, getLocalDateKey());
          const open = queue.findIndex((q) =>
            q.target > 0 ? q.savedCount < q.target : q.savedRemaining !== 0
          );
          session = sessionAt(Math.max(0, open));
        }
      }
      void toggleNative(surface, session);
    },
    [sessionMode, lang, freeCount, t, nativeSnapshot, zikrList, mode, sessionAt, toggleNative]
  );

  useEffect(() => registerSessionStarter(handleToggleNative), [handleToggleNative]);

  // Ana ekrandaki "Günlük Ödevler" widget'ından işaretleme
  useEffect(() => {
    if (mode !== 'ek') return;
    return addChecklistListener(() => {
      setChecklistState(
        StorageService.get<Record<number, boolean>>(`checklist_${mode}_${getLocalDateKey()}`, {})
      );
    });
  }, [mode]);

  // Persist non-personal progress
  const saveProgress = useCallback(
    (idx: number, cnt: number) => {
      StorageService.set(`tasbeeh_progress_${mode}`, { date: getLocalDateKey(), idx, cnt });
    },
    [mode]
  );

  useEffect(() => {
    if (!isFinishedToday && mode !== 'personal') {
      saveProgress(index, count);
    }
  }, [index, count, saveProgress, isFinishedToday, mode]);

  useEffect(() => {
    StorageService.set(STORAGE_KEYS.CUSTOM_ZIKRS, customZikrs);
  }, [customZikrs]);

  // Timestamp-based countdown timer (accurate across background sleep, no per-second interval churn)
  const activeTimerId =
    current && (current.kind === 'timer' || current.kind === 'min_timer') ? current.id : null;
  const activeTimerDuration =
    current && (current.kind === 'timer' || current.kind === 'min_timer') ? current.duration : 0;
  const activeTimerKind = current?.kind ?? null;
  const activeTimerMinTarget = current?.kind === 'min_timer' ? current.minTarget : 0;

  useEffect(() => {
    if (!activeTimerId || (activeTimerKind !== 'timer' && activeTimerKind !== 'min_timer')) {
      setTimeLeft(0);
      return;
    }
    if (isFinishedToday) return;

    const today = getLocalDateKey();
    const storageKey = `timer_${activeTimerId}_${today}`;
    const saved = StorageService.getNullable<number>(storageKey);
    const initialSec =
      saved !== null && typeof saved === 'number' && saved >= 0 && saved <= activeTimerDuration
        ? saved
        : activeTimerDuration;

    setTimeLeft(initialSec);
    if (initialSec <= 0) return;

    const endAt = Date.now() + initialSec * 1000;
    let lastReported = initialSec;

    const tick = () => {
      const remaining = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      if (remaining !== lastReported) {
        lastReported = remaining;
        StorageService.set(storageKey, remaining);
        setTimeLeft(remaining);

        if (remaining === 0) {
          window.clearInterval(intervalId);
          const readyToFinish =
            activeTimerKind === 'timer' ||
            (activeTimerKind === 'min_timer' && countRef.current >= activeTimerMinTarget);
          if (readyToFinish) {
            triggerVibrate([200, 100, 200], settingsRef.current.vibrationEnabled);
            if (settingsRef.current.soundEnabled) AudioService.play('finish');
          } else {
            triggerVibrate(60, settingsRef.current.vibrationEnabled);
            if (settingsRef.current.soundEnabled) AudioService.play('tick');
          }
        }
      }
    };

    const intervalId = window.setInterval(tick, 250);
    const onVis = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [
    activeTimerId,
    activeTimerKind,
    activeTimerDuration,
    activeTimerMinTarget,
    isFinishedToday,
    timerEpoch
  ]);

  const toggleChecklistItem = useCallback(
    (itemIndex: number) => {
      const today = getLocalDateKey();
      const key = `checklist_${mode}_${today}`;
      const currentState = StorageService.get<Record<number, boolean>>(key, {});
      const newState = { ...currentState, [itemIndex]: !currentState[itemIndex] };
      setChecklistState(newState);
      StorageService.set(key, newState);
      void pushChecklist(lang);
      if (newState[itemIndex] && settings.soundEnabled) AudioService.play('tick');
    },
    [mode, lang, settings.soundEnabled]
  );

  const resetAll = useCallback(() => {
    const today = getLocalDateKey();
    StorageService.remove(`tasbeeh_status_${mode}`);
    StorageService.remove(`tasbeeh_progress_${mode}`);
    StorageService.remove(`checklist_${mode}_${today}`);
    if (mode === 'morning') StorageService.remove(`timer_estag_${today}`);
    if (mode === 'ikindi') StorageService.remove(`tasbeeh_read_page_${today}`);
    if (mode === 'personal') {
      customZikrs.forEach((z) => {
        StorageService.remove(personalProgressKey(z.id));
        StorageService.remove(`timer_${z.id}_${today}`);
      });
      setActivePersonalId(null);
    }
    setChecklistState({});
    setIsFinishedToday(false);
    setIndex(0);
    setCount(0);
    setCooldown(false);
    setTimerEpoch((e) => e + 1);
    if (mode === 'ek') void pushChecklist(lang);
    else void pushNative(sessionAt(0));
  }, [mode, customZikrs, lang, pushNative, sessionAt]);

  const resetTime = useCallback(() => {
    if (!resetConfirm) {
      setResetConfirm(true);
      if (resetConfirmTimerRef.current) window.clearTimeout(resetConfirmTimerRef.current);
      resetConfirmTimerRef.current = window.setTimeout(() => setResetConfirm(false), 3000);
      return;
    }
    resetAll();
    setResetKey((prev) => prev + 1);
    setResetConfirm(false);
  }, [resetConfirm, resetAll]);

  const resetLocal = useCallback(() => {
    setCount(0);
    if (mode === 'personal' && activePersonalId) {
      StorageService.set(personalProgressKey(activePersonalId), {
        date: getLocalDateKey(),
        cnt: 0
      });
      StorageService.remove(`timer_${activePersonalId}_${getLocalDateKey()}`);
      setTimerEpoch((e) => e + 1);
      return;
    }

    saveProgress(index, 0);
    if (current && (current.kind === 'timer' || current.kind === 'min_timer')) {
      StorageService.remove(`timer_${current.id}_${getLocalDateKey()}`);
      setTimerEpoch((e) => e + 1);
    }
  }, [mode, activePersonalId, index, saveProgress, current]);

  const next = useCallback(() => {
    triggerCooldown();
    if (index < zikrList.length - 1) {
      const newIdx = index + 1;
      setIndex(newIdx);
      setCount(0);
      saveProgress(newIdx, 0);
    } else {
      const today = getLocalDateKey();
      StorageService.set(`tasbeeh_status_${mode}`, { date: today, finished: true });
      StorageService.remove(`tasbeeh_progress_${mode}`);
      setIsFinishedToday(true);
      void sendNotification(t('completed'), {
        body: t('zikrCompletedTemplate', { mode: t(`${mode}Zikr`) })
      });
    }
  }, [triggerCooldown, index, zikrList.length, saveProgress, mode, t]);

  const tap = useCallback(() => {
    if (isFinishedToday || cooldown || !current) return;

    if (current.kind === 'reading_special') {
      if (count < current.target - 1) {
        triggerCooldown();
        const newCount = count + 1;
        setCount(newCount);
        provideTapFeedback(newCount + 1 >= current.target, true, settings);
        saveProgress(index, newCount);
      }
      return;
    }

    if (current.kind === 'reading_page' || current.kind === 'checklist') return;

    if (
      current.kind === 'infinite' ||
      current.kind === 'timer' ||
      current.kind === 'min_timer' ||
      count < current.target
    ) {
      const newCount = count + 1;
      setCount(newCount);
      const isDoneStandard = current.kind === 'standard' && newCount === current.target;
      const isDoneMinTimer =
        current.kind === 'min_timer' && timeLeft === 0 && newCount === current.minTarget;

      provideTapFeedback(isDoneStandard || isDoneMinTimer, false, settings);
      if (isDoneStandard) {
        autoAdvanceTimerRef.current = window.setTimeout(() => next(), 200);
      } else {
        saveProgress(index, newCount);
      }
    }
  }, [isFinishedToday, cooldown, current, count, timeLeft, settings, saveProgress, index, next, triggerCooldown]);

  // Personal zikr handlers (ID-based persistence!)
  const addCustomZikr = useCallback((zikr: CustomZikr) => {
    setCustomZikrs((prev) => [...prev, zikr]);
  }, []);

  const deleteCustomZikr = useCallback((id: string) => {
    const today = getLocalDateKey();
    setCustomZikrs((prev) => prev.filter((z) => z.id !== id));
    setActivePersonalId((prev) => (prev === id ? null : prev));
    StorageService.remove(personalProgressKey(id));
    StorageService.remove(`timer_${id}_${today}`);
  }, []);

  const openPersonalZikr = useCallback((id: string) => {
    const today = getLocalDateKey();
    // Sitede tarayıcının geri hareketi de listeye dönsün.
    if (!nativeAndroid) window.history.pushState({ tab: 'tasbeeh', zikr: true }, '', '#tasbeeh');
    setActivePersonalId(id);
    setCount(savedPersonalCount(id, today));
  }, [nativeAndroid]);

  const closePersonalZikr = useCallback(() => {
    setActivePersonalId(null);
    setCount(0);
    if (!nativeAndroid && window.history.state?.zikr) window.history.back();
  }, [nativeAndroid]);

  useBackStep(isActive && activePersonalId !== null, closePersonalZikr);

  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      if (!activePersonalIdRef.current || event.state?.zikr) return;
      setActivePersonalId(null);
      setCount(0);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const personalNext = useCallback(() => {
    triggerCooldown();
    // Telefondaki sayaç da biten zikirde kalmasın, listedeki sonrakine geçsin.
    const upcoming = sessionAt(activePersonalIdx + 1);
    void pushNative(
      upcoming.finished ? { ...upcoming, index: activePersonalIdx, count: countRef.current } : upcoming
    );
    closePersonalZikr();
  }, [triggerCooldown, closePersonalZikr, activePersonalIdx, sessionAt, pushNative]);

  const personalTap = useCallback(() => {
    if (!activePersonalId || cooldown || !current) return;
    if (current.kind === 'reading_special' || current.kind === 'reading_page' || current.kind === 'checklist') {
      return;
    }

    if (
      current.kind === 'infinite' ||
      current.kind === 'timer' ||
      current.kind === 'min_timer' ||
      count < current.target
    ) {
      const newCount = count + 1;
      setCount(newCount);
      const isDoneStandard = current.kind === 'standard' && newCount === current.target;
      const isDoneMinTimer =
        current.kind === 'min_timer' && timeLeft === 0 && newCount === current.minTarget;

      provideTapFeedback(isDoneStandard || isDoneMinTimer, false, settings);
      StorageService.set(personalProgressKey(activePersonalId), {
        date: getLocalDateKey(),
        cnt: newCount
      });
      if (isDoneStandard) {
        autoAdvanceTimerRef.current = window.setTimeout(() => personalNext(), 200);
      }
    }
  }, [activePersonalId, cooldown, current, count, timeLeft, settings, personalNext]);

  // Android Native: hardware volume keys -> increment active zikr counter
  const volumeTapHandlerRef = useRef<() => void>(() => {});
  volumeTapHandlerRef.current = mode === 'personal' ? personalTap : tap;

  useEffect(() => {
    if (!nativeAndroid) return;
    const shouldCapture =
      isActive &&
      settings.volumeButtonZikr &&
      mode !== 'ek' &&
      !isFinishedToday &&
      (mode !== 'personal' || activePersonalId !== null);
    void setVolumeCaptureActive(shouldCapture);
    if (!shouldCapture) return;

    const unsub = addVolumeTapListener(() => {
      volumeTapHandlerRef.current();
    });
    return () => {
      unsub();
      void setVolumeCaptureActive(false);
    };
  }, [nativeAndroid, isActive, settings.volumeButtonZikr, mode, isFinishedToday, activePersonalId]);

  const today = localDateKey;

  return (
    <div className="flex flex-col h-full">
      {/* Header Controls */}
      <div className="flex flex-col gap-2 mb-2">
        <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-lg transition-colors duration-300 overflow-x-auto no-scrollbar">
          {MODES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setModeParent(m);
                StorageService.set(STORAGE_KEYS.LAST_ZIKR_MODE, m);
              }}
              className={`flex-1 min-w-[60px] py-1.5 text-xs font-medium rounded-md capitalize transition whitespace-nowrap px-2 ${
                mode === m
                  ? 'bg-white dark:bg-slate-700 shadow text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
              style={fs(0.75)}
            >
              {m === 'ek'
                ? t('ekZikr')
                : m === 'personal'
                  ? t('personalZikr')
                  : t(`${m}Zikr`)}
            </button>
          ))}
        </div>

        <div className="flex justify-between items-center gap-2">
          {mode === 'personal' && (
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 px-3 py-1.5 rounded-lg text-xs font-medium flex items-center space-x-1"
            >
              <Plus size={14} />
              <span>{t('addZikr')}</span>
            </button>
          )}
          {nativeAndroid && sessionMode !== FREE_MODE && (
            <button
              type="button"
              onClick={() => handleToggleNative('lock')}
              className={`px-2 py-1.5 rounded-lg text-xs font-medium flex items-center space-x-1 border transition-colors ${
                lockOn
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              <Lock size={13} />
              <span style={fs(0.7)}>
                {lockOn ? t('lockscreenZikrActive') : t('lockscreenZikr')}
              </span>
            </button>
          )}
          {nativeAndroid && (
            <button
              type="button"
              onClick={() => handleToggleNative('floating')}
              className={`px-2 py-1.5 rounded-lg text-xs font-medium flex items-center space-x-1 border transition-colors ${
                floatingOn
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              <Layers size={13} />
              <span style={fs(0.7)}>
                {floatingOn ? t('floatingActive') : t('floatingOpen')}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={resetTime}
            className={`ml-auto bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 transition-colors ${
              resetConfirm
                ? 'bg-red-500 !text-white hover:bg-red-600 border-red-500'
                : 'hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <span style={fs(0.75)}>{resetConfirm ? t('areYouSure') : t('resetTime')}</span>
          </button>
        </div>
      </div>

      {/* Content Body */}
      {mode === 'personal' && customZikrs.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl text-slate-400 dark:text-slate-500">
          <BookOpen size={40} className="mb-2 opacity-50" />
          <p className="text-sm mb-4">{t('emptyPersonal')}</p>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="bg-emerald-600 text-white px-4 py-2 rounded-full font-bold text-xs shadow-lg transform active:scale-95 transition"
          >
            {t('addZikr')}
          </button>
        </div>
      ) : mode === 'personal' && activePersonalId === null ? (
        <div className="flex-1 overflow-y-auto no-scrollbar pb-2">
          <div className="space-y-2">
            {customZikrs.map((z) => {
              const savedCount = savedPersonalCount(z.id, today);
              const savedTime = StorageService.getNullable<number>(timerKey(z.id, today));
              const remTime = savedTime !== null ? savedTime : z.duration;

              let isDone = false;
              if (z.type === 'standard') isDone = z.target > 0 && savedCount >= z.target;
              else if (z.type === 'timer') isDone = savedTime === 0;
              else if (z.type === 'min_timer') isDone = savedTime === 0 && savedCount >= z.minTarget;

              return (
                <div
                  key={z.id}
                  onClick={() => openPersonalZikr(z.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openPersonalZikr(z.id);
                    }
                  }}
                  className={`flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer select-none ${
                    isDone
                      ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800'
                      : 'bg-white dark:bg-slate-850 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center space-x-3 flex-1 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isDone
                          ? 'bg-emerald-500 text-white'
                          : 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {isDone ? <CheckCircle size={18} /> : <RotateCw size={16} />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p
                        className={`text-sm font-semibold truncate ${
                          isDone
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                        style={fs(0.9)}
                      >
                        {z.title || z.id}
                      </p>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono" style={fs(0.65)}>
                        {z.type === 'timer'
                          ? `⏱ ${formatMmSs(remTime)}`
                          : z.type === 'min_timer'
                            ? `⏱ ${formatMmSs(remTime)} • ${savedCount}/${z.minTarget}`
                            : z.type === 'infinite'
                              ? '∞'
                              : `${savedCount}/${z.target}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteCustomZikr(z.id);
                      }}
                      aria-label={t('delete')}
                      className="text-red-400 hover:text-red-500 p-1 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                    >
                      <Trash2 size={14} />
                    </button>
                    <ChevronRight size={16} className="text-slate-300 dark:text-slate-600" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : mode === 'personal' && current && (
        current.kind === 'standard' ||
        current.kind === 'timer' ||
        current.kind === 'infinite' ||
        current.kind === 'min_timer'
      ) ? (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden pb-2">
          <button
            type="button"
            onClick={closePersonalZikr}
            className="mb-2 flex items-center space-x-1 text-slate-500 dark:text-slate-400 hover:text-emerald-600 transition-colors text-xs w-fit"
          >
            <ChevronRight size={14} className="rotate-180" />
            <span style={fs(0.75)}>{t('back')}</span>
          </button>
          <CounterCard
            key={`personal_${current.id}`}
            current={current}
            count={count}
            next={personalNext}
            tap={personalTap}
            cooldown={cooldown}
            index={activePersonalIdx}
            totalLength={zikrList.length}
            resetLocal={resetLocal}
            timeLeft={timeLeft}
            onDelete={null}
          />
        </div>
      ) : isFinishedToday ? (
        <div className="flex-1 flex flex-col items-center justify-center p-4 bg-emerald-50 dark:bg-emerald-900/30 rounded-2xl border border-emerald-100 dark:border-emerald-800">
          <CheckCircle size={40} className="text-emerald-500 dark:text-emerald-400 mb-2" />
          <h2 className="font-bold text-lg text-emerald-800 dark:text-emerald-100" style={fs(1.125)}>
            {t('completed')}
          </h2>
          <button
            type="button"
            onClick={resetAll}
            className="mt-4 bg-emerald-600 text-white px-4 py-2 rounded-lg text-xs"
            style={fs(0.75)}
          >
            {t('reset')}
          </button>
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden pb-2">
          {!current ? (
            <LoadingView />
          ) : current.kind === 'reading_special' ? (
            <FetchableZikrCard
              key={`${resetKey}_fetchable_${current.id}`}
              current={current}
              count={count}
              next={next}
              tap={tap}
              cooldown={cooldown}
              resetLocal={resetLocal}
            />
          ) : current.kind === 'reading_page' ? (
            <MultiAyahReadingCard key={`${resetKey}_multi`} current={current} next={next} />
          ) : current.kind === 'checklist' ? (
            <ChecklistCard
              key={`${resetKey}_checklist`}
              current={current}
              onToggleItem={toggleChecklistItem}
              checkedState={checklistState}
            />
          ) : (
            <CounterCard
              key={`${resetKey}_counter_${index}`}
              current={current}
              count={count}
              next={next}
              tap={tap}
              cooldown={cooldown}
              index={index}
              totalLength={zikrList.length}
              resetLocal={resetLocal}
              timeLeft={timeLeft}
              onDelete={null}
            />
          )}
        </div>
      )}

      {showAddModal && (
        <AddZikrModal onClose={() => setShowAddModal(false)} onAdd={addCustomZikr} />
      )}
    </div>
  );
});

export const TasbeehView = memo(function TasbeehView({
  isActive = true,
  target = null
}: {
  isActive?: boolean;
  /** Ödevler widget'ından gelindiyse açılacak liste */
  target?: { mode: ZikrMode } | null;
}) {
  const { localDateKey, prayerTimes, settings } = useApp();
  const { autoZikrMode } = settings;
  const [mode, setMode] = useState<ZikrMode>(() => {
    const saved = StorageService.get<string>(STORAGE_KEYS.LAST_ZIKR_MODE, 'morning');
    return MODES.includes(saved as ZikrMode) ? (saved as ZikrMode) : 'morning';
  });

  const timesRef = useRef(prayerTimes);
  timesRef.current = prayerTimes;

  /** Listeyi açar ve bu vakit için seçim yapıldığını yazar; uygulama yeniden açılınca da aynı liste gelir. */
  const openList = useCallback((next: ZikrMode, slotKey: string) => {
    StorageService.set(STORAGE_KEYS.ZIKR_SLOT, slotKey);
    StorageService.set(STORAGE_KEYS.LAST_ZIKR_MODE, next);
    setMode(next);
  }, []);

  useEffect(() => {
    if (!target) return;
    openList(target.mode, zikrSlot(timesRef.current, new Date()).key);
  }, [target, openList]);

  useEffect(() => {
    if (!isActive || !isNativeAndroid()) return;
    const entered = () => {
      if (document.visibilityState === 'visible') void zikrPageOpened();
    };
    entered();
    document.addEventListener('visibilitychange', entered);
    return () => document.removeEventListener('visibilitychange', entered);
  }, [isActive]);

  // Sayfaya geçince vaktin listesi açılır. Aynı vakitte kullanıcının seçtiği listeye dokunulmaz;
  // kilit ekranında veya yüzen sayaçta süren bir zikir varsa onun listesi kalır.
  useEffect(() => {
    if (!isActive || !autoZikrMode) return;
    let alive = true;
    const openForTime = async () => {
      const slot = zikrSlot(timesRef.current, new Date());
      if (StorageService.get<string>(STORAGE_KEYS.ZIKR_SLOT, '') === slot.key) return;
      if (isNativeAndroid() && (await getSession())?.running) return;
      if (!alive) return;
      openList(slot.mode, slot.key);
    };
    void openForTime();
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > AWAY_MS) void openForTime();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isActive, autoZikrMode, openList]);

  return (
    <TasbeehContent
      key={`${mode}_${localDateKey}`}
      mode={mode}
      setModeParent={setMode}
      isActive={isActive}
    />
  );
});
