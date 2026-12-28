import { useEffect, useRef, useState, type RefObject } from 'react';
import { watchPose, type Pose, type PoseDevice } from '@/services/orientation';
import { turn, turnTo } from '@/services/sky';

/** Titremeyi azaltır: yeni ölçüm bu oranda karışır (saniyede ~30 ölçüm, gecikme 0,1 saniyenin altında). */
const BLEND = 0.3;
/** Kamera karesi biraz geriden gelir; o anın duruşu bulunabilsin diye son yarım saniye saklanır. */
const HISTORY = 16;

/** Telefonun duruşu. enabled false iken sensör dinlenmez. silent: iki saniyede pusuladan ses çıkmadı. */
export function usePose(enabled: boolean): { pose: Pose | null; history: RefObject<Pose[]>; device: PoseDevice | null; silent: boolean } {
  const [pose, setPose] = useState<Pose | null>(null);
  const [device, setDevice] = useState<PoseDevice | null>(null);
  const history = useRef<Pose[]>([]);
  const [silent, setSilent] = useState(false);
  const smooth = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let heard = false;
    setSilent(false);
    const stop = watchPose((next) => {
      history.current = [...history.current, next].slice(-HISTORY);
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
    }, setDevice);
    const timer = window.setTimeout(() => !heard && setSilent(true), 2000);
    return () => {
      window.clearTimeout(timer);
      stop();
      smooth.current = null;
      history.current = [];
      setPose(null);
    };
  }, [enabled]);

  return { pose, history, device, silent };
}
