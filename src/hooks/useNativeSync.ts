import { useEffect, useRef } from 'react';
import { useApp } from '@/context/AppContext';
import {
  addSessionListener,
  addTasksListener,
  getSession,
  isNativeAndroid,
  setReminders,
  setWatchSettings,
  setWidgetData,
  updateZikrSettings
} from '@/services/nativeBridge';
import { buildWidgetData, pullChecklist, pushChecklist, receiveTasks } from '@/services/widgetSync';
import { toNativeSettings } from '@/services/zikrSession';

/** Yalnızca Android uygulamasında çalışır: ayarları ve widget verilerini telefona yazar. */
export function useNativeSync(): void {
  const { settings, updateSetting, coords, locationName, lang, localDateKey } = useApp();
  const native = isNativeAndroid();
  const { methodId, asrMethod, offsets, kerahat, reminders, watch } = settings;
  const settingsJson = JSON.stringify(toNativeSettings(settings));

  // Yüzen sayacın üzerindeki ses tuşu düğmesi ayarı değiştirirse ayar ekranı da değişsin.
  const volumeRef = useRef(settings.floatingVolumeKeys);
  const readyRef = useRef(false);
  useEffect(() => {
    if (!native) return;
    let alive = true;
    const adopt = (value: boolean) => {
      if (!alive || value === volumeRef.current) return;
      volumeRef.current = value;
      updateSetting('floatingVolumeKeys', value);
    };
    void getSession().then((s) => {
      if (s?.running) adopt(s.floatingVolumeKeys);
      readyRef.current = true;
    });
    const unsubscribe = addSessionListener((s) => {
      if (s.running) adopt(s.floatingVolumeKeys);
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [native, updateSetting]);

  useEffect(() => {
    if (!native) return;
    const next = JSON.parse(settingsJson) as ReturnType<typeof toNativeSettings>;
    const send = () => {
      volumeRef.current = next.floatingVolumeKeys;
      void updateZikrSettings(next);
    };
    // İlk açılışta önce telefondaki değer okunur; sürgü kayarken de her adım gönderilmez.
    const timer = window.setTimeout(send, readyRef.current ? 120 : 800);
    return () => window.clearTimeout(timer);
  }, [native, settingsJson]);

  useEffect(() => {
    if (!native) return;
    const timer = window.setTimeout(() => {
      void setWidgetData(
        buildWidgetData(coords, locationName, { methodId, asrMethod, offsets, kerahat }, lang)
      );
    }, 600);
    return () => window.clearTimeout(timer);
  }, [native, coords, locationName, methodId, asrMethod, offsets, kerahat, lang, localDateKey]);

  useEffect(() => {
    if (native) void setReminders(reminders);
  }, [native, reminders]);

  useEffect(() => {
    if (native) void setWatchSettings(watch);
  }, [native, watch]);

  useEffect(() => {
    if (!native) return;
    const sync = () => void pullChecklist().then(() => pushChecklist(lang));
    sync();
    const unsubscribe = addTasksListener(receiveTasks);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void pullChecklist();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [native, lang, localDateKey]);
}
