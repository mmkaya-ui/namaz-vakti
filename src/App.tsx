import { useEffect, useState } from 'react';
import { AndroidApkBanner } from '@/components/AndroidApkBanner';
import { AndroidUpdateToast } from '@/components/AndroidUpdateToast';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Header } from '@/components/Header';
import { Navbar, type TabId } from '@/components/Navbar';
import { PwaUpdateToast } from '@/components/PwaUpdateToast';
import { PrayerTimesView } from '@/components/views/PrayerTimesView';
import { QuranView } from '@/components/views/QuranView';
import { SettingsView } from '@/components/views/SettingsView';
import { TasbeehView } from '@/components/views/TasbeehView';
import { useApp } from '@/context/AppContext';
import { useNativeSync } from '@/hooks/useNativeSync';
import { usePwaUpdate } from '@/hooks/usePwaUpdate';
import { useZikrReminder } from '@/hooks/useZikrReminder';
import { addLaunchTargetListener, getLaunchTarget, isNativeAndroid } from '@/services/nativeBridge';
import type { ZikrMode } from '@/types';

const VALID_TABS: TabId[] = ['times', 'tasbeeh', 'quran', 'settings'];

function getTabFromHash(): TabId {
  const hash = window.location.hash.replace('#', '') as TabId;
  return VALID_TABS.includes(hash) ? hash : 'times';
}

export function App() {
  const { prayerTimes } = useApp();
  const [activeTab, setActiveTab] = useState<TabId>(getTabFromHash);
  const { needRefresh, applyUpdate, close } = usePwaUpdate();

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
        if (target?.mode === 'ek') setZikrTarget({ mode: 'ek' });
        if (target?.page) setQuranTarget({ page: target.page });
      });
    };
    open();
    return addLaunchTargetListener(open);
  }, []);

  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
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

  return (
    <div className="flex flex-col h-full w-full">
      <Header />
      <main className="main-layout flex-1 w-full max-w-md mx-auto relative overflow-hidden flex flex-col px-4">
        <ErrorBoundary>
          <div className="flex-1 h-full overflow-hidden w-full flex flex-col">
            <div
              style={{ display: activeTab === 'times' ? 'flex' : 'none' }}
              className="flex-1 h-full overflow-hidden w-full flex-col"
            >
              <PrayerTimesView />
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
      <Navbar active={activeTab} setActive={setActiveTab} />
    </div>
  );
}
