import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, Bell, Compass, Lightbulb, MapPin, RotateCw, SlidersHorizontal, Sun } from 'lucide-react';
import { Level, LevelBadge, useFlat } from '@/components/qibla/Level';
import { MapFinder } from '@/components/qibla/MapFinder';
import { ACCENT, BigButton, DialTicks, Headline, INK, Kaaba, MUTED, Note } from '@/components/qibla/parts';
import { SkyCamera, type FoundSky } from '@/components/qibla/SkyCamera';
import { QiblaTips } from '@/components/qibla/Tips';
import { Sheet, SheetButton } from '@/components/Sheet';
import { useApp } from '@/context/AppContext';
import { usePose, type LivePose } from '@/hooks/usePose';
import { useQiblaBuzz } from '@/hooks/useQiblaBuzz';
import { triggerVibrate } from '@/services/audio';
import type { SightLock } from '@/services/landmark';
import { disturbance, magneticField, type MagneticField } from '@/services/magnetic';
import { addTurnListener, measureTurn } from '@/services/nativeBridge';
import { askOrientationPermission, headingOf, needsOrientationPermission, type Vec } from '@/services/orientation';
import { firstMethod, kaabaDistanceKm, LOW_SUN, nextSunOnQibla, nextUsableSun, qiblaBearing, shadowAngle } from '@/services/qibla';
import { LOCK_LIMIT, lockError, type SkyLock } from '@/services/skyCamera';
import { sunAt, turn, turnTo } from '@/services/sky';
import type { QiblaMethod, QiblaSettings } from '@/types';
import { formatClockTime } from '@/utils/date';
import { capFont } from '@/utils/fit';
import { formatKm } from '@/utils/format';

const TABS: { id: QiblaMethod; label: string }[] = [
  { id: 'compass', label: 'qiblaCompass' },
  { id: 'sun', label: 'qiblaSun' },
  { id: 'shadow', label: 'qiblaShadow' },
  { id: 'map', label: 'qiblaMap' }
];
/** Dönerek ayar: hata bundan büyükse çevredeki metal ağır basıyordur, sonuç kullanılmaz. */
const TURN_WORST = 12;
/** Jiroskop kaydıkça dönerek ya da haritadan alınan yön eskir; hata buna varınca bırakılır. */
const HELD_LIMIT = 15;
/** Pusula güneşten bu kadar ayrılırsa söylenir. */
const DISAGREE = 10;

const canUseCamera = () =>
  typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && navigator.maxTouchPoints > 0;

