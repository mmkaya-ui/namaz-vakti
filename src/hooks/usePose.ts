import { useEffect, useRef, useState, type RefObject } from 'react';
import { watchPose, type Pose, type PoseDevice } from '@/services/orientation';
import { turn, turnTo } from '@/services/sky';

/** Titremeyi azaltır: yeni ölçüm bu oranda karışır (saniyede ~30 ölçüm, gecikme 0,1 saniyenin altında). */
const BLEND = 0.3;
/** Kamera karesinin çekildiği an ve düğmeye basıştan önceki sakin an bulunabilsin diye son bir saniye saklanır. */
const HISTORY = 40;
/** Bazı cihazlarda jiroskopun yönü açıldıktan sonra birkaç saniye kayarak oturur; o sırada yön kilitlenmez (ms). */
const SETTLE = 4000;

/** settled: jiroskopun yönü oturdu, kilitlenebilir. */
export type LivePose = Pose & { settled: boolean };

/** Telefonun duruşu. enabled false iken sensör dinlenmez. silent: iki saniyede pusuladan ses çıkmadı. */
export function usePose(enabled: boolean): { pose: LivePose | null; history: RefObject<Pose[]>; device: PoseDevice | null; silent: boolean } {
  const [pose, setPose] = useState<LivePose | null>(null);
  const [device, setDevice] = useState<PoseDevice | null>(null);
  const history = useRef<Pose[]>([]);
  const [silent, setSilent] = useState(false);
  const smooth = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let heard = false;
    let since: Pose | null = null;
    setSilent(false);
    const stop = watchPose((next) => {
      history.current = [...history.current, next].slice(-HISTORY);
      if (since?.run !== next.run) since = next;
      const settled = next.at - since.at >= SETTLE;
      if (next.magnetic !== null) {
        heard = true;
        setSilent(false);
        const before = smooth.current ?? next.magnetic;
        smooth.current = turn(before + turnTo(before, next.magnetic) * BLEND);
        setPose({ ...next, settled, magnetic: smooth.current });
      } else {
        smooth.current = null;
        setPose({ ...next, settled });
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
