import { Component, type ErrorInfo, type ReactNode } from 'react';
import { StorageService, STORAGE_KEYS } from '@/services/storage';

// Hata anında çeviri altyapısı da çalışmıyor olabilir; metinler bu yüzden burada.
const TEXT = {
  tr: ['Bir hata oluştu.', 'Yenile'],
  en: ['Something went wrong.', 'Reload'],
  de: ['Es ist ein Fehler aufgetreten.', 'Neu laden']
} as const;

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application error boundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      const lang = StorageService.get<string>(STORAGE_KEYS.LANG, 'tr');
      const [message, reload] = TEXT[lang as keyof typeof TEXT] ?? TEXT.tr;
      return (
        <div className="h-full flex items-center justify-center flex-col p-6 text-center space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-semibold active:scale-95 transition"
          >
            {reload}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
