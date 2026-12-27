import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, Bell, Compass, MapPin, SlidersHorizontal, Sun } from 'lucide-react';
import { ACCENT, BigButton, DialTicks, Headline, INK, Kaaba, MUTED, Note } from '@/components/qibla/parts';
import { SkyCamera, type FoundSky } from '@/components/qibla/SkyCamera';
import { TileMap } from '@/components/qibla/TileMap';
import { Sheet, SheetButton } from '@/components/Sheet';
import { useApp } from '@/context/AppContext';
import { usePose } from '@/hooks/usePose';
import { triggerVibrate } from '@/services/audio';
import { magneticField } from '@/services/magnetic';
import { askOrientationPermission, headingOf, needsOrientationPermission, type Pose } from '@/services/orientation';
import { firstMethod, kaabaDistanceKm, LOW_SUN, nextSunOnQibla, nextUsableSun, qiblaBearing } from '@/services/qibla';
import { LOCK_LIMIT, lockError } from '@/services/skyCamera';
import { sunAt, turn, turnTo } from '@/services/sky';
import type { Lang, QiblaMethod, QiblaSettings } from '@/types';
import { formatClockTime } from '@/utils/date';
import { capFont } from '@/utils/fit';

const TABS: { id: QiblaMethod; label: string }[] = [
  { id: 'compass', label: 'qiblaCompass' },
  { id: 'sun', label: 'qiblaSun' },
  { id: 'shadow', label: 'qiblaShadow' },
  { id: 'map', label: 'qiblaMap' }
];
/** Ölçülen alan beklenenden bu oranda farklıysa yakında metal vardır. */
const METAL = 0.25;
/** Pusula güneşten bu kadar ayrılırsa söylenir. */
const DISAGREE = 10;

const LOCALES: Record<Lang, string> = { tr: 'tr-TR', en: 'en-GB', de: 'de-DE' };
export const formatKm = (km: number, lang: Lang) => Math.round(km).toLocaleString(LOCALES[lang]);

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
  const [mapFailed, setMapFailed] = useState(false);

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
  const usesSensor = shown === 'compass' || shown === 'sun';
  const { pose, focal, silent } = usePose(usesSensor && access === 'ok');
  const poseRef = useRef<Pose | null>(null);
  poseRef.current = pose;

  // Güneşle bulunan yön, jiroskop kaydıkça eskir; sensör yeniden açılınca geçersizdir.
  const [found, setFound] = useState<FoundSky | null>(null);
  const valid = found && pose?.rel && found.run === pose.run && lockError(found, Date.now()) < LOCK_LIMIT ? found : null;
  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && setFound(null);
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);
  // Sensörsüz sekmeye geçince jiroskop durur, yönü kaybolur.
  useEffect(() => {
    if (!usesSensor) setFound(null);
  }, [usesSensor]);

  const compass = pose?.magnetic != null ? turn(pose.magnetic + field.declination) : null;
  const bySky = valid && pose?.rel ? turn(headingOf(pose.rel, pose.angle) + valid.offset) : null;
  const heading = bySky ?? compass;
  const gap = heading === null ? null : turnTo(heading, bearing);

  const aligned = gap !== null && Math.abs(gap) <= 2 && (shown === 'compass' || valid !== null);
  const buzzed = useRef(false);
  useEffect(() => {
    if (aligned && !buzzed.current) {
      buzzed.current = true;
      triggerVibrate(60, settings.vibrationEnabled);
    } else if (gap === null || Math.abs(gap) > 5) {
      buzzed.current = false;
    }
  }, [aligned, gap, settings.vibrationEnabled]);

  const info = t('qiblaInfo', { deg: Math.round(bearing), km: formatKm(kaabaDistanceKm(coords), lang) });
  const metal = pose?.field != null && Math.abs(pose.field / field.strength - 1) > METAL;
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
            <BigButton primary onClick={() => void askOrientationPermission().then((ok) => setAccess(ok ? 'ok' : 'denied'))}>
              {t('qiblaAllow')}
            </BigButton>
            <Note icon={<Compass size={18} />} warn={access === 'denied'}>
              {t(access === 'denied' ? 'qiblaDenied' : 'qiblaAllowHint')}
            </Note>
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
              sub={info}
            />
            <CompassDial heading={heading} bearing={bearing} />
            {gap !== null && (
              <Note icon={valid ? <Sun size={18} /> : <Compass size={18} />}>
                {valid
                  ? t(valid.body === 'sun' ? 'qiblaTurned' : 'qiblaTurnedMoon', { n: Math.ceil(lockError(valid, Date.now())) })
                  : pose?.error != null
                    ? t('qiblaError', { n: Math.max(1, Math.round(pose.error)) })
                    : t('qiblaErrorUnknown')}
              </Note>
            )}
            {gap === null && silent ? (
              <Note icon={<AlertTriangle size={18} />} warn>
                {t('qiblaNoSensorHint')}
              </Note>
            ) : off > DISAGREE ? (
              <Note icon={<AlertTriangle size={18} />} warn>
                {t('qiblaDisagree', { n: off })}
              </Note>
            ) : metal && !valid ? (
              <Note icon={<AlertTriangle size={18} />} warn>
                {t('qiblaMetal')}
              </Note>
            ) : (
              gap !== null && pose?.field == null && <Note icon={<AlertTriangle size={18} />}>{t('qiblaMetalHint')}</Note>
            )}
          </>
        ) : shown === 'sun' ? (
          <SkyCamera
            pose={poseRef}
            current={pose}
            focal={focal}
            compass={compass}
            coords={coords}
            qibla={bearing}
            found={valid}
            onFound={setFound}
            onMap={options.map ? () => pick('map') : undefined}
            onCompass={() => pick('compass')}
          />
        ) : shown === 'shadow' ? (
          <ShadowDial bearing={bearing} />
        ) : (
          <>
            <Headline title={t('qiblaMapTitle')} sub={t('qiblaMapHint')} />
            <TileMap coords={coords} onProblem={setMapFailed} />
            <Note icon={mapFailed ? <AlertTriangle size={18} /> : <MapPin size={18} />} warn={mapFailed}>
              {t(mapFailed ? 'qiblaMapOffline' : 'qiblaMapInfo')}
            </Note>
          </>
        )}
      </div>
      {showSettings && <QiblaOptions onClose={closeSettings} />}
    </section>
  );
});

/** Yazılar dönerken okunur kalsın diye harfler kadranla birlikte döner; üstteki ok telefonun yönüdür. */
function CompassDial({ heading, bearing }: { heading: number | null; bearing: number }) {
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
          <line y1={0} y2={-52} strokeWidth={5} strokeLinecap="round" className="stroke-emerald-600 dark:stroke-emerald-400" />
          <g transform="translate(0 -72)">
            <Kaaba />
          </g>
        </g>
      </g>
      <circle r={6} className="fill-emerald-600 dark:fill-emerald-400" />
      <path d="M0 -84 L-6 -98 L6 -98 Z" transform="translate(0 -8)" className={hit ? 'fill-emerald-600 dark:fill-emerald-400' : 'fill-slate-800 dark:fill-white'} />
    </svg>
  );
}

/** Gölge çizgisi yukarıda sabittir; kıble, gölgenin yönünden saatle hesaplanan açı kadar ötededir. */
function ShadowDial({ bearing }: { bearing: number }) {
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
  const angle = turn(bearing - (sun.azimuth + 180));
  return (
    <>
      <Headline title={t('qiblaShadowTitle')} sub={t('qiblaShadowHint')} />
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
