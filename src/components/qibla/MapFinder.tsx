import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { AlertTriangle, Camera, Compass, MapPin } from 'lucide-react';
import { AimCamera } from '@/components/qibla/AimCamera';
import { LevelBadge, useFlat } from '@/components/qibla/Level';
import { ACCENT, BigButton, Headline, Note } from '@/components/qibla/parts';
import { TileMap } from '@/components/qibla/TileMap';
import { useApp } from '@/context/AppContext';
import type { LivePose } from '@/hooks/usePose';
import { useQiblaBuzz } from '@/hooks/useQiblaBuzz';
import { AIM, lockOn, NEAR_M, saveSpot, sightOf, spotNear, type SightLock } from '@/services/landmark';
import type { NativeLens } from '@/services/nativeBridge';
import { azimuthOf, headingOf, steadyHeading, toWorld, type Pose } from '@/services/orientation';
import { kaabaDistanceKm, qiblaBearing } from '@/services/qibla';
import { lockError, middleRay } from '@/services/skyCamera';
import { turn, turnTo } from '@/services/sky';
import type { Coords } from '@/types';
import { formatKm } from '@/utils/format';

/** Düğmeye basmak telefonu sarsar: yön, basıştan hemen önceki sakin yarım saniyenin ortasıdır (ms). */
const CALM = 500;
const JOLT = 150;
/** Bu kadar dereceden az oynuyorsa sakindir. */
const STILL = 1.5;
/** Bu kadar beklenir; el durmuyorsa ölçülen oynama hataya eklenir (ms). */
const PATIENCE = 4000;
/** Kamera ufka bu kadar yakın bakmıyorsa (sinüs) dik tutulmuyordur. */
const LEVEL_VIEW = 0.8;

/** again: burada daha önce seçilen yer. place: neredesin. pick: gördüğün yer. face: oraya doğrult. follow: kıbleye dön. */
type Step = 'again' | 'place' | 'pick' | 'face' | 'follow';
const NUMBER: Partial<Record<Step, number>> = { place: 1, pick: 2, face: 3 };

interface MapFinderProps {
  pose: LivePose | null;
  history: RefObject<Pose[]>;
  lens: NativeLens | null;
  camera: boolean;
  access: 'ask' | 'ok' | 'denied';
  onAsk: () => void;
  /** Daha önce doğrultulup hâlâ geçerli olan yön. */
  lock: SightLock | null;
  onLock: (lock: SightLock) => void;
}

