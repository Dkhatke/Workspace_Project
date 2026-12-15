import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from './button';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected error' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F6F7FB] p-6">
          <div className="max-w-md rounded-lg border border-[#D0D4E4] bg-white p-6 text-center shadow-sm">
            <h1 className="text-lg font-semibold text-[#323338]">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-[#676879]">{this.state.message}</p>
            <Button
              className="mt-4"
              onClick={() => window.location.reload()}
            >
              Reload workspace
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
