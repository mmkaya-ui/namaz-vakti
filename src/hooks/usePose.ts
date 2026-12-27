import { useEffect, useRef, useState } from 'react';
import { watchPose, type Pose } from '@/services/orientation';
import { turn, turnTo } from '@/services/sky';

/** Titremeyi azaltır: yeni ölçüm bu oranda karışır (saniyede ~30 ölçüm, gecikme 0,1 saniyenin altında). */
const BLEND = 0.3;

/** Telefonun duruşu. enabled false iken sensör dinlenmez. silent: iki saniyede pusuladan ses çıkmadı. */
export function usePose(enabled: boolean): { pose: Pose | null; focal: number | null; silent: boolean } {
  const [pose, setPose] = useState<Pose | null>(null);
  const [focal, setFocal] = useState<number | null>(null);
  const [silent, setSilent] = useState(false);
  const smooth = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let heard = false;
    setSilent(false);
    const stop = watchPose((next) => {
      if (next.magnetic !== null) {
        heard = true;
        setSilent(false);
        const before = smooth.current ?? next.magnetic;
        smooth.current = turn(before + turnTo(before, next.magnetic) * BLEND);
        setPose({ ...next, magnetic: smooth.current });
      } else {
        smooth.current = null;
        setPose(next);
      }
    }, setFocal);
    const timer = window.setTimeout(() => !heard && setSilent(true), 2000);
    return () => {
      window.clearTimeout(timer);
      stop();
      smooth.current = null;
      setPose(null);
    };
  }, [enabled]);

  return { pose, focal, silent };
}