/** Haritayla kıble: görülen bir yer seçilir, telefon oraya doğrultulur, sonrası jiroskopla izlenir. Pusula kullanılmaz. */
export function MapFinder({ pose, history, lens, camera, access, onAsk, lock, onLock }: MapFinderProps) {
  const { t, fs, coords, lang } = useApp();
  const [known] = useState(() => spotNear(coords));
  const [step, setStep] = useState<Step>(known ? (lock ? 'follow' : 'again') : 'place');
  const [here, setHere] = useState<Coords>(known?.here ?? coords);
  const [mark, setMark] = useState<Coords | null>(known?.mark ?? null);
  const [view, setView] = useState<Coords>(here);
  const [mapFailed, setMapFailed] = useState(false);

  // Konum geç gelirse harita oraya gider; yerini seçmiş olanın seçimi değişmez.
  const latest = useRef(step);
  latest.current = step;
  useEffect(() => {
    if (latest.current !== 'place') return;
    setHere(coords);
    setView(coords);
  }, [coords]);

  const [aiming, setAiming] = useState<'edge' | 'camera'>('edge');
  const [noCamera, setNoCamera] = useState<'denied' | 'missing' | null>(null);
  const onCameraFail = useCallback((denied: boolean) => {
    setNoCamera(denied ? 'denied' : 'missing');
    setAiming('edge');
  }, []);
  const byCamera = step === 'face' && aiming === 'camera';

  const heading = pose?.rel ? headingOf(pose.rel, pose.angle) : null;
  const facing = lock && heading !== null ? turn(heading + lock.offset) : null;
  // Uygulama arkaya gidince ya da sensör yeniden açılınca telefonun yönü bilinmez; yalnızca doğrultma yinelenir.
  const lost = step === 'follow' && !lock;
  useEffect(() => {
    if (lost) setStep('face');
  }, [lost]);

  // Nişan: kamerada görüntünün ortası, elde telefonun uzun kenarı.
  const ray = pose?.rel && byCamera ? toWorld(pose.rel, middleRay(pose.angle, lens ? [lens.x, lens.y] : undefined)) : null;
  const ready = heading !== null && pose?.settled === true && (!byCamera || (ray !== null && Math.abs(ray[2]) < LEVEL_VIEW));
  const flat = useFlat(pose?.up);

  const bearing = useMemo(() => qiblaBearing(here), [here]);
  const sight = useMemo(() => mark && sightOf(here, mark), [here, mark]);
  const gap = step === 'follow' && facing !== null ? turnTo(facing, bearing) : null;
  const aligned = gap !== null && Math.abs(gap) <= 2;
  useQiblaBuzz(aligned, gap);

  /** Seçim adımlarında harita bulunulan yerden başlar. */
  const choose = (next: 'place' | 'pick') => {
    setView({ ...here });
    setStep(next);
  };
  const startOver = () => {
    setHere(coords);
    setView(coords);
    setMark(null);
    setStep('place');
  };
  /** Düğmeye basıldığı an; sakin yarım saniye bulunana kadar durur. */
  const [asked, setAsked] = useState<number | null>(null);
  const capture = (from: number, to: number, limit: number): boolean => {
    if (!mark || !pose) return false;
    const read = ({ rel, angle }: Pose) =>
      rel && (byCamera ? azimuthOf(toWorld(rel, middleRay(angle, lens ? [lens.x, lens.y] : undefined))) : headingOf(rel, angle));
    const calm = steadyHeading(history.current ?? [], read, from, to);
    if (!calm || calm.spread > limit) return false;
    const aim = Math.hypot(AIM[aiming], calm.spread);
    onLock(lockOn(here, mark, calm.heading, aim, pose.run, Date.now()));
    saveSpot({ near: coords, here, mark });
    setAsked(null);
    setStep('follow');
    return true;
  };
  const confirm = () => {
    const now = Date.now();
    if (!capture(now - JOLT - CALM, now - JOLT, STILL)) setAsked(now);
  };
  // Basarken telefon oynuyordu: durunca kendiliğinden alınır.
  useEffect(() => {
    if (asked === null) return;
    const now = Date.now();
    if (step !== 'face') setAsked(null);
    else if (now - asked >= JOLT + CALM) capture(now - CALM, now, now - asked < PATIENCE ? STILL : Infinity);
  });

  const near = sight !== null && sight.metres < NEAR_M;
  const fromMark = sight ? turnTo(sight.bearing, bearing) : 0;
  const turnBy = (deg: number) => t(deg > 0 ? 'qiblaRight' : 'qiblaLeft', { n: Math.round(Math.abs(deg)) });
  const info = t('qiblaInfo', { deg: Math.round(bearing), km: formatKm(kaabaDistanceKm(here), lang) });
  const up = step === 'again' ? 0 : step === 'face' ? sight?.bearing : step === 'follow' ? (facing ?? sight?.bearing) : undefined;

  const title =
    step === 'again'
      ? t('qiblaAgainTitle')
      : step === 'place'
        ? t('qiblaWhereTitle')
        : step === 'pick'
          ? t('qiblaPickTitle')
          : step === 'face'
            ? t('qiblaFaceTitle')
            : gap === null
              ? t('qiblaWait')
              : aligned
                ? t('qiblaHere')
                : turnBy(gap);
  const holding = step === 'follow' || (step === 'face' && !byCamera);
  const sub =
    holding && !flat
      ? t('qiblaMakeFlat')
      : step === 'follow'
        ? info
        : t(
            step === 'again'
              ? 'qiblaAgainHint'
              : step === 'place'
                ? 'qiblaWhereHint'
                : step === 'pick'
                  ? 'qiblaPickHint'
                  : byCamera
                    ? 'qiblaAimLine'
                    : 'qiblaFaceHint'
          );
  const number = NUMBER[step];

  return (
    <>
      <p aria-live="assertive" className="sr-only">
        {aligned ? t('qiblaHere') : ''}
      </p>
      {number && (
        <p className={`text-center font-semibold tabular-nums -mb-1.5 ${ACCENT}`} style={fs(0.65)}>
          {number} / 3
        </p>
      )}
      <Headline title={title} sub={sub} />
      {byCamera ? (
        <AimCamera up={pose?.up ?? null} onFail={onCameraFail} />
      ) : (
        <TileMap
          view={view}
          home={step === 'place' ? coords : here}
          here={here}
          mark={mark}
          up={up}
          aim={step === 'face' || step === 'follow'}
          onMove={step === 'place' ? setHere : undefined}
          onPick={step === 'pick' ? setMark : undefined}
          onProblem={setMapFailed}
        >
          {holding && pose?.up && <LevelBadge up={pose.up} flat={flat} />}
        </TileMap>
      )}
      {mapFailed && (
        <Note icon={<AlertTriangle size={18} />} warn>
          {t('qiblaMapOffline')}
        </Note>
      )}
      {step === 'again' && (
        <>
          <BigButton primary onClick={() => setStep('face')}>
            {t('qiblaAgainYes')}
          </BigButton>
          <BigButton onClick={startOver}>{t('qiblaAgainNo')}</BigButton>
        </>
      )}
      {step === 'place' && (
        <>
          <BigButton primary onClick={() => choose('pick')}>
            {t('qiblaWhereOk')}
          </BigButton>
          {!mapFailed && <Note icon={<MapPin size={18} />}>{t('qiblaMapInfo')}</Note>}
        </>
      )}
      {step === 'pick' && (
        <>
          <BigButton primary disabled={!mark} onClick={() => setStep('face')}>
            {t('qiblaPickOk')}
          </BigButton>
          <BigButton onClick={() => choose('place')}>{t('back')}</BigButton>
          <Note icon={near ? <AlertTriangle size={18} /> : <MapPin size={18} />} warn={near}>
            {t(near ? 'qiblaPickNear' : 'qiblaPickInside')}
          </Note>
        </>
      )}
      {step === 'face' && (
        <>
          {access !== 'ok' ? (
            <>
              <BigButton primary onClick={onAsk}>
                {t('qiblaMotion')}
              </BigButton>
              <Note icon={<Compass size={18} />} warn={access === 'denied'}>
                {t(access === 'denied' ? 'qiblaDenied' : 'qiblaAllowHint')}
              </Note>
            </>
          ) : (
            <BigButton primary disabled={!ready || asked !== null} onClick={confirm}>
              {t(asked !== null ? 'qiblaStill' : 'qiblaFaceOk')}
            </BigButton>
          )}
          {camera && access === 'ok' && (
            <BigButton onClick={() => setAiming(byCamera ? 'edge' : 'camera')}>
              <span className="inline-flex items-center gap-2">
                {byCamera ? <MapPin size={18} /> : <Camera size={18} />}
                {t(byCamera ? 'qiblaAimMap' : 'qiblaAimCamera')}
              </span>
            </BigButton>
          )}
          {noCamera && !byCamera && (
            <Note icon={<AlertTriangle size={18} />} warn>
              {t(noCamera === 'denied' ? 'qiblaCamDenied' : 'qiblaCamMissing')}
            </Note>
          )}
          <Note icon={<Compass size={18} />}>
            {Math.abs(fromMark) <= 2 ? t('qiblaSameWay') : t(fromMark > 0 ? 'qiblaFromRight' : 'qiblaFromLeft', { n: Math.round(Math.abs(fromMark)) })}
          </Note>
          <BigButton onClick={() => choose('pick')}>{t('qiblaPickOther')}</BigButton>
        </>
      )}
      {step === 'follow' && (
        <>
          <BigButton onClick={() => setStep('face')}>{t('qiblaFaceAgain')}</BigButton>
          {lock && <Note icon={<MapPin size={18} />}>{t('qiblaByMark', { n: Math.ceil(lockError(lock, Date.now())) })}</Note>}
        </>
      )}
    </>
  );
}
