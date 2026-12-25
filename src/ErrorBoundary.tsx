import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  error: Error | null;
}

export interface ErrorBoundaryProps {
  children: ReactNode;
  /** Section heading shown in the fallback. */
  title?: string;
  /** When this value changes (e.g. route), a shown fallback resets. */
  resetKey?: string;
  /** Compact inline fallback for sections inside an otherwise working page. */
  compact?: boolean;
  /** Optional custom fallback renderer. */
  fallback?: (reset: () => void) => ReactNode;
}

/**
 * Error boundary with two granularities:
 *  - root (main.tsx): full-page fallback, as before.
 *  - section (Layout route outlet + major page sections): compact fallback
 *    so one broken section cannot take down navigation or sibling sections.
 * `resetKey` (typically the pathname) clears the error on navigation.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // Keep the console useful during development. No error content is sent to a server.
    console.error('[uniscope] rendering error', error, info.componentStack);
  }

  private reset = (): void => {
    this.setState({ error: null });
  };

  override render(): ReactNode {
    if (!this.state.error) return this.props.children;
    if (this.props.fallback) return this.props.fallback(this.reset);

    if (this.props.compact) {
      return (
        <div className="state-block state-block--error section-error" role="alert">
          <div className="state-block__icon" aria-hidden="true">!</div>
          <div>
            <h2>{this.props.title ?? 'This section could not be displayed'}</h2>
            <p>
              The rest of UniScope is unaffected. Your locally saved shortlist and checkpoints have not been changed.
            </p>
            <div className="button-row">
              <button type="button" className="button button--secondary button--small" onClick={this.reset}>
                Try again
              </button>
              <a className="button button--ghost button--small" href="/search">Go to search</a>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="container page page--narrow">
        <header className="page-head">
          <p className="eyebrow">Something broke</p>
          <h1>{this.props.title ?? 'This page could not be displayed'}</h1>
          <p className="page-sub">
            UniScope stopped rendering to avoid showing partial or misleading information. Your locally saved shortlist
            has not been changed.
          </p>
        </header>
        <div className="state-block state-block--error" role="alert">
          <div className="state-block__icon" aria-hidden="true">!</div>
          <div>
            <h2>What you can try</h2>
            <p>Reload the page. If it keeps happening, open search and continue from there.</p>
            <div className="button-row">
              <button type="button" className="button" onClick={() => window.location.reload()}>
                Reload
              </button>
              <a className="button button--secondary" href="/search">Go to search</a>
              <a className="button button--ghost" href="/report">Report a problem</a>
            </div>
          </div>
        </div>
        <p className="cell-note">
          If you installed the app, an old cached version can occasionally conflict with a new one. Closing and
          reopening the app, or reloading once online, usually resolves it.
        </p>
      </div>
    );
  }
}

/** Convenience wrapper for page sections. */
export function SectionErrorBoundary({
  children,
  title,
  resetKey,
}: {
  children: ReactNode;
  title?: string;
  resetKey?: string;
}) {
  return (
    <ErrorBoundary compact title={title} resetKey={resetKey}>
      {children}
    </ErrorBoundary>
  );
}
