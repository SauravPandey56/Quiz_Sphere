import React from 'react';
import QuizSphereLogo from '../logo/QuizSphereLogo';
import { Button } from '../ui';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    // Update state so the next render will show the fallback UI.
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    // You can also log the error to an error reporting service
    console.error("ErrorBoundary caught an error:", error, errorInfo);
    this.setState({ errorInfo });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div role="alert" className="mx-auto flex min-h-dvh max-w-2xl flex-col items-start justify-center px-6 py-10">
          <QuizSphereLogo className="mb-12" />
          <h1 className="font-serif text-headline">Something went wrong</h1>
          <p className="mt-3 max-w-md text-base text-ink-2">This page hit an unexpected error. Refreshing usually fixes it; saved work is not affected.</p>
          <Button variant="primary" className="mt-8" onClick={() => window.location.reload()}>Refresh page</Button>
          <details className="mt-8 w-full">
            <summary className="w-fit py-2 text-label text-muted">Technical details</summary>
            <div className="mt-2 overflow-auto scroll-thin rounded-card bg-surface p-4 text-caption text-ink-2">
              <p className="font-medium">{this.state.error && this.state.error.toString()}</p>
              <pre className="mt-2">{this.state.errorInfo && this.state.errorInfo.componentStack}</pre>
            </div>
          </details>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
