import { useEffect, useRef } from 'react';
import { useApp } from '@/context/AppContext';
import { triggerVibrate } from '@/services/audio';

/** Kıbleye gelince bir kez titretir; yön 5 dereceden çok ayrılınca yeniden hazır olur. */
export function useQiblaBuzz(aligned: boolean, gap: number | null): void {
  const { vibrationEnabled } = useApp().settings;
  const buzzed = useRef(false);
  useEffect(() => {
    if (aligned && !buzzed.current) {
      buzzed.current = true;
      triggerVibrate(60, vibrationEnabled);
    } else if (gap === null || Math.abs(gap) > 5) {
      buzzed.current = false;
    }
  }, [aligned, gap, vibrationEnabled]);
}
