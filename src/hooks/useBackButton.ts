import { useEffect, useRef } from 'react';
import { isNativeAndroid } from '@/services/nativeBridge';

declare global {
  interface Window {
    /** Android uygulaması geri tuşunda bunu çağırır; false dönerse uygulamadan çıkılır. */
    namazVeZikirBack?: () => boolean;
  }
}

/** Telefonun geri tuşu: açık pencere varsa önce onu kapatır, yoksa kararı [goBack] verir. */
export function useBackButton(goBack: () => boolean) {
  const latest = useRef(goBack);
  latest.current = goBack;

  useEffect(() => {
    if (!isNativeAndroid()) return;
    window.namazVeZikirBack = () => {
      if (document.querySelector('[aria-modal="true"]')) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        return true;
      }
      return latest.current();
    };
    return () => {
      delete window.namazVeZikirBack;
    };
  }, []);
}
