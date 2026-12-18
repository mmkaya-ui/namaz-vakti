import { memo } from 'react';
import { BookOpen, Clock, Menu, RotateCw } from 'lucide-react';
import { useApp } from '@/context/AppContext';

export type TabId = 'times' | 'tasbeeh' | 'quran' | 'settings';

interface NavbarProps {
  active: TabId;
  setActive: (tab: TabId) => void;
  /** Sekmenin içinde bir alt ekran (Takvim) açık: sekmeye dokununca sekmenin kendisine dönülür. */
  inside?: boolean;
}

const TABS: { id: TabId; IconComp: typeof Clock }[] = [
  { id: 'times', IconComp: Clock },
  { id: 'tasbeeh', IconComp: RotateCw },
  { id: 'quran', IconComp: BookOpen },
  { id: 'settings', IconComp: Menu }
];

export const Navbar = memo(function Navbar({ active, setActive, inside = false }: NavbarProps) {
  const { t, fs } = useApp();

  return (
    <nav
      aria-label={t('mainMenu')}
      className="fixed bottom-0 left-0 right-0 bg-white dark:bg-slate-850 border-t border-slate-100 dark:border-slate-800 z-50 shadow-[0_-5px_15px_rgba(0,0,0,0.05)] pb-safe transition-colors duration-300"
    >
      <div className="grid grid-cols-4 w-full h-16 max-w-md mx-auto">
        {TABS.map(({ id, IconComp }) => {
          const isActive = active === id;
          return (
            <button
              key={id}
              type="button"
              aria-label={t(id)}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => {
                if (!isActive || inside) {
                  window.history.pushState({ tab: id }, '', `#${id}`);
                  setActive(id);
                }
              }}
              className={`flex flex-col items-center justify-center space-y-0.5 transition w-full h-full ${
                isActive
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-400 dark:text-slate-600'
              }`}
            >
              <div className={`transition-transform duration-200 ${isActive ? '-translate-y-1' : ''}`}>
                <IconComp size={20} />
              </div>
              <span
                className="text-[9px] font-medium max-w-full truncate"
                style={{ ...fs(0.6), fontSize: `min(${fs(0.6).fontSize}, 4.6vw)` }}
              >
                {t(id)}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
});