/** Vakitler sayfasındaki Kıble satırından açılır. */
export const QiblaView = memo(function QiblaView({ onClose }: { onClose: () => void }) {
  const { t, fs, coords, lang, settings, updateSetting } = useApp();
  const { qibla: options } = settings;
  const bearing = useMemo(() => qiblaBearing(coords), [coords]);
  const field = useMemo(() => magneticField(coords, new Date()), [coords]);
  const [method, setMethod] = useState<QiblaMethod>(() =>
    firstMethod(options, coords, new Date(), { camera: canUseCamera(), online: navigator.onLine })
  );
  const [showSettings, setShowSettings] = useState(false);
  const closeSettings = useCallback(() => setShowSettings(false), []);
  const [showTips, setShowTips] = useState(false);
  const closeTips = useCallback(() => setShowTips(false), []);

  const pick = useCallback(
    (next: QiblaMethod) => {
      setMethod(next);
      updateSetting('qibla', { ...options, last: next });
    },
    [options, updateSetting]
  );
  // Açık olan yöntem ayarlardan kapatıldıysa pusulaya dönülür.
  const shown = method === 'compass' || options[method] ? method : 'compass';

  // iPhone'da sensör izni yalnızca düğmeye basınca sorulabilir.
  const [access, setAccess] = useState<'ask' | 'ok' | 'denied'>(() => (needsOrientationPermission() ? 'ask' : 'ok'));
  // Daha önce verildiyse düğmeye gerek kalmaz.
  useEffect(() => {
    if (needsOrientationPermission()) void askOrientationPermission().then((ok) => ok && setAccess('ok'));
  }, []);
  const ask = () => void askOrientationPermission().then((ok) => setAccess(ok ? 'ok' : 'denied'));
  const usesSensor = shown === 'compass' || shown === 'sun';
  // Sensör her sekmede açıktır: bulunan yön sekme değişince kaybolmaz, gölge ve haritada eğimi de o gösterir.
  const { pose, history, device, silent } = usePose(access === 'ok');
  const poseRef = useRef<LivePose | null>(null);
  poseRef.current = pose;
  const flat = useFlat(pose?.up);

  // Güneşle bulunan yön, jiroskop kaydıkça eskir; sensör yeniden açılınca geçersizdir.
  const [found, setFound] = useState<FoundSky | null>(null);
  const valid = found && pose?.rel && found.run === pose.run && lockError(found, Date.now()) < LOCK_LIMIT ? found : null;
  /** Haritada seçilen yere doğrultunca bulunan yön. */
  const [sighted, setSighted] = useState<SightLock | null>(null);
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState !== 'hidden') return;
      setFound(null);
      setSighted(null);
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);

  const { turned, turning, failed, startTurn, cancelTurn } = useTurn(field, shown === 'compass' && access === 'ok', pose?.run);
  const held = (lock: TurnLock | null) => (lock && pose?.rel && lock.run === pose.run && lockError(lock, Date.now()) < HELD_LIMIT ? lock : null);
  const byTurn = held(turned);
  const byMark = held(sighted);

  const compass = pose?.magnetic != null ? turn(pose.magnetic + field.declination) : null;
  const bySky = valid && pose?.rel ? turn(headingOf(pose.rel, pose.angle) + valid.offset) : null;
  // Güneş, seçilen yer ve dönerek ayardan, o anda hatası en küçük olan geçerlidir.
  const best = [valid, byMark, byTurn].reduce((a, b) => (a && (!b || lockError(a, Date.now()) <= lockError(b, Date.now())) ? a : b), null);
  const locked = best && pose?.rel ? turn(headingOf(pose.rel, pose.angle) + best.offset) : null;
  const heading = (shown === 'compass' ? locked : bySky) ?? compass;
  const gap = heading === null ? null : turnTo(heading, bearing);

  const aligned = gap !== null && Math.abs(gap) <= 2 && !turning && (shown === 'compass' || (shown === 'sun' && valid !== null));
  useQiblaBuzz(aligned, gap);

  const info = t('qiblaInfo', { deg: Math.round(bearing), km: formatKm(kaabaDistanceKm(coords), lang) });
  const around = pose?.field != null && pose.down !== null ? disturbance(field, pose.field, pose.down) : null;
  // Sensör çevredeki metali bilmez; ölçülen alan daha büyük bir hata gösteriyorsa o yazılır.
  const error = pose?.error != null || around ? Math.max(pose?.error ?? 0, around?.error ?? 0) : null;
  const off = valid && compass !== null && bySky !== null ? Math.round(Math.abs(turnTo(bySky, compass))) : 0;
  const tabs = TABS.filter(({ id }) => id === 'compass' || options[id]);

  return (
    <section aria-label={t('qiblaTitle')} className="h-full flex flex-col animate-fade-in">
      <div className="flex items-center gap-1 -mx-2 shrink-0">
        <button type="button" onClick={onClose} aria-label={t('back')} className={`w-11 h-11 flex items-center justify-center rounded-full shrink-0 ${INK}`}>
          <ArrowLeft size={22} />
        </button>
        <h1 className={`font-bold flex-1 ${INK}`} style={fs(1.02)}>
          {t('qiblaTitle')}
        </h1>
        <button
          type="button"
          onClick={() => setShowTips(true)}
          aria-label={t('qiblaTips')}
          className={`w-11 h-11 flex items-center justify-center rounded-full shrink-0 ${INK}`}
        >
          <Lightbulb size={20} />
        </button>
        <button
          type="button"
          onClick={() => setShowSettings(true)}
          aria-label={t('qiblaSettings')}
          className={`w-11 h-11 flex items-center justify-center rounded-full shrink-0 ${INK}`}
        >
          <SlidersHorizontal size={20} />
        </button>
      </div>
      {tabs.length > 1 && (
        <div role="tablist" className="flex bg-slate-200/70 dark:bg-slate-900 p-0.5 rounded-xl shrink-0 mb-2">
          {tabs.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={shown === id}
              onClick={() => pick(id)}
              className={`grow min-h-[40px] px-1 rounded-[10px] font-semibold transition ${
                shown === id ? `bg-white dark:bg-slate-700 shadow ${ACCENT}` : 'text-slate-600 dark:text-slate-400'
              }`}
              style={capFont(fs(0.69), 3.9)}
            >
              {t(label)}
            </button>
          ))}
        </div>
      )}
      <p aria-live="assertive" className="sr-only">
        {aligned ? t('qiblaHere') : ''}
      </p>
      <div className="flex-1 overflow-y-auto no-scrollbar pb-4 flex flex-col gap-2">
        {usesSensor && access !== 'ok' ? (
          <>
            <Headline title={t('qiblaTitle')} sub={info} />
            <BigButton primary onClick={ask}>
              {t('qiblaAllow')}
            </BigButton>
            <Note icon={<Compass size={18} />} warn={access === 'denied'}>
              {t(access === 'denied' ? 'qiblaDenied' : 'qiblaAllowHint')}
            </Note>
          </>
        ) : shown === 'compass' && turning !== null ? (
          <>
            <Headline title={t('qiblaTurnTitle')} sub={t(flat ? 'qiblaTurnHint' : 'qiblaMakeFlat')} />
            <TurnRing progress={turning} up={pose?.up ?? null} flat={flat} />
            <BigButton onClick={cancelTurn}>{t('cancel')}</BigButton>
          </>
        ) : shown === 'compass' ? (
          <>
            <Headline
              title={
                gap === null
                  ? t(silent ? 'qiblaNoSensor' : 'qiblaWait')
                  : Math.abs(gap) <= 2
                    ? t('qiblaHere')
                    : t(gap > 0 ? 'qiblaRight' : 'qiblaLeft', { n: Math.round(Math.abs(gap)) })
              }
              sub={flat ? info : t('qiblaMakeFlat')}
            />
            <CompassDial heading={heading} bearing={bearing} up={pose?.up ?? null} flat={flat} />
            {gap !== null && (
              <Note icon={!best ? <Compass size={18} /> : best === valid ? <Sun size={18} /> : best === byMark ? <MapPin size={18} /> : <RotateCw size={18} />}>
                {best
                  ? t(best === byTurn ? 'qiblaByTurn' : best === byMark ? 'qiblaByMark' : valid?.body === 'moon' ? 'qiblaTurnedMoon' : 'qiblaTurned', {
                      n: Math.ceil(lockError(best, Date.now()))
                    })
                  : error !== null
                    ? t('qiblaError', { n: Math.max(1, Math.round(error)) })
                    : t('qiblaErrorUnknown')}
              </Note>
            )}
            {gap === null && silent && !around?.metal ? (
              <Note icon={<AlertTriangle size={18} />} warn>
                {t('qiblaNoSensorHint')}
              </Note>
            ) : off > DISAGREE ? (
              <Note icon={<AlertTriangle size={18} />} warn>
                {t('qiblaDisagree', { n: off })}
              </Note>
            ) : failed ? (
              <Note icon={<AlertTriangle size={18} />} warn>
                {t('qiblaTurnFailed')}
              </Note>
            ) : around?.metal && !best ? (
              <Note icon={<AlertTriangle size={18} />} warn>
                {t('qiblaMetal')}
              </Note>
            ) : (
              gap !== null && pose?.field == null && <Note icon={<AlertTriangle size={18} />}>{t('qiblaMetalHint')}</Note>
            )}
            {pose && device?.canTurn && (
              <BigButton disabled={!pose.settled} onClick={startTurn}>
                <span className="inline-flex items-center gap-2">
                  <RotateCw size={18} />
                  {t('qiblaTurnStart')}
                </span>
              </BigButton>
            )}
          </>
        ) : shown === 'sun' ? (
          <SkyCamera
            pose={poseRef}
            history={history}
            current={pose}
            lens={device?.lens ?? null}
            compass={compass}
            coords={coords}
            qibla={bearing}
            found={valid}
            onFound={setFound}
            onMap={options.map ? () => pick('map') : undefined}
            onCompass={() => pick('compass')}
          />
        ) : shown === 'shadow' ? (
          <ShadowDial bearing={bearing} up={pose?.up ?? null} flat={flat} />
        ) : (
          <MapFinder
            pose={pose}
            history={history}
            lens={device?.lens ?? null}
            camera={canUseCamera()}
            access={access}
            onAsk={ask}
            lock={byMark}
            onLock={setSighted}
          />
        )}
      </div>
      {showSettings && <QiblaOptions onClose={closeSettings} />}
      {showTips && <QiblaTips method={shown} onClose={closeTips} />}
    </section>
  );
});

