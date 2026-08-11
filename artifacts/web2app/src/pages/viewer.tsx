import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { applyTheme } from '@/lib/themes';
import { ChevronLeft, WifiOff } from 'lucide-react';
import appConfig from '@/config.js';

export default function ViewerScreen() {
  const [, setLocation] = useLocation();
  const [url] = useState(appConfig.websiteUrl);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    applyTheme(appConfig.themeSettings.defaultTheme as any);
  }, [setLocation]);

  if (!url) return null;

  return (
    <div
      className="flex flex-col w-full overflow-hidden"
      style={{
        height: '100dvh',
        backgroundColor: 'var(--app-bg)',
        color: 'var(--app-text)',
      }}
    >
      {/* App Chrome Header */}
      <header
        className="flex items-center px-3 sm:px-4 shadow-xl z-10 shrink-0"
        style={{
          backgroundColor: 'var(--app-bg)',
          borderBottom: '1px solid rgba(255,255,255,0.07)',
          minHeight: '56px',
          paddingTop: 'env(safe-area-inset-top, 0px)',
        }}
      >
        <button
          onClick={() => window.location.reload()}
          className="p-2 rounded-full active:bg-white/20 transition-colors -ml-1 shrink-0 min-w-[44px] min-h-[44px] flex items-center justify-center touch-manipulation"
          data-testid="button-viewer-back"
          style={{ color: 'var(--app-accent)' }}
          aria-label="Reload configured app"
        >
          <ChevronLeft size={26} />
        </button>
        <div className="flex-1 ml-2 mr-2 overflow-hidden">
          <h1 className="text-sm sm:text-base font-bold truncate leading-tight tracking-wide">
            {appConfig.appName} Preview
          </h1>
          <p className="text-[10px] sm:text-[11px] opacity-60 truncate leading-tight mt-0.5">
            {url}
          </p>
        </div>
      </header>

      {/* Iframe */}
      <main className="flex-1 relative bg-white w-full min-h-0">
        {hasError ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-50 text-slate-500 p-6 text-center">
            <WifiOff size={44} className="mb-4 text-slate-300" />
            <h2 className="text-lg sm:text-xl font-bold text-slate-700 mb-2">Connection Issue</h2>
            <p className="text-sm max-w-xs text-slate-500 leading-relaxed">
              We couldn't load the URL. The site may block iframe embedding, or the URL might be invalid.
            </p>
            <button
              onClick={() => setLocation('/')}
              className="mt-6 px-6 py-3 bg-slate-800 text-white rounded-xl font-semibold text-sm touch-manipulation"
            >
              Go Back
            </button>
          </div>
        ) : (
          <iframe
            src={url}
            className="w-full h-full border-none bg-white"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            title="App Content"
            onError={() => setHasError(true)}
            data-testid="iframe-content"
          />
        )}
      </main>

    </div>
  );
}
