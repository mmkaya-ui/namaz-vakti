import { useEffect } from 'react';
import { X } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { HELP_CONTENT } from '@/data/translations';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

export function HelpModal({ open, onClose }: HelpModalProps) {
  const { t, lang } = useApp();

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const sections = HELP_CONTENT[lang] ?? HELP_CONTENT.tr;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-850 w-full max-w-sm rounded-2xl p-6 shadow-2xl border dark:border-slate-700 animate-fade-in max-h-[80vh] overflow-y-auto no-scrollbar"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-4">
          <h3 id="help-modal-title" className="text-lg font-bold dark:text-slate-100">
            {t('aboutTitle')}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('dismiss')}
            className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X size={20} />
          </button>
        </div>

        <div className="space-y-4">
          {sections.map((section, idx) => (
            <div key={idx} className="text-sm space-y-1.5 text-slate-600 dark:text-slate-300">
              <h4 className="font-bold text-emerald-700 dark:text-emerald-400">{section.title}</h4>
              <ul className="space-y-1.5">
                {section.items.map((item, itemIdx) => (
                  <li key={itemIdx} className="leading-relaxed">
                    {item.label && <strong className="font-semibold text-slate-800 dark:text-slate-100">{item.label}: </strong>}
                    <span>{item.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
