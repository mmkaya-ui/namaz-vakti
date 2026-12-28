import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Compass, MapPin } from 'lucide-react';
import { ACCENT, BigButton, Headline, Note } from '@/components/qibla/parts';
import { TileMap } from '@/components/qibla/TileMap';
import { useApp } from '@/context/AppContext';
import { usePose } from '@/hooks/usePose';
import { useQiblaBuzz } from '@/hooks/useQiblaBuzz';
import { lockOn, NEAR_M, saveSpot, sightOf, spotNear, type SightLock } from '@/services/landmark';
import { askOrientationPermission, headingOf, needsOrientationPermission } from '@/services/orientation';
import { kaabaDistanceKm, qiblaBearing } from '@/services/qibla';
import { lockError } from '@/services/skyCamera';
import { turn, turnTo } from '@/services/sky';
import type { Coords } from '@/types';
import { formatKm } from '@/utils/format';

/** Jiroskop kaydıkça yön eskir; hata buna varınca telefon yeniden doğrultulur. */
const LIMIT = 15;
/** Bazı cihazlarda jiroskopun yönü açıldıktan sonra birkaç saniye kayarak oturur; o sırada yön kilitlenmez (ms). */
const SETTLE = 4000;

/** again: burada daha önce seçilen yer. place: neredesin. pick: gördüğün yer. face: oraya doğrult. follow: kıbleye dön. */
type Step = 'again' | 'place' | 'pick' | 'face' | 'follow';
const NUMBER: Partial<Record<Step, number>> = { place: 1, pick: 2, face: 3 };

/** Haritayla kıble: görülen bir yer seçilir, telefon oraya doğrultulur, sonrası jiroskopla izlenir. Pusula kullanılmaz. */
export function MapFinder() {
  const { t, fs, coords, lang } = useApp();
  const [known] = useState(() => spotNear(coords));
  const [step, setStep] = useState<Step>(known ? 'again' : 'place');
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

  // iPhone'da sensör izni yalnızca düğmeye basınca sorulabilir.
  const [access, setAccess] = useState<'ask' | 'ok' | 'denied'>(() => (needsOrientationPermission() ? 'ask' : 'ok'));
  // Daha önce verildiyse düğmeye gerek kalmaz.
  useEffect(() => {
    if (needsOrientationPermission()) void askOrientationPermission().then((ok) => ok && setAccess('ok'));
  }, []);
  // Sensör harita açılınca başlar: telefon doğrultulana kadar yönü oturmuş olur.
  const { pose } = usePose(access === 'ok');
  const since = useRef<{ run: number; at: number } | null>(null);
  if (pose && since.current?.run !== pose.run) since.current = { run: pose.run, at: pose.at };
  const settled = pose !== null && since.current !== null && pose.at - since.current.at >= SETTLE;
  const heading = pose?.rel ? headingOf(pose.rel, pose.angle) : null;

  const [lock, setLock] = useState<SightLock | null>(null);
  const live = lock && heading !== null && lock.run === pose?.run && lockError(lock, Date.now()) < LIMIT;
  const facing = live ? turn(heading + lock.offset) : null;
  // Uygulama arkaya gidince ya da sensör yeniden açılınca telefonun yönü bilinmez; yalnızca doğrultma yinelenir.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden' && latest.current === 'follow') setStep('face');
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);
  const lost = step === 'follow' && pose !== null && !live;
  useEffect(() => {
    if (lost) setStep('face');
  }, [lost]);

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
  const confirm = () => {
    if (!mark || !pose || heading === null || !settled) return;
    setLock(lockOn(here, mark, heading, pose.run, Date.now()));
    saveSpot({ near: coords, here, mark });
    setStep('follow');
  };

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
  const sub =
    step === 'follow' ? info : t(step === 'again' ? 'qiblaAgainHint' : step === 'place' ? 'qiblaWhereHint' : step === 'pick' ? 'qiblaPickHint' : 'qiblaFaceHint');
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
      />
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
              <BigButton primary onClick={() => void askOrientationPermission().then((ok) => setAccess(ok ? 'ok' : 'denied'))}>
                {t('qiblaMotion')}
              </BigButton>
              <Note icon={<Compass size={18} />} warn={access === 'denied'}>
                {t(access === 'denied' ? 'qiblaDenied' : 'qiblaAllowHint')}
              </Note>
            </>
          ) : (
            <BigButton primary disabled={heading === null || !settled} onClick={confirm}>
              {t('qiblaFaceOk')}
            </BigButton>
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
