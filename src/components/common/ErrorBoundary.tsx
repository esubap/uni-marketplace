import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uni Marketplace caught render error:', error, info);
  }

  private handleResetHome = () => {
    this.setState({ hasError: false, message: '' });
    window.location.assign('/');
  };

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[70vh] items-center justify-center px-4 py-12">
          <div className="uni-card max-w-md space-y-4 p-6 text-center shadow-glow">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              Something went wrong displaying this view
            </h2>
            <p className="rounded-xl bg-slate-100 px-3 py-2 text-xs text-slate-600 dark:bg-navy-800 dark:text-slate-300">
              {this.state.message}
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <button type="button" onClick={this.handleReload} className="uni-btn-primary text-xs">
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reload Page</span>
              </button>
              <button type="button" onClick={this.handleResetHome} className="uni-btn-secondary text-xs">
                <Home className="h-3.5 w-3.5" />
                <span>Go to Home</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
