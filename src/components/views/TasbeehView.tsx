import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, CheckCircle, ChevronRight, Layers, Lock, Plus, RotateCw, Trash2 } from 'lucide-react';
import { LoadingView } from '@/components/LoadingView';
import { AddZikrModal } from '@/components/tasbeeh/AddZikrModal';
import { ChecklistCard } from '@/components/tasbeeh/ChecklistCard';
import { CounterCard } from '@/components/tasbeeh/CounterCard';
import { FetchableZikrCard } from '@/components/tasbeeh/FetchableZikrCard';
import { MultiAyahReadingCard } from '@/components/tasbeeh/MultiAyahReadingCard';
import { useApp } from '@/context/AppContext';
import { ZIKR_DB } from '@/data/translations';
import { AudioService, triggerVibrate } from '@/services/audio';
import {
  addFloatingChangeListener,
  addLockscreenChangeListener,
  addVolumeTapListener,
  getFloatingState,
  getLockscreenZikrState,
  isNativeAndroid,
  setVolumeCaptureActive,
  startLockscreenZikr,
  stopLockscreenZikr,
  syncLockscreenZikr,
  toggleFloatingWidget,
  type LockscreenQueueStep,
  type LockscreenStateResult
} from '@/services/nativeBridge';
import { sendNotification } from '@/services/notifications';
import { STORAGE_KEYS, StorageService } from '@/services/storage';
import type { AppSettings, CustomZikr, ZikrItem, ZikrMode } from '@/types';
import { formatMmSs, getLocalDateKey } from '@/utils/date';

const MODES: ZikrMode[] = ['morning', 'ikindi', 'night', 'ek', 'personal'];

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

function getPersonalProgressKey(id: string): string {
  return `tasbeeh_progress_personal_id_${id}`;
}

function buildLockscreenQueue(items: ZikrItem[]): LockscreenQueueStep[] {
  return items.map((item) => {
    if (item.kind === 'standard' || item.kind === 'reading_special' || item.kind === 'reading_page') {
      return { title: item.title, target: item.target };
    }
    if (item.kind === 'min_timer') {
      return { title: item.title, target: item.minTarget };
    }
    return { title: item.title, target: 0 };
  });
}

