import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught app error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#080B1F] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#111738] border border-[#9B5CFF]/40 rounded-xl p-6 text-center space-y-4">
            <h1 className="text-xl font-bold font-['Chakra_Petch'] text-[#00E5FF]">
              Arena Connection Interrupted
            </h1>
            <p className="text-sm text-slate-300">
              Something went wrong while rendering the game interface.
            </p>
            <p className="text-xs font-mono text-slate-400 break-words">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-lg bg-[#00E5FF] text-[#080B1F] font-semibold text-sm hover:opacity-90 transition-opacity"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
