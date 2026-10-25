import { themes, type ThemeId } from '../lib/themes';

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

          <div style={{ position: 'relative', flex: 1, minHeight: 0, background: theme.colors.bg }}>
            <div
              data-testid="preview-website-mockup"
              style={{
                height: '100%',
                minHeight: 245,
                padding: '25px 17px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'stretch',
                gap: 15,
                color: '#243b4c',
                background: 'linear-gradient(155deg, #f1f4f2 0%, #e5eeec 100%)',
              }}
            >
                <div
                  style={{
                    minHeight: 126,
                    padding: 15,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    borderRadius: 15,
                    color: theme.colors.text,
                    background: `linear-gradient(135deg, ${theme.colors.bg}, ${theme.colors.bg}e8)`,
                    boxShadow: '0 9px 18px rgba(30,52,68,.12)',
                  }}
                >
                  <span style={{ fontSize: 8, fontWeight: 800, letterSpacing: '.14em', opacity: 0.72 }}>
                    YOUR WEBSITE
                  </span>
                  <span
                    data-testid="text-preview-website-domain"
                    style={{ fontSize: 9, fontWeight: 700, opacity: 0.7, overflowWrap: 'anywhere' }}
                  >
                    {domain || 'Website content preview'}
                  </span>
                  <strong
                    style={{
                      font: '600 20px/1.1 "Space Grotesk", sans-serif',
                      letterSpacing: '-.045em',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {displayName}
                  </strong>
                  <span style={{ width: 39, height: 3, borderRadius: 3, background: theme.colors.accent }} />
                </div>
                <div style={{ display: 'grid', gap: 8, padding: '1px 1px 0' }} aria-hidden="true">
                  <span style={{ width: '58%', height: 8, borderRadius: 5, background: '#8fa1a5' }} />
                  <span style={{ width: '92%', height: 5, borderRadius: 5, background: '#c4cfcc' }} />
                  <span style={{ width: '77%', height: 5, borderRadius: 5, background: '#c4cfcc' }} />
                </div>
                <div
                  style={{
                    minHeight: 57,
                    padding: '10px 11px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 9,
                    borderRadius: 11,
                    background: '#fff',
                    boxShadow: '0 4px 12px rgba(30,52,68,.06)',
                  }}
                >
                  <span style={{ width: 27, height: 27, flex: 'none', borderRadius: 8, background: `${theme.colors.accent}22`, position: 'relative' }}>
                    <i style={{ position: 'absolute', width: 9, height: 9, borderRadius: '50%', top: 6, left: 9, background: theme.colors.accent }} />
                    <i style={{ position: 'absolute', width: 15, height: 6, borderRadius: '8px 8px 4px 4px', bottom: 4, left: 6, background: theme.colors.accent }} />
                  </span>
                  <span style={{ display: 'grid', gap: 5, flex: 1 }}>
                    <i style={{ width: '68%', height: 5, borderRadius: 4, background: '#91a5a7' }} />
                    <i style={{ width: '90%', height: 4, borderRadius: 4, background: '#d0d9d6' }} />
                  </span>
                </div>
                <span
                  style={{
                    marginTop: 'auto',
                    minHeight: 33,
                    display: 'grid',
                    placeItems: 'center',
                    borderRadius: 9,
                    color: isLightTheme ? '#fff' : theme.colors.bg,
                    background: theme.colors.accent,
                    fontSize: 9,
                    fontWeight: 800,
                    letterSpacing: '.04em',
                  }}
                >
                  EXPLORE
                </span>
            </div>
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
          Stable visual mockup, not a built APK. It shows your selected branding and languages; “Open website” opens your real site separately.
        </p>
      </div>
    </section>
  );
}
