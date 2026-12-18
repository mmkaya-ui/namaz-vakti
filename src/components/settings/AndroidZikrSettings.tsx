import { memo, useCallback, useEffect, useState, type ReactNode } from 'react';
import { ExternalLink, Layers, LayoutGrid, Palette, RefreshCw, Smartphone } from 'lucide-react';
import { GuideButton } from '@/components/HelpModal';
import { useApp } from '@/context/AppContext';
import type { GuideId } from '@/data/guide';
import {
  addSessionListener,
  designNewWidget,
  editWidget,
  getDeviceStatus,
  getSession,
  listWidgets,
  openAppDetailsSettings,
  openLiveUpdateSettings,
  openZikrScreen,
  requestOverlayPermission,
  stopSurface,
  type DeviceStatus,
  type FloatingShape,
  type NativeSessionState,
  type PlacedWidget,
  type WidgetType,
  type ZikrScreenMode
} from '@/services/nativeBridge';
import { startFromCurrentList } from '@/services/zikrSession';
import type { AppSettings } from '@/types';

const BG_SWATCHES = ['#059669', '#000000', '#1E293B', '#0D9488', '#4F46E5', '#D97706', '#E11D48'];
const TEXT_SWATCHES = ['#FFFFFF', '#000000', '#A7F3D0', '#FDE68A', '#34D399', '#FCA5A5'];
const SHAPES: { id: FloatingShape; label: string }[] = [
  { id: 'halka', label: 'shapeRing' },
  { id: 'hap', label: 'shapePill' },
  { id: 'sade', label: 'shapePlain' }
];
const SCREEN_MODES: { id: ZikrScreenMode; label: string; desc: string }[] = [
  { id: 'aod', label: 'screenAod', desc: 'screenAodDesc' },
  { id: 'black', label: 'screenBlack', desc: 'screenBlackDesc' },
  { id: 'lock', label: 'screenLock', desc: 'screenLockDesc' }
];
const WIDGETS: { type: WidgetType; label: string }[] = [
  { type: 'prayer', label: 'widgetPrayer' },
  { type: 'next', label: 'widgetNext' },
  { type: 'clock', label: 'widgetClock' },
  { type: 'calendar', label: 'widgetCalendar' },
  { type: 'ramadan', label: 'ramadanTitle' },
  { type: 'ayah', label: 'widgetAyah' },
  { type: 'tasks', label: 'widgetTasks' }
];

const CARD =
  'bg-white dark:bg-slate-850 p-2.5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800 space-y-2.5';
const SMALL_BUTTON =
  'bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold px-2.5 py-1.5 rounded-lg shrink-0 transition';
const HINT = 'text-[11px] text-slate-500 dark:text-slate-400 leading-snug';

