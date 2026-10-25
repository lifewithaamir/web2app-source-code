import { useEffect, useState } from 'react';
import { Globe2 } from 'lucide-react';
import { themes, type ThemeId } from '../lib/themes';

const previewViews = [
  { id: 'screen', label: 'App screen' },
  { id: 'launcher', label: 'Launcher icon' },
  { id: 'splash', label: 'Splash screen' },
] as const;

type PreviewView = (typeof previewViews)[number]['id'];

export interface CreateAppPhonePreviewProps {
  appName: string;
  websiteUrl: string;
  themeId: ThemeId;
  logoPreviewUrl?: string | null;
  logoRatio?: number | string | null;
  selectedLanguages: string[];
  defaultLanguage: string;
  defaultLanguageName: string;
}

function getSafeWebUrl(value: string): string | null {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      ? parsed.href
      : null;
  } catch {
    return null;
  }
}

function getLogoAspectRatio(value: number | string | null | undefined): string {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return String(Math.min(4, Math.max(0.55, value)));
  }

  if (typeof value === 'string') {
    const ratio = value.trim().toLowerCase();
    const dimensions = ratio.match(/^(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)$/);
    if (dimensions) {
      const parsedRatio = Number(dimensions[1]) / Number(dimensions[2]);
      if (Number.isFinite(parsedRatio) && parsedRatio > 0) {
        return String(Math.min(4, Math.max(0.55, parsedRatio)));
      }
    }
    if (ratio === 'wide' || ratio === 'landscape') return '1.8';
    if (ratio === 'tall' || ratio === 'portrait') return '0.72';
    if (ratio === 'square') return '1';
  }

  return '1';
}

