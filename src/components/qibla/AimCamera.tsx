import { useEffect, useRef } from 'react';
import { useApp } from '@/context/AppContext';
import { useCamera } from '@/hooks/useCamera';
import type { Vec } from '@/services/orientation';

/**
 * Seçilen yere kamerayla nişan alma. Çizgi, telefon yana yatsa da dünyaya göre dik durur;
 * üstünde kalan her yer (minarenin dibi de ucu da) aynı yöndedir.
 */
export function AimCamera({ up, onFail }: { up: Vec | null; onFail: (denied: boolean) => void }) {
  const { t } = useApp();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const { status } = useCamera(videoRef, true);
  const failed = status === 'denied' || status === 'missing';
  useEffect(() => {
    if (failed) onFail(status === 'denied');
  }, [failed, status, onFail]);
  const lean = up ? (Math.atan2(up[0], up[1]) * 180) / Math.PI : 0;
  return (
    <div data-testid="qibla-aim" className="relative w-full flex-1 min-h-[280px] max-h-[460px] rounded-xl overflow-hidden bg-black">
      <video ref={videoRef} playsInline muted aria-label={t('qiblaAimCamera')} className="absolute inset-0 w-full h-full object-cover" />
      <svg aria-hidden viewBox="-200 -200 400 400" className="absolute inset-0 w-full h-full">
        <g transform={`rotate(${lean})`} fill="none" strokeLinecap="round">
          {[
            { stroke: '#000', width: 5, opacity: 0.45 },
            { stroke: '#34d399', width: 2.5, opacity: 1 }
          ].map(({ stroke, width, opacity }) => (
            <path key={stroke} d="M0 -400V-14M0 14V400M-30 0H-14M14 0H30" stroke={stroke} strokeWidth={width} strokeOpacity={opacity} />
          ))}
          <circle r={14} stroke="#fff" strokeWidth={2} />
          <circle r={1.8} fill="#fff" />
        </g>
      </svg>
    </div>
  );
}
