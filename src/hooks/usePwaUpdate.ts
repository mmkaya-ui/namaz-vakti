import { useRegisterSW } from 'virtual:pwa-register/react';

export function usePwaUpdate() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        window.setInterval(() => {
          void registration.update();
        }, 60 * 60 * 1000);
      }
    }
  });

  const close = () => {
    setNeedRefresh(false);
  };

  const applyUpdate = () => {
    void updateServiceWorker(true);
  };

  return { needRefresh, applyUpdate, close };
}
