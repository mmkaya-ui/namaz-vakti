import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import type { CustomZikr } from '@/types';
import { getSecureRandomInt } from '@/utils/date';

export function AddZikrModal({
  onClose,
  onAdd
}: {
  onClose: () => void;
  onAdd: (zikr: CustomZikr) => void;
}) {
  const { t } = useApp();
  const [title, setTitle] = useState('');
  const [type, setType] = useState<CustomZikr['type']>('standard');
  const [target, setTarget] = useState('33');
  const [durationMinutes, setDurationMinutes] = useState('5');
  const [minTarget, setMinTarget] = useState('33');

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    const parsedTarget = Math.max(1, parseInt(target, 10) || 33);
    const parsedMinutes = Math.max(1, parseInt(durationMinutes, 10) || 1);
    const parsedMinTarget = Math.max(1, parseInt(minTarget, 10) || 1);

    const newZikr: CustomZikr = {
      id: `custom_${Date.now()}_${getSecureRandomInt(100, 999)}`,
      title: cleanTitle,
      type,
      target: type === 'standard' ? parsedTarget : 0,
      duration: type === 'timer' || type === 'min_timer' ? parsedMinutes * 60 : 0,
      minTarget: type === 'min_timer' ? parsedMinTarget : 0,
      text: ''
    };

    onAdd(newZikr);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-zikr-title"
    >
      <div className="bg-white dark:bg-slate-850 w-full max-w-sm rounded-2xl p-6 shadow-2xl border dark:border-slate-700 animate-fade-in">
        <div className="flex justify-between items-center mb-4">
          <h3 id="add-zikr-title" className="text-lg font-bold dark:text-slate-100">
            {t('addZikr')}
          </h3>
          <button type="button" onClick={onClose} aria-label={t('dismiss')}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="zikr-title-input" className="block text-xs font-medium text-slate-500 mb-1">
              {t('title')}
            </label>
            <input
              id="zikr-title-input"
              className="w-full border dark:border-slate-700 rounded-lg p-2 dark:bg-slate-900 dark:text-white"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div>
            <label htmlFor="zikr-type-select" className="block text-xs font-medium text-slate-500 mb-1">
              {t('type')}
            </label>
            <select
              id="zikr-type-select"
              className="w-full border dark:border-slate-700 rounded-lg p-2 dark:bg-slate-900 dark:text-white"
              value={type}
              onChange={(e) => setType(e.target.value as CustomZikr['type'])}
            >
              <option value="standard">{t('fixedCount')}</option>
              <option value="infinite">{t('unlimited')}</option>
              <option value="timer">{t('timeBased')}</option>
              <option value="min_timer">{t('timeMin')}</option>
            </select>
          </div>

          {type === 'standard' && (
            <div>
              <label htmlFor="zikr-target-input" className="block text-xs font-medium text-slate-500 mb-1">
                {t('target')}
              </label>
              <input
                id="zikr-target-input"
                type="number"
                min="1"
                className="w-full border dark:border-slate-700 rounded-lg p-2 dark:bg-slate-900 dark:text-white"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              />
            </div>
          )}

          {(type === 'timer' || type === 'min_timer') && (
            <div>
              <label htmlFor="zikr-duration-input" className="block text-xs font-medium text-slate-500 mb-1">
                {t('timeTarget')} ({t('minutes')})
              </label>
              <input
                id="zikr-duration-input"
                type="number"
                min="1"
                className="w-full border dark:border-slate-700 rounded-lg p-2 dark:bg-slate-900 dark:text-white"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
              />
            </div>
          )}

          {type === 'min_timer' && (
            <div>
              <label htmlFor="zikr-mintarget-input" className="block text-xs font-medium text-slate-500 mb-1">
                {t('minTarget')}
              </label>
              <input
                id="zikr-mintarget-input"
                type="number"
                min="1"
                className="w-full border dark:border-slate-700 rounded-lg p-2 dark:bg-slate-900 dark:text-white"
                value={minTarget}
                onChange={(e) => setMinTarget(e.target.value)}
              />
            </div>
          )}

          <button type="submit" className="w-full bg-emerald-600 text-white py-2 rounded-lg font-bold">
            {t('save')}
          </button>
        </form>
      </div>
    </div>
  );
}
