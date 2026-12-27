import { useCallback, useEffect, useState } from 'react';
import { AndroidApkBanner } from '@/components/AndroidApkBanner';
import { AndroidUpdateToast } from '@/components/AndroidUpdateToast';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Header } from '@/components/Header';
import { Navbar, type TabId } from '@/components/Navbar';
import { PwaUpdateToast } from '@/components/PwaUpdateToast';
import { CalendarView, type CalendarTab } from '@/components/views/CalendarView';
import { PrayerTimesView } from '@/components/views/PrayerTimesView';
import { QiblaView } from '@/components/views/QiblaView';
import { QuranView } from '@/components/views/QuranView';
import { SettingsView } from '@/components/views/SettingsView';
import { TasbeehView } from '@/components/views/TasbeehView';
import { useApp } from '@/context/AppContext';
import { useBackButton } from '@/hooks/useBackButton';
import { useNativeSync } from '@/hooks/useNativeSync';
import { usePwaUpdate } from '@/hooks/usePwaUpdate';
import { useZikrReminder } from '@/hooks/useZikrReminder';
import { addLaunchTargetListener, getLaunchTarget, isNativeAndroid } from '@/services/nativeBridge';
import type { ZikrMode } from '@/types';

const VALID_TABS: TabId[] = ['times', 'tasbeeh', 'quran', 'settings'];

const CALENDAR_TABS: CalendarTab[] = ['table', 'month', 'days'];

function getTabFromHash(): TabId {
  const hash = window.location.hash.replace('#', '') as TabId;
  return VALID_TABS.includes(hash) ? hash : 'times';
}

/** Takvim, Vakitler sekmesinin içinde açılır: #calendar-table, #calendar-month, #calendar-days. */
function getCalendarFromHash(): CalendarTab | null {
  const tab = window.location.hash.replace('#calendar-', '') as CalendarTab;
  return CALENDAR_TABS.includes(tab) ? tab : null;
}

const QIBLA_HASH = '#qibla';

export function App() {
  const { prayerTimes } = useApp();
  const [activeTab, setActiveTab] = useState<TabId>(getTabFromHash);
  const [calendar, setCalendar] = useState<CalendarTab | null>(getCalendarFromHash);
  const [qibla, setQibla] = useState(() => window.location.hash === QIBLA_HASH);
  const { needRefresh, applyUpdate, close } = usePwaUpdate();

  const openCalendar = useCallback((tab: CalendarTab) => {
    window.history.pushState({ tab: 'times', inside: true }, '', `#calendar-${tab}`);
    setActiveTab('times');
    setQibla(false);
    setCalendar(tab);
  }, []);
  const openQibla = useCallback(() => {
    window.history.pushState({ tab: 'times', inside: true }, '', QIBLA_HASH);
    setQibla(true);
  }, []);
  const switchCalendar = useCallback((tab: CalendarTab) => {
    window.history.replaceState(window.history.state, '', `#calendar-${tab}`);
    setCalendar(tab);
  }, []);
  const closeInside = useCallback(() => {
    // Uygulama içinden açıldıysa telefonun geri tuşuyla aynı yolu izler.
    if (window.history.state?.inside) {
      window.history.back();
      return;
    }
    window.history.replaceState({ tab: 'times' }, '', '#times');
    setCalendar(null);
    setQibla(false);
  }, []);

  useZikrReminder(prayerTimes);
  useNativeSync();

  // Widget'a veya bildirime dokunulduysa ilgili ekranı aç (yalnızca Android uygulaması)
  const [zikrTarget, setZikrTarget] = useState<{ mode: ZikrMode } | null>(null);
  const [quranTarget, setQuranTarget] = useState<{ page: number } | null>(null);
  useEffect(() => {
    if (!isNativeAndroid()) return;
    const open = () => {
      void getLaunchTarget().then((target) => {
        const tab = target?.tab as TabId | undefined;
        if (!tab || !VALID_TABS.includes(tab)) return;
        window.history.pushState({ tab }, '', `#${tab}`);
        setActiveTab(tab);
        setCalendar(null);
        setQibla(false);
        const view = target?.mode?.replace('calendar-', '') as CalendarTab;
        if (tab === 'times' && CALENDAR_TABS.includes(view)) openCalendar(view);
        if (target?.mode === 'ek') setZikrTarget({ mode: 'ek' });
        if (target?.page) setQuranTarget({ page: target.page });
      });
    };
    open();
    return addLaunchTargetListener(open);
  }, [openCalendar]);

  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      setCalendar(getCalendarFromHash());
      setQibla(window.location.hash === QIBLA_HASH);
      const tabFromState = event.state?.tab as TabId | undefined;
      if (tabFromState && VALID_TABS.includes(tabFromState)) {
        setActiveTab(tabFromState);
      } else {
        setActiveTab(getTabFromHash());
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const selectTab = useCallback((tab: TabId) => {
    setActiveTab(tab);
    setCalendar(null);
    setQibla(false);
  }, []);
  // Vakitler sekmesinin içinde açılan ekranlar: Takvim ve Kıble.
  const insideOpen = activeTab === 'times' && (qibla || calendar !== null);

  useBackButton(() => {
    if (insideOpen) {
      closeInside();
      return true;
    }
    if (activeTab === 'times') return false;
    window.history.replaceState({ tab: 'times' }, '', '#times');
    selectTab('times');
    return true;
  });

  return (
    <div className="flex flex-col h-full w-full">
      {!insideOpen && <Header />}
      <main className={`main-layout ${insideOpen ? 'calendar-layout' : ''} flex-1 w-full max-w-md mx-auto relative overflow-hidden flex flex-col px-4`}>
        <ErrorBoundary>
          <div className="flex-1 h-full overflow-hidden w-full flex flex-col">
            <div
              style={{ display: activeTab === 'times' ? 'flex' : 'none' }}
              className="flex-1 h-full overflow-hidden w-full flex-col"
            >
              {insideOpen && qibla ? (
                <QiblaView onClose={closeInside} />
              ) : insideOpen && calendar ? (
                <CalendarView tab={calendar} onTab={switchCalendar} onClose={closeInside} />
              ) : (
                <PrayerTimesView onOpenCalendar={openCalendar} onOpenQibla={openQibla} />
              )}
            </div>
            <div
              style={{ display: activeTab === 'tasbeeh' ? 'flex' : 'none' }}
              className="flex-1 h-full overflow-hidden w-full flex-col"
            >
              <TasbeehView isActive={activeTab === 'tasbeeh'} target={zikrTarget} />
            </div>
            <div
              style={{ display: activeTab === 'quran' ? 'flex' : 'none' }}
              className="flex-1 h-full overflow-hidden w-full flex-col"
            >
              <QuranView target={quranTarget} />
            </div>
            <div
              style={{ display: activeTab === 'settings' ? 'flex' : 'none' }}
              className="flex-1 h-full overflow-hidden w-full flex-col"
            >
              <SettingsView />
            </div>
          </div>
        </ErrorBoundary>
      </main>
      <AndroidApkBanner />
      <AndroidUpdateToast />
      <PwaUpdateToast visible={!isNativeAndroid() && needRefresh} onUpdate={applyUpdate} onClose={close} />
      <Navbar active={activeTab} setActive={selectTab} inside={insideOpen} />
    </div>
  );
}
