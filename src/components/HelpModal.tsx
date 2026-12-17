import { useEffect, useRef, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { GUIDE, type GuideId } from '@/data/guide';
import { isNativeAndroid } from '@/services/nativeBridge';

interface HelpModalProps {
  /** Kapalıysa null; açıksa baştan ('') ya da istenen bölümden başlar. */
  section: GuideId | '' | null;
  onClose: () => void;
}

/** Kullanım kılavuzu: bölümler kapalı gelir, dokununca açılır. */
export function HelpModal({ section, onClose }: HelpModalProps) {
  const { t, lang, fs } = useApp();
  const open = section !== null;
  const [shown, setShown] = useState<GuideId | ''>('');
  const startRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setShown(section);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, section, onClose]);

  useEffect(() => {
    if (open && section && shown === section) startRef.current?.scrollIntoView?.({ block: 'start' });
  }, [open, section, shown]);

  if (!open) return null;

  const place = isNativeAndroid() ? 'app' : 'web';
  const here = (part: { only?: string }) => !part.only || part.only === place;
  const words = (text: string) => text.replace(/\{(\w+)\}/g, (_, key: string) => t(key));

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-850 w-full max-w-md rounded-2xl shadow-2xl border dark:border-slate-700 animate-fade-in max-h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center gap-3 px-4 py-3 border-b border-slate-100 dark:border-slate-700 shrink-0">
          <h3 id="help-modal-title" className="font-bold text-slate-800 dark:text-slate-100" style={fs(1)}>
            {t('guideTitle')}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('dismiss')}
            className="p-2 -mr-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X size={20} />
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain px-4 pb-4">
          {GUIDE[lang].filter(here).map(({ id, title, items }) => {
            const on = shown === id;
            return (
              <div
                key={id}
                ref={id === section ? startRef : undefined}
                className="border-b border-slate-100 dark:border-slate-800 last:border-0"
              >
                <button
                  type="button"
                  aria-expanded={on}
                  onClick={() => setShown(on ? '' : id)}
                  className="w-full min-h-[48px] py-2.5 flex items-center justify-between gap-3 text-left"
                >
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400" style={fs(0.85)}>
                    {title}
                  </span>
                  <ChevronDown size={18} className={`text-slate-400 shrink-0 transition-transform ${on ? 'rotate-180' : ''}`} />
                </button>
                {on && (
                  <dl className="pb-4 space-y-3">
                    {items.filter(here).map(({ label, text }) => (
                      <div key={label}>
                        <dt className="font-semibold text-slate-800 dark:text-slate-100" style={fs(0.78)}>
                          {words(label)}
                        </dt>
                        <dd className="text-slate-600 dark:text-slate-300 leading-relaxed" style={fs(0.78)}>
                          {words(text)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Ayar kartlarının başlığındaki küçük "?": kılavuzu o bölümden açar. */
export function GuideButton({ section, onOpen }: { section: GuideId; onOpen: (section: GuideId) => void }) {
  const { t, lang } = useApp();
  const title = GUIDE[lang].find((s) => s.id === section)?.title ?? '';
  return (
    <button
      type="button"
      onClick={() => onOpen(section)}
      aria-label={`${t('guideTitle')}: ${title}`}
      className="w-7 h-7 -my-1 rounded-full flex items-center justify-center shrink-0 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/30"
    >
      ?
    </button>
  );
}
