import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Camera, Moon, Sun } from 'lucide-react';
import { BigButton, Headline, Kaaba, Note } from '@/components/qibla/parts';
import { useApp } from '@/context/AppContext';
import type { NativeLens } from '@/services/nativeBridge';
import { headingOf, relAt, type Pose } from '@/services/orientation';
import { skyTarget } from '@/services/qibla';
import { DEFAULT_FOCAL, findGlows, lockError, project, SkySearch, skyRay, type LensCentre, type SkyLock } from '@/services/skyCamera';
import { sunAt, turn, turnTo } from '@/services/sky';
import { STORAGE_KEYS, StorageService } from '@/services/storage';
import type { Coords } from '@/types';
import { formatClockTime } from '@/utils/date';

/** Kameranın bulduğu yön ve hangi cisimden geldiği. */
export type FoundSky = SkyLock & { body: 'sun' | 'moon'; run: number };

/** Kare, uzun kenarı bu kadar piksel olacak kadar küçültülüp incelenir. */
const FRAME = 480;
const RING = 6;
const SEARCH_MS = 120;
/** Doğru yere bakılırken bu kadar süre bulunamazsa önünde bulut vardır. */
const CLOUD_MS = 6000;
/** Gece sokak lambası ay sanılmasın: pusuladan bu kadar uzaksa kabul edilmez. */
const MOON_LIMIT = 35;
/** Mercek üreticinin ölçümünden, duruş karenin çekildiği andan biliniyorsa kalan hata (derece). */
const SHARP = 0.6;

type Status = 'idle' | 'starting' | 'on' | 'denied' | 'missing';

interface SkyCameraProps {
  pose: RefObject<Pose | null>;
  history: RefObject<Pose[]>;
  current: Pose | null;
  lens: NativeLens | null;
  /** Gerçek kuzeye göre pusula (manyetik sapma eklenmiş); yoksa null. */
  compass: number | null;
  coords: Coords;
  qibla: number;
  found: FoundSky | null;
  onFound: (found: FoundSky) => void;
  onMap?: () => void;
  onCompass: () => void;
}

/** Arka kamera. Kapanınca bırakılır; ekran arkaya geçince durur, dönünce yeniden açılır. */
function useCamera(wanted: boolean) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible');

  useEffect(() => {
    const onChange = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  useEffect(() => {
    if (!wanted || !visible) return;
    let alive = true;
    let opened: MediaStream | null = null;
    setStatus('starting');
    const ask = navigator.mediaDevices?.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
    });
    (ask ?? Promise.reject(new Error('no camera'))).then(
      (next) => {
        if (!alive) {
          next.getTracks().forEach((track) => track.stop());
          return;
        }
        opened = next;
        setStream(next);
        setStatus('on');
        StorageService.set(STORAGE_KEYS.QIBLA_CAMERA, true);
      },
      (error: unknown) => {
        if (!alive) return;
        const denied = error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'SecurityError');
        if (denied) StorageService.set(STORAGE_KEYS.QIBLA_CAMERA, false);
        setStatus(denied ? 'denied' : 'missing');
      }
    );
    return () => {
      alive = false;
      opened?.getTracks().forEach((track) => track.stop());
      setStream(null);
    };
  }, [wanted, visible]);

  return { stream, status };
}

interface ExposureTrack {
  getCapabilities?: () => { exposureCompensation?: { min: number; max: number } };
}

/** Ekrandaki karenin çekildiği an (Unix, ms); tarayıcı bildirmiyorsa 0 kalır. */
function useFrameTime(video: RefObject<HTMLVideoElement | null>, stream: MediaStream | null) {
  const at = useRef(0);
  useEffect(() => {
    const element = video.current;
    at.current = 0;
    if (!stream || !element?.requestVideoFrameCallback) return;
    let handle = 0;
    const next = () => {
      handle = element.requestVideoFrameCallback((_now, frame) => {
        at.current = frame.captureTime ? Date.now() - (performance.now() - frame.captureTime) : 0;
        next();
      });
    };
    next();
    return () => element.cancelVideoFrameCallback(handle);
  }, [video, stream]);
  return at;
}

