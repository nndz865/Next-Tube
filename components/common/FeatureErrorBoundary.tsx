'use client';

import React from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

interface FeatureErrorBoundaryInnerProps {
  featureName: string;
  onGoHome?: () => void;
  titleText: string;
  descriptionText: string;
  retryText: string;
  goHomeText: string;
  detailsText: string;
  children: React.ReactNode;
}

const CHUNK_RELOAD_GUARD_KEY = 'nexttube_chunk_reload_ts';

function isChunkLoadError(error: unknown): boolean {
  const name = error instanceof Error ? error.name : '';
  const msg = error instanceof Error ? error.message : String(error || '');
  return (
    name === 'ChunkLoadError' ||
    /Loading (?:CSS )?chunk [\w-]+ failed/i.test(msg) ||
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg)
  );
}

interface FeatureErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  isChunkError: boolean;
}

class FeatureErrorBoundaryClass extends React.Component<
  FeatureErrorBoundaryInnerProps,
  FeatureErrorBoundaryState
> {
  constructor(props: FeatureErrorBoundaryInnerProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '', isChunkError: false };
  }

  static getDerivedStateFromError(error: unknown): FeatureErrorBoundaryState {
    const message =
      error instanceof Error ? error.message : 'Unexpected rendering error';
    return {
      hasError: true,
      errorMessage: message,
      isChunkError: isChunkLoadError(error),
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error(`[NextTube ErrorBoundary:${this.props.featureName}]`, error, info.componentStack);

    // Self-heal once when a stale tab hits a ChunkLoadError right after a new deployment
    if (isChunkLoadError(error) && typeof window !== 'undefined') {
      try {
        const lastReloadRaw = window.sessionStorage.getItem(CHUNK_RELOAD_GUARD_KEY);
        const lastReload = lastReloadRaw ? Number(lastReloadRaw) : 0;
        const now = Date.now();
        if (!Number.isFinite(lastReload) || now - lastReload > 15_000) {
          window.sessionStorage.setItem(CHUNK_RELOAD_GUARD_KEY, String(now));
          window.location.reload();
        }
      } catch {
        // Ignore storage restrictions and let user click Reload manually
      }
    }
  }

  handleRetry = () => {
    if (this.state.isChunkError && typeof window !== 'undefined') {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, errorMessage: '', isChunkError: false });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        className="w-full max-w-lg mx-auto my-12 p-6 rounded-[var(--radius-card)] bg-[var(--bg-secondary)] border border-[var(--border-default)] text-center shadow-sm"
      >
        <div className="w-12 h-12 rounded-2xl bg-red-500/10 text-red-500 flex items-center justify-center mx-auto mb-3">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-gray-900 dark:text-white">
          {this.props.titleText}
        </h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1.5 leading-relaxed">
          {this.props.descriptionText}
        </p>

        {this.state.errorMessage && (
          <details className="mt-3 text-left text-[11px] text-gray-500 dark:text-gray-400 bg-[var(--bg-main)] border border-[var(--border-default)] rounded-xl px-3 py-2">
            <summary className="cursor-pointer font-semibold">{this.props.detailsText}</summary>
            <code className="block mt-1.5 break-words font-mono text-[10px]">
              {this.state.errorMessage}
            </code>
          </details>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2 mt-5">
          <button
            type="button"
            onClick={this.handleRetry}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white accent-bg cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{this.props.retryText}</span>
          </button>
          {this.props.onGoHome && (
            <button
              type="button"
              onClick={() => {
                this.handleRetry();
                this.props.onGoHome?.();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-800 dark:text-gray-200 hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              <span>{this.props.goHomeText}</span>
            </button>
          )}
        </div>
      </div>
    );
  }
}

export const FeatureErrorBoundary: React.FC<{
  featureName: string;
  resetKey?: string | number;
  onGoHome?: () => void;
  children: React.ReactNode;
}> = ({ featureName, resetKey, onGoHome, children }) => {
  const { t } = useLanguage();
  return (
    <FeatureErrorBoundaryClass
      key={resetKey}
      featureName={featureName}
      onGoHome={onGoHome}
      titleText={t('error.title', { feature: featureName })}
      descriptionText={t('error.description')}
      retryText={t('error.retry')}
      goHomeText={t('error.goHome')}
      detailsText={t('error.details')}
    >
      {children}
    </FeatureErrorBoundaryClass>
  );
};
