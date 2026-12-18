import { Fragment, memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import {
  dateOfDay,
  dayNumber,
  FIRST_DAY,
  formatDay,
  formatHijri,
  hijriMonthName,
  hijriOf,
  holyDayName,
  holyDaysOn,
  holyDayWhen,
  isRamadan,
  LAST_DAY,
  monthName,
  ramadanFrom,
  upcomingHolyDays,
  weekdayName
} from '@/services/hijri';
import { computePrayerTimes } from '@/services/prayerTimes';
import type { PrayerKey } from '@/types';
import { formatClockTime } from '@/utils/date';
import { capFont } from '@/utils/fit';

export type CalendarTab = 'table' | 'month' | 'days';

const TABS: { id: CalendarTab; label: string }[] = [
  { id: 'table', label: 'calTable' },
  { id: 'month', label: 'calMonth' },
  { id: 'days', label: 'calDays' }
];
const KEYS: PrayerKey[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
const CARD = 'bg-white dark:bg-slate-850 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800';
const MUTED = 'text-slate-500 dark:text-slate-400';
const INK = 'text-slate-800 dark:text-slate-100';
const ACCENT = 'text-emerald-700 dark:text-emerald-400';
const ARROW = `w-11 h-11 flex items-center justify-center rounded-full shrink-0 ${INK} hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30`;

const firstOfMonth = (day: number, shift = 0) => {
  const date = dateOfDay(day);
  return dayNumber(new Date(date.getFullYear(), date.getMonth() + shift, 1));
};
const daysInMonth = (first: number) => firstOfMonth(first, 1) - first;

interface CalendarViewProps {
  tab: CalendarTab;
  onTab: (tab: CalendarTab) => void;
  onClose: () => void;
}

/** Vakitler sayfasındaki tarih satırından açılır: imsakiye, hicri ve miladi ay, mübarek günler. */
export const CalendarView = memo(function CalendarView({ tab, onTab, onClose }: CalendarViewProps) {
  const { t, fs, localDateKey } = useApp();
  const today = useMemo(() => {
    const [y, m, d] = localDateKey.split('-').map(Number);
    return dayNumber(new Date(y, m - 1, d));
  }, [localDateKey]);

  return (
    <section aria-label={t('calendarTitle')} className="h-full flex flex-col animate-fade-in">
      <div className="flex items-center gap-1 -ml-2 shrink-0">
        <button type="button" onClick={onClose} aria-label={t('back')} className={ARROW}>
          <ArrowLeft size={22} />
        </button>
        <h1 className={`font-bold ${INK}`} style={fs(1.02)}>
          {t('calendarTitle')}
        </h1>
      </div>
      <div role="tablist" className="flex bg-slate-200/70 dark:bg-slate-900 p-0.5 rounded-xl shrink-0 mb-2">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => onTab(id)}
            className={`grow min-h-[40px] px-2 rounded-[10px] font-semibold transition ${
              tab === id ? `bg-white dark:bg-slate-700 shadow ${ACCENT}` : 'text-slate-600 dark:text-slate-400'
            }`}
            style={capFont(fs(0.69), 3.9)}
          >
            {t(label)}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto no-scrollbar pb-4 space-y-2">
        {tab === 'table' && <Timetable today={today} />}
        {tab === 'month' && <Month today={today} />}
        {tab === 'days' && <HolyDays today={today} />}
      </div>
    </section>
  );
});

function useDayTimes() {
  const { coords, settings } = useApp();
  const { methodId, asrMethod, offsets } = settings;
  return useMemo(
    () => (day: number) => computePrayerTimes(coords, methodId, asrMethod, offsets, dateOfDay(day)).times,
    [coords, methodId, asrMethod, offsets]
  );
}

/** Diyanet'in yayımladığı yıllardan sonrası tahmindir; ekranda bir günü bile varsa söylenir. */
function DateNote({ lastDay, children }: { lastDay: number; children?: ReactNode }) {
  const { t, fs } = useApp();
  return (
    <p className={`${MUTED} leading-snug px-1`} style={fs(0.6)}>
      {children}
      {t(hijriOf(lastDay)?.official ? 'calOfficial' : 'calEstimate')}
    </p>
  );
}

function MonthArrows({ first, onChange, children }: { first: number; onChange: (first: number) => void; children: ReactNode }) {
  const { t } = useApp();
  const prev = firstOfMonth(first, -1);
  const next = firstOfMonth(first, 1);
  return (
    <div className="flex items-center justify-between">
      <button type="button" aria-label={t('prevMonth')} disabled={first <= FIRST_DAY} onClick={() => onChange(prev)} className={ARROW}>
        <ChevronLeft size={22} />
      </button>
      <div className="text-center min-w-0">{children}</div>
      <button
        type="button"
        aria-label={t('nextMonth')}
        disabled={next + daysInMonth(next) - 1 > LAST_DAY}
        onClick={() => onChange(next)}
        className={ARROW}
      >
        <ChevronRight size={22} />
      </button>
    </div>
  );
}

// ---- İmsakiye ve aylık vakitler ---------------------------------------------

/** Ramazan yaklaşınca (30 gün) ve Ramazan boyunca imsakiye açık gelir, diğer zamanlarda içinde olunan ay. */
function Timetable({ today }: { today: number }) {
  const { t, fs, lang, locationName } = useApp();
  const timesOf = useDayTimes();
  const ramadan = useMemo(() => ramadanFrom(today), [today]);
  const [fasting, setFasting] = useState(() => ramadan !== null && ramadan.start - today <= 30);
  const [month, setMonth] = useState(() => firstOfMonth(today));
  const start = fasting && ramadan ? ramadan.start : month;
  const length = fasting && ramadan ? ramadan.length : daysInMonth(month);

  const rows = useMemo(
    () =>
      Array.from({ length }, (_, i) => {
        const times = timesOf(start + i);
        return { day: start + i, cells: KEYS.map((key) => formatClockTime(times[key])) };
      }),
    [start, length, timesOf]
  );

  const todayRef = useRef<HTMLTableRowElement | null>(null);
  useEffect(() => {
    todayRef.current?.scrollIntoView?.({ block: 'center' });
  }, [start]);

  const from = dateOfDay(start);
  const to = dateOfDay(start + length - 1);
  const range =
    lang === 'de'
      ? `${from.getDate()}. ${monthName(from, lang)} – ${to.getDate()}. ${monthName(to, lang)} ${to.getFullYear()}`
      : `${from.getDate()} ${monthName(from, lang)} – ${to.getDate()} ${monthName(to, lang)} ${to.getFullYear()}`;
  const monthTitle = `${monthName(dateOfDay(month), lang)} ${dateOfDay(month).getFullYear()}`;
  const ramadanTitle = ramadan ? `${hijriMonthName(9, lang)} ${ramadan.year}` : '';
  const heads = KEYS.map((key) =>
    key === 'sunrise' ? t('sunriseShort') : fasting && key === 'maghrib' ? t('iftar') : t(key)
  );
  const strong = (i: number) => fasting && (i === 0 || i === 4);
  const cell = capFont(fs(0.6), 3.35);

  return (
    <>
      {ramadan && (
        <div className="flex gap-2">
          {[true, false].map((on) => (
            <button
              key={String(on)}
              type="button"
              aria-pressed={fasting === on}
              onClick={() => setFasting(on)}
              className={`min-h-[40px] px-3.5 rounded-full border font-semibold transition ${
                fasting === on
                  ? 'bg-emerald-700 border-emerald-700 text-white'
                  : 'bg-white dark:bg-slate-850 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
              style={capFont(fs(0.69), 3.9)}
            >
              {on ? ramadanTitle : t('calMonthly')}
            </button>
          ))}
        </div>
      )}

      {fasting ? (
        <div className="px-1">
          <h2 className={`font-bold ${INK}`} style={fs(0.88)}>
            {ramadanTitle}
          </h2>
          <p className={MUTED} style={fs(0.65)}>
            {range}
          </p>
        </div>
      ) : (
        <MonthArrows first={month} onChange={setMonth}>
          <h2 className={`font-bold ${INK}`} style={fs(0.88)}>
            {monthTitle}
          </h2>
        </MonthArrows>
      )}

      <div className={`${CARD} overflow-hidden`}>
        <table className="w-full table-fixed tabular-nums" style={cell}>
          <colgroup>
            <col style={{ width: '25%' }} />
            {KEYS.map((key) => (
              <col key={key} style={{ width: '12.5%' }} />
            ))}
          </colgroup>
          <thead>
            <tr className={`${MUTED} border-b border-slate-200 dark:border-slate-700`}>
              <th scope="col" className="text-left font-semibold py-2 pl-2" style={capFont(fs(0.55), 2.9)}>
                {t('dayCol')}
              </th>
              {heads.map((name, i) => (
                <th
                  key={KEYS[i]}
                  scope="col"
                  className={`text-center font-semibold py-2 ${strong(i) ? ACCENT : ''}`}
                  style={capFont(fs(0.55), 2.9)}
                >
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ day, cells }, i) => {
              const isToday = day === today;
              const qadr = fasting && holyDaysOn(day).some((e) => e.id === 'qadr');
              const date = dateOfDay(day);
              return (
                <tr
                  key={day}
                  ref={isToday ? todayRef : undefined}
                  aria-current={isToday ? 'date' : undefined}
                  className={`border-b border-slate-50 dark:border-slate-800/70 last:border-0 ${
                    isToday
                      ? 'bg-emerald-100 dark:bg-emerald-900/50'
                      : qadr
                        ? 'bg-amber-100 dark:bg-amber-900/40'
                        : ''
                  }`}
                >
                  <th scope="row" className={`text-left font-medium py-1.5 pl-2 whitespace-nowrap ${INK}`}>
                    <span className={`inline-block w-[1.85em] font-bold ${ACCENT}`}>{fasting ? i + 1 : date.getDate()}</span>
                    {fasting
                      ? `${date.getDate()}${lang === 'de' ? '.' : ''} ${monthName(date, lang, 'short')}`
                      : weekdayName(date, lang, 'short')}
                  </th>
                  {cells.map((time, c) => (
                    <td
                      key={KEYS[c]}
                      className={`text-center ${strong(c) ? `font-bold ${INK}` : 'text-slate-600 dark:text-slate-300'}`}
                    >
                      {time}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {fasting && (
        <div className={`flex flex-wrap gap-x-4 gap-y-1 px-1 ${MUTED}`} style={fs(0.65)}>
          <Legend className="bg-emerald-100 dark:bg-emerald-900/50 border-emerald-400">{t('today')}</Legend>
          <Legend className="bg-amber-100 dark:bg-amber-900/40 border-amber-400">{holyDayName('qadr', lang)}</Legend>
        </div>
      )}
      <p className={`${MUTED} leading-snug px-1 flex items-start gap-1`} style={fs(0.6)}>
        <MapPin size={13} className={`shrink-0 mt-0.5 ${ACCENT}`} />
        <span>{t('calPlace', { place: locationName })}</span>
      </p>
      {fasting && <DateNote lastDay={start + length - 1} />}
    </>
  );
}

function Legend({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`w-4 h-4 rounded border ${className}`} />
      {children}
    </span>
  );
}

// ---- Ay görünümü ------------------------------------------------------------

function Month({ today }: { today: number }) {
  const { t, fs, lang } = useApp();
  const timesOf = useDayTimes();
  const [first, setFirst] = useState(() => firstOfMonth(today));
  const [selected, setSelected] = useState(today);
  const length = daysInMonth(first);
  // Pazartesi ile başlar.
  const blanks = (dateOfDay(first).getDay() + 6) % 7;
  const monday = first - blanks;
  const last = first + length - 1;

  const show = (month: number) => {
    setFirst(month);
    setSelected(today >= month && today < month + daysInMonth(month) ? today : month);
  };

  const hijriTitle = (() => {
    const a = hijriOf(first);
    const b = hijriOf(last);
    if (!a || !b) return '';
    const names = a.month === b.month ? hijriMonthName(a.month, lang) : `${hijriMonthName(a.month, lang)} – ${hijriMonthName(b.month, lang)}`;
    return `${names} ${a.year === b.year ? a.year : `${a.year}/${b.year}`}`;
  })();

  const hijri = hijriOf(selected);
  const times = useMemo(() => timesOf(selected), [timesOf, selected]);
  const events = holyDaysOn(selected);

  return (
    <>
      <MonthArrows first={first} onChange={show}>
        <h2 className={`font-bold ${INK}`} style={fs(0.88)}>
          {monthName(dateOfDay(first), lang)} {dateOfDay(first).getFullYear()}
        </h2>
        <p className={MUTED} style={capFont(fs(0.65), 3.7)}>
          {hijriTitle}
        </p>
      </MonthArrows>

      <div className={`${CARD} p-2 grid grid-cols-7 gap-0.5`}>
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className={`text-center font-semibold py-1 ${MUTED}`} style={capFont(fs(0.6), 3.3)}>
            {weekdayName(dateOfDay(monday + i), lang, 'short')}
          </span>
        ))}
        {Array.from({ length: blanks }, (_, i) => (
          <span key={`b${i}`} />
        ))}
        {Array.from({ length }, (_, i) => {
          const day = first + i;
          const h = hijriOf(day);
          const marks = holyDaysOn(day);
          const isSelected = day === selected;
          const newMonth = h?.day === 1;
          return (
            <button
              key={day}
              type="button"
              aria-pressed={isSelected}
              aria-current={day === today ? 'date' : undefined}
              aria-label={[formatDay(dateOfDay(day), lang), h && formatHijri(h, lang), ...marks.map((e) => holyDayName(e.id, lang))]
                .filter(Boolean)
                .join(', ')}
              onClick={() => setSelected(day)}
              className={`h-12 rounded-[10px] flex flex-col items-center justify-center leading-tight min-w-0 ${
                isSelected
                  ? 'bg-emerald-700 text-white'
                  : marks.length > 0
                    ? 'bg-amber-100 dark:bg-amber-900/50 text-slate-900 dark:text-amber-100'
                    : `${INK} ${day === today ? 'ring-2 ring-inset ring-emerald-600 dark:ring-emerald-400' : ''}`
              }`}
            >
              <span className={isSelected || marks.length > 0 ? 'font-bold' : 'font-medium'} style={capFont(fs(0.79), 4.4)}>
                {i + 1}
              </span>
              <span
                className={`whitespace-nowrap ${
                  isSelected
                    ? 'text-emerald-100'
                    : newMonth
                      ? `font-semibold ${ACCENT}`
                      : marks.length > 0
                        ? 'text-slate-700 dark:text-amber-200'
                        : MUTED
                }`}
                style={capFont(fs(0.56), newMonth ? 2.6 : 3.1)}
              >
                {newMonth && h ? shortMonth(h.month, lang) : h?.day}
              </span>
            </button>
          );
        })}
      </div>

      <div className={`${CARD} p-3`}>
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div>
            <h3 className={`font-bold ${INK}`} style={fs(0.79)}>
              {formatDay(dateOfDay(selected), lang)}
            </h3>
            <p className={MUTED} style={fs(0.65)}>
              {hijri && formatHijri(hijri, lang)}
            </p>
          </div>
          {events.map((e) => (
            <span
              key={e.id}
              className="bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 rounded-full px-2.5 py-1 font-semibold"
              style={fs(0.65)}
            >
              {holyDayName(e.id, lang)}
            </span>
          ))}
        </div>
        <dl className="grid grid-cols-3 gap-y-2.5 gap-x-2 mt-3">
          {KEYS.map((key) => (
            <div key={key} className="text-center">
              <dt className={MUTED} style={capFont(fs(0.65), 3.7)}>
                {key === 'sunrise' ? t('sunriseShort') : isRamadan(selected) && key === 'maghrib' ? t('iftar') : t(key)}
              </dt>
              <dd className={`font-mono font-bold ${INK}`} style={capFont(fs(0.83), 5.4)}>
                {formatClockTime(times[key])}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <DateNote lastDay={last} />
    </>
  );
}

/** Ayın ilk gününde sayı yerine ay adı yazılır; uzun adlar hücreye sığsın diye kısaltılır. */
function shortMonth(month: number, lang: Parameters<typeof hijriMonthName>[1]): string {
  const name = hijriMonthName(month, lang);
  return name.length <= 7 ? name : `${name.slice(0, 6).trim()}.`;
}

// ---- Mübarek günler ---------------------------------------------------------

function HolyDays({ today }: { today: number }) {
  const { t, fs, lang } = useApp();
  const list = useMemo(() => upcomingHolyDays(today, 16), [today]);
  const yearOf = (day: number) => dateOfDay(day).getFullYear();
  return (
    <>
      <ul className={`${CARD} overflow-hidden`}>
        {list.map((e, i) => {
          const date = dateOfDay(e.day);
          const h = hijriOf(e.day);
          const left = e.day - today;
          const newYear = yearOf(e.day) !== yearOf(list[i - 1]?.day ?? today);
          return (
            <Fragment key={`${e.id}${e.day}`}>
            {newYear && (
              <li className={`px-3 py-1.5 font-bold bg-slate-50 dark:bg-slate-900 ${MUTED}`} style={fs(0.65)}>
                {date.getFullYear()}
              </li>
            )}
            <li
              className={`flex items-center gap-3 px-3 py-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0 ${
                i === 0 ? 'bg-emerald-50 dark:bg-emerald-950/40' : ''
              }`}
            >
              <span
                className={`w-12 py-1 rounded-xl text-center shrink-0 leading-tight ${
                  i === 0 ? 'bg-emerald-700 text-white' : `bg-emerald-50 dark:bg-emerald-950/60 ${ACCENT}`
                }`}
              >
                <span className="block font-bold" style={capFont(fs(0.88), 4.9)}>
                  {date.getDate()}
                </span>
                <span className="block font-semibold" style={capFont(fs(0.6), 3.3)}>
                  {monthName(date, lang, 'short')}
                </span>
              </span>
              <span className="flex-1 min-w-0 leading-snug">
                <span className={`block font-semibold ${INK}`} style={fs(0.79)}>
                  {holyDayName(e.id, lang)}
                </span>
                <span className={`block ${MUTED}`} style={fs(0.6)}>
                  {h && formatHijri(h, lang)}
                </span>
                <span className={`block ${MUTED}`} style={fs(0.6)}>
                  {holyDayWhen(e, lang)}
                </span>
              </span>
              <span className={`font-semibold shrink-0 ${i === 0 ? ACCENT : MUTED}`} style={fs(0.69)}>
                {left <= 0 ? t('today') : t(left === 1 ? 'oneDay' : 'nDays', { n: left })}
              </span>
            </li>
            </Fragment>
          );
        })}
      </ul>
      <DateNote lastDay={list[list.length - 1]?.day ?? today} />
    </>
  );
}