/** Güneş aranırken görüntü karartılır; böylece güneşin çevresi parlamaz ve ortası belli olur. */
function useDimmed(stream: MediaStream | null, dim: boolean) {
  useEffect(() => {
    const track = stream?.getVideoTracks()[0];
    const range = (track as unknown as ExposureTrack | undefined)?.getCapabilities?.().exposureCompensation;
    if (!track || !range) return;
    const value = dim ? range.min : Math.min(range.max, Math.max(range.min, 0));
    void track.applyConstraints({ advanced: [{ exposureCompensation: value } as MediaTrackConstraintSet] }).catch(() => {});
  }, [stream, dim]);
}

/** Güneşi (gece ayı) kamerayla bulur; yönü saatten bildiği için pusulaya gerek kalmaz. */
export function SkyCamera({ pose, history, current, lens, compass, coords, qibla, found, onFound, onMap, onCompass }: SkyCameraProps) {
  const { t, fs } = useApp();
  const [wanted, setWanted] = useState(() => StorageService.get(STORAGE_KEYS.QIBLA_CAMERA, false));
  const [target, setTarget] = useState(() => skyTarget(new Date(), coords));
  const { stream, status } = useCamera(wanted && target !== null);
  const [progress, setProgress] = useState(0);
  const [cloud, setCloud] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [view, setView] = useState({ width: 1, height: 1, focal: 1 });
  const ratio = lens?.focal ?? DEFAULT_FOCAL;
  const centre = useMemo<LensCentre>(() => [lens?.x ?? 0, lens?.y ?? 0], [lens]);
  const exact = lens?.exact === true;
  const frameTime = useFrameTime(videoRef, stream);
  const body = target?.body ?? 'sun';
  useDimmed(stream, body === 'sun' && !found);

  useEffect(() => {
    const update = () => setTarget(skyTarget(new Date(), coords));
    update();
    const timer = window.setInterval(update, 5000);
    return () => window.clearInterval(timer);
  }, [coords]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !stream) return;
    video.srcObject = stream;
    void video.play().catch(() => {});
    return () => {
      video.srcObject = null;
    };
  }, [stream]);

  /** Görüntü kutuyu doldurur, taşan kenarları kesilir; odak uzaklığı kutunun ölçeğine çevrilir. */
  const measure = useCallback(() => {
    const video = videoRef.current;
    const box = boxRef.current;
    if (!video?.videoWidth || !box) return;
    const { clientWidth: width, clientHeight: height } = box;
    const scale = Math.max(width / video.videoWidth, height / video.videoHeight);
    setView({ width, height, focal: ratio * Math.max(video.videoWidth, video.videoHeight) * scale });
  }, [ratio]);

  useEffect(() => {
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);

  const latest = useRef({ compass, found, onFound });
  latest.current = { compass, found, onFound };

  // Yön bulunduktan sonra da arama sürer: güneş yeniden ortaya gelirse yön tazelenir.
  useEffect(() => {
    if (!stream) return;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const search = new SkySearch();
    let aimedSince = 0;
    let run = -1;
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      const now = pose.current;
      const sky = skyTarget(new Date(), coords);
      if (!context || !video || video.readyState < 2 || !now?.rel || !sky) return;
      if (now.run !== run) {
        run = now.run;
        search.reset();
      }
      const scale = FRAME / Math.max(video.videoWidth, video.videoHeight);
      const width = Math.round(video.videoWidth * scale);
      const height = Math.round(video.videoHeight * scale);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      // Kare ekrana gecikmeyle gelir; telefon kıpırdarken yön, karenin çekildiği andaki duruştan okunur.
      const then = relAt(history.current ?? [], frameTime.current);
      context.drawImage(video, 0, 0, width, height);
      const glows = findGlows(context.getImageData(0, 0, width, height).data, width, height);
      const at = Date.now();
      const lock = search.add(
        glows,
        { width, height, focal: ratio * FRAME, centre, base: exact && then ? SHARP : 1 },
        { rel: then ?? now.rel, angle: now.angle },
        sky,
        at
      );
      setProgress(search.progress);

      const north = latest.current.compass;
      if (lock) {
        const heading = turn(headingOf(now.rel, now.angle) + lock.offset);
        if (sky.body === 'sun' || north === null || Math.abs(turnTo(north, heading)) <= MOON_LIMIT) {
          latest.current.onFound({ ...lock, body: sky.body, run: now.run });
        }
      }
      // Pusulaya göre doğru yere bakılıyor ama ışık yok.
      const height0 = Math.asin(Math.max(-1, Math.min(1, -now.rel[8]))) * (180 / Math.PI);
      const aimed =
        !latest.current.found &&
        search.progress === 0 &&
        Math.abs(height0 - sky.altitude) < 12 &&
        (north === null || Math.abs(turnTo(north, sky.azimuth)) < 30);
      if (!aimed) aimedSince = 0;
      else if (aimedSince === 0) aimedSince = at;
      setCloud(aimedSince > 0 && at - aimedSince > CLOUD_MS);
    }, SEARCH_MS);
    return () => window.clearInterval(timer);
  }, [stream, coords, ratio, centre, exact, pose, history, frameTime]);

  const others = (
    <>
      {onMap && (
        <BigButton primary onClick={onMap}>
          {t('qiblaByMap')}
        </BigButton>
      )}
      <BigButton primary={!onMap} onClick={onCompass}>
        {t('qiblaByCompass')}
      </BigButton>
    </>
  );

  if (!target) {
    return (
      <>
        <Headline title={t('qiblaNoSky')} sub={t('qiblaNoSkyHint')} />
        {others}
      </>
    );
  }
  const safe = <Note icon={body === 'sun' ? <Sun size={18} /> : <Moon size={18} />}>{t(body === 'sun' ? 'qiblaCamSafe' : 'qiblaCamSafeMoon')}</Note>;
  if (!wanted || status === 'denied' || status === 'missing') {
    const failed = wanted && status === 'missing' ? 'qiblaCamMissing' : wanted ? 'qiblaCamDenied' : null;
    return (
      <>
        <Headline title={t(failed ?? 'qiblaCamTitle')} sub={t(failed ? `${failed}Hint` : 'qiblaCamHint')} />
        {failed ? (
          others
        ) : (
          <BigButton primary onClick={() => setWanted(true)}>
            <span className="inline-flex items-center gap-2">
              <Camera size={18} />
              {t('qiblaCamOpen')}
            </span>
          </BigButton>
        )}
        {safe}
      </>
    );
  }

  const rel = current?.rel ?? null;
  const angle = current?.angle ?? 0;
  const relHeading = rel ? headingOf(rel, angle) : null;
  const offset = found ? found.offset : compass !== null && relHeading !== null ? turnTo(relHeading, compass) : null;
  const place = (azimuth: number, altitude: number) =>
    rel && offset !== null ? project(skyRay({ azimuth, altitude }), rel, offset, view.width, view.height, view.focal, angle, centre) : null;
  const inside = (p: { x: number; y: number } | null) => p !== null && p.x > -20 && p.y > -20 && p.x < view.width + 20 && p.y < view.height + 20;

  const heading = found && relHeading !== null ? turn(relHeading + found.offset) : null;
  const gap = heading === null ? null : turnTo(heading, qibla);
  const here = gap !== null && Math.abs(gap) <= 2;
  const pitch = rel ? Math.asin(Math.max(-1, Math.min(1, -rel[8]))) * (180 / Math.PI) : 0;
  const tilt = target.altitude - pitch;

  const title = here
    ? t('qiblaHere')
    : gap !== null
      ? t(gap > 0 ? 'qiblaRight' : 'qiblaLeft', { n: Math.round(Math.abs(gap)) })
      : cloud
        ? t(body === 'sun' ? 'qiblaCloudSun' : 'qiblaCloudMoon')
        : progress > 0
          ? t('qiblaHold')
          : t(body === 'sun' ? 'qiblaAimSun' : 'qiblaAimMoon');
  const sub = found
    ? t(here ? 'qiblaFollow' : 'qiblaTurnNow')
    : cloud
      ? t('qiblaCloudHint')
      : Math.abs(tilt) > 15
        ? `${t(tilt > 0 ? 'qiblaUp' : 'qiblaDown')}, ${t('qiblaAltitude', { deg: Math.round(target.altitude) })}`
        : t('qiblaAimHint');

  const spot = place(target.azimuth, target.altitude);
  const kaaba = found ? place(qibla, 0) : null;
  const path = found
    ? [
        [qibla - 14, -55],
        [qibla - 1.2, -4],
        [qibla + 1.2, -4],
        [qibla + 14, -55]
      ].map(([az, alt]) => place(az, alt))
    : [];
  const hours = found && body === 'sun' ? sunHours(coords).map((h) => ({ ...h, at: place(h.azimuth, h.altitude) })) : [];
  const ring = view.focal * Math.tan((RING * Math.PI) / 180);
  const mid = { x: view.width / 2, y: view.height / 2 };
  const pill = 'absolute top-2 px-3 py-1 rounded-full bg-black/80 text-white font-semibold';

  return (
    <>
      <Headline title={title} sub={sub} />
      <div ref={boxRef} className="relative w-full flex-1 min-h-[260px] max-h-[460px] rounded-xl overflow-hidden bg-black">
        <video ref={videoRef} playsInline muted onLoadedMetadata={measure} onResize={measure} className="absolute inset-0 w-full h-full object-cover" />
        <svg aria-hidden className="absolute inset-0 w-full h-full" viewBox={`0 0 ${view.width} ${view.height}`}>
          {path.length === 4 && path.every((p) => p !== null) && (
            <polygon points={path.map((p) => `${p!.x},${p!.y}`).join(' ')} fill="#34d399" fillOpacity={0.8} />
          )}
          {hours.map(({ hour, at }) =>
            inside(at) ? (
              <g key={hour} transform={`translate(${at!.x} ${at!.y})`}>
                <circle r={3.5} fill="#fde68a" stroke="#000" strokeOpacity={0.4} />
                <text y={-9} textAnchor="middle" fontSize={12} fontWeight={600} fill="#fff" stroke="#000" strokeWidth={3} paintOrder="stroke">
                  {hour}
                </text>
              </g>
            ) : null
          )}
          {inside(spot) && <circle cx={spot!.x} cy={spot!.y} r={16} fill="none" stroke="#fde68a" strokeWidth={2} strokeDasharray={found ? undefined : '4 4'} />}
          {kaaba && inside(kaaba) && (
            <g transform={`translate(${kaaba.x} ${kaaba.y}) scale(1.6)`}>
              <Kaaba />
            </g>
          )}
          {!found && (
            <g fill="none" transform={`rotate(-90 ${mid.x} ${mid.y})`}>
              <circle cx={mid.x} cy={mid.y} r={ring} stroke="#fff" strokeOpacity={0.85} strokeWidth={2.5} />
              <circle cx={mid.x} cy={mid.y} r={ring} stroke="#34d399" strokeWidth={5} pathLength={1} strokeDasharray={`${progress} 1`} />
            </g>
          )}
          {gap !== null && Math.abs(gap) > 20 && (
            <g transform={`translate(${gap > 0 ? view.width - 30 : 30} ${mid.y}) scale(${gap > 0 ? 1 : -1} 1)`}>
              <circle r={18} fill="#059669" />
              <path d="M-4 -8 L5 0 L-4 8" fill="none" stroke="#fff" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
            </g>
          )}
        </svg>
        {found && (
          <>
            <span className={`${pill} left-2`} style={fs(0.62)}>
              {t(inside(spot) ? (body === 'sun' ? 'qiblaFoundSun' : 'qiblaFoundMoon') : 'qiblaGyro', { deg: Math.round(target.azimuth) })}
            </span>
            <span className={`${pill} right-2`} style={fs(0.62)}>
              {t('qiblaErrorShort', { n: Math.ceil(lockError(found, Date.now())) })}
            </span>
          </>
        )}
      </div>
      {cloud && !found ? (
        <>
          {others}
          <Note icon={<Sun size={18} />}>{t('qiblaCloudInfo')}</Note>
        </>
      ) : (
        safe
      )}
    </>
  );
}

/** Güneşin bugün gökte geçtiği yerler, saat başı. Bulunan yönün doğruluğu gözle de görülsün diye çizilir. */
function sunHours(coords: Coords) {
  const day = new Date();
  return Array.from({ length: 24 }, (_, h) => {
    const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h);
    return { hour: formatClockTime(at), ...sunAt(at, coords) };
  }).filter((point) => point.altitude > 0);
}
