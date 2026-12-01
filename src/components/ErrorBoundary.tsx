import { AlertTriangle } from 'lucide-react';
import { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  onResetView?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error handled via user-facing boundary state without exposing stack traces.
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="border border-rose-500/40 bg-[#0B1324] rounded-lg p-6 max-w-xl mx-auto my-8 space-y-4"
        >
          <div className="flex items-center gap-2.5 text-rose-400">
            <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-white">
              Module Failed to Render
            </h2>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            {this.state.errorMessage}
          </p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, errorMessage: '' });
              this.props.onResetView?.();
            }}
            className="px-4 py-2 text-xs font-semibold bg-yellow-400 text-slate-950 rounded-md hover:bg-yellow-300 cursor-pointer"
          >
            Recover Workspace
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