function getDomain(url: string | null): string {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export default function CreateAppPhonePreview({
  appName,
  websiteUrl,
  themeId,
  logoPreviewUrl,
  logoRatio,
  selectedLanguages,
  defaultLanguage,
  defaultLanguageName,
}: CreateAppPhonePreviewProps) {
  const [activeView, setActiveView] = useState<PreviewView>('screen');
  const [embedState, setEmbedState] = useState<'idle' | 'loading' | 'loaded' | 'slow' | 'error'>('idle');
  const theme = themes.find((item) => item.id === themeId) ?? themes[0];
  const safeUrl = getSafeWebUrl(websiteUrl);
  const displayName = appName.trim() || 'Your app name';
  const domain = getDomain(safeUrl);
  const isLightTheme = theme.id === 'minimal-clean';
  const isRtl = ['ar', 'ur'].includes(defaultLanguage.toLowerCase());
  const logoAspectRatio = getLogoAspectRatio(logoRatio);
  const logoRatioValue = Number(logoAspectRatio);
  const logoWidth = Math.min(48, 42 * logoRatioValue);
  const logoHeight = logoWidth / logoRatioValue;

  useEffect(() => {
    if (!safeUrl) {
      setEmbedState('idle');
      return;
    }

    setEmbedState('loading');
    const timer = window.setTimeout(() => {
      setEmbedState((current) => current === 'loading' ? 'slow' : current);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [safeUrl]);

  const showEmbedFallback = !safeUrl || embedState === 'slow' || embedState === 'error';

  return (
    <section
      aria-label="Interactive visual app preview inside an Android phone"
      data-testid="preview-android-phone"
      style={{
        display: 'grid',
        justifyItems: 'center',
        gap: 14,
        width: '100%',
        fontFamily: "'Manrope', sans-serif",
      }}
    >
      <div
        role="tablist"
        aria-label="Preview type"
        data-testid="preview-type-tabs"
        style={{
          width: 'min(100%, 310px)',
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gap: 4,
          padding: 4,
          border: '1px solid #dce5e2',
          borderRadius: 12,
          background: '#f2f6f3',
        }}
      >
        {previewViews.map(({ id: view, label }) => (
          <button
            key={view}
            type="button"
            role="tab"
            id={`preview-tab-${view}`}
            aria-selected={activeView === view}
            aria-controls="preview-panel"
            tabIndex={activeView === view ? 0 : -1}
            data-testid={`button-preview-${view}`}
            onClick={() => setActiveView(view)}
            onKeyDown={(event) => {
              const currentIndex = previewViews.findIndex(({ id }) => id === view);
              let nextIndex: number | null = null;
              if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % previewViews.length;
              if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + previewViews.length) % previewViews.length;
              if (event.key === 'Home') nextIndex = 0;
              if (event.key === 'End') nextIndex = previewViews.length - 1;
              if (nextIndex === null) return;
              event.preventDefault();
              const nextView = previewViews[nextIndex].id;
              setActiveView(nextView);
              document.getElementById(`preview-tab-${nextView}`)?.focus();
            }}
            style={{
              minHeight: 36,
              padding: '6px 5px',
              border: 0,
              borderRadius: 8,
              color: activeView === view ? theme.colors.accent : '#71838d',
              background: activeView === view ? '#fff' : 'transparent',
              boxShadow: activeView === view ? '0 2px 7px rgba(34,63,78,.09)' : 'none',
              font: '700 10px/1.25 "Manrope", sans-serif',
              cursor: 'pointer',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {logoPreviewUrl && (
        <div
          data-testid="preview-selected-app-logo"
          style={{
            width: 'min(100%, 310px)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '9px 12px',
            border: '1px solid #dce5e2',
            borderRadius: 12,
            background: '#fbfcf9',
          }}
        >
          <div
            data-testid="preview-selected-app-logo-shape"
            data-logo-ratio={logoRatio ?? '1:1'}
            style={{
              width: logoWidth,
              height: logoHeight,
              aspectRatio: logoAspectRatio,
              flex: 'none',
              display: 'grid',
              placeItems: 'center',
              overflow: 'hidden',
              borderRadius: 7,
              background: `${theme.colors.accent}12`,
              boxShadow: `inset 0 0 0 1px ${theme.colors.accent}33`,
            }}
          >
            <img
              src={logoPreviewUrl}
              alt={`${displayName} app logo`}
              data-testid="img-preview-selected-app-logo"
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          </div>
          <div style={{ minWidth: 0, display: 'grid', gap: 3 }}>
            <strong style={{ color: '#29465a', fontSize: 10 }}>App logo selected</strong>
            <span style={{ color: '#7a8c93', fontSize: 9 }}>
              {logoRatio ?? '1:1'} ratio · shown on launcher and splash previews
            </span>
          </div>
        </div>
      )}

      {activeView === 'screen' ? (
        <div
          role="tabpanel"
          id="preview-panel"
          aria-labelledby="preview-tab-screen"
          data-testid="preview-panel-screen"
          style={{ display: 'grid', justifyItems: 'center', gap: 14, width: '100%' }}
        >
      <div
        data-testid="preview-phone-frame"
        style={{
          width: 'min(100%, 286px)',
          padding: '8px',
          borderRadius: 39,
          background: 'linear-gradient(145deg, #52616e, #17232e 34%, #09131c)',
          border: `1px solid ${theme.colors.accent}`,
          boxShadow: `0 24px 52px rgba(24,47,65,.22), 0 5px 12px rgba(24,47,65,.12), 0 0 0 2px ${theme.colors.accent}33`,
          position: 'relative',
        }}
      >
        <div
          style={{
            height: 22,
            position: 'absolute',
            zIndex: 2,
            top: 8,
            left: '50%',
            transform: 'translateX(-50%)',
            width: 92,
            borderRadius: '0 0 15px 15px',
            background: '#101922',
          }}
          aria-hidden="true"
        />
        <div
          style={{
            position: 'absolute',
            zIndex: 2,
            top: 14,
            left: '50%',
            transform: 'translateX(-50%)',
            width: 5,
            height: 5,
            borderRadius: '50%',
            background: '#364a58',
            boxShadow: '0 0 0 2px #18242e',
          }}
          aria-hidden="true"
        />

        <div
          data-testid="preview-phone-screen-shell"
          style={{
            overflow: 'hidden',
            aspectRatio: '9 / 19.2',
            borderRadius: 31,
            background: theme.colors.bg,
            color: theme.colors.text,
            display: 'flex',
            flexDirection: 'column',
            isolation: 'isolate',
          }}
        >
          <div
            style={{
              height: 31,
              flex: 'none',
              padding: '5px 17px 0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: 9,
              fontWeight: 800,
              letterSpacing: '.03em',
              color: theme.colors.text,
            }}
          >
            <span>9:41</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }} aria-label="Phone signal and battery">
              <span style={{ display: 'flex', alignItems: 'flex-end', gap: 1, height: 9 }} aria-hidden="true">
                {[4, 6, 8, 9].map((height, index) => (
                  <i
                    key={height}
                    style={{
                      display: 'block',
                      width: 2,
                      height,
                      borderRadius: 1,
                      background: theme.colors.text,
                      opacity: index === 3 ? 1 : 0.8,
                    }}
                  />
                ))}
              </span>
              <span
                style={{
                  width: 13,
                  height: 7,
                  border: `1px solid ${theme.colors.text}`,
                  borderRadius: 2,
                  padding: 1,
                  position: 'relative',
                }}
                aria-hidden="true"
              >
                <i style={{ display: 'block', width: '72%', height: '100%', borderRadius: 1, background: theme.colors.text }} />
              </span>
            </span>
          </div>

          <div
            data-testid="preview-website-viewport"
            style={{
              position: 'relative',
              flex: 1,
              minHeight: 0,
              overflow: 'hidden',
              background: '#fff',
            }}
          >
            {safeUrl && !showEmbedFallback ? (
              <iframe
                key={safeUrl}
                src={safeUrl}
                title={`Website preview${domain ? ` for ${domain}` : ''}`}
                data-testid="preview-website-iframe"
                loading="eager"
                referrerPolicy="strict-origin-when-cross-origin"
                sandbox="allow-scripts allow-forms"
                onLoad={() => setEmbedState('loaded')}
                onError={() => setEmbedState('error')}
                style={{
                  display: 'block',
                  width: '100%',
                  height: '100%',
                  minHeight: 0,
                  border: 0,
                  background: '#fff',
                }}
              />
            ) : (
              <div
                role={safeUrl ? 'alert' : 'status'}
                data-testid="preview-website-fallback"
                style={{
                  height: '100%',
                  minHeight: 245,
                  padding: '24px 18px',
                  display: 'grid',
                  alignContent: 'center',
                  justifyItems: 'center',
                  gap: 10,
                  color: '#526b7b',
                  background: '#f7faf8',
                  textAlign: 'center',
                }}
              >
                <Globe2 size={25} aria-hidden="true" />
                <strong style={{ color: '#29465a', fontSize: 13 }}>
                  {!safeUrl
                    ? 'Add a website address to preview it'
                    : embedState === 'slow'
                      ? 'This website is taking too long to load'
                      : 'This website could not be shown here'}
                </strong>
                <span style={{ maxWidth: 210, fontSize: 10, lineHeight: 1.5 }}>
                  {!safeUrl
                    ? 'Enter a valid website URL and its preview will appear here.'
                    : 'The site may block embedded previews. Open it separately to view the full website.'}
                </span>
                {safeUrl && (
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="link-preview-fallback-open-website"
                    style={{
                      marginTop: 3,
                      color: theme.colors.accent,
                      fontSize: 10,
                      fontWeight: 800,
                      textDecoration: 'none',
                    }}
                  >
                    Open website ↗
                  </a>
                )}
              </div>
            )}
          </div>

          <div
            style={{
              height: 22,
              flex: 'none',
              display: 'grid',
              placeItems: 'center',
              background: theme.colors.bg,
            }}
            aria-hidden="true"
          >
            <span style={{ width: 68, height: 3, borderRadius: 4, background: theme.colors.text, opacity: 0.74 }} />
          </div>
        </div>
      </div>

      <div
        data-testid="preview-launcher-branding"
        style={{
          width: 'min(100%, 310px)',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '11px 13px',
          border: '1px solid #dce5e2',
          borderRadius: 15,
          background: '#fbfcf9',
          boxShadow: '0 7px 20px rgba(34,63,78,.06)',
        }}
      >
        <div
          style={{
            width: logoWidth,
            height: logoHeight,
            aspectRatio: logoAspectRatio,
            flex: 'none',
            display: 'grid',
            placeItems: 'center',
            overflow: 'hidden',
            borderRadius: 10,
            background: isLightTheme ? 'rgba(55,65,81,.08)' : `${theme.colors.bg}12`,
            color: theme.colors.accent,
            boxShadow: `inset 0 0 0 1px ${theme.colors.accent}26`,
          }}
          data-testid="preview-logo-shape"
          data-logo-ratio={logoRatio ?? '1:1'}
        >
          {logoPreviewUrl ? (
            <img
              src={logoPreviewUrl}
              alt={`${displayName} launcher logo`}
              data-testid="img-preview-app-logo"
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          ) : (
            <span
              aria-hidden="true"
              style={{
                fontFamily: "'Space Grotesk', sans-serif",
                fontSize: 16,
                fontWeight: 700,
                lineHeight: 1,
              }}
            >
              {displayName.slice(0, 1).toUpperCase()}
            </span>
          )}
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            data-testid="text-preview-app-name"
            title={displayName}
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              color: '#29465a',
              font: '700 12px/1.4 "Manrope", sans-serif',
            }}
          >
            {displayName}
          </div>
          <div
            data-testid="text-preview-logo-ratio"
            style={{ marginTop: 3, color: '#7a8c93', fontSize: 9 }}
          >
            {logoPreviewUrl ? `Logo preview · ${logoRatio ?? '1:1'}` : 'Launcher & splash branding'}
          </div>
        </div>
        <span
          data-testid="text-preview-theme"
          style={{
            flex: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 8px',
            borderRadius: 999,
            color: '#526b7b',
            background: '#eef3ef',
            fontSize: 9,
            fontWeight: 800,
            whiteSpace: 'nowrap',
          }}
        >
          <i style={{ width: 7, height: 7, borderRadius: '50%', background: theme.colors.accent }} />
          {theme.name}
        </span>
      </div>

      <div
        data-testid="preview-language-settings"
        style={{
          width: 'min(100%, 310px)',
          display: 'grid',
          gap: 8,
          padding: '11px 13px',
          border: '1px solid #dce5e2',
          borderRadius: 13,
          background: '#fbfcf9',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span style={{ color: '#71838d', fontSize: 8, fontWeight: 800, letterSpacing: '.1em' }}>
            APP LANGUAGES
          </span>
          <span
            data-testid="text-preview-language-direction"
            style={{
              padding: '4px 7px',
              borderRadius: 999,
              color: theme.colors.accent,
              background: `${theme.colors.accent}15`,
              fontSize: 8,
              fontWeight: 800,
            }}
          >
            {isRtl ? 'RTL' : 'LTR'}
          </span>
        </div>
        <div
          data-testid="text-preview-default-language"
          dir={isRtl ? 'rtl' : 'ltr'}
          style={{ color: '#29465a', fontSize: 11, fontWeight: 800 }}
        >
          Default: {defaultLanguageName}
        </div>
        <div data-testid="text-preview-selected-languages" style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {selectedLanguages.map((language) => (
            <span
              key={language}
              style={{
                padding: '4px 7px',
                border: '1px solid #e0e8e5',
                borderRadius: 7,
                color: '#607785',
                background: '#fff',
                fontSize: 8,
                fontWeight: 700,
              }}
            >
              {language}
            </span>
          ))}
        </div>
      </div>

      <div
        style={{
          width: 'min(100%, 310px)',
          display: 'grid',
          justifyItems: 'center',
          gap: 5,
          textAlign: 'center',
        }}
      >
        {domain && (
          <span
            data-testid="text-preview-domain"
            style={{
              maxWidth: '100%',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              color: '#71838d',
              fontSize: 10,
            }}
          >
            {domain}
          </span>
        )}
        {safeUrl && (
          <a
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="link-preview-open-website"
            style={{
              color: theme.colors.accent,
              fontSize: 11,
              fontWeight: 800,
              textDecoration: 'none',
            }}
          >
            Open website ↗
          </a>
        )}
        <p
          data-testid="text-preview-embed-note"
          style={{
            maxWidth: 295,
            margin: '5px 0 0',
            color: '#788893',
            fontSize: 10,
            lineHeight: 1.55,
          }}
        >
          The app screen shows your website when embedding is allowed. If it stays blank or takes too long, the site may block previews—use “Open website” to view it separately. This is a website preview, not a compiled APK.
        </p>
        <p
          data-testid="text-preview-wrapper-difference"
          style={{
            maxWidth: 295,
            margin: '0',
            color: '#788893',
            fontSize: 10,
            lineHeight: 1.55,
          }}
        >
          The selected theme styles the APK wrapper and splash, not your webpage. Urdu and Arabic set the native wrapper to RTL; your website keeps its own layout direction. Screen, launcher, and splash views are illustrations, not exact APK captures.
        </p>
      </div>
        </div>
      ) : activeView === 'launcher' ? (
        <div
          role="tabpanel"
          id="preview-panel"
          aria-labelledby="preview-tab-launcher"
          data-testid="preview-panel-launcher"
          style={{
            width: 'min(100%, 286px)',
            display: 'grid',
            justifyItems: 'center',
            gap: 12,
            padding: 18,
            overflow: 'hidden',
            border: `1px solid ${theme.colors.accent}55`,
            borderRadius: 28,
            color: theme.colors.text,
            background: `radial-gradient(circle at 82% 14%, ${theme.colors.accent}55, transparent 34%), linear-gradient(145deg, ${theme.colors.bg}, ${theme.colors.bg}e8)`,
            boxShadow: '0 18px 38px rgba(24,47,65,.16)',
          }}
        >
          <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', fontSize: 9, fontWeight: 800, opacity: 0.76 }}>
            <span>9:41</span><span>●  ▰  ▰</span>
          </div>
          <div style={{ width: '100%', minHeight: 130, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', alignItems: 'center', justifyItems: 'center', gap: 10 }}>
            <span aria-hidden="true" style={{ width: 35, height: 35, borderRadius: 12, background: `${theme.colors.accent}35` }} />
            <div
              data-testid="preview-launcher-icon"
              data-logo-ratio={logoRatio ?? '1:1'}
              title={`${displayName} launcher icon · ${logoRatio ?? '1:1'} logo ratio`}
              style={{
                width: 76,
                height: 76,
                display: 'grid',
                placeItems: 'center',
                overflow: 'hidden',
                borderRadius: 22,
                border: `1px solid ${theme.colors.accent}88`,
                background: isLightTheme ? '#fff' : `${theme.colors.bg}e8`,
                boxShadow: `0 8px 18px ${theme.colors.accent}35`,
              }}
            >
              {logoPreviewUrl ? (
                <img
                  src={logoPreviewUrl}
                  alt={`${displayName} launcher icon`}
                  data-testid="img-preview-launcher-icon"
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              ) : (
                <span style={{ color: theme.colors.accent, font: '700 30px/1 "Space Grotesk", sans-serif' }}>
                  {displayName.slice(0, 1).toUpperCase()}
                </span>
              )}
            </div>
            <span aria-hidden="true" style={{ width: 35, height: 35, borderRadius: 12, background: `${theme.colors.accent}35` }} />
          </div>
          <div style={{ maxWidth: 220, overflow: 'hidden', color: theme.colors.text, fontSize: 11, fontWeight: 800, textOverflow: 'ellipsis', whiteSpace: 'nowrap', textShadow: '0 1px 3px rgba(0,0,0,.22)' }}>
            {displayName}
          </div>
          <div data-testid="text-preview-launcher-ratio" style={{ color: theme.colors.text, fontSize: 9, opacity: 0.76 }}>
            Logo ratio · {logoRatio ?? '1:1'} · {theme.name} theme
          </div>
          <p style={{ margin: '2px 0 0', textAlign: 'center', color: theme.colors.text, fontSize: 9, lineHeight: 1.5, opacity: 0.78 }}>
            Illustrative launcher mockup, not a compiled APK.
          </p>
        </div>
      ) : (
        <div
          role="tabpanel"
          id="preview-panel"
          aria-labelledby="preview-tab-splash"
          data-testid="preview-panel-splash"
          style={{
            width: 'min(100%, 286px)',
            aspectRatio: '9 / 15',
            display: 'grid',
            gridTemplateRows: 'auto 1fr auto',
            justifyItems: 'center',
            padding: 18,
            border: `1px solid ${theme.colors.accent}88`,
            borderRadius: 34,
            color: theme.colors.text,
            background: theme.colors.bg,
            boxShadow: `0 18px 38px rgba(24,47,65,.16), 0 0 0 5px ${theme.colors.accent}18`,
          }}
        >
          <div style={{ width: 76, height: 5, borderRadius: 9, background: theme.colors.text, opacity: 0.28 }} aria-hidden="true" />
          <div style={{ display: 'grid', alignContent: 'center', justifyItems: 'center', gap: 14, width: '100%', textAlign: 'center' }}>
            <div
              data-testid="preview-splash-logo"
              data-logo-ratio={logoRatio ?? '1:1'}
              style={{
                width: logoWidth,
                height: logoHeight,
                aspectRatio: logoAspectRatio,
                display: 'grid',
                placeItems: 'center',
                overflow: 'hidden',
                borderRadius: 13,
                color: theme.colors.accent,
                background: `${theme.colors.accent}15`,
                boxShadow: `inset 0 0 0 1px ${theme.colors.accent}44`,
              }}
            >
              {logoPreviewUrl ? (
                <img
                  src={logoPreviewUrl}
                  alt={`${displayName} splash screen logo`}
                  data-testid="img-preview-splash-logo"
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              ) : (
                <span style={{ font: '700 21px/1 "Space Grotesk", sans-serif' }}>{displayName.slice(0, 1).toUpperCase()}</span>
              )}
            </div>
            <strong data-testid="text-preview-splash-app-name" style={{ maxWidth: '100%', overflowWrap: 'anywhere', font: '600 17px/1.2 "Space Grotesk", sans-serif', letterSpacing: '-.03em' }}>
              {displayName}
            </strong>
            <span style={{ color: theme.colors.accent, fontSize: 9, fontWeight: 800 }}>
              {theme.name} theme · logo ratio {logoRatio ?? '1:1'}
            </span>
          </div>
          <p style={{ margin: 0, textAlign: 'center', color: theme.colors.text, fontSize: 9, lineHeight: 1.5, opacity: 0.72 }}>
            Illustrative startup splash mockup, not a compiled APK.
          </p>
        </div>
      )}
    </section>
  );
}