type TurnLock = SkyLock & { run: number };

/** Yerinde bir tur dönerek pusula ayarı. turning: dönülen kısım (0..1), ayar sürmüyorsa null. */
function useTurn(field: MagneticField, active: boolean, run: number | undefined) {
  const { settings } = useApp();
  const [turned, setTurned] = useState<TurnLock | null>(null);
  const [turning, setTurning] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const wanted = useRef(false);
  const vibrate = settings.vibrationEnabled;

  useEffect(
    () =>
      addTurnListener(({ progress, north, error, run }) => {
        if (!wanted.current) return;
        if (north === undefined || error === undefined) {
          setTurning(progress);
          return;
        }
        wanted.current = false;
        setTurning(null);
        setFailed(error > TURN_WORST);
        if (error > TURN_WORST) return;
        setTurned({ offset: turnTo(north, field.declination), error, at: Date.now(), run });
        triggerVibrate(60, vibrate);
      }),
    [field, vibrate]
  );

  const cancelTurn = useCallback(() => {
    if (!wanted.current) return;
    wanted.current = false;
    setTurning(null);
    void measureTurn(false);
  }, []);
  const startTurn = useCallback(() => {
    wanted.current = true;
    setFailed(false);
    setTurning(0);
    void measureTurn(true, field);
  }, [field]);

  // Başka sekmeye geçince ya da ekran arkaya gidince sensör durur; ayar baştan yapılır.
  useEffect(() => {
    if (!active) {
      cancelTurn();
      setFailed(false);
    }
    const onHide = () => {
      if (document.visibilityState !== 'hidden') return;
      cancelTurn();
      setFailed(false);
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [active, cancelTurn]);
  // Sensör yeniden açıldıysa tur yarıda kalmıştır.
  useEffect(() => cancelTurn, [cancelTurn, run]);

  return { turned, turning, failed, startTurn, cancelTurn };
}

/** Dönülen kısım kadranın çevresinde dolar. */
function TurnRing({ progress, up, flat }: { progress: number; up: Vec | null; flat: boolean }) {
  const { lang } = useApp();
  const n = Math.round(progress * 100);
  const part = lang === 'tr' ? `%${n}` : `${n}%`;
  return (
    <svg viewBox="-104 -108 208 212" role="img" aria-label={part} className="w-full max-h-[46vh] shrink-0">
      <circle r={90} fill="none" strokeWidth={12} className="stroke-slate-200 dark:stroke-slate-700" />
      <circle
        r={90}
        fill="none"
        strokeWidth={12}
        pathLength={1}
        strokeDasharray={`${progress} 1`}
        transform="rotate(-90)"
        className="stroke-emerald-600 dark:stroke-emerald-400"
      />
      <text y={up ? -22 : 14} textAnchor="middle" fontSize={40} fontWeight={700} className="fill-slate-800 dark:fill-slate-100">
        {part}
      </text>
      {up && (
        <g transform="translate(0 30)">
          <Level up={up} flat={flat} />
        </g>
      )}
    </svg>
  );
}

/** Yazılar dönerken okunur kalsın diye harfler kadranla birlikte döner; üstteki ok telefonun yönüdür. */
function CompassDial({ heading, bearing, up, flat }: { heading: number | null; bearing: number; up: Vec | null; flat: boolean }) {
  const { t } = useApp();
  const north = -(heading ?? 0);
  const hit = heading !== null && Math.abs(turnTo(heading, bearing)) <= 2;
  return (
    <svg viewBox="-104 -108 208 212" role="img" aria-label={t('qiblaCompass')} className="w-full max-h-[46vh] shrink-0">
      <circle r={99} className="fill-white dark:fill-slate-950 stroke-slate-200 dark:stroke-slate-700" />
      <g transform={`rotate(${north})`}>
        <DialTicks />
        {(['qiblaNorth', 'qiblaEast', 'qiblaSouth', 'qiblaWest'] as const).map((key, i) => (
          <text
            key={key}
            transform={`rotate(${i * 90})`}
            y={-70}
            textAnchor="middle"
            fontSize={14}
            fontWeight={700}
            className={i === 0 ? 'fill-red-600 dark:fill-red-400' : 'fill-slate-600 dark:fill-slate-300'}
          >
            {t(key)}
          </text>
        ))}
        <g transform={`rotate(${bearing})`}>
          <line y1={up ? -26 : 0} y2={-52} strokeWidth={5} strokeLinecap="round" className="stroke-emerald-600 dark:stroke-emerald-400" />
          <g transform="translate(0 -72)">
            <Kaaba />
          </g>
        </g>
      </g>
      {up ? <Level up={up} flat={flat} /> : <circle r={6} className="fill-emerald-600 dark:fill-emerald-400" />}
      <path d="M0 -84 L-6 -98 L6 -98 Z" transform="translate(0 -8)" className={hit ? 'fill-emerald-600 dark:fill-emerald-400' : 'fill-slate-800 dark:fill-white'} />
    </svg>
  );
}

/** Gölge çizgisi yukarıda sabittir; kıble, gölgenin yönünden saatle hesaplanan açı kadar ötededir. */
function ShadowDial({ bearing, up, flat }: { bearing: number; up: Vec | null; flat: boolean }) {
  const { t, coords } = useApp();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 5000);
    return () => window.clearInterval(timer);
  }, []);
  const minute = Math.floor(now.getTime() / 60_000);
  const event = useMemo(() => nextSunOnQibla(new Date(minute * 60_000), coords), [minute, coords]);
  const sun = sunAt(now, coords);
  const usable = sun.altitude >= LOW_SUN;
  const from = useMemo(() => (usable ? null : nextUsableSun(new Date(minute * 60_000), coords)), [usable, minute, coords]);
  const when = (at: Date) => t(at.getDate() === now.getDate() ? 'qiblaToday' : 'qiblaTomorrow', { time: formatClockTime(at) });
  const eventNote = event && (
    <Note icon={<Bell size={18} />}>{t(event.toward ? 'qiblaSunToward' : 'qiblaSunAway', { time: when(event.at) })}</Note>
  );

  if (!usable) {
    return (
      <>
        <Headline title={t('qiblaShadowNone')} sub={t('qiblaShadowNoneHint')} />
        {from && <Note icon={<Sun size={18} />}>{t('qiblaShadowFrom', { time: when(from) })}</Note>}
        {eventNote}
      </>
    );
  }
  const angle = shadowAngle(bearing, sun, up);
  return (
    <>
      <Headline title={t('qiblaShadowTitle')} sub={t(flat ? 'qiblaShadowHint' : 'qiblaMakeFlat')} />
      <div className="relative shrink-0">
        <svg viewBox="-104 -104 208 208" role="img" aria-label={t('qiblaShadow')} data-angle={Math.round(angle)} className="w-full max-h-[46vh] shrink-0">
          <circle r={99} className="fill-white dark:fill-slate-950 stroke-slate-300 dark:stroke-slate-600" />
          <line y1={0} y2={-84} strokeWidth={13} strokeLinecap="round" className="stroke-slate-400 dark:stroke-slate-500" />
          <text x={14} y={-66} fontSize={12} fontWeight={600} className="fill-slate-600 dark:fill-slate-300">
            {t('qiblaShadow')}
          </text>
          <g transform={`rotate(${angle})`}>
            <line y1={0} y2={-56} strokeWidth={5} strokeLinecap="round" className="stroke-emerald-600 dark:stroke-emerald-400" />
            <g transform="translate(0 -78)">
              <Kaaba />
            </g>
          </g>
          <circle r={7} strokeWidth={2.5} className="fill-emerald-600 dark:fill-emerald-400 stroke-white" />
        </svg>
        {up && <LevelBadge up={up} flat={flat} />}
      </div>
      <Note icon={<Sun size={18} />}>{t('qiblaShadowInfo', { deg: Math.round(sun.azimuth) })}</Note>
      {eventNote}
    </>
  );
}

