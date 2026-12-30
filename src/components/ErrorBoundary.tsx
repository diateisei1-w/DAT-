import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { getFriendlyErrorMessage } from '../lib/firestoreErrors';

interface State {
  hasError: boolean;
  message: string;
}

const COPY: Record<string, { title: string; retry: string }> = {
  en: { title: 'Something interrupted your session', retry: 'Try again' },
  fr: { title: 'Votre session a été interrompue', retry: 'Réessayer' },
  es: { title: 'Algo interrumpió tu sesión', retry: 'Intentar de nuevo' },
};

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: getFriendlyErrorMessage(error),
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      const lang = typeof document !== 'undefined' ? document.documentElement.lang : 'en';
      const copy = COPY[lang] ?? COPY.en;
      return (
        <div className="flex min-h-screen items-center justify-center p-6">
          <div className="vellum-glass-panel vellum-radius-lg max-w-md p-6 text-center">
            <AlertTriangle className="mx-auto mb-3 h-7 w-7 text-rose-500" aria-hidden="true" />
            <h1 className="font-display-serif text-xl font-medium">{copy.title}</h1>
            <p className="vellum-muted mt-2 text-sm leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="vellum-accent-bg vellum-radius-sm mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {copy.retry}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
