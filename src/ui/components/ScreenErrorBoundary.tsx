import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ScreenErrorBoundaryProps {
  children: React.ReactNode;
  resetKey: string;
  onRecoverDashboard: () => void;
}

interface ScreenErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ScreenErrorBoundary extends React.Component<
  ScreenErrorBoundaryProps,
  ScreenErrorBoundaryState
> {
  constructor(props: ScreenErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ScreenErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Errore imprevisto nel rendering della schermata.',
    };
  }

  componentDidUpdate(prevProps: ScreenErrorBoundaryProps): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center pb-panel p-6 text-center gap-3">
          <div className="h-12 w-12 rounded-2xl border border-rose-500/40 bg-rose-500/15 flex items-center justify-center text-rose-300">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h2 className="font-display text-2xl font-black uppercase text-white">
            Errore Schermata
          </h2>
          <p className="max-w-md text-xs text-slate-300">{this.state.errorMessage}</p>
          <div className="flex items-center gap-2 mt-1">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:border-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Riprova
            </button>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                this.props.onRecoverDashboard();
              }}
              className="rounded-xl bg-white px-4 py-2 text-xs font-extrabold uppercase text-slate-950 hover:bg-[#d8ff66]"
            >
              Torna alla Hub
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