function customZikrToItem(z: CustomZikr): ZikrItem {
  if (z.type === 'timer') {
    return {
      kind: 'timer',
      id: z.id,
      title: z.title,
      text: z.text,
      arabic: z.arabic,
      duration: z.duration,
      isCustom: true
    };
  }
  if (z.type === 'min_timer') {
    return {
      kind: 'min_timer',
      id: z.id,
      title: z.title,
      text: z.text,
      arabic: z.arabic,
      duration: z.duration,
      minTarget: z.minTarget || 1,
      isCustom: true
    };
  }
  if (z.type === 'infinite') {
    return {
      kind: 'infinite',
      id: z.id,
      title: z.title,
      text: z.text,
      arabic: z.arabic,
      minTarget: z.minTarget || 0,
      isCustom: true
    };
  }
  return {
    kind: 'standard',
    id: z.id,
    title: z.title,
    text: z.text,
    arabic: z.arabic,
    target: z.target || 33,
    isCustom: true
  };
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
  const [floatingRunning, setFloatingRunning] = useState(false);
  const [lockscreenRunning, setLockscreenRunning] = useState(false);
  const fromLockscreenRef = useRef(false);
  const nativeAndroid = isNativeAndroid();

  const countRef = useRef(count);
  countRef.current = count;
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

  const zikrList = useMemo<ZikrItem[]>(() => {
    const g = (k: 'fatiha' | 'estag' | 'salavatM' | 'salavatA' | 'salavatI' | 'salavatB' | 'kuddus') =>
      ZIKR_DB[k][lang] ?? ZIKR_DB[k].en;

    const fatiha: Extract<ZikrItem, { kind: 'standard' }> = {
      kind: 'standard',
      target: 19,
      title: 'Fatiha',
      text: g('fatiha').t,
      arabic: 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ',
      skippable: true
    };
    const estag: Extract<ZikrItem, { kind: 'timer' }> = {
      kind: 'timer',
      id: 'estag',
      duration: 300,
      title: 'Estağfirullah (5 dk)',
      text: g('estag').t,
      arabic: 'أَسْتَغْفِرُ اللّٰهَ'
    };
    const salavatM: Extract<ZikrItem, { kind: 'standard' }> = {
      kind: 'standard',
      target: 10,
      title: t('salavatMuhammed'),
      text: g('salavatM').t,
      arabic: 'اللَّهُمَّ صَلِّ عَلَى سَيِّدِنَا مُحَمَّدٍ وَعَلَى آلِ سَيِّدِنَا مُحَمَّدٍ',
      skippable: true
    };
    const salavatA: Extract<ZikrItem, { kind: 'standard' }> = {
      kind: 'standard',
      target: 10,
      title: t('salavatAdam'),
      text: g('salavatA').t,
      arabic: 'اللَّهُمَّ صَلِّ عَلَى سَيِّدِنَا آدَمَ',
      skippable: true
    };
    const salavatI: Extract<ZikrItem, { kind: 'standard' }> = {
      kind: 'standard',
      target: 10,
      title: t('salavatIsa'),
      text: g('salavatI').t,
      arabic: 'اللَّهُمَّ صَلِّ عَلَى سَيِّدِنَا عِيسَى',
      skippable: true
    };
    const kehf1: Extract<ZikrItem, { kind: 'reading_special' }> = {
      kind: 'reading_special',
      id: 'kehf_first_10',
      readingType: 'kehf_first_10',
      target: 10,
      title: t('readFirst10')
    };
    const kehf2: Extract<ZikrItem, { kind: 'reading_special' }> = {
      kind: 'reading_special',
      id: 'kehf_last_10',
      readingType: 'kehf_last_10',
      target: 10,
      title: t('readLast10')
    };
    const salavatB: Extract<ZikrItem, { kind: 'infinite' }> = {
      kind: 'infinite',
      minTarget: 3,
      title: t('salavatBedr'),
      text: g('salavatB').t
    };
    const kuddus: Extract<ZikrItem, { kind: 'infinite' }> = {
      kind: 'infinite',
      minTarget: 3,
      title: 'El-Kuddüs',
      text: g('kuddus').t,
      arabic: 'القدوس'
    };
    const randomPage: Extract<ZikrItem, { kind: 'reading_page' }> = {
      kind: 'reading_page',
      id: 'random15',
      title: t('read15Random'),
      target: 1
    };
    const amena: Extract<ZikrItem, { kind: 'reading_special' }> = {
      kind: 'reading_special',
      id: 'amenarresulu',
      readingType: 'amenarresulu',
      target: 11,
      title: t('amenarresulu')
    };
    const ekTasks: Extract<ZikrItem, { kind: 'checklist' }> = {
      kind: 'checklist',
      id: 'ek_tasks',
      title: t('ekHeader'),
      list: ZIKR_DB.ek_list[lang] ?? ZIKR_DB.ek_list.en
    };

    if (mode === 'morning') return [fatiha, estag, salavatA, salavatI, salavatM, kehf1, salavatB];
    if (mode === 'ikindi') return [{ ...fatiha, target: 21 }, { ...salavatM, target: 11 }, kuddus, kehf2, randomPage];
    if (mode === 'ek') return [ekTasks];
    if (mode === 'personal') return customZikrs.map(customZikrToItem);
    return [amena];
  }, [mode, t, lang, customZikrs]);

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
      if (newState[itemIndex] && settings.soundEnabled) AudioService.play('tick');
    },
    [mode, settings.soundEnabled]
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
        StorageService.remove(getPersonalProgressKey(z.id));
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
  }, [mode, customZikrs]);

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
      StorageService.set(getPersonalProgressKey(activePersonalId), {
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
    StorageService.remove(getPersonalProgressKey(id));
    StorageService.remove(`timer_${id}_${today}`);
  }, []);

  const openPersonalZikr = useCallback((id: string) => {
    const today = getLocalDateKey();
    setActivePersonalId(id);
    const p = StorageService.getNullable<{ date?: string; cnt?: number }>(getPersonalProgressKey(id));
    setCount(p && p.date === today ? p.cnt ?? 0 : 0);
  }, []);

  const closePersonalZikr = useCallback(() => {
    setActivePersonalId(null);
    setCount(0);
  }, []);

  const personalNext = useCallback(() => {
    triggerCooldown();
    closePersonalZikr();
  }, [triggerCooldown, closePersonalZikr]);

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
      StorageService.set(getPersonalProgressKey(activePersonalId), {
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

  // Android Native: sync floating overlay running state
  useEffect(() => {
    if (!nativeAndroid) return;
    const syncState = () => {
      void getFloatingState().then((s) => {
        if (s) setFloatingRunning(s.running);
      });
    };
    syncState();
    const unsub = addFloatingChangeListener((state) => {
      setFloatingRunning(state.running);
    });
    const onVis = () => {
      if (document.visibilityState === 'visible') syncState();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      unsub();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [nativeAndroid]);

  const handleToggleFloating = useCallback(async () => {
    const running = await toggleFloatingWidget({
      currentlyRunning: floatingRunning,
      opacity: settings.floatingOpacity,
      color: settings.floatingColor,
      vibrationEnabled: settings.vibrationEnabled,
      permissionHint: t('floatingPermissionHint')
    });
    setFloatingRunning(running);
  }, [floatingRunning, settings.floatingOpacity, settings.floatingColor, settings.vibrationEnabled, t]);

  // Android Native: Lockscreen & Pocket Volume Key Service Sync
  const activePersonalIdRef = useRef(activePersonalId);
  activePersonalIdRef.current = activePersonalId;
  const applyLockscreenState = useCallback(
    (state: LockscreenStateResult) => {
      const matchesMode = state.mode === mode;
      setLockscreenRunning(state.running && matchesMode);
      if (!matchesMode) return;

      fromLockscreenRef.current = true;
      if (mode === 'personal') {
        const pid = activePersonalIdRef.current;
        if (pid) {
          setCount(state.count);
          StorageService.set(getPersonalProgressKey(pid), {
            date: getLocalDateKey(),
            cnt: state.count
          });
        }
        return;
      }

      setIndex(state.index);
      setCount(state.count);
      const todayKey = getLocalDateKey();
      if (state.finished) {
        setIsFinishedToday(true);
        StorageService.set(`tasbeeh_status_${mode}`, { date: todayKey, finished: true });
        StorageService.remove(`tasbeeh_progress_${mode}`);
      } else {
        setIsFinishedToday(false);
        StorageService.set(`tasbeeh_progress_${mode}`, {
          date: todayKey,
          idx: state.index,
          cnt: state.count
        });
      }
    },
    [mode]
  );

  useEffect(() => {
    if (!nativeAndroid) return;
    const syncState = () => {
      void getLockscreenZikrState().then((s) => {
        if (s) applyLockscreenState(s);
      });
    };
    syncState();
    const unsub = addLockscreenChangeListener(applyLockscreenState);
    const onVis = () => {
      if (document.visibilityState === 'visible') syncState();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      unsub();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [nativeAndroid, applyLockscreenState]);

  useEffect(() => {
    if (!nativeAndroid || !lockscreenRunning) return;
    if (fromLockscreenRef.current) {
      fromLockscreenRef.current = false;
      return;
    }
    const queue = buildLockscreenQueue(
      mode === 'personal' && current ? [current] : zikrList
    );
    void syncLockscreenZikr({
      mode,
      queue,
      index: mode === 'personal' ? 0 : index,
      count,
      finished: isFinishedToday,
      vibrationEnabled: settings.vibrationEnabled,
      volumeKeysEnabled: settings.lockscreenVolumeKeys,
      lang
    });
  }, [
    nativeAndroid,
    lockscreenRunning,
    mode,
    current,
    zikrList,
    index,
    count,
    isFinishedToday,
    settings.vibrationEnabled,
    settings.lockscreenVolumeKeys,
    lang
  ]);

  const handleToggleLockscreen = useCallback(async () => {
    if (lockscreenRunning) {
      await stopLockscreenZikr();
      setLockscreenRunning(false);
      return;
    }
    const itemsToSend = mode === 'personal' ? (current ? [current] : zikrList.slice(0, 1)) : zikrList;
    if (itemsToSend.length === 0) return;
    try {
      const res = await startLockscreenZikr({
        mode,
        queue: buildLockscreenQueue(itemsToSend),
        index: mode === 'personal' ? 0 : index,
        count,
        finished: isFinishedToday,
        vibrationEnabled: settings.vibrationEnabled,
        volumeKeysEnabled: settings.lockscreenVolumeKeys,
        lang
      });
      setLockscreenRunning(Boolean(res?.running));
    } catch {
      globalThis.alert?.(t('lockscreenPermissionHint'));
    }
  }, [
    lockscreenRunning,
    mode,
    current,
    zikrList,
    index,
    count,
    isFinishedToday,
    settings.vibrationEnabled,
    settings.lockscreenVolumeKeys,
    lang,
    t
  ]);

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
          {nativeAndroid && mode !== 'ek' && (
            <button
              type="button"
              onClick={() => void handleToggleLockscreen()}
              className={`px-2 py-1.5 rounded-lg text-xs font-medium flex items-center space-x-1 border transition-colors ${
                lockscreenRunning
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              <Lock size={13} />
              <span style={fs(0.7)}>
                {lockscreenRunning ? t('lockscreenZikrActive') : t('lockscreenZikr')}
              </span>
            </button>
          )}
          {nativeAndroid && (
            <button
              type="button"
              onClick={() => void handleToggleFloating()}
              className={`px-2 py-1.5 rounded-lg text-xs font-medium flex items-center space-x-1 border transition-colors ${
                floatingRunning
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              <Layers size={13} />
              <span style={fs(0.7)}>
                {floatingRunning ? t('floatingActive') : t('floatingOpen')}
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
              const p = StorageService.getNullable<{ date?: string; cnt?: number }>(
                getPersonalProgressKey(z.id)
              );
              const savedCount = p && p.date === today ? p.cnt ?? 0 : 0;
              const savedTime = StorageService.getNullable<number>(`timer_${z.id}_${today}`);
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

export const TasbeehView = memo(function TasbeehView({ isActive = true }: { isActive?: boolean }) {
  const { localDateKey } = useApp();
  const [mode, setMode] = useState<ZikrMode>(() => {
    const saved = StorageService.get<string>(STORAGE_KEYS.LAST_ZIKR_MODE, 'morning');
    return MODES.includes(saved as ZikrMode) ? (saved as ZikrMode) : 'morning';
  });

  return (
    <TasbeehContent
      key={`${mode}_${localDateKey}`}
      mode={mode}
      setModeParent={setMode}
      isActive={isActive}
    />
  );
});