function rgba(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: () => void }) {
  const { fs } = useApp();
  return (
    <div className="flex justify-between items-center gap-3">
      <span className="text-xs text-slate-700 dark:text-slate-300" style={fs(0.75)}>
        {label}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={onChange}
        className={`w-8 h-4 rounded-full p-0.5 shrink-0 transition-colors ${
          on ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'
        }`}
      >
        <div
          className={`w-3 h-3 bg-white rounded-full shadow transition-transform ${
            on ? 'translate-x-4' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

function Title({ icon, action, children }: { icon: ReactNode; action?: ReactNode; children: ReactNode }) {
  const { fs } = useApp();
  return (
    <h3
      className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 text-xs"
      style={fs(0.75)}
    >
      {icon}
      <span className="flex-1">{children}</span>
      {action}
    </h3>
  );
}

/** Renk ve opaklık: arka plan ile yazı için ayrı ayrı kullanılır. */
function ColorControl({
  id,
  title,
  color,
  opacity,
  minOpacity,
  swatches,
  onColor,
  onOpacity
}: {
  id: string;
  title: string;
  color: string;
  opacity: number;
  minOpacity: number;
  swatches: string[];
  onColor: (hex: string) => void;
  onOpacity: (value: number) => void;
}) {
  const { t, fs } = useApp();
  return (
    <div className="space-y-1.5">
      <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400" style={fs(0.7)}>
        {title}
      </span>
      <div className="flex items-center gap-2 flex-wrap">
        {swatches.map((hex) => (
          <button
            key={hex}
            type="button"
            aria-label={`${title} ${hex}`}
            aria-pressed={color.toLowerCase() === hex.toLowerCase()}
            onClick={() => onColor(hex)}
            className={`w-7 h-7 rounded-full border-2 transition-transform ${
              color.toLowerCase() === hex.toLowerCase()
                ? 'border-emerald-500 scale-110 ring-2 ring-emerald-400/50'
                : 'border-slate-300 dark:border-slate-600'
            }`}
            style={{ backgroundColor: hex }}
          />
        ))}
        <input
          type="color"
          aria-label={title}
          value={color}
          onChange={(e) => onColor(e.target.value)}
          className="w-7 h-7 p-0 border-0 rounded-full overflow-hidden cursor-pointer bg-transparent"
        />
      </div>
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
          {t('opacity')}
        </label>
        <input
          id={id}
          type="range"
          min={minOpacity}
          max={1}
          step={0.05}
          value={opacity}
          onChange={(e) => onOpacity(parseFloat(e.target.value))}
          className="w-full accent-emerald-600 h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer"
        />
        <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 w-9 text-right shrink-0">
          {Math.round(opacity * 100)}%
        </span>
      </div>
    </div>
  );
}

/** Seçilen biçim ve renklerin küçük örneği; hem açık hem koyu zeminde. */
function FloatingPreview({ settings }: { settings: AppSettings }) {
  const bg = rgba(settings.floatingColor, settings.floatingOpacity);
  const fg = rgba(settings.floatingTextColor, settings.floatingTextOpacity);
  const track = rgba(settings.floatingTextColor, settings.floatingTextOpacity * 0.28);
  const shape = settings.floatingShape;
  const ring = (size: number) => (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="44" fill="none" stroke={track} strokeWidth="8" />
      <circle
        cx="50"
        cy="50"
        r="44"
        fill="none"
        stroke={fg}
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={`${276.5 * 0.64} 276.5`}
        transform="rotate(-90 50 50)"
      />
      <text
        x="50"
        y={shape === 'halka' ? 54 : 63}
        textAnchor="middle"
        fontSize="36"
        fontWeight="700"
        fill={fg}
      >
        21
      </text>
      {shape === 'halka' && (
        <text x="50" y="72" textAnchor="middle" fontSize="13" fill={fg}>
          / 33
        </text>
      )}
    </svg>
  );
  const sample =
    shape === 'hap' ? (
      <div className="flex items-center gap-2 rounded-full pl-3 pr-4 py-1.5" style={{ background: bg, color: fg }}>
        <span className="text-2xl font-bold">21</span>
        <span className="flex flex-col gap-1 w-14">
          <span className="text-[10px] font-semibold leading-none truncate">Salavat</span>
          <span className="block h-1 rounded-full overflow-hidden" style={{ background: track }}>
            <span className="block h-full rounded-full" style={{ width: '64%', background: fg }} />
          </span>
          <span className="text-[9px] leading-none">21 / 33</span>
        </span>
      </div>
    ) : shape === 'sade' ? (
      <div className="rounded-full p-1.5" style={{ background: bg }}>
        {ring(64)}
      </div>
    ) : (
      <div className="rounded-2xl px-3 py-2 flex flex-col items-center" style={{ background: bg, color: fg }}>
        {ring(64)}
        <span className="text-[10px] font-semibold mt-1 leading-none">Salavat</span>
      </div>
    );
  return (
    <div className="grid grid-cols-2 rounded-lg overflow-hidden" aria-hidden="true">
      {['bg-slate-200', 'bg-slate-900'].map((zone) => (
        <div key={zone} className={`${zone} h-28 flex items-center justify-center`}>
          {sample}
        </div>
      ))}
    </div>
  );
}

export const AndroidZikrSettings = memo(function AndroidZikrSettings({
  onGuide
}: {
  onGuide: (section: GuideId) => void;
}) {
  const { t, fs, settings, updateSetting } = useApp();
  const [session, setSession] = useState<NativeSessionState | null>(null);
  const [device, setDevice] = useState<DeviceStatus | null>(null);
  const [widgets, setWidgets] = useState<PlacedWidget[]>([]);

  const refresh = useCallback(() => {
    void getSession().then((s) => s && setSession(s));
    void getDeviceStatus().then((d) => d && setDevice(d));
    void listWidgets().then(setWidgets);
  }, []);

  useEffect(() => {
    refresh();
    const unsubscribe = addSessionListener(setSession);
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  const floatingOn = Boolean(session?.running && session.floatingOn);

  const toggleFloating = () => {
    if (!floatingOn) {
      startFromCurrentList('floating');
      return;
    }
    void stopSurface('floating').then((s) => s && setSession(s));
  };

  const tryBlackScreen = () => {
    if (session?.running && !session.finished) void openZikrScreen();
    else globalThis.alert?.(t('tryNeedsSession'));
  };

  const yesNo = (value: boolean) => (value ? t('yes') : t('no'));

  return (
    <>
      <div className={CARD}>
        <Title
          icon={<Smartphone size={14} className="text-emerald-500" />}
          action={<GuideButton section="volume" onOpen={onGuide} />}
        >
          {t('androidNativeFeatures')}
        </Title>
        <Toggle
          label={t('volumeButtonZikr')}
          on={settings.volumeButtonZikr}
          onChange={() => updateSetting('volumeButtonZikr', !settings.volumeButtonZikr)}
        />
        <div className="space-y-0.5">
          <Toggle
            label={t('lockscreenVolumeKeys')}
            on={settings.lockscreenVolumeKeys}
            onChange={() => updateSetting('lockscreenVolumeKeys', !settings.lockscreenVolumeKeys)}
          />
          <p className={HINT}>{t('lockscreenVolumeKeysHint')}</p>
        </div>

        <fieldset className="space-y-1.5">
          <legend
            className="w-full flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            style={fs(0.75)}
          >
            {t('screenOffTitle')}
            <GuideButton section="screen" onOpen={onGuide} />
          </legend>
          {SCREEN_MODES.map(({ id, label, desc }) => {
            const selected = settings.zikrScreenMode === id;
            const oldPhone = id === 'aod' && device !== null && !device.liveSupported;
            return (
              <div
                key={id}
                className={`rounded-lg border p-2 ${
                  selected
                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="zikr-screen-mode"
                    className="mt-0.5 accent-emerald-600"
                    checked={selected}
                    onChange={() => updateSetting('zikrScreenMode', id)}
                  />
                  <span className="min-w-0">
                    <span
                      className="block text-xs font-medium text-slate-700 dark:text-slate-200"
                      style={fs(0.75)}
                    >
                      {t(label)}
                    </span>
                    <span className={`block ${HINT}`}>
                      {oldPhone ? t('screenAodOld', { v: device.release }) : t(desc)}
                    </span>
                  </span>
                </label>
                {selected && id === 'aod' && device?.liveSupported && !device.liveAllowed && (
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-amber-700 dark:text-amber-300">{t('liveNotAllowed')}</span>
                    <button type="button" className={SMALL_BUTTON} onClick={() => void openLiveUpdateSettings()}>
                      {t('giveAccess')}
                    </button>
                  </div>
                )}
                {selected && id === 'black' && (
                  <div className="mt-2 flex items-center justify-between gap-2">
                    {device && !device.overlay ? (
                      <>
                        <span className="text-[11px] text-amber-700 dark:text-amber-300">
                          {t('blackNeedsOverlay')}
                        </span>
                        <button
                          type="button"
                          className={SMALL_BUTTON}
                          onClick={() => void requestOverlayPermission()}
                        >
                          {t('giveAccess')}
                        </button>
                      </>
                    ) : (
                      <button type="button" className={`${SMALL_BUTTON} ml-auto`} onClick={tryBlackScreen}>
                        {t('tryIt')}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </fieldset>
      </div>

      <div className={CARD}>
        <Title
          icon={<Layers size={14} className="text-emerald-500" />}
          action={<GuideButton section="floating" onOpen={onGuide} />}
        >
          {t('floatingTitle')}
        </Title>
        <Toggle label={t('floatingOpen')} on={floatingOn} onChange={toggleFloating} />
        <Toggle
          label={t('floatingVolumeKeys')}
          on={settings.floatingVolumeKeys}
          onChange={() => updateSetting('floatingVolumeKeys', !settings.floatingVolumeKeys)}
        />

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400" style={fs(0.7)}>
            {t('floatingShape')}
          </span>
          <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg" role="group">
            {SHAPES.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={settings.floatingShape === id}
                onClick={() => updateSetting('floatingShape', id)}
                className={`px-3 py-1 rounded-md text-[11px] font-medium transition ${
                  settings.floatingShape === id
                    ? 'bg-white dark:bg-slate-600 shadow text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {t(label)}
              </button>
            ))}
          </div>
        </div>

        <FloatingPreview settings={settings} />

        <ColorControl
          id="floating-bg-opacity"
          title={t('floatingBg')}
          color={settings.floatingColor}
          opacity={settings.floatingOpacity}
          minOpacity={0}
          swatches={BG_SWATCHES}
          onColor={(hex) => updateSetting('floatingColor', hex)}
          onOpacity={(value) => updateSetting('floatingOpacity', value)}
        />
        <ColorControl
          id="floating-text-opacity"
          title={t('floatingNumber')}
          color={settings.floatingTextColor}
          opacity={settings.floatingTextOpacity}
          minOpacity={0.2}
          swatches={TEXT_SWATCHES}
          onColor={(hex) => updateSetting('floatingTextColor', hex)}
          onOpacity={(value) => updateSetting('floatingTextOpacity', value)}
        />

        {device && !device.overlay && (
          <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-lg p-2 space-y-1">
            <button
              type="button"
              onClick={() => void openAppDetailsSettings()}
              className="w-full flex items-center justify-between text-xs font-semibold text-amber-800 dark:text-amber-200"
            >
              <span>{t('openAppSettings')}</span>
              <ExternalLink size={12} />
            </button>
            <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-snug">
              {t('floatingRestrictedHelp')}
            </p>
          </div>
        )}
      </div>

      <div className={CARD}>
        <Title
          icon={<LayoutGrid size={14} className="text-emerald-500" />}
          action={<GuideButton section="widgets" onOpen={onGuide} />}
        >
          {t('widgetsTitle')}
        </Title>
        <p className={HINT}>{t('widgetsDesc')}</p>
        {WIDGETS.map(({ type, label }) => (
          <div key={type} className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-700 dark:text-slate-300" style={fs(0.75)}>
              {t(label)}
            </span>
            <button
              type="button"
              aria-label={`${t('widgetDesign')}: ${t(label)}`}
              onClick={() => void designNewWidget(type)}
              className={`${SMALL_BUTTON} flex items-center gap-1`}
            >
              <Palette size={12} />
              {t('widgetDesign')}
            </button>
          </div>
        ))}
        {widgets.length > 0 && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400" style={fs(0.7)}>
              {t('widgetsPlaced')}
            </span>
            {widgets.map((w) => {
              const name = t(WIDGETS.find((x) => x.type === w.type)?.label ?? '');
              return (
                <div key={w.id} className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="w-7 h-7 rounded-lg border border-slate-300 dark:border-slate-600 flex items-center justify-center text-[11px] font-bold shrink-0"
                    style={{ background: rgba(w.bg, w.bgOpacity), color: w.text }}
                  >
                    Aa
                  </span>
                  <span className="text-xs text-slate-700 dark:text-slate-300 min-w-0 flex-1" style={fs(0.75)}>
                    {name}
                    <span className={`block ${HINT}`}>
                      {w.width} × {w.height} dp
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-label={`${t('widgetEdit')}: ${name}`}
                    onClick={() => void editWidget(w.id)}
                    className={SMALL_BUTTON}
                  >
                    {t('widgetEdit')}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {device && (
        <div className={CARD}>
          <div className="flex items-center justify-between">
            <Title icon={<Smartphone size={14} className="text-emerald-500" />}>{t('deviceTitle')}</Title>
            <button
              type="button"
              onClick={refresh}
              aria-label={t('reload')}
              className="p-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            >
              <RefreshCw size={13} />
            </button>
          </div>
          <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
            {(
              [
                [t('deviceModel'), `${device.model}, Android ${device.release}`],
                [t('deviceLive'), device.liveSupported ? yesNo(device.liveAllowed) : t('liveUnsupported')],
                ...(device.liveSupported ? [[t('devicePromoted'), yesNo(device.livePromoted)]] : []),
                [t('deviceVolume'), `${device.volumeScreenOn} / ${device.volumeScreenOff}`],
                [t('deviceNotif'), yesNo(device.notifications)],
                [t('deviceOverlay'), yesNo(device.overlay)],
                [t('deviceExact'), yesNo(device.exactAlarm)]
              ] as [string, string][]
            ).map(([name, value]) => (
              <div key={name} className="contents">
                <dt>{name}</dt>
                <dd className="text-right font-medium text-slate-800 dark:text-slate-200">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </>
  );
});
