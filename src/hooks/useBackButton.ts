import { useEffect, useRef } from 'react';
import { isNativeAndroid } from '@/services/nativeBridge';

declare global {
  interface Window {
    /** Android uygulaması geri tuşunda bunu çağırır; false dönerse uygulamadan çıkılır. */
    namazVeZikirBack?: () => boolean;
  }
}

/** Sekmenin içinde açılmış ekranlar; geri tuşu en son açılanı kapatır. */
const steps: (() => void)[] = [];

/** Telefonun geri tuşu: önce açık pencereyi, sonra sekmenin içinde açılan ekranı kapatır; yoksa kararı [goBack] verir. */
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
      const step = steps[steps.length - 1];
      if (step) {
        step();
        return true;
      }
      return latest.current();
    };
    return () => {
      delete window.namazVeZikirBack;
    };
  }, []);
}

/** [open] iken geri tuşu sekmeden çıkmak yerine [close] çağırır. */
export function useBackStep(open: boolean, close: () => void) {
  const latest = useRef(close);
  latest.current = close;

  useEffect(() => {
    if (!open) return;
    const step = () => latest.current();
    steps.push(step);
    return () => {
      steps.splice(steps.indexOf(step), 1);
    };
  }, [open]);
}
