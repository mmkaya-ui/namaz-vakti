import { Level } from '@/components/qibla/Level';
import { Sheet, SheetButton } from '@/components/Sheet';
import { useApp } from '@/context/AppContext';
import type { Vec } from '@/services/orientation';
import type { QiblaMethod } from '@/types';

const TIPS: Record<QiblaMethod, string[]> = {
  compass: ['qiblaTipMetal', 'qiblaTipTurn', 'qiblaTipCheck'],
  sun: ['qiblaTipSunHold', 'qiblaTipSunLow'],
  shadow: ['qiblaTipTable', 'qiblaTipPen'],
  map: ['qiblaTipZoom', 'qiblaTipFar', 'qiblaTipAim', 'qiblaTipPress']
};
const lean = (deg: number): Vec => [Math.sin((deg * Math.PI) / 180), 0, Math.cos((deg * Math.PI) / 180)];

/** Açık yöntemin ipuçları ve su terazisinin nasıl okunacağı. */
export function QiblaTips({ method, onClose }: { method: QiblaMethod; onClose: () => void }) {
  const { t, fs } = useApp();
  return (
    <Sheet title={t('qiblaTipsTitle')} onClose={onClose}>
      <div className="mt-3 flex items-center gap-3 text-slate-600 dark:text-slate-300 leading-snug" style={fs(0.72)}>
        <svg aria-hidden viewBox="-24 -24 126 48" className="w-32 shrink-0">
          <Level up={lean(2)} flat />
          <g transform="translate(58 0)">
            <Level up={lean(13)} flat={false} />
          </g>
        </svg>
        <p>{t('qiblaTipLevel')}</p>
      </div>
      <ul className="my-4 space-y-2.5 list-disc pl-5 text-slate-600 dark:text-slate-300 leading-snug marker:text-emerald-600" style={fs(0.72)}>
        {TIPS[method].map((key) => (
          <li key={key}>{t(key)}</li>
        ))}
      </ul>
      <SheetButton kind="primary" onClick={onClose}>
        {t('close')}
      </SheetButton>
    </Sheet>
  );
}