const OPTIONS: { key: 'auto' | 'sun' | 'shadow' | 'map'; label: string; hint: string }[] = [
  { key: 'auto', label: 'qiblaAuto', hint: 'qiblaAutoHint' },
  { key: 'sun', label: 'qiblaSun', hint: 'qiblaSunHint' },
  { key: 'shadow', label: 'qiblaShadow', hint: 'qiblaShadowSet' },
  { key: 'map', label: 'qiblaMap', hint: 'qiblaMapSet' }
];

function QiblaOptions({ onClose }: { onClose: () => void }) {
  const { t, fs, settings, updateSetting } = useApp();
  const { qibla } = settings;
  const flip = (key: keyof Omit<QiblaSettings, 'last'>) => updateSetting('qibla', { ...qibla, [key]: !qibla[key] });
  const order = (['sun', 'map', 'shadow'] as const).filter((key) => qibla[key]).map((key) => t(TABS.find((tab) => tab.id === key)!.label));
  return (
    <Sheet title={t('qiblaSettings')} onClose={onClose}>
      <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
        {OPTIONS.map(({ key, label, hint }) => (
          <button key={key} type="button" role="switch" aria-checked={qibla[key]} onClick={() => flip(key)} className="w-full min-h-[52px] py-2 flex items-center gap-3 text-left">
            <span className="flex-1 min-w-0">
              <span className={`block font-semibold ${INK}`} style={fs(0.79)}>
                {t(label)}
              </span>
              <span className={`block leading-snug ${MUTED}`} style={fs(0.65)}>
                {t(hint)}
              </span>
            </span>
            <span className={`w-11 h-6 rounded-full p-0.5 shrink-0 transition-colors ${qibla[key] ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-600'}`}>
              <span className={`block w-5 h-5 bg-white rounded-full shadow transition-transform ${qibla[key] ? 'translate-x-5' : ''}`} />
            </span>
          </button>
        ))}
        <div className="py-2">
          <p className={`font-semibold ${INK}`} style={fs(0.79)}>
            {t('qiblaCompass')}
          </p>
          <p className={`leading-snug ${MUTED}`} style={fs(0.65)}>
            {t('qiblaCompassSet')}
          </p>
        </div>
      </div>
      <p className={`my-3 leading-snug ${MUTED}`} style={fs(0.65)}>
        {qibla.auto ? t('qiblaOrder', { list: [...order, t('qiblaCompass')].join(', ') }) : t('qiblaLast')}
      </p>
      <SheetButton kind="primary" onClick={onClose}>
        {t('close')}
      </SheetButton>
    </Sheet>
  );
}
