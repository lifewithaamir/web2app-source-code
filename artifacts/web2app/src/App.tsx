import { type FormEvent, type MouseEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import {
  setBaseUrl, useHealthCheck, useGetPublicConfig, useGetPublicImpactStats, useCreateCaptcha, useRequestUploadUrl, useRecordContactClick,
  useCheckAppRequestEligibility,
  useCreateAppRequest, useAccessAppStatus, useGetCurrentAppStatus,
  useLogoutAppSession, useCheckCurrentAppDownloadAvailability,
  useAdminLogin, useGetAdminLoginOptions, useGetAdminSession, useAdminLogout, useExtendAdminSession, useGetAdminDashboard, useGetAdminGitHubActionsCapacity, useUpdateAdminGitHubActionsCapacity, useListAdminApps,
   useUpdateAdminApp, useDeleteAdminApp, useRestartAdminAppBuild, useListPaymentMethods, useCreatePaymentMethod, useUpdatePaymentMethod,
  useDeletePaymentMethod, useListContacts, useCreateContact, useUpdateContact, useDeleteContact,
  getGetCurrentAppStatusQueryKey, getGetPublicImpactStatsQueryKey, getListAdminAppsQueryKey, getListPaymentMethodsQueryKey, getListContactsQueryKey,
  useGetAdminSiteSettings, useUpdateAdminSiteSettings, getGetAdminSiteSettingsQueryKey, getGetPublicConfigQueryKey,
  useListAdminAdUnits, useCreateAdminAdUnit, useUpdateAdminAdUnit, useDeleteAdminAdUnit, getListAdminAdUnitsQueryKey,
     useListAdminSystemLogs, listAdminSystemLogs, useGetAdminStorageUsage, useUpdateAdminStorageLimit,
    useListAdminPlayStoreRequests, useCheckAdminPlayStorePackageName, useGenerateAdminPlayStorePackage,
    useVerifyAdminPlayStoreSigningKey,
    useCancelAdminPlayStorePackage,
     useReleaseAdminPlayStorePackageName,
     useRequestAdminPlayStoreSigningSourceUpload,
     useCompleteAdminPlayStoreSigningSourceUpload,
  getGetAdminDashboardQueryKey, getGetAdminGitHubActionsCapacityQueryKey, getGetAdminSessionQueryKey, getGetAdminStorageUsageQueryKey, getListAdminPlayStoreRequestsQueryKey,
} from '@workspace/api-client-react';
import type { AdminApp, AppRequestEligibility, AppRequestInput, Contact, ContactInput, PaymentMethod, PaymentMethodInput, AdminSiteSettingsInput, AdminAdUnit, AdminAdUnitInput, AdminSystemLog } from '@workspace/api-client-react';
import {
  ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUp, Check, ChevronLeft, ChevronRight, CircleHelp, Clock, Cloud, Copy,
  ExternalLink, Globe2, LockKeyhole, Menu, RefreshCw, ShieldCheck, Smartphone, UploadCloud,
  X, LayoutDashboard, AppWindow, Settings2, LogOut, Plus, Pencil, Trash2, Search, Eye, EyeOff, Play, Tags, Megaphone, FileText, HardDrive, Square,
} from 'lucide-react';
import { getBuildColor, themes, type ThemeId } from '@/lib/themes';
import { getContainedImageBounds } from '@/lib/logo-fit';
import { scrollToCurrentLocation, scrollToTop } from '@/lib/scroll-navigation';
import { normalizeWebsiteAddress, type WebsiteAddressMode } from '@/lib/website-address';
import { createDeviceFingerprint } from '@/lib/device-fingerprint';
import { createPlayStoreSigningBundle, suggestPlayStorePackageName } from '@/lib/playstore-package';
import { redirectToAdminLogin } from '@/lib/admin-session-navigation';
import { LanguageProvider, LocalizedTree, SiteLanguageSelect, useLanguage } from '@/lib/i18n';
import { ENGLISH_MESSAGES } from '@/lib/i18n/messages';
import { AdminAuthenticatorSettings } from '@/components/admin-authenticator-settings';
import { AdminOverviewActivityChart } from '@/components/admin-overview-activity-chart';
import { ReviewLinkPrompt } from '@/components/review-link-prompt';
import { HomeReviews } from '@/components/home-reviews';
import { DeveloperCredit } from '@/components/developer-credit';
import { AboutPage } from '@/pages/about-page';
import ReviewsPage from '@/pages/reviews-page';
import { AdminReviewsPage } from '@/pages/admin-reviews-page';
import { Link, Route, Switch, Router as WouterRouter, useLocation } from 'wouter';
import NotFound from '@/pages/not-found';
import buildContract from '../../mobile/constants/app-build-contract.json';

const client = new QueryClient();
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, '') || '';
setBaseUrl(API_BASE_URL || null);
let activePublicAdSurfaces = 0;
const AUTO_OPEN_CURRENT_BUILD_KEY = 'webtoapp:auto-open-current-build';

declare global {
  interface Window {
    WebToApp?: {
      downloadFile: (url: string, fileName: string, mimeType: string) => void;
    };
  }
}

type LogoRatio = '1:1' | '4:3' | '16:9' | '9:16';
const logoRatioOptions: { value: LogoRatio; label: string; width: number; height: number }[] = [
  { value: '1:1', label: 'Square · 1:1', width: 512, height: 512 },
  { value: '4:3', label: 'Classic · 4:3', width: 512, height: 384 },
  { value: '16:9', label: 'Wide · 16:9', width: 512, height: 288 },
  { value: '9:16', label: 'Portrait · 9:16', width: 288, height: 512 },
];
async function prepareLogoForRatio(file: File, ratio: LogoRatio): Promise<File> {
  const preset = logoRatioOptions.find((option) => option.value === ratio) ?? logoRatioOptions[0];
  const sourceUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('The logo image could not be read.'));
      image.src = sourceUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = preset.width;
    canvas.height = preset.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('The logo image could not be processed in this browser.');
    const bounds = getContainedImageBounds(
      image.naturalWidth,
      image.naturalHeight,
      canvas.width,
      canvas.height,
    );
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, bounds.x, bounds.y, bounds.width, bounds.height);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => result ? resolve(result) : reject(new Error('The logo image could not be processed.')), 'image/webp', 0.82);
    });
    const contentType = blob.type === 'image/webp' ? 'image/webp' : 'image/png';
    const extension = contentType === 'image/webp' ? 'webp' : 'png';
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'app-logo';
    return new File([blob], `${baseName}-${ratio.replace(':', 'x')}.${extension}`, { type: contentType });
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

function Brand({ small = false, external = false }: { small?: boolean; external?: boolean }) {
  const handleHomeClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) return;
    scrollToTop();
  };
  const content = <>
    <span className={`brand-mark ${small ? 'brand-mark-small' : ''}`} data-testid="brand-motion-mark">
      <img src={`${import.meta.env.BASE_URL}webtoapp-cloud-mark.png`} alt="" decoding="async"/>
      <svg className="brand-motion-overlay" viewBox="0 0 64 64" aria-hidden="true">
        <path className="brand-motion-cloud" d="M15 31c0-6 5-11 11-11 3 0 6 1 8 4 2-2 5-3 8-3 7 0 12 5 12 12 0 6-5 11-12 11H27c-7 0-12-5-12-12Z"/>
        <path className="brand-motion-route" d="M11 43h16c7 0 7-18 17-18h8"/>
      </svg>
    </span>
    <span className="brand-name">WebToApp <i>Cloud</i></span>
  </>;
  return external
    ? <a href={import.meta.env.BASE_URL} onClick={handleHomeClick} aria-label="WebToApp Cloud home" data-testid="link-brand" className="brand-lockup">{content}</a>
    : <Link href="/" onClick={handleHomeClick} aria-label="WebToApp Cloud home" data-testid="link-brand" className="brand-lockup">{content}</Link>;
}
const DEFAULT_GENERAL_CONTACT_MESSAGE =
  'Hello! I have a question about WebToApp Cloud. Please share more information.';
const PIN_PLACEHOLDER_PATTERN = /\{PIN\}|\[\s*enter\s+pin\s*\]/i;
function formatContactMessage(
  template: string,
  options: {
    pin?: string;
    appName?: string;
    websiteUrl?: string;
    fallback: string;
  },
) {
  if (!options.pin && PIN_PLACEHOLDER_PATTERN.test(template)) return options.fallback;
  let message = template
    .replace(/\{PIN\}|\[\s*enter\s+pin\s*\]/gi, options.pin ?? '')
    .replace(/\{APP_NAME\}/gi, options.appName || 'my app')
    .replace(/\{URL\}/gi, options.websiteUrl || 'my website')
    .trim();
  if (options.pin && !message.includes(options.pin)) {
    message = `${message}\nApp PIN: ${options.pin}`.trim();
  }
  return message || options.fallback;
}

function useRetrySeconds(retryAt: string | null | undefined): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!retryAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [retryAt]);
  return retryAt ? Math.max(0, Math.ceil((Date.parse(retryAt) - now) / 1000)) : 0;
}

function formatCooldown(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`;
}

function BuildStartAction({
  children,
  className = 'nav-cta',
  testId,
  onNavigate,
}: {
  children: ReactNode;
  className?: string;
  testId: string;
  onNavigate?: () => void;
}) {
  const eligibilityCheck = useCheckAppRequestEligibility();
  const [, setLocation] = useLocation();
  const { t } = useLanguage();
  const [eligibility, setEligibility] = useState<AppRequestEligibility | null>(null);
  const [checking, setChecking] = useState(false);
  const remaining = useRetrySeconds(eligibility?.retryAt);
  const blocked = Boolean(eligibility && !eligibility.allowed && remaining > 0);

  const start = async () => {
    if (checking) return;
    setChecking(true);
    try {
      const fingerprint = await createDeviceFingerprint();
      const result = await eligibilityCheck.mutateAsync({
        data: fingerprint ? { deviceFingerprint: fingerprint } : {},
      });
      setEligibility(result);
      if (result.allowed) {
        onNavigate?.();
        if (document.querySelector('script[id^="webtoapp-adsense-loader-"]')) {
          window.location.assign(`${import.meta.env.BASE_URL}create`);
        } else {
          setLocation('/create');
        }
      }
    } catch {
      // The create page performs its own check before showing the form.
      onNavigate?.();
      if (document.querySelector('script[id^="webtoapp-adsense-loader-"]')) {
        window.location.assign(`${import.meta.env.BASE_URL}create`);
      } else {
        setLocation('/create');
      }
    } finally {
      setChecking(false);
    }
  };

  const buttonText = checking
    ? t(ENGLISH_MESSAGES.checkingAvailability)
    : blocked
      ? t(ENGLISH_MESSAGES.cooldownButton).replace('{time}', formatCooldown(remaining))
      : children;

  return <Link
    href="/create"
    className={className}
    data-testid={testId}
    aria-disabled={checking || blocked}
    aria-busy={checking}
    onClick={(event) => {
      event.preventDefault();
      void start();
    }}
  >
    {buttonText}
  </Link>;
}

type PwaInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

const PWA_INSTALL_READY_EVENT = 'webtoapp:pwa-install-ready';
const PWA_INSTALLED_EVENT = 'webtoapp:pwa-installed';
let deferredPwaInstallPrompt: PwaInstallPromptEvent | null = null;

type PwaInstallInstructionKey =
  | 'pwaInstallIOS'
  | 'pwaInstallAndroid'
  | 'pwaInstallDesktop'
  | 'pwaInstallOther';

function PwaInstallControl() {
  const { t } = useLanguage();
  const [installPrompt, setInstallPrompt] = useState<PwaInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(() => {
    if (typeof window === 'undefined') return false;
    const standaloneMode =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches;
    const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
    return standaloneMode || iosStandalone;
  });
  const [showInstructions, setShowInstructions] = useState(false);

  useEffect(() => {
    const standaloneMedia =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;
    const updateInstalledState = () => {
      const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
      const installed = Boolean(standaloneMedia?.matches || iosStandalone);
      setIsInstalled(installed);
      if (installed) setInstallPrompt(null);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
      setShowInstructions(false);
    };
    const onInstallPromptReady = () => setInstallPrompt(deferredPwaInstallPrompt);

    updateInstalledState();
    if (deferredPwaInstallPrompt) setInstallPrompt(deferredPwaInstallPrompt);
    window.addEventListener(PWA_INSTALL_READY_EVENT, onInstallPromptReady);
    window.addEventListener(PWA_INSTALLED_EVENT, onInstalled);
    standaloneMedia?.addEventListener?.('change', updateInstalledState);
    return () => {
      window.removeEventListener(PWA_INSTALL_READY_EVENT, onInstallPromptReady);
      window.removeEventListener(PWA_INSTALLED_EVENT, onInstalled);
      standaloneMedia?.removeEventListener?.('change', updateInstalledState);
    };
  }, []);

  useEffect(() => {
    if (!showInstructions) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowInstructions(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [showInstructions]);

  if (isInstalled) return null;

  const onInstallClick = async () => {
    const pendingPrompt = installPrompt ?? deferredPwaInstallPrompt;
    if (!pendingPrompt) {
      setShowInstructions(true);
      return;
    }
    deferredPwaInstallPrompt = null;
    setInstallPrompt(null);
    try {
      await pendingPrompt.prompt();
      const choice = await pendingPrompt.userChoice;
      if (choice.outcome === 'accepted') setIsInstalled(true);
    } catch {
      setShowInstructions(true);
    }
  };

  const userAgent = navigator.userAgent;
  const isIOS =
    /iPhone|iPad|iPod/i.test(userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const instructionKey: PwaInstallInstructionKey = isIOS
    ? 'pwaInstallIOS'
    : /Android/i.test(userAgent)
      ? 'pwaInstallAndroid'
      : /Macintosh|Windows|Linux/i.test(userAgent)
        ? 'pwaInstallDesktop'
        : 'pwaInstallOther';

  return <div className="pwa-install-control">
    <button
      type="button"
      className="pwa-install-button"
      aria-label={t(ENGLISH_MESSAGES.pwaInstallApp)}
      title={t(ENGLISH_MESSAGES.pwaInstallApp)}
      onClick={() => void onInstallClick()}
      data-testid="button-install-pwa"
    >
      <ArrowDownToLine size={16} aria-hidden="true"/>
      <span>{t(ENGLISH_MESSAGES.pwaInstallApp)}</span>
    </button>
    {showInstructions && <div
      className="pwa-install-backdrop"
      role="presentation"
      onMouseDown={event => {
        if (event.target === event.currentTarget) setShowInstructions(false);
      }}
    >
      <section
        className="pwa-install-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pwa-install-title"
        aria-describedby="pwa-install-description"
        data-testid="dialog-pwa-install"
      >
        <button
          className="pwa-install-close"
          type="button"
          aria-label={t(ENGLISH_MESSAGES.close)}
          onClick={() => setShowInstructions(false)}
          autoFocus
          data-testid="button-close-pwa-install"
        ><X size={18}/></button>
        <div className="pwa-install-brand">
          <img src={`${import.meta.env.BASE_URL}webtoapp-cloud-mark.png`} alt="" aria-hidden="true"/>
          <span>WebToApp <i>Cloud</i></span>
        </div>
        <div className="eyebrow">{t(ENGLISH_MESSAGES.pwaInstallApp).toUpperCase()}</div>
        <h2 id="pwa-install-title">{t(ENGLISH_MESSAGES.pwaInstallTitle)}</h2>
        <p id="pwa-install-description">{t(ENGLISH_MESSAGES.pwaInstallDescription)}</p>
        <div className="pwa-install-instructions" data-testid="text-pwa-install-instructions">
          <ArrowDownToLine size={18} aria-hidden="true"/>
          <span>{t(ENGLISH_MESSAGES[instructionKey])}</span>
        </div>
        <button className="btn-quiet pwa-install-dismiss" type="button" onClick={() => setShowInstructions(false)}>
          {t(ENGLISH_MESSAGES.close)}
        </button>
      </section>
    </div>}
  </div>;
}

function scrollToHowSection() {
  const section = document.getElementById('how');
  if (!section) return;
  const stickyHeader = document.querySelector<HTMLElement>('.public-header-sticky');
  const headerHeight = stickyHeader?.getBoundingClientRect().height ?? 0;
  const top = window.scrollY + section.getBoundingClientRect().top - headerHeight - 12;
  window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}

function HowItWorksLink({ testId, onNavigate }: { testId: string; onNavigate?: () => void }) {
  const [, navigate] = useLocation();
  const { t } = useLanguage();
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    onNavigate?.();
    if (window.location.pathname === '/') {
      if (window.location.hash !== '#how') window.history.pushState({}, '', '/#how');
      scrollToHowSection();
      return;
    }
    navigate('/#how');
  };
  return <a href="/#how" data-testid={testId} onClick={handleClick}>{t(ENGLISH_MESSAGES.howItWorks)}</a>;
}

function PublicHeader() {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (menuButtonRef.current?.contains(target) || navRef.current?.contains(target)) return;
      setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return <LocalizedTree><div className="public-header-sticky" data-testid="sticky-public-header"><header className="public-header shell">
    <Brand/>
    <PwaInstallControl/>
    <button ref={menuButtonRef} className="icon-button mobile-menu" aria-label="Toggle navigation" aria-expanded={open} aria-controls="public-navigation" data-testid="button-menu" onClick={() => setOpen((value) => !value)}>{open ? <X/> : <Menu/>}</button>
    <nav ref={navRef} id="public-navigation" className={`public-nav ${open ? 'nav-open' : ''}`}>
      <HowItWorksLink testId="link-how" onNavigate={() => setOpen(false)}/>
      <a href="/status" data-testid="link-status" onClick={() => setOpen(false)}>Check a build</a>
      <Link href="/reviews" data-testid="link-reviews-nav" onClick={() => setOpen(false)}>{t(ENGLISH_MESSAGES.reviewNav)}</Link>
      <BuildStartAction className="nav-cta" testId="link-start" onNavigate={() => setOpen(false)}>Start a build <ArrowRight size={15}/></BuildStartAction>
      <SiteLanguageSelect/>
    </nav>
  </header></div></LocalizedTree>;
}
function Footer({ ads = false }: { ads?: boolean }) {
  const { t } = useLanguage();
  const cfg=useGetPublicConfig();
  const trackContact=useRecordContactClick();
  const contacts=cfg.data?.contacts||[];
  const generalContacts=contacts.filter(contact=>contact.category==='general_inquiry');
  const footerContacts=generalContacts.length?generalContacts:contacts.slice(0,1);
  const year=new Date().getFullYear();
  return (
    <>
      {ads && <AdPlacementBlock placement="footer" />}
      <LocalizedTree><footer id="contact" className="site-footer" data-testid="footer-public">
        <div className="footer shell">
          <div className={`footer-main ${contacts.length ? "" : "footer-main-no-support"}`}>
            <div className="footer-brand">
              <Brand small />
              <p>Practical apps for the businesses behind the web.</p>
            </div>
            <nav className="footer-nav" aria-label="Footer navigation">
              <span className="footer-label">Explore</span>
              <HowItWorksLink testId="link-footer-how"/>
              <a href="/guides" data-testid="link-footer-guides">Practical guides</a>
              <a href="/faq" data-testid="link-footer-faq">FAQs</a>
              <BuildStartAction className="footer-build-start" testId="link-footer-start">Start a build</BuildStartAction>
              <a href="/status" data-testid="link-footer-status">Check a build</a>
              <a href="/about" data-testid="link-footer-about">About WebToApp Cloud</a>
              <a href="/contact" data-testid="link-footer-contact">Contact and support</a>
            </nav>
            <nav className="footer-nav footer-legal-nav" aria-label="Legal information">
              <span className="footer-label">{t(ENGLISH_MESSAGES.footerInformation)}</span>
              <a href="/privacy-policy" data-testid="link-footer-privacy">Privacy policy</a>
              <a href="/terms" data-testid="link-footer-terms">Terms of service</a>
            </nav>
             {footerContacts.length > 0 && (
              <div className="footer-support">
                <span className="footer-label">Support</span>
                <div className="footer-contacts">
                   {footerContacts.map((contact, index) => (
                    <a
                      key={`${contact.category}-${index}`}
                      href={`https://wa.me/${contact.phoneNumber.replace(/\D/g, "")}?text=${encodeURIComponent(formatContactMessage(
                        contact.category==='general_inquiry'?contact.messageTemplate:'',
                        {fallback:DEFAULT_GENERAL_CONTACT_MESSAGE},
                      ))}`}
                      onClick={() => trackContact.mutate({ data: { category: contact.category==='general_inquiry'?contact.category:'general_inquiry' } })}
                      target="_blank"
                      rel="noreferrer noopener"
                      data-testid={`link-support-contact-${index}`}
                    >
                      {contact.category==='general_inquiry'?contact.labelName:t(ENGLISH_MESSAGES.footerAskQuestion)}
                      <ExternalLink size={12} />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="footer-bottom">
            <span className="footer-copyright">© {year} WebToApp Cloud. {t('All rights reserved.')}</span>
            <div className="footer-attribution">
              <span className="footer-credit">{t(ENGLISH_MESSAGES.footerDevelopedBy)} <DeveloperCredit /></span>
              <span className="footer-right">{t(ENGLISH_MESSAGES.footerBuiltForLaunch)}</span>
            </div>
          </div>
        </div>
      </footer></LocalizedTree>
    </>
  );
}
function PublicFrame({ children, ads = false }: { children: ReactNode; ads?: boolean }) {
  return <div className="public-page"><PublicHeader/><LocalizedTree>{children}</LocalizedTree><Footer ads={ads}/></div>;
}
function usePageMeta(title: string, description: string, noindex = false, siteUrl?: string) {
  const { t, language } = useLanguage();
  const [location] = useLocation();
  useEffect(() => {
    const localizedTitle = t(title);
    const localizedDescription = t(description);
    document.title = localizedTitle;
    const set = (name: string, content: string, property = false) => {
      const selector = property ? `meta[property="${name}"]` : `meta[name="${name}"]`;
      let node = document.head.querySelector<HTMLMetaElement>(selector);
      if (!node) { node = document.createElement('meta'); property ? node.setAttribute('property', name) : node.setAttribute('name', name); document.head.appendChild(node); }
      node.content = content;
    };
    const setLink = (rel: string, href: string, hreflang?: string) => {
      const selector = hreflang
        ? `link[rel="${rel}"][hreflang="${hreflang}"]`
        : `link[rel="${rel}"]`;
      let node = document.head.querySelector<HTMLLinkElement>(selector);
      if (!node) {
        node = document.createElement('link');
        node.rel = rel;
        if (hreflang) node.hreflang = hreflang;
        document.head.appendChild(node);
      }
      node.href = href;
    };
    const base = (siteUrl || 'https://webtoappcloud.com').replace(/\/+$/, '');
    const pathname = location.split(/[?#]/, 1)[0] || '/';
    const canonical = new URL(pathname, `${base}/`).toString();
    const socialTitle = localizedTitle;
    set('description', localizedDescription);
    set('robots', noindex ? 'noindex, nofollow, noarchive' : 'index, follow');
    set('og:title', socialTitle, true);
    set('og:description', localizedDescription, true);
    set('og:site_name', 'WebToApp Cloud', true);
    const socialLocale: Record<string, string> = {
      en: 'en_US', de: 'de_DE', fr: 'fr_FR', es: 'es_ES', it: 'it_IT', nl: 'nl_NL',
      pt: 'pt_PT', pl: 'pl_PL', tr: 'tr_TR', ar: 'ar_AR', ur: 'ur_PK', ru: 'ru_RU',
      zh: 'zh_CN', ja: 'ja_JP', ko: 'ko_KR',
    };
    set('og:locale', socialLocale[language], true);
    set('og:type', 'website', true);
    set('og:url', canonical, true);
    set('og:image', `${base}/og-image.png`, true);
    set('twitter:card', 'summary_large_image');
    set('twitter:title', socialTitle);
    set('twitter:description', localizedDescription);
    set('twitter:image', `${base}/og-image.png`);
    set('twitter:image:alt', 'WebToApp Cloud website-to-Android app preview');
    if (noindex) {
      document.head.querySelector('link[rel="canonical"]')?.remove();
      document.head.querySelectorAll('link[rel="alternate"][hreflang]').forEach((node) => node.remove());
      return;
    }
    setLink('canonical', canonical);
    setLink('alternate', canonical, 'en');
    setLink('alternate', canonical, 'x-default');
  }, [title, description, noindex, siteUrl, location, language, t]);
}
function ApkBuildActivity({
  status,
  estimateMinutes,
  estimateSource,
  startedAt,
  runnerPending = false,
  now,
  queuePosition,
}: {
  status: 'queued' | 'building';
  estimateMinutes: number;
  estimateSource?: 'recent_successes' | 'configured_fallback' | 'github_unavailable';
  startedAt?: string | null;
  runnerPending?: boolean;
  now: number;
  queuePosition: number | null;
}) {
  const { t } = useLanguage();
  const safeEstimateMinutes = Math.max(1, Math.ceil(estimateMinutes));
  const startedAtMs = startedAt ? Date.parse(startedAt) : Number.NaN;
  const elapsedMs = status === 'building' && Number.isFinite(startedAtMs)
    ? Math.max(0, now - startedAtMs)
    : null;
  const estimatedProgress = elapsedMs === null
    ? null
    : Math.min(94, Math.max(6, Math.round(elapsedMs / (safeEstimateMinutes * 60_000) * 100)));
  const minutesLeft = elapsedMs === null
    ? safeEstimateMinutes
    : Math.max(0, Math.ceil((safeEstimateMinutes * 60_000 - elapsedMs) / 60_000));
  const elapsedMinutes = elapsedMs === null ? null : Math.floor(elapsedMs / 60_000);
  const takingLonger = elapsedMs !== null && minutesLeft === 0;
  const estimateBasis = estimateSource === 'recent_successes'
    ? t(ENGLISH_MESSAGES.publicRecentBuildEstimate).replace('{minutes}', String(safeEstimateMinutes))
    : t(ENGLISH_MESSAGES.publicTypicalEstimate).replace('{minutes}', String(safeEstimateMinutes));

  return <section
    className={`apk-activity-card ${status === 'building' ? 'is-building' : 'is-queued'}`}
    data-testid="apk-activity-animation"
    aria-label={status === 'building' ? t(ENGLISH_MESSAGES.publicBuildProgressTitle) : t(ENGLISH_MESSAGES.publicQueueActivityTitle)}
  >
    <div className="apk-activity-art" aria-hidden="true">
      <span className="apk-activity-glow"/>
      <span className="apk-activity-package"><b>APK</b><i/><i/><i/></span>
      <span className="apk-activity-spark apk-activity-spark-one"/>
      <span className="apk-activity-spark apk-activity-spark-two"/>
    </div>
    <div className="apk-activity-content">
      <div className="eyebrow">{status === 'queued' ? t(ENGLISH_MESSAGES.publicBuildQueue) : runnerPending ? t(ENGLISH_MESSAGES.publicStarting) : t(ENGLISH_MESSAGES.publicBuildingApk)}</div>
      <h3>{status === 'queued' ? t(ENGLISH_MESSAGES.publicBuildInQueue) : runnerPending ? t(ENGLISH_MESSAGES.publicBuildStarting) : t(ENGLISH_MESSAGES.publicPreparingApk)}</h3>
      <p>
        {status === 'queued'
          ? t(ENGLISH_MESSAGES.publicEstimatedWaitTemplate)
            .replace('{position}', queuePosition === null ? t(ENGLISH_MESSAGES.publicQueueUpdating) : `#${queuePosition}`)
            .replace('{minutes}', String(safeEstimateMinutes))
          : runnerPending
            ? t(ENGLISH_MESSAGES.publicWaitingForBuild)
          : takingLonger
            ? t(ENGLISH_MESSAGES.publicStillBuildingEstimatePassed)
            : elapsedMs === null
              ? estimateBasis
              : t(ENGLISH_MESSAGES.publicAboutMinutesLeft).replace('{minutes}', String(minutesLeft)).replace('{elapsed}', String(elapsedMinutes))}
      </p>
      <div
        className={`apk-activity-meter ${estimatedProgress === null ? 'is-indeterminate' : ''}`}
        role="progressbar"
        aria-label={estimatedProgress === null ? t(ENGLISH_MESSAGES.publicBuildActivity) : t(ENGLISH_MESSAGES.publicEstimatedProgress)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={estimatedProgress ?? undefined}
        aria-valuetext={estimatedProgress === null ? t(ENGLISH_MESSAGES.publicBuildActivityProgress) : t(ENGLISH_MESSAGES.publicPercentEstimated).replace('{percent}', String(estimatedProgress))}
        data-testid="apk-activity-progress"
      >
        <span style={estimatedProgress === null ? undefined : { width: `${estimatedProgress}%` }}/>
      </div>
      <small>{t(ENGLISH_MESSAGES.publicAnimatedEstimate)}</small>
    </div>
  </section>;
}
function AdPlacementBlock({ placement }: { placement: 'content'|'footer' }) {
  const { data } = useGetPublicConfig();
  const ads = data?.activeAds?.filter(unit => unit.placement === placement) || [];
  const adKey = ads.map(unit => `${unit.id}:${unit.clientId}:${unit.slotId}:${unit.format}:${unit.responsive}`).join('|');
  useEffect(() => {
    if (!ads.length) return;
    const w = window as Window & { adsbygoogle?: unknown[] };
    for (const clientId of new Set(ads.map(unit => unit.clientId))) {
      const scriptId = 'webtoapp-adsense-loader-' + clientId;
      const scriptSrc = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(clientId);
      const alreadyLoaded = Array.from(document.scripts).some(loadedScript => loadedScript.src === scriptSrc);
      if (document.getElementById(scriptId) || alreadyLoaded) continue;
      const script = document.createElement('script');
      script.id = scriptId;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = scriptSrc;
      document.head.appendChild(script);
    }
    ads.forEach(() => { try { (w.adsbygoogle = w.adsbygoogle || []).push({}); } catch { /* Ad blockers are expected. */ } });
    activePublicAdSurfaces += 1;
    return () => {
      activePublicAdSurfaces = Math.max(0, activePublicAdSurfaces - 1);
      if (activePublicAdSurfaces === 0) {
        document.querySelectorAll('script[id^="webtoapp-adsense-loader-"]').forEach(script => script.remove());
      }
    };
  }, [adKey]);
  if (!ads.length) return null;
  return <div className={`public-ad-band ad-${placement}`} aria-label="Sponsored content">{ads.map(unit=><ins key={unit.id} className="adsbygoogle" style={{display:'block'}} data-ad-client={unit.clientId} data-ad-slot={unit.slotId} data-ad-format={unit.format} data-full-width-responsive={String(unit.responsive)} aria-label={unit.name}/>)}</div>;
}
function PublicTag({ tagId }: { tagId: string | null | undefined }) {
  useEffect(() => {
    if (!tagId || !/^(G-[A-Z0-9]{6,16}|GTM-[A-Z0-9]{4,16})$/.test(tagId)) return;
    if (document.getElementById(`public-tag-${tagId}`)) return;
    if (tagId.startsWith('G-')) {
      const s=document.createElement('script'); s.id=`public-tag-${tagId}`; s.async=true; s.src=`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tagId)}`; document.head.appendChild(s);
      const inline=document.createElement('script'); inline.id=`public-tag-init-${tagId}`; inline.text=`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${tagId}');`; document.head.appendChild(inline);
    } else {
      const s=document.createElement('script'); s.id=`public-tag-${tagId}`; s.text=`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${tagId}');`; document.head.appendChild(s);
    }
    return () => {
      document.getElementById(`public-tag-${tagId}`)?.remove();
      document.getElementById(`public-tag-init-${tagId}`)?.remove();
    };
  }, [tagId]);
  return null;
}
function errorMessage(error: unknown) {
  const message = typeof error === 'string'
    ? error.trim()
    : error instanceof Error
      ? error.message.trim()
      : '';
  const status =
    typeof error === 'object' && error !== null && 'status' in error &&
    typeof error.status === 'number'
      ? error.status
      : undefined;

  if (/failed to fetch|networkerror|fetch failed/i.test(message)) {
    return "We couldn't connect to the server. Check your internet connection and try again.";
  }
  if (status === 404 && /apk|app file|download/i.test(message)) {
    return "We couldn't find your APK file right now. Please contact support and share your PIN.";
  }
  if (status !== undefined && status >= 500) {
    return "We couldn't complete that request. Please try again shortly.";
  }
  if (status === 404) {
    return "We couldn't find that page or item. Please refresh and try again.";
  }
  if (/^HTTP\s+404\b/i.test(message)) {
    return /apk|app file|download/i.test(message)
      ? "We couldn't find your APK file right now. Please contact support and share your PIN."
      : "We couldn't find that page or item. Please refresh and try again.";
  }
  if (/^HTTP\s+[45]\d{2}\b/i.test(message)) {
    return "We couldn't complete that request. Please try again shortly.";
  }
  if (/^HTTP\s+\d{3}\b/i.test(message)) {
    const cleaned = message.replace(/^HTTP\s+\d{3}(?:\s+[^:]+)?\s*:?\s*/i, '').trim();
    if (cleaned && !/<(?:html|!doctype|script)\b/i.test(cleaned)) return cleaned;
  }
  if (/failed to parse response|internal server error|stack trace/i.test(message)) {
    return "We couldn't complete that request. Please try again shortly.";
  }
  const cleanedMessage = message
    .replace(/\bHTTP\s+\d{3}\b/gi, '')
    .replace(/\b(?:statusCode|status code)\s*[:=]?\s*\d{3}\b/gi, '')
    .trim();
  return cleanedMessage || 'Something went wrong. Please try again.';
}
function isUnauthorizedApiError(error: unknown) {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 401;
}
function isForbiddenApiError(error: unknown) {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 403;
}
function isExpiredPinApiError(error: unknown) {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 410;
}
function isProtectedAdminQuery(queryKey: readonly unknown[]) {
  const path = queryKey[0];
  return typeof path === 'string'
    && path.startsWith('/api/admin/')
    && path !== '/api/admin/session'
    && path !== '/api/admin/login-options';
}
function clearAdminQueryCache(queryClient: QueryClient) {
  queryClient.removeQueries({
    predicate: ({ queryKey }) => typeof queryKey[0] === 'string' && queryKey[0].startsWith('/api/admin/'),
  });
}
function FeedbackRefreshButton({
  onRefresh,
  isFetching = false,
  label = 'Refresh',
  workingLabel = 'Refreshing…',
  successLabel = 'Updated',
  failureLabel = 'Refresh failed',
  className = 'btn-quiet',
  testId,
}: {
  onRefresh: () => unknown | Promise<unknown>;
  isFetching?: boolean;
  label?: string;
  workingLabel?: string;
  successLabel?: string;
  failureLabel?: string;
  className?: string;
  testId?: string;
}) {
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<'success' | 'error' | null>(null);
  const feedbackTimer = useRef<number | null>(null);
  useEffect(() => () => {
    if (feedbackTimer.current !== null) window.clearTimeout(feedbackTimer.current);
  }, []);
  const busy = pending || isFetching;
  const run = async () => {
    if (busy) return;
    setPending(true);
    setFeedback(null);
    const startedAt = Date.now();
    let failed = false;
    try {
      const result = await onRefresh();
      failed = Boolean(
        result
        && typeof result === 'object'
        && 'isError' in result
        && result.isError,
      );
    } catch {
      failed = true;
    }
    const remaining = Math.max(0, 400 - (Date.now() - startedAt));
    if (remaining) await new Promise<void>((resolve) => window.setTimeout(resolve, remaining));
    setPending(false);
    setFeedback(failed ? 'error' : 'success');
    if (feedbackTimer.current !== null) window.clearTimeout(feedbackTimer.current);
    feedbackTimer.current = window.setTimeout(() => setFeedback(null), 2200);
  };
  const buttonLabel = busy ? workingLabel : feedback === 'success' ? successLabel : feedback === 'error' ? failureLabel : label;
  return <button
    type="button"
    className={className}
    onClick={() => void run()}
    disabled={busy}
    aria-busy={busy}
    aria-label={buttonLabel}
    data-testid={testId}
  >
    <RefreshCw size={14} className={busy ? 'spin' : undefined} aria-hidden="true"/>
    <span aria-live="polite">{buttonLabel}</span>
  </button>;
}

function LoadError({ retry, message }: { retry: () => unknown | Promise<unknown>; message?: string }) {
  return <LocalizedTree><div className="error-box" role="alert" data-testid="state-error">{message || 'We could not load this right now.'} <FeedbackRefreshButton
    className="inline-retry"
    onRefresh={retry}
    label="Try again"
    workingLabel="Retrying…"
    successLabel="Updated"
    failureLabel="Retry failed"
    testId="button-retry"
  /></div></LocalizedTree>;
}
function Captcha({ image, onRefresh, disabled }: { image?: string; onRefresh: () => void; disabled?: boolean }) {
  const { t } = useLanguage();
  return <LocalizedTree><div className="captcha-line">
    <div className="captcha-image" data-testid="captcha-image">{image ? <img src={image} alt={t(ENGLISH_MESSAGES.publicCaptchaAlt)}/> : <span>{t(ENGLISH_MESSAGES.publicCaptchaLoading)}</span>}</div>
    <button type="button" className="captcha-refresh" onClick={onRefresh} disabled={disabled} aria-busy={disabled} aria-label={t(ENGLISH_MESSAGES.publicCaptchaRefresh)} data-testid="button-refresh-captcha"><RefreshCw size={16} className={disabled?'spin':undefined}/></button>
  </div></LocalizedTree>;
}

function GooglePlayMark() {
  return <svg className="google-play-mark" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#34A853" d="M3.6 2.1c-.5-.1-.9.3-.9.9v18c0 .6.4 1 .9.9l9-9.9z"/>
    <path fill="#4285F4" d="m3.6 2.1 11.1 6.1-4.2 3.8z"/>
    <path fill="#FBBC04" d="m10.5 12 4.2-3.8 5.8 3.2c.8.4.8 1.1 0 1.5l-5.8 3.2z"/>
    <path fill="#EA4335" d="m3.6 21.9 11.1-6.1-4.2-3.8z"/>
  </svg>;
}

function WhatsAppMark() {
  return <svg className="whatsapp-mark" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="currentColor" d="M12 2a9.7 9.7 0 0 0-8.3 14.7L2.5 22l5.5-1.2A9.8 9.8 0 1 0 12 2Z"/>
    <path fill="#fff" d="M17.6 14.5c-.3-.2-1.6-.8-1.9-.9-.3-.1-.5-.2-.7.2l-.8 1c-.2.2-.3.2-.6.1-1.6-.8-2.7-1.5-3.7-3.3-.3-.5.3-.5.8-1.4.1-.2.1-.4 0-.6l-.9-2.1c-.2-.5-.5-.4-.7-.4h-.6c-.2 0-.6.1-.9.4-.3.3-1.1 1-1.1 2.5s1.1 2.9 1.3 3.1c.2.2 2.2 3.4 5.4 4.7.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.7-.7 1.9-1.4.2-.7.2-1.3.2-1.4-.1-.2-.3-.3-.7-.5Z"/>
  </svg>;
}

function Home() {
  const { t, language } = useLanguage();
  const cfg = useGetPublicConfig();
  const impact = useGetPublicImpactStats({
    query: {
      queryKey: getGetPublicImpactStatsQueryKey(),
      staleTime: 60_000,
    },
  });
  const trackContact = useRecordContactClick();
  useHealthCheck();
  usePageMeta(
    ENGLISH_MESSAGES.publicSeoHomeTitle,
    ENGLISH_MESSAGES.publicSeoHomeDescription,
    false,
    cfg.data?.siteUrl,
  );
  const [showBackToTop,setShowBackToTop] = useState(false);
  useEffect(() => {
    const update = () => setShowBackToTop(window.scrollY > 420);
    update();
    window.addEventListener('scroll',update,{passive:true});
    return () => window.removeEventListener('scroll',update);
  },[]);
  useEffect(() => {
    if (window.location.hash !== '#how') return;
    const frame = window.requestAnimationFrame(scrollToHowSection);
    return () => window.cancelAnimationFrame(frame);
  },[]);
  const fee=cfg.data?.downloadFeeUsd;
  const publishing=cfg.data?.playStoreOfferUsd;
  const publishingContact=cfg.data?.contacts.find(contact=>contact.category==='playstore_publishing');
  const estimateMinutes=cfg.data?.buildEstimateMinutes ?? 60;
  const estimateCopy=cfg.data?.buildEstimateSource==='recent_successes'
    ? t(ENGLISH_MESSAGES.recentBuildEstimate).replace('{minutes}',String(estimateMinutes))
    : cfg.data?.buildEstimateSource==='github_unavailable'
      ? t(ENGLISH_MESSAGES.unavailableBuildEstimate).replace('{minutes}',String(estimateMinutes))
      : t(ENGLISH_MESSAGES.fallbackBuildEstimate).replace('{minutes}',String(estimateMinutes));
  const localizedEstimate = estimateCopy;
  const price = (amount: number) => new Intl.NumberFormat(language, {
    style: 'currency',
    currency: 'USD',
  }).format(amount);
  const faq=[
    [t(ENGLISH_MESSAGES.faqBuildTimeQuestion),t(ENGLISH_MESSAGES.faqBuildEstimateAnswer).replace('{estimate}',localizedEstimate)],
    [t(ENGLISH_MESSAGES.faqTrackBuildQuestion),t(ENGLISH_MESSAGES.faqTrackBuildAnswer)],
    [t(ENGLISH_MESSAGES.faqHideBannerQuestion),t(ENGLISH_MESSAGES.faqHideBannerAnswer)],
    [t(ENGLISH_MESSAGES.faqTranslateWebsiteQuestion),t(ENGLISH_MESSAGES.faqTranslateWebsiteAnswer)],
    [t(ENGLISH_MESSAGES.faqDownloadCostQuestion),fee===undefined?t(ENGLISH_MESSAGES.faqDownloadFeeUnknown):fee>0?t(ENGLISH_MESSAGES.faqDownloadFeePaid).replace('{price}',price(fee)):t(ENGLISH_MESSAGES.faqDownloadFeeFree)],
    [t(ENGLISH_MESSAGES.faqGooglePlayQuestion),t(ENGLISH_MESSAGES.faqGooglePlayPrefix)+(publishing===undefined?t(ENGLISH_MESSAGES.faqGooglePlayUnknown):publishing>0?t(ENGLISH_MESSAGES.faqGooglePlayPaid).replace('{price}',price(publishing)):t(ENGLISH_MESSAGES.faqGooglePlayUnknown))+t(ENGLISH_MESSAGES.faqGooglePlaySuffix)],
    [t(ENGLISH_MESSAGES.faqAccountQuestion),t(ENGLISH_MESSAGES.faqAccountAnswer)],
  ];
  return <PublicFrame ads>
    <PublicTag tagId={cfg.data?.googleTagId}/>
    <main>
      <section className="playstore-promo shell" aria-labelledby="playstore-promo-heading" data-testid="playstore-promo">
        <div className="playstore-promo-icon"><GooglePlayMark/></div>
        <div className="playstore-promo-copy">
          <div className="eyebrow">OPTIONAL GOOGLE PLAY PUBLISHING SERVICE</div>
          <h2 id="playstore-promo-heading">Publish your app on Google Play</h2>
          <p>We offer an optional service to help publish your app on Google Play. Contact our team to get started. Google sets the account requirements and makes the final approval decision.</p>
        </div>
        <div className="playstore-promo-price">
          <span>Current offer</span>
        <strong data-testid="text-playstore-offer-price">{publishing!==undefined&&publishing>0?price(publishing):'Price on request'}</strong>
        </div>
        <div className="playstore-promo-actions">
          {publishingContact&&<a className="btn-quiet playstore-whatsapp-link" href={`https://wa.me/${publishingContact.phoneNumber.replace(/\D/g,'')}?text=${encodeURIComponent(formatContactMessage(publishingContact.messageTemplate,{fallback:'Hello, I would like to learn more about Google Play publishing through WebToApp Cloud. I have not submitted a build yet.'}))}`} onClick={()=>trackContact.mutate({data:{category:publishingContact.category}})} target="_blank" rel="noreferrer noopener" aria-label="Contact us on WhatsApp about Google Play publishing" data-testid="link-playstore-inquiry"><WhatsAppMark/> Contact for publishing <ExternalLink size={13}/></a>}
          <BuildStartAction className="btn-primary" testId="link-promo-create">Create your app <ArrowRight size={15}/></BuildStartAction>
        </div>
      </section>
      <section className="hero shell">
        <div className="hero-copy page-enter">
          <div className="eyebrow"><span className="eyebrow-dot"/> YOUR WEBSITE, READY FOR ANDROID</div>
          <h1>Turn your website<br/><em>into an Android app.</em></h1>
          <p className="hero-text">Enter your website URL, choose an app name and theme, and request an Android APK. No account or email needed—save your PIN to track the build and download it when it’s ready.</p>
          <div className="hero-actions">
            <BuildStartAction className="btn-primary" testId="link-create-app">Make my app <ArrowRight size={17}/></BuildStartAction>
            <a href="/status" className="btn-quiet" data-testid="link-check-status">I have a PIN <ArrowRight size={16}/></a>
          </div>
          {cfg.data&&cfg.data.buildEstimateMinutes>0&&<div className="hero-meta-notes"><p className="fee-note build-time-note" data-testid="text-build-estimate"><Clock size={15}/> {estimateCopy} {t(ENGLISH_MESSAGES.homeBuildEstimateSuffix)}</p></div>}
        </div>
        <div className="hero-art page-enter delay-2" aria-label="Cloud phone illustration">
          <div className="art-sun"/><div className="art-cloud cloud-drift"><Cloud size={158} strokeWidth={1.3}/><span>your site</span></div>
          <div className="art-path path-a"/><div className="art-path path-b"/>
          <div className="art-phone"><div className="phone-speaker"/><div className="phone-screen"><div className="screen-top"><span/><span/></div><div className="screen-cloud"><Cloud size={38}/></div><div className="screen-lines"><i/><i/><i/></div><div className="screen-action"/></div></div>
          <div className="art-stamp"><Check size={16}/><span>PIN protected</span></div>
          <div className="art-caption">From browser<br/>to pocket.</div>
        </div>
      </section>
      <section className="public-activity shell" aria-labelledby="public-activity-heading" data-testid="public-activity">
        <div className="public-activity-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot"/> OPEN SERVICE ACTIVITY</div>
            <h2 id="public-activity-heading">Real work, <em>made visible.</em></h2>
            <p>A clear look at how businesses are using WebToApp Cloud.</p>
          </div>
          <span className="activity-period"><Clock size={14}/>{impact.data ? t(ENGLISH_MESSAGES.homeActivityLastDays).replace('{days}',String(impact.data.windowDays)) : t(ENGLISH_MESSAGES.homeActivityRecent)}</span>
        </div>
        {impact.isLoading ? (
          <div className="activity-skeleton" role="status" aria-label="Loading public activity">
            <span className="activity-skeleton-lead"/>
            <div>{[0, 1, 2, 3].map((item) => <span key={item}/>)}</div>
          </div>
        ) : impact.isError || !impact.data ? (
          <div className="activity-error" role="alert" data-testid="state-public-activity-error">
            <div>
              <strong>Activity is temporarily unavailable.</strong>
              <p>The rest of the site is ready to use. Please try again in a moment.</p>
            </div>
            <FeedbackRefreshButton
              className="activity-retry"
              onRefresh={() => impact.refetch()}
              isFetching={impact.isFetching}
              label={t(ENGLISH_MESSAGES.homeActivityRetryButton)}
              workingLabel={t(ENGLISH_MESSAGES.homeActivityRetrying)}
              successLabel={t(ENGLISH_MESSAGES.homeActivityLoaded)}
              failureLabel={t(ENGLISH_MESSAGES.homeActivityRetryFailed)}
              testId="button-retry-public-activity"
            />
          </div>
        ) : (
          <>
            <div className="activity-metrics" data-testid="public-activity-metrics">
              <article className="activity-primary-metric">
                <span className="activity-metric-label"><Globe2 size={15}/> Unique visitors</span>
                <strong data-testid="text-activity-visitors">{impact.data.visitors.toLocaleString('en-US')}</strong>
                <small>Privacy-safe estimate</small>
              </article>
              <div className="activity-secondary-metrics">
                <article>
                  <span className="activity-metric-label"><ArrowRight size={14}/> App requests</span>
                  <strong data-testid="text-activity-requests">{impact.data.appRequests.toLocaleString('en-US')}</strong>
                  <small>Builds requested</small>
                </article>
                <article>
                  <span className="activity-metric-label"><Check size={14}/> Successful builds</span>
                  <strong data-testid="text-activity-builds">{impact.data.successfulBuilds.toLocaleString('en-US')}</strong>
                  <small>Android apps built</small>
                </article>
                <article>
                  <span className="activity-metric-label"><ArrowDownToLine size={14}/> APK downloads</span>
                  <strong data-testid="text-activity-apk-downloads">{impact.data.apkDownloads.toLocaleString('en-US')}</strong>
                  <small>Install-ready app files</small>
                </article>
                <article>
                  <span className="activity-metric-label"><UploadCloud size={14}/> Play Store packages</span>
                  <strong data-testid="text-activity-playstore-zips">{impact.data.playStoreZipDownloads.toLocaleString('en-US')}</strong>
                  <small>ZIP packages downloaded</small>
                </article>
              </div>
            </div>
            <div className="activity-footnote">
              <span>{t(ENGLISH_MESSAGES.homeActivityFootnote).replace('{days}',String(impact.data.windowDays)).replace('{date}',new Date(impact.data.trackingSince).toLocaleDateString(language, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }))}</span>
              <span>A downloaded Play Store package is not proof of submission, approval, or publication on Google Play.</span>
            </div>
          </>
        )}
      </section>
      <HomeReviews/>
      <section className="proof-strip shell"><div><strong>01</strong><span>No account needed</span></div><div><strong>02</strong><span>Private build PIN</span></div><div><strong>03</strong><span>Your website stays yours</span></div></section>
      <section id="how" className="how-section shell">
        <div className="section-heading"><div><div className="eyebrow">A SMALL, CLEAR PROCESS</div><h2>Three steps.<br/><em>Then it’s yours.</em></h2></div><p>We keep the process straightforward, so you can get back to the work of running your business.</p></div>
        <div className="steps-grid">
          <article className="step-card"><span className="step-index">01 / DETAILS</span><div className="step-icon"><Globe2/></div><h3>Start with your website</h3><p>Share your URL, choose an app name and color, and add an optional logo.</p></article>
          <article className="step-card step-featured"><span className="step-index">02 / BUILD</span><div className="step-icon"><Cloud/></div><h3>We prepare the app</h3><p>Keep your unique PIN. Use it whenever you want to revisit the build status.</p></article>
          <article className="step-card"><span className="step-index">03 / LAUNCH</span><div className="step-icon"><Smartphone/></div><h3>Install and share</h3><p>When it’s ready, unlock the download and install your Android app on a device.</p></article>
        </div>
      </section>
      <section className="site-value-section shell" aria-labelledby="site-value-heading">
        <div className="site-value-intro">
          <div className="eyebrow"><span className="eyebrow-dot"/> WHAT THE APP PACKAGE DOES</div>
          <h2 id="site-value-heading">Your website, packaged for Android—not re-created.</h2>
          <p>WebToApp Cloud builds an Android package that displays the website you provide. Your website remains the source of its pages, products, services, and updates.</p>
        </div>
        <div className="site-value-grid">
          <article>
            <span className="site-value-number">01 / BRANDING</span>
            <h3>Choose how the app is presented</h3>
            <p>Set an app name, select a theme, and add a logo so the package reflects your business.</p>
          </article>
          <article>
            <span className="site-value-number">02 / WEBSITE</span>
            <h3>Your website stays unchanged</h3>
            <p>The Android wrapper uses English for its built-in controls. Your pages, content, and website language continue to come from your site.</p>
          </article>
          <article>
            <span className="site-value-number">03 / CONNECTIVITY</span>
            <h3>Your site still does the work</h3>
            <p>Website features and content depend on the site you provide and its internet connection. Offline behavior is not guaranteed.</p>
          </article>
          <article>
            <span className="site-value-number">04 / GOOGLE PLAY</span>
            <h3>Publishing is a separate step</h3>
            <p>An installable APK build is separate from optional Google Play packaging. Google sets its requirements and decides whether to approve an app.</p>
          </article>
        </div>
        <a href="/about" className="site-value-link" data-testid="link-home-about">Learn about WebToApp Cloud <ArrowRight size={15}/></a>
      </section>
      <section className="trust-band"><div className="shell trust-inner"><div className="trust-icon"><LockKeyhole/></div><div><div className="eyebrow">NO INBOX REQUIRED</div><h2>Your PIN is your key.</h2><p>We don’t ask customers to create an account or provide an email address. Save your PIN somewhere safe—it’s how you return to this build.</p></div><a href="/status" className="btn-quiet" data-testid="link-return-to-build">{t(ENGLISH_MESSAGES.returnToBuild)} <ArrowRight size={16}/></a></div></section>
      <section className="tutorial-section shell" aria-labelledby="tutorial-heading">
        <div className="tutorial-copy"><div className="eyebrow">SEE THE FLOW BEFORE YOU START</div><h2 id="tutorial-heading">{cfg.data?.demoVideoTitle||'What to have ready before you build'}</h2><p>From the first website details to a ready-to-install Android package, here is what to expect at each step.</p><div className="tutorial-facts"><span><Check size={15}/> Keep your PIN private</span><span><Check size={15}/> Build records retained for 73 hours</span></div></div>
        <div className="video-frame">{cfg.isLoading?<div className="video-skeleton" aria-label="Loading tutorial"/>:cfg.data?.demoVideoEmbedUrl?<><iframe src={cfg.data.demoVideoEmbedUrl} title={cfg.data.demoVideoTitle||'WebToApp Cloud tutorial'} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/><div className="video-media-caption"><div><span>VIDEO WALKTHROUGH</span><b>{cfg.data.demoVideoTitle||'A quick look at the build process'}</b></div><a href={cfg.data.demoVideoEmbedUrl} target="_blank" rel="noopener noreferrer">Open tutorial <ExternalLink size={13}/></a></div></>:<div className="video-empty"><span><Check size={23}/></span><b>Have the key details ready</b><small>Your website URL and app name are required. A logo is optional; save the PIN shown after you submit.</small><BuildStartAction className="btn-quiet" testId="link-tutorial-create">Start a build <ArrowRight size={15}/></BuildStartAction></div>}</div>
      </section>
      <section className="faq-section shell"><div><div className="eyebrow">GOOD TO KNOW</div><h2>Clear answers.<br/><em>No fine print.</em></h2><p>Useful details before you send a request.</p></div><div className="faq-list">{faq.map(([question,answer],index)=><details key={question}><summary data-testid={`summary-faq-${index}`}>{question}<span>+</span></summary><p>{answer}</p></details>)}<p className="faq-more-links">Need more detail? <a href="/guides">Read the website-to-Android guide</a> or <a href="/faq">browse all FAQs</a>.</p></div></section>
      <AdPlacementBlock placement="content"/>
    </main>
    {showBackToTop&&<button type="button" className="back-to-top" onClick={()=>window.scrollTo({top:0,behavior:'smooth'})} aria-label="Back to top" title="Back to top" data-testid="button-back-to-top"><ArrowUp size={18}/></button>}
  </PublicFrame>;
}

function PublicAboutPage() {
  usePageMeta(
    'About WebToApp Cloud — Website to Android Service',
    'Learn how WebToApp Cloud packages an existing website as an Android app, what the build includes, and what to expect from Google Play publishing.',
  );
  return <AboutPage/>;
}

function RequestCooldownCard({
  eligibility,
  checking,
  onCheckAgain,
}: {
  eligibility: AppRequestEligibility;
  checking: boolean;
  onCheckAgain: () => void;
}) {
  const { t } = useLanguage();
  const remaining = useRetrySeconds(eligibility.retryAt);
  return <section className="request-cooldown-card card-surface" role="status" data-testid="request-cooldown">
    <span className="quick-icon"><Clock size={20}/></span>
    <h2>{t(ENGLISH_MESSAGES.cooldownTitle)}</h2>
    <p>{t(ENGLISH_MESSAGES.cooldownMessage).replace('{time}', formatCooldown(remaining))}</p>
    <small>{t(ENGLISH_MESSAGES.requestLimitPrivacyNotice)}</small>
    <button className="btn-primary" type="button" onClick={onCheckAgain} disabled={checking} data-testid="button-check-request-availability">
      <RefreshCw size={15}/> {checking ? t(ENGLISH_MESSAGES.checkingAvailability) : t(ENGLISH_MESSAGES.checkAvailability)}
    </button>
  </section>;
}

function CreatePage() {
  const [, navigate] = useLocation();
  const cfg = useGetPublicConfig();
  const { t } = useLanguage();
  usePageMeta(
    ENGLISH_MESSAGES.publicSeoCreateTitle,
    ENGLISH_MESSAGES.publicSeoCreateDescription,
    true,
    cfg.data?.siteUrl,
  );
  const cap = useCreateCaptcha();
  const eligibilityCheck = useCheckAppRequestEligibility();
  const upload = useRequestUploadUrl();
  const submit = useCreateAppRequest();
  const queryClient = useQueryClient();
   const [name,setName] = useState(''); const [url,setUrl] = useState(''); const [urlMode,setUrlMode] = useState<WebsiteAddressMode>('https'); const [urlError,setUrlError] = useState('');
  const [enablePullToRefresh,setEnablePullToRefresh] = useState<boolean|null>(null);
  const [enableBackToTop,setEnableBackToTop] = useState<boolean|null>(null);
  const [featureChoiceError,setFeatureChoiceError] = useState(false);
   const [themeId,setThemeId] = useState<ThemeId>('dark-luxury'); const [previewMode,setPreviewMode] = useState<'app'|'launcher'|'splash'>('app'); const [logoRatio,setLogoRatio] = useState<LogoRatio>('1:1');
   const [logo,setLogo] = useState(''); const [sourceLogoFile,setSourceLogoFile] = useState<File|null>(null); const [pendingLogo,setPendingLogo] = useState<File|null>(null); const [logoPreviewUrl,setLogoPreviewUrl] = useState('');
  const [logoProcessing,setLogoProcessing] = useState(false); const [logoUploadPending,setLogoUploadPending] = useState(false); const [logoUploadError,setLogoUploadError] = useState('');
  const logoInputRef=useRef<HTMLInputElement>(null);
  const deviceFingerprintRef=useRef<string|undefined>(undefined);
  const deviceFingerprintResolvedRef=useRef(false);
  const requestSubmissionInProgressRef=useRef(false);
  const captchaRequestedRef=useRef(false);
  const [requestEligibility,setRequestEligibility]=useState<AppRequestEligibility|null>(null);
  const [eligibilityLoading,setEligibilityLoading]=useState(true);
  const [eligibilityChecking,setEligibilityChecking]=useState(false);
  const [captchaAnswer,setCaptchaAnswer] = useState(''); const [complete,setComplete] = useState<{pin:string;expiresAt:string;createdAt:string;estimatedReadyAt:string|null;status:'queued'|'building'|'ready'|'failed';queueNumber:number|null;estimatedWaitMinutes:number|null}|null>(null); const [pinCopied,setPinCopied] = useState(false); const [estimateNow,setEstimateNow] = useState(Date.now());
  const redirectedToReadyBuildRef = useRef(false);
   const submittedBuildStatus = useGetCurrentAppStatus({
     query: {
       enabled: Boolean(complete && complete.status !== 'failed'),
       queryKey: getGetCurrentAppStatusQueryKey(),
       refetchInterval: (query) => {
         const status = query.state.data?.status;
         return !status || status === 'queued' || status === 'building' ? 10_000 : false;
       },
     },
   });
  useEffect(() => {
    if (!complete || submittedBuildStatus.data?.status !== 'ready' || redirectedToReadyBuildRef.current) return;
    redirectedToReadyBuildRef.current = true;
    try {
      window.sessionStorage.setItem(AUTO_OPEN_CURRENT_BUILD_KEY, '1');
    } catch {
      // Status access will fall back to the regular PIN form if storage is unavailable.
    }
    navigate('/status');
  }, [complete, submittedBuildStatus.data?.status, navigate]);
  useEffect(() => {
    const timer = window.setInterval(() => setEstimateNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const [requestSubmissionActive,setRequestSubmissionActive] = useState(false);
  const selectedTheme=themes.find(theme=>theme.id===themeId)??themes[0];
   const previewAppName=name.trim()||'Your app name';
   const previewWebsite=url.trim().replace(/^https?:\/\//i,'').replace(/\/+$/,'')||'yourwebsite.com';
  const selectedLogoPreset=logoRatioOptions.find((option)=>option.value===logoRatio)??logoRatioOptions[0];
  const logoPreviewScale=Math.min(112/selectedLogoPreset.width,112/selectedLogoPreset.height);
  const logoPreviewWidth=Math.round(selectedLogoPreset.width*logoPreviewScale);
  const logoPreviewHeight=Math.round(selectedLogoPreset.height*logoPreviewScale);
  const checkRequestAvailability = async (showPageLoading = true): Promise<AppRequestEligibility | null> => {
    if (showPageLoading) setEligibilityLoading(true);
    setEligibilityChecking(true);
    try {
      if (!deviceFingerprintResolvedRef.current) {
        deviceFingerprintRef.current = await createDeviceFingerprint();
        deviceFingerprintResolvedRef.current = true;
      }
      const fingerprint = deviceFingerprintRef.current;
      const result = await eligibilityCheck.mutateAsync({
        data: fingerprint ? { deviceFingerprint: fingerprint } : {},
      });
      setRequestEligibility(result);
      return result;
    } catch {
      setRequestEligibility(null);
      return null;
    } finally {
      if (showPageLoading) setEligibilityLoading(false);
      setEligibilityChecking(false);
    }
  };
  useEffect(() => { void checkRequestAvailability(); }, []);
  useEffect(() => {
    if (eligibilityLoading || requestEligibility?.allowed === false || captchaRequestedRef.current) return;
    captchaRequestedRef.current = true;
    cap.mutate();
  }, [eligibilityLoading, requestEligibility?.allowed]);
  useEffect(() => () => { if (logoPreviewUrl) URL.revokeObjectURL(logoPreviewUrl); }, [logoPreviewUrl]);
  const challenge = cap.data;
  const refresh = () => {setCaptchaAnswer(''); cap.mutate();};
  const prepareLogoPreview = async (file: File, ratio: LogoRatio) => {
    const prepared=await prepareLogoForRatio(file,ratio);
    if (prepared.size > 5 * 1024 * 1024) throw new Error('The prepared logo is too large. Choose a smaller image.');
    setLogo('');
    setPendingLogo(prepared);
    setLogoPreviewUrl(URL.createObjectURL(prepared));
  };
  const selectLogo = async (file?: File) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) {
      setLogoUploadError('Choose a PNG, JPG or WebP image under 5 MB.');
      return;
    }
    setLogoProcessing(true);
    setLogoUploadError('');
    try {
      await prepareLogoPreview(file,logoRatio);
      setSourceLogoFile(file);
    } catch (err) {
      setLogoUploadError(errorMessage(err));
    } finally {
      setLogoProcessing(false);
    }
  };
  const changeLogoRatio=async (ratio:LogoRatio)=>{
    if (ratio===logoRatio) return;
    const sourceFile=sourceLogoFile;
    const previousRatio=logoRatio;
    setLogoRatio(ratio);
    setLogoUploadError('');
    if (!sourceFile) return;
    setLogoProcessing(true);
    try {
      await prepareLogoPreview(sourceFile,ratio);
    } catch (err) {
      setLogoRatio(previousRatio);
      setLogoUploadError(errorMessage(err));
    } finally {
      setLogoProcessing(false);
    }
  };
  const removeLogo=()=>{
    setLogo('');
    setSourceLogoFile(null);
    setPendingLogo(null);
    setLogoPreviewUrl('');
    setLogoUploadError('');
    if (logoInputRef.current) logoInputRef.current.value='';
  };
  const updateWebsiteAddress = (value: string) => {
    const explicitScheme = value.trim().match(/^(https?):\/\//i)?.[1]?.toLowerCase();
    if (explicitScheme === 'http' || explicitScheme === 'https') {
      setUrlMode(explicitScheme);
    }
    setUrl(value);
    if (urlError) setUrlError('');
  };
  const normalizeWebsiteAddressOnBlur = () => {
    if (!url.trim()) return;
    try {
      setUrl(normalizeWebsiteAddress(url, urlMode));
      setUrlError('');
    } catch {
      // Keep incomplete input editable; submission shows the useful validation message.
    }
  };
  const selectWebsiteAddressMode = (mode: WebsiteAddressMode) => {
    setUrlMode(mode);
    setUrl((current) => current.replace(/^https?:\/\//i, ''));
    setUrlError('');
  };
  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (requestSubmissionInProgressRef.current || submit.isPending || logoProcessing || logoUploadPending || eligibilityChecking) return;
    if (enablePullToRefresh === null || enableBackToTop === null) {
      setFeatureChoiceError(true);
      return;
    }
    let cleanUrl: string;
    try {
      cleanUrl = normalizeWebsiteAddress(url, urlMode);
      setUrlError('');
    } catch (error) {
      setUrlError(error instanceof Error ? error.message : 'Enter a valid website address.');
      return;
    }
    requestSubmissionInProgressRef.current = true;
    setRequestSubmissionActive(true);
    const eligibility = await checkRequestAvailability(false);
    if (eligibility && !eligibility.allowed) {
      requestSubmissionInProgressRef.current = false;
      setRequestSubmissionActive(false);
      return;
    }
    if (!challenge) {
      requestSubmissionInProgressRef.current = false;
      setRequestSubmissionActive(false);
      return;
    }
    let logoObjectKey=logo||null;
    if (pendingLogo && !logoObjectKey) {
      setLogoUploadPending(true);
      setLogoUploadError('');
      try {
        const contentType=pendingLogo.type==='image/webp'?'image/webp':'image/png';
        let signed;
        try {
          signed = await upload.mutateAsync({data:{fileName:pendingLogo.name,contentType,sizeBytes:pendingLogo.size,purpose:'app_logo'}});
        } catch (error) {
          throw new Error(`Logo upload could not be prepared. Your app request has not been sent. ${errorMessage(error)}`);
        }
        let result: Response;
        try {
          const uploadTarget=new URL(signed.uploadUrl,import.meta.env.VITE_API_BASE_URL?.trim()||window.location.origin).toString();
          result = await fetch(uploadTarget,{method:'PUT',headers:{'Content-Type':contentType},body:pendingLogo});
        } catch (error) {
          throw new Error(`Logo storage could not be reached. Your app request has not been sent. ${errorMessage(error)}`);
        }
        if (!result.ok) throw new Error("We couldn't upload your logo. Your app request hasn't been sent; please try again.");
        logoObjectKey=signed.objectKey;
        setLogo(signed.objectKey);
        setPendingLogo(null);
      } catch (err) {
        setLogoUploadError(errorMessage(err));
        requestSubmissionInProgressRef.current = false;
        setRequestSubmissionActive(false);
        return;
      } finally {
        setLogoUploadPending(false);
      }
    }
     const input: AppRequestInput = {appName:name.trim(),websiteUrl:cleanUrl,themeColor:getBuildColor(themeId),logoObjectKey,logoRatio,enablePullToRefresh,enableBackToTop,selectedLanguages:['en'],defaultLanguage:'en',captchaId:challenge.id,captchaAnswer,...(deviceFingerprintRef.current?{deviceFingerprint:deviceFingerprintRef.current}:{})};
    setUrl(cleanUrl);
    submit.mutate(
      {data:input},
      {
        onSuccess: created => {
          requestSubmissionInProgressRef.current = false;
          setRequestSubmissionActive(false);
          queryClient.removeQueries({queryKey:getGetCurrentAppStatusQueryKey()});
          setComplete({
            pin: created.pin,
            expiresAt: created.expiresAt,
            createdAt: created.createdAt,
            estimatedReadyAt: created.estimatedReadyAt,
            status: created.status,
            queueNumber: created.queueNumber,
            estimatedWaitMinutes: created.estimatedWaitMinutes,
          });
        },
        onError: () => {
          requestSubmissionInProgressRef.current = false;
          setRequestSubmissionActive(false);
          void checkRequestAvailability(false);
        },
      },
    );
  };
  if (complete) {
    const liveStatus=submittedBuildStatus.data;
    const buildStatus=liveStatus?.status??complete.status;
    const isActive=buildStatus==='queued'||buildStatus==='building';
    const isReady=buildStatus==='ready';
    const isFailed=buildStatus==='failed';
    const queueNumber=liveStatus?.queueNumber??complete.queueNumber;
    const serverEstimateMinutes=liveStatus?.estimatedWaitMinutes??complete.estimatedWaitMinutes;
    const hasServerEstimate=typeof serverEstimateMinutes==='number'&&Number.isFinite(serverEstimateMinutes)&&serverEstimateMinutes>0;
    const estimatedMinutes=hasServerEstimate?Math.ceil(serverEstimateMinutes):null;
    const showQueueEstimate=buildStatus==='queued';
    const liveEstimatedReadyAt = buildStatus==='building'
      ? liveStatus?.estimatedReadyAt ?? (liveStatus?.githubBuildStartedAt
        ? new Date(Date.parse(liveStatus.githubBuildStartedAt)+(cfg.data?.buildEstimateMinutes??60)*60_000).toISOString()
        : null)
      : liveStatus?.estimatedReadyAt ?? complete.estimatedReadyAt;
    const liveEstimatedReadyAtMs = liveEstimatedReadyAt ? Date.parse(liveEstimatedReadyAt) : Number.NaN;
    const minutesUntilReady = Number.isFinite(liveEstimatedReadyAtMs)
      ? Math.max(0, Math.ceil((liveEstimatedReadyAtMs - estimateNow) / 60_000))
      : estimatedMinutes;
    const visibleEstimateMinutes = Math.max(
      1,
      Math.ceil(estimatedMinutes ?? cfg.data?.buildEstimateMinutes ?? 60),
    );
    const estimateBasis = cfg.data?.buildEstimateSource === 'recent_successes'
      ? `Based on ${cfg.data.buildEstimateSampleCount} recent build${cfg.data.buildEstimateSampleCount === 1 ? '' : 's'}.`
      : 'Using a fallback estimate.';
    const copyPin=async()=>{try{await navigator.clipboard.writeText(complete.pin);setPinCopied(true);window.setTimeout(()=>setPinCopied(false),2000);}catch{alert('Copy failed. Save the PIN manually.');}};
    const publishingContact=cfg.data?.contacts.find(contact=>contact.category==='playstore_publishing');
    const publishingMessage=formatContactMessage(publishingContact?.messageTemplate??'',{
      pin:complete.pin,
      appName:name.trim(),
      websiteUrl:url.trim(),
      fallback:`Hello, I would like help publishing ${name.trim()} on Google Play.`,
    });
    const publishingHref=publishingContact
      ? `https://wa.me/${publishingContact.phoneNumber.replace(/\D/g,'')}?text=${encodeURIComponent(publishingMessage)}`
      : null;
    return <PublicFrame><main className="form-wrap success-page-wrap shell page-enter"><div className="success-card card-surface">
      <div className="success-seal">{isReady?<Check size={28}/>:isFailed?<X size={24}/>:<Check size={28}/>}</div><div className="eyebrow">{isReady?'BUILD READY':isFailed?'BUILD FAILED':'BUILD STATUS'}</div><h1>{isReady?'Your app is ready.':isFailed?'Build failed.':buildStatus==='building'?'Your app is building.':'Your app is in the queue.'}</h1>
      <p>{isReady?'Opening your download page.':isFailed?'Save this PIN if you contact support.':'Save this PIN to track your build.'}</p>
      <div className="pin-reveal font-mono" data-testid="text-created-pin">{complete.pin}</div>
      <button className="copy-pin-button" type="button" onClick={copyPin} data-testid="button-copy-pin">{pinCopied?<Check size={14}/>:<Copy size={14}/>} {pinCopied?'PIN copied':'Copy PIN'}</button>
      <div className="success-expiry">PIN valid until {new Date(complete.expiresAt).toLocaleDateString()}</div>
      <div className={`build-guidance ${isActive?'queue-confirmation':''}`} data-testid="notice-build-estimate">
        {isReady
          ? <><Check size={17}/><div><b>APK ready</b><p>Opening download page…</p></div></>
          : isFailed
            ? <><Clock size={17}/><div><b>Build not completed</b><p>No payment is due. Contact support with your PIN.</p></div></>
            : buildStatus==='building'
              ? <><Clock size={17}/><div><b>{Number.isFinite(liveEstimatedReadyAtMs)&&liveEstimatedReadyAtMs<=estimateNow?'Still building · estimate passed.':Number.isFinite(liveEstimatedReadyAtMs)?`Estimated ready around ${new Date(liveEstimatedReadyAtMs).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})} · about ${minutesUntilReady} min left`:'Build in progress'}</b><p>{Number.isFinite(liveEstimatedReadyAtMs)&&liveEstimatedReadyAtMs>estimateNow?`${estimateBasis} Updates automatically.`:`Typical build: about ${visibleEstimateMinutes} min. Updates automatically.`}</p></div></>
              : showQueueEstimate
                ? <><div className="queue-position-callout"><span>QUEUE</span><strong>{queueNumber===null?'…':`#${queueNumber}`}</strong></div><div className="queue-estimate-copy"><b>{Number.isFinite(liveEstimatedReadyAtMs)&&minutesUntilReady!==null&&liveEstimatedReadyAtMs>estimateNow?`Ready around ${new Date(liveEstimatedReadyAtMs).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})} · ~${minutesUntilReady} min` : hasServerEstimate?`Estimated wait: ~${estimatedMinutes} min`:`Typical build: ~${visibleEstimateMinutes} min`}</b><p>{hasServerEstimate?'Estimate includes the current queue.':'Queue wait may add time.'} {estimateBasis}</p></div></>
                : <><RefreshCw size={17} className="spin"/><div><b>Checking build status</b><p>Updates automatically.</p></div></>}
      </div>
      {isActive&&<div className="github-step-progress created-build-progress" data-testid="created-build-progress" aria-live="polite">
        <div className="github-step-progress-heading"><b>{liveStatus?.githubProgress?.runStatus==='queued'?'Waiting to start':buildStatus==='building'?'Live build progress':'Build status'}</b><span>{liveStatus?.githubProgress&&liveStatus.githubProgress.totalSteps>0?`${liveStatus.githubProgress.completedSteps} / ${liveStatus.githubProgress.totalSteps} steps`:liveStatus?.status??'Checking'}</span></div>
        {liveStatus?.githubProgress&&liveStatus.githubProgress.totalSteps>0&&<div className="github-step-progress-track" role="progressbar" aria-label="Build steps completed" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100,Math.round(liveStatus.githubProgress.completedSteps/liveStatus.githubProgress.totalSteps*100))}><span style={{width:`${Math.min(100,Math.round(liveStatus.githubProgress.completedSteps/liveStatus.githubProgress.totalSteps*100))}%`}}/></div>}
        <p>{liveStatus?.githubProgress?.currentStep?`Step: ${liveStatus.githubProgress.currentStep}`:liveStatus?.githubProgress?.runStatus==='queued'?'Waiting to start.':'Updates automatically.'}</p>
        {liveStatus?.githubBuildStartedAt&&<small>Started {new Date(liveStatus.githubBuildStartedAt).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})}.</small>}
        <small>Steps show tasks, not time remaining.</small>
      </div>}
      {isActive&&<ApkBuildActivity
        status={buildStatus==='queued'?'queued':'building'}
        estimateMinutes={cfg.data?.buildEstimateMinutes??60}
        estimateSource={cfg.data?.buildEstimateSource}
        startedAt={liveStatus?.githubBuildStartedAt}
        runnerPending={liveStatus?.githubProgress?.runStatus==='queued'}
        now={estimateNow}
        queuePosition={buildStatus==='queued'?queueNumber:null}
      />}
      <p className="playstore-retention-copy">Profile and settings are kept for 14 days. Play Store builds renew this period. PIN access expires separately.</p>
      <div className="success-actions">
        {publishingHref&&<a className="btn-quiet playstore-publishing-cta" href={publishingHref} target="_blank" rel="noreferrer noopener" data-testid="link-created-playstore-contact"><GooglePlayMark/><WhatsAppMark/> Google Play publishing <ExternalLink size={14}/></a>}
        <Link className="btn-primary" href="/status" data-testid="link-view-status">Track build <ArrowRight size={16}/></Link>
      </div>
      {buildStatus==='ready'&&(liveStatus?.downloadCount??0)>0&&<ReviewLinkPrompt pin={complete.pin}/>}
      <Link href="/" className="back-link" data-testid="link-home">Home</Link>
    </div></main></PublicFrame>;
  }
  if (eligibilityLoading) {
    return <PublicFrame><main className="form-wrap shell page-enter"><div className="request-cooldown-card card-surface" role="status" data-testid="request-availability-loading"><span className="quick-icon"><RefreshCw size={18}/></span><p>{t(ENGLISH_MESSAGES.checkingAvailability)}</p></div></main></PublicFrame>;
  }
  if (requestEligibility && !requestEligibility.allowed) {
    return <PublicFrame><main className="form-wrap shell page-enter"><RequestCooldownCard eligibility={requestEligibility} checking={eligibilityChecking} onCheckAgain={()=>void checkRequestAvailability()}/></main></PublicFrame>;
  }
  return <PublicFrame><PublicTag tagId={cfg.data?.googleTagId}/><main className="form-wrap create-form-wrap shell page-enter"><div className="form-intro"><Link href="/" className="back-link page-home-link" data-testid="link-back-home"><ArrowLeft size={16}/> Back to home</Link><div className="eyebrow">NEW ANDROID BUILD</div><h1>Let’s make it <em>yours.</em></h1><p>Start with the website you already have. No account, no email—just the details we need.</p></div><div className="create-layout"><div className="create-form-column">
    <form className="builder-form card-surface" onSubmit={onSubmit} data-testid="form-create-app">
      <div className="form-step-title"><span>01</span><div><b>App details</b><small>The name and website customers know</small></div></div>
      <div className="field-grid mobile-stack">
        <label><span className="label">App name</span><input className="field" data-testid="input-app-name" value={name} onChange={e=>setName(e.target.value)} required minLength={2} maxLength={60} placeholder="e.g. Northside Bakery"/></label>
           <fieldset className="website-address-field">
             <legend className="label">Website address</legend>
             <div className="website-address-modes" role="radiogroup" aria-label="Website address type">
               <label className={urlMode==='https'?'selected':''}><input type="radio" name="website-address-mode" value="https" checked={urlMode==='https'} onChange={()=>selectWebsiteAddressMode('https')} data-testid="radio-url-https"/><span>HTTPS</span><small>Recommended</small></label>
               <label className={urlMode==='http'?'selected':''}><input type="radio" name="website-address-mode" value="http" checked={urlMode==='http'} onChange={()=>selectWebsiteAddressMode('http')} data-testid="radio-url-http"/><span>HTTP</span></label>
               <label className={urlMode==='ip'?'selected':''}><input type="radio" name="website-address-mode" value="ip" checked={urlMode==='ip'} onChange={()=>selectWebsiteAddressMode('ip')} data-testid="radio-url-ip"/><span>IP address</span></label>
             </div>
             <input
               className="field"
               data-testid="input-website-url"
               value={url}
                onChange={e=>updateWebsiteAddress(e.target.value)}
                onBlur={normalizeWebsiteAddressOnBlur}
               required
               type="text"
               inputMode="url"
               autoCapitalize="none"
               spellCheck={false}
               aria-invalid={Boolean(urlError)}
               aria-describedby={urlError ? 'website-address-help website-address-error' : 'website-address-help'}
               placeholder={urlMode==='ip'?t(ENGLISH_MESSAGES.ipAddressPlaceholder):t(ENGLISH_MESSAGES.websiteAddressPlaceholder)}
             />
             <small id="website-address-help" className="website-address-help">
               {urlMode==='ip'
                 ? t(ENGLISH_MESSAGES.ipAddressHelp)
                 : t(ENGLISH_MESSAGES.websiteAddressHelp)}
             </small>
             {urlError&&<small id="website-address-error" className="website-address-error" role="alert">{urlError}</small>}
           </fieldset>
      </div>
      <fieldset className={`website-feature-options ${featureChoiceError?'has-error':''}`} aria-invalid={featureChoiceError} aria-describedby={featureChoiceError?'website-feature-intro website-feature-error':'website-feature-intro'}>
        <legend className="label">{t(ENGLISH_MESSAGES.websiteFeatureOptions)}</legend>
        <small id="website-feature-intro" className="field-help">{t(ENGLISH_MESSAGES.websiteFeatureOptionsHelp)}</small>
        <small className="website-feature-detection">{t(ENGLISH_MESSAGES.websiteFeatureDetectionNotice)}</small>
        {([
          {
            id: 'pull-to-refresh',
            title: ENGLISH_MESSAGES.pullToRefresh,
            help: ENGLISH_MESSAGES.pullToRefreshHelp,
            value: enablePullToRefresh,
            setValue: setEnablePullToRefresh,
          },
          {
            id: 'back-to-top',
            title: ENGLISH_MESSAGES.backToTop,
            help: ENGLISH_MESSAGES.backToTopHelp,
            value: enableBackToTop,
            setValue: setEnableBackToTop,
          },
        ] as const).map((feature) => (
          <fieldset className="website-feature-choice" key={feature.id} aria-invalid={featureChoiceError && feature.value === null}>
            <legend>{t(feature.title)}</legend>
            <p>{t(feature.help)}</p>
            <div className="website-feature-options" role="radiogroup" aria-label={t(feature.title)}>
              {[true, false].map((value) => (
                <label className={feature.value === value ? 'selected' : ''} key={String(value)}>
                  <input
                    type="radio"
                    name={`website-feature-${feature.id}`}
                    value={String(value)}
                    checked={feature.value === value}
                    onChange={() => {
                      feature.setValue(value);
                      if (
                        (feature.id === 'pull-to-refresh' ? value : enablePullToRefresh) !== null &&
                        (feature.id === 'back-to-top' ? value : enableBackToTop) !== null
                      ) setFeatureChoiceError(false);
                    }}
                    data-testid={`radio-${feature.id}-${value ? 'yes' : 'no'}`}
                  />
                  <span>{t(value ? ENGLISH_MESSAGES.yes : ENGLISH_MESSAGES.no)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        {featureChoiceError&&<small id="website-feature-error" className="website-feature-error" role="alert" data-testid="website-feature-error">{t(ENGLISH_MESSAGES.featureChoiceRequired)}</small>}
      </fieldset>
    <fieldset className="theme-picker"><legend className="label">Choose an app theme</legend><div className="theme-options">{themes.map((theme)=><label className={`theme-option ${themeId===theme.id?'selected':''}`} key={theme.id} data-testid={`option-theme-${theme.id}`}><input type="radio" name="app-theme" value={theme.id} checked={themeId===theme.id} onChange={()=>setThemeId(theme.id)}/><span className="theme-swatches" style={{background:theme.colors.bg}}><i style={{background:theme.colors.accent}}/><i style={{background:theme.colors.text}}/></span><b>{theme.name}</b></label>)}</div>
         <div className="theme-preview-heading"><b>Theme preview</b><small>See how your selected theme looks on the app screen, icon, and splash screen.</small></div>
         <div className="theme-live-preview" data-testid="theme-live-preview" data-theme-id={selectedTheme.id} aria-live="polite">
           <div className="theme-preview-modes" role="group" aria-label="Choose a theme preview">
             <button type="button" className="theme-preview-mode" aria-pressed={previewMode==='app'} onClick={()=>setPreviewMode('app')} data-testid="button-preview-app">App screen</button>
             <button type="button" className="theme-preview-mode" aria-pressed={previewMode==='launcher'} onClick={()=>setPreviewMode('launcher')} data-testid="button-preview-launcher">Launcher icon</button>
             <button type="button" className="theme-preview-mode" aria-pressed={previewMode==='splash'} onClick={()=>setPreviewMode('splash')} data-testid="button-preview-splash">Splash screen</button>
           </div>
           <div className="theme-preview-body">
             <div className="theme-preview-device" aria-label={t(ENGLISH_MESSAGES.themePreviewAlt).replace('{theme}',t(selectedTheme.name))}>
               <div className="theme-preview-screen" data-testid="theme-phone-screen" data-theme-id={selectedTheme.id} data-preview-mode={previewMode} style={{backgroundColor:selectedTheme.colors.bg,color:selectedTheme.colors.text}}>
                 <div className="theme-preview-statusbar"><span>9:41</span><span aria-hidden="true">● ▮ ▰</span></div>
                 {previewMode==='app'&&<div className="theme-preview-app-content">
                   <span className="theme-preview-overline">YOUR WEBSITE</span>
                   <div className="theme-preview-web-card" style={{borderColor:selectedTheme.colors.accent}}>
                     <b>{previewAppName}</b><small>{previewWebsite}</small>
                     <span className="theme-preview-lines"><i/><i/><i/></span>
                   </div>
                   <span className="theme-preview-open" style={{backgroundColor:selectedTheme.colors.accent}}>Open app</span>
                 </div>}
                 {previewMode==='launcher'&&<div className="theme-preview-launcher">
                   <div className="theme-preview-launcher-icon" style={{backgroundColor:selectedTheme.colors.accent}}>
                     {logoPreviewUrl?<img src={logoPreviewUrl} alt="" />:<b>{previewAppName.slice(0,1).toUpperCase()}</b>}
                   </div>
                   <b className="theme-preview-launcher-name">{previewAppName}</b>
                   <div className="theme-preview-dock"><i/><i/><i/><i/></div>
                 </div>}
                 {previewMode==='splash'&&<div className="theme-preview-splash">
                   <div className="theme-preview-splash-brand">
                     {logoPreviewUrl?<img src={logoPreviewUrl} alt="" />:<span style={{backgroundColor:selectedTheme.colors.accent}}>{previewAppName.slice(0,1).toUpperCase()}</span>}
                     <b>{previewAppName}</b>
                     <small>Build · Convert · Launch</small>
                   </div>
                   <i className="theme-preview-splash-line" style={{backgroundColor:selectedTheme.colors.accent}}/>
                 </div>}
                 <div className="theme-preview-homebar"/>
               </div>
             </div>
             <div className="theme-preview-caption">
               <b>{selectedTheme.name}</b>
               <small>{previewMode==='app'?'Selected app theme':previewMode==='launcher'?'Home screen icon and app name':'Animated logo and app name splash'}</small>
               <small className="theme-preview-note">Illustrative preview. Your website design stays unchanged.</small>
             </div>
           </div>
         </div>
      </fieldset>
      <div className="field-grid mobile-stack">
        <label><span className="label">Logo image ratio</span><select className="field" value={logoRatio} onChange={e=>void changeLogoRatio(e.target.value as LogoRatio)} disabled={logoProcessing||logoUploadPending} data-testid="select-logo-ratio">{logoRatioOptions.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select><small className="field-help">The selected image will be fitted to this ratio; you do not need to select it again.</small></label>
        <div className="logo-field">
          <span className="label">App logo <span className="optional">Optional</span></span>
          <span className={`upload-wrap ${logoPreviewUrl?'upload-wrap-selected':''}`}>
             <UploadCloud size={18}/>
            <span>{logo ? `Logo ready · ${logoRatio}` : logoPreviewUrl ? `Logo selected · ${logoRatio}` : 'Choose PNG, JPG or WebP · up to 5 MB'}</span>
            <input ref={logoInputRef} type="file" accept="image/png,image/jpeg,image/webp" disabled={logoProcessing||logoUploadPending} onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';void selectLogo(file);}} data-testid="input-logo-file" aria-label="Upload app logo"/>
          </span>
           {logoPreviewUrl&&<div className="logo-selected-preview" data-testid="logo-selected-preview">
             <div className="logo-preview-stage">
               <div className="logo-preview-shape" style={{width:logoPreviewWidth,height:logoPreviewHeight}}>
                 <img className="logo-upload-thumbnail" src={logoPreviewUrl} alt={`Selected app logo preview, ${logoRatio} ratio`} data-testid="img-upload-logo-thumbnail" data-logo-ratio={logoRatio}/>
               </div>
             </div>
             <div className="logo-preview-meta"><b>Preview · {logoRatio}</b><small>Fitted without cropping</small></div>
           </div>}
          {logoPreviewUrl&&<div className="logo-actions"><button className="btn-quiet logo-action-button" type="button" onClick={()=>logoInputRef.current?.click()} disabled={logoProcessing||logoUploadPending} data-testid="button-change-logo">Change logo</button><button className="btn-quiet logo-action-button logo-action-remove" type="button" onClick={removeLogo} disabled={logoProcessing||logoUploadPending} data-testid="button-remove-logo">Remove</button></div>}
          {logoProcessing&&<small className="field-help">{t(ENGLISH_MESSAGES.publicPreparingLogoPreview)}</small>}
           {pendingLogo&&<small className="field-help">A 512 px WebP logo uploads securely when you submit your request. Older browsers use an optimized PNG.</small>}
          {logoUploadError&&<small className="logo-upload-error" role="alert" data-testid="error-logo-upload">{logoUploadError}</small>}
        </div>
      </div>
      <div className="form-step-title"><span>02</span><div><b>One last check</b><small>Help us keep automated requests out</small></div></div>
      <div className="captcha-area"><Captcha image={challenge?.imageDataUrl} onRefresh={refresh} disabled={cap.isPending}/><label className="captcha-input"><span className="label">Enter the 4 characters shown</span><input className="field font-mono" value={captchaAnswer} onChange={e=>setCaptchaAnswer(e.target.value.replace(/\D/g,'').slice(0,4))} inputMode="numeric" minLength={4} maxLength={4} pattern="[0-9]{4}" title="Enter the four digits shown" required data-testid="input-captcha-answer" placeholder="0000"/></label></div>
      {submit.isError && <LoadError retry={()=>submit.reset()} message={errorMessage(submit.error)}/>}
      <button
        className="btn-primary submit-wide"
        type="submit"
        disabled={requestSubmissionActive||submit.isPending||eligibilityChecking||logoProcessing||logoUploadPending||!challenge}
        aria-busy={requestSubmissionActive||submit.isPending||eligibilityChecking||logoProcessing||logoUploadPending}
        aria-live="polite"
        data-testid="button-submit-app"
      >
        {requestSubmissionActive||submit.isPending||eligibilityChecking||logoProcessing||logoUploadPending
          ? <><RefreshCw size={15} className="spin" aria-hidden="true"/>{eligibilityChecking?t(ENGLISH_MESSAGES.checkingAvailability):logoProcessing?t(ENGLISH_MESSAGES.publicPreparingLogo):logoUploadPending?t(ENGLISH_MESSAGES.publicUploadingLogo):submit.isPending?t(ENGLISH_MESSAGES.sendingRequest):t(ENGLISH_MESSAGES.publicPreparingRequest)}</>
          : <>Request my app <ArrowRight size={17}/></>}
      </button>
       <p className="form-footnote"><LockKeyhole size={13}/> {t(ENGLISH_MESSAGES.pinAutoUpdatesHint)}{cfg.data?.buildEstimateMinutes?` ${t(cfg.data.buildEstimateSource==='recent_successes'?ENGLISH_MESSAGES.publicRecentBuildEstimate:ENGLISH_MESSAGES.publicTypicalEstimate).replace('{minutes}', String(cfg.data.buildEstimateMinutes))}`:''} {t(ENGLISH_MESSAGES.publicProfileRetention)}</p>
       <p className="request-limit-privacy" data-testid="notice-request-limit-privacy">{t(ENGLISH_MESSAGES.requestLimitPrivacyNotice)}</p>
        </form></div></div>
  </main></PublicFrame>;
}

function StatusPage() {
  const { t, language } = useLanguage();
  const cap = useCreateCaptcha(); const access = useAccessAppStatus(); const logout = useLogoutAppSession(); const qc = useQueryClient();
  const availability = useCheckCurrentAppDownloadAvailability({
    query: {
      enabled: false,
      queryKey: ['apps', 'current', 'download', 'availability'],
    },
  });
  const config = useGetPublicConfig();
  const trackContact = useRecordContactClick();
  const [pin,setPin] = useState(''); const [answer,setAnswer] = useState(''); const [now,setNow] = useState(Date.now());
  const [pinVerified,setPinVerified] = useState(false);
  const [autoOpeningCurrent,setAutoOpeningCurrent] = useState(false);
  const [downloadStarted,setDownloadStarted] = useState(false);
  const [downloadViaNative,setDownloadViaNative] = useState(false);
  const [downloadRetentionUpdated,setDownloadRetentionUpdated] = useState(false);
  const [downloadError,setDownloadError] = useState<string | null>(null);
  const current = useGetCurrentAppStatus({query:{enabled:pinVerified,queryKey:getGetCurrentAppStatusQueryKey(),refetchInterval:15_000}});
  const status=pinVerified ? current.data : undefined;
  useEffect(() => {
    let autoOpen = false;
    try {
      autoOpen = window.sessionStorage.getItem(AUTO_OPEN_CURRENT_BUILD_KEY) === '1';
      if (autoOpen) window.sessionStorage.removeItem(AUTO_OPEN_CURRENT_BUILD_KEY);
    } catch {
      autoOpen = false;
    }
    if (autoOpen) {
      setAutoOpeningCurrent(true);
      setPinVerified(true);
    } else {
      cap.mutate();
    }
  }, []);
  useEffect(() => {
    if (!autoOpeningCurrent) return;
    if (current.data) {
      setPin(current.data.pin);
      setAutoOpeningCurrent(false);
    } else if (current.isError) {
      setAutoOpeningCurrent(false);
      setPinVerified(false);
      cap.mutate();
    }
  }, [autoOpeningCurrent, current.data, current.isError]);
  useEffect(() => {
    if (!pinVerified) return;
    const refreshAccess = () => {
      void current.refetch();
    };
    window.addEventListener('focus', refreshAccess);
    return () => window.removeEventListener('focus', refreshAccess);
  }, [pinVerified, current.refetch]);
  usePageMeta(
    status
      ? t(ENGLISH_MESSAGES.publicSeoStatusPinTitle).replace('{pin}', status.pin)
      : ENGLISH_MESSAGES.publicSeoStatusTitle,
    status
      ? t(ENGLISH_MESSAGES.publicSeoStatusPinDescription).replace('{pin}', status.pin)
      : ENGLISH_MESSAGES.publicSeoStatusDescription,
    true,
  );
  useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),30_000);return()=>window.clearInterval(timer);},[]);
  useEffect(() => {
    if (!downloadStarted || downloadRetentionUpdated || !status) return;
    const startingExpiry = new Date(status.expiresAt).getTime();
    let attempts = 0;
    const timer = window.setInterval(() => {
      attempts += 1;
      void current.refetch().then(({data}) => {
        const refreshedExpiry = data ? new Date(data.expiresAt).getTime() : Number.NaN;
        if (
          Number.isFinite(refreshedExpiry) &&
          Math.abs(refreshedExpiry - startingExpiry) > 1_500
        ) {
          setDownloadRetentionUpdated(true);
          window.clearInterval(timer);
        } else if (attempts >= 24) {
          setDownloadRetentionUpdated(true);
          window.clearInterval(timer);
        }
      });
    }, 5_000);
    return () => window.clearInterval(timer);
  }, [downloadStarted, downloadRetentionUpdated, status?.expiresAt, current.refetch]);
  const submit = (e:FormEvent) => {
    e.preventDefault();
    if (!cap.data) return;
    access.mutate(
      {data:{pin,captchaId:cap.data.id,captchaAnswer:answer}},
      {onSuccess:()=>{
        setPinVerified(true);
        setDownloadStarted(false);
        setDownloadRetentionUpdated(false);
        setDownloadError(null);
        qc.invalidateQueries({queryKey:getGetCurrentAppStatusQueryKey()});
        current.refetch();
        setAnswer('');
      },onError:(error)=>{
        if(isExpiredPinApiError(error)){
          setAnswer('');
          cap.mutate();
        }
      }},
    );
  };
  const startDownload = async () => {
    setDownloadStarted(false);
    setDownloadViaNative(false);
    setDownloadRetentionUpdated(false);
    setDownloadError(null);
    try {
      const result = await availability.refetch();
      if (result.error) throw result.error;
      if (!result.data?.available) {
        throw new Error("We couldn't confirm that your APK is available. Please try again shortly.");
      }
      if (!status || status.status !== 'ready') {
        throw new Error('Your APK is not ready to download yet.');
      }
      if (typeof window.WebToApp?.downloadFile === 'function') {
        const downloadUrl = new URL(`${API_BASE_URL}/api/apps/current/download`, window.location.origin).toString();
        const fileName = `${status.appName.replace(/[^a-zA-Z0-9_-]/g, '_')}.apk`;
        window.WebToApp.downloadFile(
          downloadUrl,
          fileName,
          'application/vnd.android.package-archive',
        );
        setDownloadViaNative(true);
        setDownloadStarted(true);
        return;
      }
      setDownloadViaNative(false);
      setDownloadStarted(true);
      window.location.assign(`${API_BASE_URL}/api/apps/current/download`);
    } catch (error) {
      if (isForbiddenApiError(error)) {
        await current.refetch();
      }
      setDownloadError(errorMessage(error));
    }
  };
  const checkAnotherPin = () => {
    setPinVerified(false);
    setPin('');
    setAnswer('');
    setDownloadStarted(false);
    setDownloadViaNative(false);
    setDownloadRetentionUpdated(false);
    setDownloadError(null);
    access.reset();
    qc.removeQueries({queryKey:getGetCurrentAppStatusQueryKey()});
    logout.mutate(undefined);
    cap.reset();
    cap.mutate();
  };
  const unlockContacts=config.data?.contacts.filter(contact=>contact.category==='unlock_download')||[];
   const downloadFeeUsd=config.data?.downloadFeeUsd ?? 5;
  const estimateMinutes=config.data?.buildEstimateMinutes ?? 60;
  const statusQueueNumber=status?.queueNumber??null;
   const estimatedWaitMinutes=status?.estimatedWaitMinutes??(status?.status==='queued'?(statusQueueNumber??1)*estimateMinutes:estimateMinutes);
   const buildStartedAt=status?.githubBuildStartedAt?new Date(status.githubBuildStartedAt):null;
   const buildElapsedMinutes=buildStartedAt?Math.max(0,Math.floor((now-buildStartedAt.getTime())/60_000)):null;
   const githubProgressPercent=status?.githubProgress&&status.githubProgress.totalSteps>0
     ?Math.min(100,Math.round(status.githubProgress.completedSteps/status.githubProgress.totalSteps*100)):0;
    const githubProgressMessage=status?.githubProgress?.runStatus==='queued'
       ?t(ENGLISH_MESSAGES.publicStatusRunQueued)
      :status?.githubProgress?.runStatus==='completed'&&status.githubProgress.conclusion==='success'
          ?t(ENGLISH_MESSAGES.publicStatusUploadConfirmation)
        :status?.githubProgress?.runStatus==='completed'
            ?t(ENGLISH_MESSAGES.publicStatusCheckBuild)
          :status?.githubProgress?.currentStep
             ?t(ENGLISH_MESSAGES.publicStatusBuildStep)
             :t(ENGLISH_MESSAGES.publicStatusPrepareBuild);
  const estimatedReadyAt=status
    ? status.estimatedReadyAt
      ? new Date(status.estimatedReadyAt)
       : status.status==='queued'
         ? new Date(new Date(status.buildQueueEnteredAt).getTime()+estimatedWaitMinutes*60_000)
         : status.status==='building'&&status.githubBuildStartedAt
           ? new Date(Date.parse(status.githubBuildStartedAt)+estimateMinutes*60_000)
           : null
    : null;
   const canContactUnlockSupport=status?.status==='ready'||status?.status==='failed';
   const unlockMessage=status?.status==='failed'
     ? 'This build did not complete, so no payment is due for it. Contact support if you need help with this PIN.'
     : status?.isUnlocked
       ? status.status==='ready'
         ? config.data?.downloadFeeRequired
           ? 'Your APK is unlocked and ready. Download it below.'
           : 'Your APK is ready to download. No payment is required.'
         : 'Your app is being prepared. Download access is open, so no payment will be needed when it is ready.'
       : downloadFeeUsd>0
          ? status?.status==='ready'
            ? t(ENGLISH_MESSAGES.publicFeeWhenReady).replace('{price}', new Intl.NumberFormat(language, { style: 'currency', currency: 'USD' }).format(downloadFeeUsd))
            : t(ENGLISH_MESSAGES.publicFeeLater).replace('{price}', new Intl.NumberFormat(language, { style: 'currency', currency: 'USD' }).format(downloadFeeUsd))
         : status?.status==='ready'
           ? 'Your APK is ready. Download access is currently locked; contact support to request an unlock.'
           : 'Your APK is still being built. You can return with your PIN when it is ready to continue to the download steps.';
     const estimateSourceCopy=config.data?.buildEstimateSource==='recent_successes'
      ? t(ENGLISH_MESSAGES.publicRecentSamples).replace('{count}', new Intl.NumberFormat(language).format(config.data.buildEstimateSampleCount))
       : t(ENGLISH_MESSAGES.publicFallbackEstimate);
   const playStoreContacts=config.data?.contacts.filter(contact=>contact.category==='playstore_publishing')||[];
   const playStoreMessage=(template:string)=>{
     const appPin=status?.pin??pin;
      return formatContactMessage(template,{
        pin:appPin,
        appName:status?.appName,
        websiteUrl:status?.websiteUrl,
        fallback:`Hello, I would like help publishing ${status?.appName||'my app'} on Google Play.`,
      });
   };
   if (autoOpeningCurrent && !status) {
     return <PublicFrame><main className="status-wrap shell page-enter"><div className="request-cooldown-card card-surface" role="status" data-testid="state-auto-opening-download"><span className="quick-icon"><RefreshCw size={18} className="spin"/></span><p>Opening your ready APK download page…</p></div></main></PublicFrame>;
   }
   return <PublicFrame><main className="status-wrap shell page-enter"><div className="status-heading"><div><Link href="/" className="back-link page-home-link" data-testid="link-status-home"><ArrowLeft size={16}/> Home</Link><div className="eyebrow">YOUR BUILD, AT A GLANCE</div><h1>Where’s your app?</h1><p>Enter the PIN you received when you requested your build.</p></div><div className="status-illustration"><Cloud/><Smartphone/></div></div>
   {!status ? <form className="status-access card-surface" onSubmit={submit} data-testid="form-status-access"><div className="form-step-title"><span><LockKeyhole size={18}/></span><div><b>Open your build</b><small>Your unique PIN is your access key</small></div></div>
       <label><span className="label">Build PIN</span><input className="field pin-input font-mono" inputMode="text" autoCapitalize="off" autoComplete="one-time-code" value={pin} onChange={e=>setPin(e.target.value.replace(/[^A-Za-z0-9_~-]/g,'').slice(0,12))} maxLength={12} required placeholder="Enter your PIN" data-testid="input-pin"/></label>
      <Captcha image={cap.data?.imageDataUrl} onRefresh={()=>{setAnswer('');cap.mutate();}} disabled={cap.isPending}/>
      <label><span className="label">Enter the 4 characters shown</span><input className="field font-mono" inputMode="numeric" value={answer} onChange={e=>setAnswer(e.target.value.replace(/\D/g,'').slice(0,4))} maxLength={4} required data-testid="input-status-captcha"/></label>
        {access.isError&&(isExpiredPinApiError(access.error)?<div className="expired-pin-message" role="status" data-testid="state-expired-pin"><span className="status-pill status-expired">Expired</span><strong>This PIN has expired</strong><p>It can no longer open this app, and it will never be assigned to another request.</p></div>:isUnauthorizedApiError(access.error)||/PIN or verification code is invalid/i.test(errorMessage(access.error))?<div className="error-box" role="alert" data-testid="state-invalid-pin">Invalid PIN. Check the code or refresh the security check.</div>:<LoadError retry={()=>access.reset()} message={errorMessage(access.error)}/>)}
        <button className="btn-primary submit-wide" disabled={access.isPending||cap.isPending||pin.length<6} data-testid="button-access-status">{access.isPending?'Checking PIN…':'View build status'} <ArrowRight size={16}/></button>
       <p className="form-footnote"><CircleHelp size={13}/> PIN not working? Check the code and refresh the security check.</p>
    </form> : <section className="status-result card-surface" data-testid="status-build-result">
      <div className="result-top"><div className="status-app-heading"><img className="status-brand-logo" src={`${import.meta.env.BASE_URL}webtoapp-cloud-mark.png`} alt="WebToApp Cloud logo" data-testid="img-status-brand-logo"/><div><div className="eyebrow">BUILD STATUS</div><h2 data-testid="text-status-app-name">{status.appName}</h2></div></div><span className={`status-pill status-${status.status}`} data-testid="status-build">{status.status==='ready'?<Check size={13}/>:<span className="status-dot"/>}{status.status}</span></div>
      <a href={status.websiteUrl} target="_blank" rel="noreferrer" className="site-link" data-testid="link-status-website">{status.websiteUrl}<ExternalLink size={14}/></a>
      <div className="status-progress"><div className={`progress-step active ${status.status!=='queued'?'done':''}`}><span>{status.status==='queued'?'1':<Check size={13}/>}</span><small>Request received</small></div><i className={status.status!=='queued'?'done':''}/><div className={`progress-step ${status.status==='building'||status.status==='ready'?'active':''} ${status.status==='ready'?'done':''}`}><span>{status.status==='ready'?<Check size={13}/>:2}</span><small>Building</small></div><i className={status.status==='ready'?'done':''}/><div className={`progress-step ${status.status==='ready'?'active done':''}`}><span>{status.status==='ready'?<Check size={13}/>:3}</span><small>Ready</small></div></div>
       {(status.status==='building'||status.status==='queued')&&status.githubProgress&&<div className="github-step-progress" data-testid="github-build-progress" aria-live="polite">
            <div className="github-step-progress-heading"><b>{status.githubProgress.runStatus==='queued'?t(ENGLISH_MESSAGES.publicBuildProgressWaiting):status.githubProgress.runStatus==='completed'?t(ENGLISH_MESSAGES.publicBuildProgressFinishing):t(ENGLISH_MESSAGES.publicBuildProgressLive)}</b><span>{status.githubProgress.totalSteps>0?t(ENGLISH_MESSAGES.publicStepCount).replace('{completed}',new Intl.NumberFormat(language).format(status.githubProgress.completedSteps)).replace('{total}',new Intl.NumberFormat(language).format(status.githubProgress.totalSteps)):t(ENGLISH_MESSAGES.publicBuildProgressStatus)}</span></div>
           {status.githubProgress.totalSteps>0&&<div className="github-step-progress-track" role="progressbar" aria-label={t(ENGLISH_MESSAGES.publicBuildProgressLabel)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={githubProgressPercent}><span style={{width:`${githubProgressPercent}%`}}/></div>}
         <p>{githubProgressMessage}</p>
            {buildElapsedMinutes!==null&&<small>{t(ENGLISH_MESSAGES.publicBuildRunningFor).replace('{minutes}',new Intl.NumberFormat(language).format(buildElapsedMinutes))}</small>}
          {status.githubProgress.totalSteps>0&&<small>Steps show tasks, not time remaining.</small>}
       </div>}
       {(status.status==='building'||status.status==='queued')&&<ApkBuildActivity
          status={status.status}
          estimateMinutes={estimateMinutes}
          estimateSource={config.data?.buildEstimateSource}
          startedAt={status.githubBuildStartedAt}
           runnerPending={status.githubProgress?.runStatus==='queued'}
          now={now}
           queuePosition={status.status==='queued'?statusQueueNumber:null}
        />}
         {(status.status==='building'||status.status==='queued')&&estimatedWaitMinutes>0&&<div className="build-guidance status-eta" data-testid="text-build-estimate"><Clock size={17}/><div>{estimatedReadyAt&&now<estimatedReadyAt.getTime()?<><b>{t(ENGLISH_MESSAGES.publicEstimatedWaitAtTime).replace('{time}',estimatedReadyAt.toLocaleTimeString(language, {hour:'numeric',minute:'2-digit'})).replace('{minutes}',new Intl.NumberFormat(language).format(Math.max(1,Math.ceil((estimatedReadyAt.getTime()-now)/60_000))))}</b><p>{t(ENGLISH_MESSAGES.publicQueueMayAddTime)}</p></>:estimatedReadyAt?<><b>{t(ENGLISH_MESSAGES.publicEstimatePassed)}</b><p>{t(ENGLISH_MESSAGES.publicEstimatePassedCopy)}</p></>:status.status==='queued'?<><b>{t(ENGLISH_MESSAGES.publicQueueWaitEstimate).replace('{minutes}',new Intl.NumberFormat(language).format(estimatedWaitMinutes))}</b><p>{statusQueueNumber!==null?t(ENGLISH_MESSAGES.publicQueuePosition).replace('{number}',new Intl.NumberFormat(language).format(statusQueueNumber))+' ':''}{t(ENGLISH_MESSAGES.publicEstimateUpdatesAutomatically)}</p></>:<><b>{t(ENGLISH_MESSAGES.publicBuildInProgress)}</b><p>{t(ENGLISH_MESSAGES.publicBuildEstimateTypical).replace('{minutes}',new Intl.NumberFormat(language).format(estimateMinutes))}</p></>}</div></div>}
        {(status.status==='building'||status.status==='queued')&&estimatedReadyAt&&estimatedWaitMinutes>0&&<small className="field-help" data-testid="build-estimate-source">{estimateSourceCopy}</small>}
      {status.errorMessage&&<div className="error-box" data-testid="text-status-error">{status.status==='failed'?'We could not complete this build. Please contact support and share your PIN.':errorMessage(status.errorMessage)}</div>}
        <div className={`unlock-panel ${status.status==='ready'&&status.isUnlocked?'unlocked':''}`} data-testid="panel-download-unlock">
          <div className="unlock-panel-copy">
            <b>{status.status==='failed'?'Build not completed':status.status==='ready'?(status.isUnlocked?'Your app is ready to download':'Unlock your final APK download'):'Your app is being prepared'}</b>
            <p data-testid="notice-download-fee">{unlockMessage}</p>
            {status.status==='ready'&&<small className="field-help" data-testid="notice-download-retention">Your PIN and related app files expire 2 hours after your most recent successful download. Save the APK to your device.</small>}
          </div>
           {status.isUnlocked&&status.status==='ready'
             ? <a className="btn-primary" href={`${API_BASE_URL}/api/apps/current/download`} aria-busy={availability.isFetching} onClick={(event)=>{event.preventDefault();if(!availability.isFetching)void startDownload();}} data-testid="button-download-app"><ArrowDownToLine size={16}/>{availability.isFetching?'Checking APK…':'Download APK'}</a>
            : canContactUnlockSupport&&unlockContacts.length>0
              ? <div className="unlock-panel-actions">{unlockContacts.map((contact,index)=><a className="btn-quiet unlock-whatsapp-link" key={`${contact.phoneNumber}-${index}`} href={`https://wa.me/${contact.phoneNumber.replace(/\D/g,'')}?text=${encodeURIComponent(formatContactMessage(contact.messageTemplate,{pin:status.pin,appName:status.appName,websiteUrl:status.websiteUrl,fallback:`Hello, I need help with my ${status.appName} app download.`}))}`} onClick={()=>trackContact.mutate({data:{category:contact.category}})} target="_blank" rel="noreferrer noopener" data-testid={`link-unlock-contact-${index}`}><WhatsAppMark/>{status.status==='ready'?'WhatsApp to unlock':'WhatsApp support'}<ExternalLink size={14}/></a>)}</div>
              : canContactUnlockSupport&&!unlockContacts.length
                ? <small className="field-help" data-testid="empty-unlock-contact">No download-support WhatsApp contact is configured.</small>
                : null}
        </div>
       {downloadError&&<LoadError retry={()=>void startDownload()} message={downloadError}/>}
      {status.status==='ready'&&!status.isUnlocked&&<section className="payment-instructions" data-testid="section-payment-instructions">
         <div className="payment-instructions-heading"><span className="eyebrow">UNLOCK YOUR DOWNLOAD</span><h3>Payment instructions</h3><p>After sending payment, use the WhatsApp support button above with your app name and PIN. Your download unlocks only after payment is confirmed by the admin.</p></div>
        {config.isLoading?<div className="payment-loading">Loading available payment methods…</div>:config.isError?<LoadError retry={()=>config.refetch()} message="Payment instructions could not be loaded."/>:config.data?.paymentMethods.length?<div className="payment-method-grid">{config.data.paymentMethods.map((method,index)=><article className="payment-method-card" key={`${method.currencyName}-${index}`} data-testid={`public-payment-method-${index}`}><div><b>{method.currencyName}</b>{method.extraDetails&&<p>{method.extraDetails}</p>}</div>{method.qrUrl&&<img src={method.qrUrl} alt={`${method.currencyName} payment QR code`} loading="lazy"/>}</article>)}</div>:<p className="payment-empty" data-testid="empty-public-payment-methods">No payment methods are configured yet. Please contact support before sending any payment.</p>}
      </section>}
      <section className="playstore-offer-card" data-testid="section-playstore-offer">
        <div className="playstore-offer-icon"><GooglePlayMark/></div>
        <div className="playstore-offer-copy"><div className="eyebrow">OPTIONAL GOOGLE PLAY PUBLISHING</div><h3>Would you like us to publish your app on Google Play?</h3><p>Contact us on WhatsApp and share your PIN. We can prepare the Play Store package and help publish it through your developer account. Your profile and logo are kept for up to 14 days after your request; starting a package build renews that period. Customer PIN and APK access expire separately.</p></div>
        {playStoreContacts.length>0?<div className="playstore-offer-actions">{playStoreContacts.map((contact,index)=><a key={`${contact.phoneNumber}-${index}`} className="btn-quiet playstore-publishing-cta" href={`https://wa.me/${contact.phoneNumber.replace(/\D/g,'')}?text=${encodeURIComponent(playStoreMessage(contact.messageTemplate))}`} onClick={()=>trackContact.mutate({data:{category:contact.category}})} target="_blank" rel="noreferrer noopener" data-testid={`link-status-playstore-contact-${index}`}><GooglePlayMark/><WhatsAppMark/> Contact for publishing <ExternalLink size={14}/></a>)}</div>:<small className="field-help">Publishing contact is not configured yet.</small>}
      </section>
      {downloadStarted&&status.isUnlocked&&status.status==='ready'&&<p className="download-started-note" role="status"><ArrowDownToLine size={15}/>{downloadViaNative?'Android is preparing your APK download. Check the notification or Downloads folder.':'Download started in your browser. Check its Downloads panel for progress.'}</p>}
      {status.status==='ready'&&status.downloadCount>0&&<ReviewLinkPrompt pin={status.pin}/>}
      <div className="status-meta"><span>PIN <b className="font-mono">{status.pin}</b></span><span>Request received {new Date(status.createdAt).toLocaleString([], {dateStyle:'medium',timeStyle:'short'})}</span><span>Expires {new Date(status.expiresAt).toLocaleDateString()}</span><span data-testid="text-download-count">Successful downloads <b>{status.downloadCount}</b></span></div>
      <button className="text-button" onClick={checkAnotherPin} data-testid="button-check-another">Check another PIN</button>
    </section>}
   </main></PublicFrame>;
}

function AdminLogin() {
  usePageMeta('Admin Sign In — WebToApp Cloud','Sign in to the WebToApp Cloud operations console.',true);
  const session=useGetAdminSession(); const login=useAdminLogin(); const options=useGetAdminLoginOptions(); const cap=useCreateCaptcha(); const [,go]=useLocation();
  const [loginId,setLoginId]=useState('');const [captchaAnswer,setCaptchaAnswer]=useState('');const [authenticatorCode,setAuthenticatorCode]=useState('');const [useRecoveryCode,setUseRecoveryCode]=useState(false);const [showLoginId,setShowLoginId]=useState(false);
  const queryClient=useQueryClient();
  useEffect(()=>{if(session.data?.authenticated)go('/admin/dashboard');},[session.data]);
  useEffect(()=>{if(options.data?.captchaRequired&&!cap.data&&!cap.isPending)cap.mutate();},[options.data?.captchaRequired]);
  const submit=(e:FormEvent)=>{e.preventDefault();if(!options.data||(options.data.captchaRequired&&!cap.data))return;const data={loginId,...(options.data.totpEnabled?{authenticatorCode}:{}),...(options.data.captchaRequired&&cap.data?{captchaId:cap.data.id,captchaAnswer}:{})};login.mutate({data},{onSuccess:async(authenticatedSession)=>{await queryClient.cancelQueries({queryKey:getGetAdminSessionQueryKey(),exact:true});queryClient.setQueryData(getGetAdminSessionQueryKey(),authenticatedSession);go('/admin/dashboard');},onError:()=>{setCaptchaAnswer('');setAuthenticatorCode('');void options.refetch().then((result)=>{if(result.data?.captchaRequired)cap.mutate();});}});};
  const loginReady=Boolean(options.data)&&(!options.data?.captchaRequired||Boolean(cap.data));
   return <LocalizedTree><div className="admin-login-page"><div className="admin-login-brand"><Brand external/><span>OPERATIONS CONSOLE</span><SiteLanguageSelect/></div><div className="admin-login-card card-surface page-enter"><div className="admin-lock"><LockKeyhole/></div><div className="eyebrow">AUTHORIZED ACCESS ONLY</div><h1>Welcome back.</h1><p>Sign in to manage app requests and service settings.</p>
       {options.data?<form onSubmit={submit} className="login-form" aria-busy={options.isFetching}><label><span className="label">Login ID</span><span className="admin-access-id-field"><input className="field" type={showLoginId?'text':'password'} autoComplete="off" required value={loginId} onChange={e=>setLoginId(e.target.value)} placeholder="Your private access ID" data-testid="input-admin-login-id"/><button type="button" aria-label={showLoginId?'Hide login ID':'Show login ID'} onClick={()=>setShowLoginId(!showLoginId)} data-testid="button-toggle-login-id">{showLoginId?<EyeOff size={16}/>:<Eye size={16}/>}</button></span><small className="field-help">Enter your private admin access ID.</small></label>
       {options.data?.totpEnabled&&<label><span className="label">{useRecoveryCode?'Recovery code':'Six-digit authenticator code'}</span><input className="field font-mono" inputMode={useRecoveryCode?'text':'numeric'} autoComplete="one-time-code" required maxLength={useRecoveryCode?19:6} value={authenticatorCode} onChange={e=>setAuthenticatorCode(useRecoveryCode?e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g,'').slice(0,19):e.target.value.replace(/\D/g,'').slice(0,6))} placeholder={useRecoveryCode?'ABCD-1234-5678-90EF':'000000'} data-testid="input-admin-authenticator-code"/><button type="button" className="text-button login-factor-toggle" onClick={()=>{setUseRecoveryCode(!useRecoveryCode);setAuthenticatorCode('');}} data-testid="button-toggle-recovery-code">{useRecoveryCode?'Use authenticator code':'Use a recovery code'}</button></label>}
       {options.data?.captchaRequired&&<div className="admin-captcha-row"><Captcha image={cap.data?.imageDataUrl} onRefresh={()=>{setCaptchaAnswer('');cap.mutate();}} disabled={cap.isPending}/><label><span className="label">{options.data.totpEnabled?'Additional security check':'Four-digit security check'}</span><input className="field font-mono" inputMode="numeric" autoComplete="off" required maxLength={4} value={captchaAnswer} onChange={e=>setCaptchaAnswer(e.target.value.replace(/\D/g,'').slice(0,4))} placeholder="0000" data-testid="input-admin-captcha"/></label></div>}
         {login.isError&&<LoadError retry={()=>login.reset()} message={errorMessage(login.error)}/>}<button className="btn-primary submit-wide" disabled={login.isPending||!loginReady} data-testid="button-admin-login">{login.isPending?'Signing in…':'Sign in'} <ArrowRight size={16}/></button></form>:<div className="login-form-loading" aria-busy="true" aria-label="Loading sign-in options" data-testid="admin-login-loading"><i/><i/><i/></div>}
       {options.isError&&<LoadError retry={()=>options.refetch()} message="Could not load sign-in security settings."/>}
      <a href={import.meta.env.BASE_URL} className="back-link" data-testid="link-admin-home"><ArrowLeft size={15}/> Return to WebToApp Cloud</a></div></div></LocalizedTree>;
}

function AdminGate({children}: {children:ReactNode}) {
  usePageMeta('Administration | WebToApp Cloud','Private WebToApp Cloud administration.',true);
  const session=useGetAdminSession();
  const hasAuthenticatedSession=session.data?.authenticated===true;
  useEffect(()=>{
    if(session.isLoading&&!hasAuthenticatedSession)return;
    if(session.isError&&isUnauthorizedApiError(session.error)){
      redirectToAdminLogin();
      return;
    }
    if(hasAuthenticatedSession||session.isError)return;
    redirectToAdminLogin();
  },[session.isLoading,hasAuthenticatedSession,session.isError,session.error]);
  if(session.isLoading&&!hasAuthenticatedSession)return <div className="admin-loading"><div className="admin-loading-brand"><Brand/></div><div className="skeleton-bar"/><div className="skeleton-bar short"/><div className="skeleton-grid"><i/><i/><i/></div></div>;
  if(session.isError&&isUnauthorizedApiError(session.error))return null;
  if(session.isError&&!hasAuthenticatedSession)return <div className="admin-loading"><LoadError retry={()=>session.refetch()} message="Could not confirm your admin session."/></div>;
  if(!hasAuthenticatedSession)return null;
  return <>{children}</>;
}
const ADMIN_SESSION_IDLE_MS=15*60*1000;
function adminSessionExpiryMillis(value:string|Date|undefined):number|null {
  const timestamp=value instanceof Date?value.getTime():typeof value==='string'?Date.parse(value):Number.NaN;
  return Number.isFinite(timestamp)?timestamp:null;
}
function formatAdminSessionTime(remainingMs:number):string {
  const totalSeconds=Math.max(0,Math.ceil(remainingMs/1000));
  const hours=Math.floor(totalSeconds/3600);
  const minutes=Math.floor((totalSeconds%3600)/60);
  const seconds=totalSeconds%60;
  return hours>0?`${hours}h ${String(minutes).padStart(2,'0')}m`:`${minutes}:${String(seconds).padStart(2,'0')}`;
}
function AdminSessionControls({onExpired}:{onExpired:()=>void}) {
  const session=useGetAdminSession();
  const extension=useExtendAdminSession();
  const logout=useAdminLogout();
  const queryClient=useQueryClient();
  const [deadline,setDeadline]=useState<number|null>(null);
  const [now,setNow]=useState(Date.now());
  const [notice,setNotice]=useState('');
  const serverDeadlineRef=useRef<number|null>(null);
  const onExpiredRef=useRef(onExpired);onExpiredRef.current=onExpired;
  const logoutRef=useRef(logout.mutate);logoutRef.current=logout.mutate;
  useEffect(()=>{
    const timestamp=adminSessionExpiryMillis(session.data?.expiresAt);
    if(!session.data?.authenticated||timestamp===null)return;
    serverDeadlineRef.current=Math.max(serverDeadlineRef.current??0,timestamp);
    setDeadline(current=>Math.max(current??0,timestamp));
  },[session.data?.authenticated,session.data?.expiresAt]);
  useEffect(()=>{
    if(!session.data?.authenticated)return;
    const reset=()=>{
      setDeadline(Math.max(Date.now()+ADMIN_SESSION_IDLE_MS,serverDeadlineRef.current??0));
    };
    const events=['pointerdown','keydown','touchstart','scroll'];
    events.forEach(event=>window.addEventListener(event,reset,{passive:true}));
    reset();
    return()=>events.forEach(event=>window.removeEventListener(event,reset));
  },[session.data?.authenticated]);
  useEffect(()=>{
    if(!session.data?.authenticated||deadline===null)return;
    const timer=window.setTimeout(()=>{
      logoutRef.current(undefined,{onSettled:()=>onExpiredRef.current()});
    },Math.max(0,deadline-Date.now()));
    return()=>window.clearTimeout(timer);
  },[deadline,session.data?.authenticated]);
  useEffect(()=>{
    if(!session.data?.authenticated)return;
    const timer=window.setInterval(()=>setNow(Date.now()),1000);
    return()=>window.clearInterval(timer);
  },[session.data?.authenticated]);
  useEffect(()=>{
    if(!notice)return;
    const timer=window.setTimeout(()=>setNotice(''),4000);
    return()=>window.clearTimeout(timer);
  },[notice]);
  const addTime=()=>{
    setNotice('');
    extension.mutate(undefined,{
      onSuccess:data=>{
        const timestamp=adminSessionExpiryMillis(data.expiresAt);
        if(timestamp===null){setNotice('Could not confirm the new session time.');return;}
        serverDeadlineRef.current=timestamp;
        setDeadline(timestamp);
        queryClient.setQueryData(getGetAdminSessionQueryKey(),data);
        setNotice('15 minutes added to this session.');
      },
      onError:error=>{
        if(isUnauthorizedApiError(error)){onExpiredRef.current();return;}
        setNotice('Could not extend the session. Please retry.');
      },
    });
  };
  if(!session.data?.authenticated)return null;
  const remainingMs=deadline===null?ADMIN_SESSION_IDLE_MS:Math.max(0,deadline-now);
  const noticeIsError=notice.startsWith('Could not');
  return <div className="admin-session-controls">
    <span className="admin-session-countdown" aria-label={`Automatic sign-out in ${formatAdminSessionTime(remainingMs)}`}>Auto logout in {formatAdminSessionTime(remainingMs)}</span>
    <button className="admin-session-extend" onClick={addTime} disabled={extension.isPending} aria-label="Add 15 minutes to this admin session" data-testid="button-extend-admin-session">
      {extension.isPending?'Adding…':'Add 15 min'}
    </button>
    {notice&&<span className={`admin-session-feedback${noticeIsError?' is-error':''}`} role={noticeIsError?'alert':'status'}>{notice}</span>}
  </div>;
}
function AdminShell({children,active}:{children:ReactNode;active:string}) {
  const session=useGetAdminSession();const logout=useAdminLogout();const [,go]=useLocation();const queryClient=useQueryClient();
  const {t}=useLanguage();
  const [mobileNavOpen,setMobileNavOpen]=useState(false);
  const finishLogout=()=>{
    clearAdminQueryCache(queryClient);
    go('/admin/login');
  };
  const finishExpiredSession=()=>{
    clearAdminQueryCache(queryClient);
    redirectToAdminLogin();
  };
  const finishExpiredSessionRef=useRef(finishExpiredSession);finishExpiredSessionRef.current=finishExpiredSession;
  useEffect(()=>{
    const unsubscribe=queryClient.getQueryCache().subscribe((event)=>{
      if(event.type!=='updated'||event.action.type!=='error')return;
      if(!isProtectedAdminQuery(event.query.queryKey)||!isUnauthorizedApiError(event.query.state.error))return;
      finishExpiredSessionRef.current();
    });
    return unsubscribe;
  },[queryClient,go]);
  useEffect(()=>{
    if(!mobileNavOpen)return;
    const previousOverflow=document.body.style.overflow;
    const closeOnEscape=(event:KeyboardEvent)=>{if(event.key==='Escape')setMobileNavOpen(false);};
    document.body.style.overflow='hidden';
    window.addEventListener('keydown',closeOnEscape);
    return()=>{document.body.style.overflow=previousOverflow;window.removeEventListener('keydown',closeOnEscape);};
  },[mobileNavOpen]);
   const pageTitle=active==='dashboard'?'Admin Dashboard':active==='apps'?'App Requests':active==='reviews'?t(ENGLISH_MESSAGES.reviewNav):active==='playstore'?'Play Store packages':active==='logs'?'System Logs':active==='storage'?'Storage usage':active==='settings'?'Admin Settings':active==='video'?'Public Site Settings':'Google Ads Manager';
   usePageMeta(`${pageTitle} — WebToApp Cloud`, 'Private WebToApp Cloud administration.',true);
   return <LocalizedTree><div className="admin-layout"><aside className={`admin-sidebar${mobileNavOpen?' mobile-nav-open':''}`}><div className="admin-sidebar-header"><Brand external/><button type="button" className="admin-mobile-menu-button" onClick={()=>setMobileNavOpen(open=>!open)} aria-label={mobileNavOpen?'Close admin navigation':'Open admin navigation'} aria-expanded={mobileNavOpen} aria-controls="admin-primary-nav" data-testid="button-admin-mobile-menu">{mobileNavOpen?<X size={20}/>:<Menu size={20}/>}</button></div><div className="admin-sidebar-label">WORKSPACE</div><nav className="admin-side-nav" id="admin-primary-nav" aria-label="Admin navigation" data-mobile-open={mobileNavOpen}>
     <Link href="/admin/dashboard" onClick={()=>setMobileNavOpen(false)} className={active==='dashboard'?'active':''} data-testid="link-admin-dashboard"><LayoutDashboard size={18}/> Overview</Link>
     <Link href="/admin/apps" onClick={()=>setMobileNavOpen(false)} className={active==='apps'?'active':''} data-testid="link-admin-apps"><AppWindow size={18}/> App requests</Link>
      <Link href="/admin/reviews" onClick={()=>setMobileNavOpen(false)} className={active==='reviews'?'active':''} data-testid="link-admin-reviews"><ShieldCheck size={18}/> {t(ENGLISH_MESSAGES.reviewNav)}</Link>
     <Link href="/admin/playstore" onClick={()=>setMobileNavOpen(false)} className={active==='playstore'?'active':''} data-testid="link-admin-playstore"><GooglePlayMark/> Play Store packages</Link>
      <Link href="/admin/storage" onClick={()=>setMobileNavOpen(false)} className={active==='storage'?'active':''} data-testid="link-admin-storage"><HardDrive size={18}/> Storage</Link>
     <Link href="/admin/logs" onClick={()=>setMobileNavOpen(false)} className={active==='logs'?'active':''} data-testid="link-admin-logs"><FileText size={18}/> Logs</Link>
     <Link href="/admin/settings" onClick={()=>setMobileNavOpen(false)} className={active==='settings'?'active':''} data-testid="link-admin-settings"><Settings2 size={18}/> Settings</Link>
      <Link href="/admin/video-settings" onClick={()=>setMobileNavOpen(false)} className={active==='video'?'active':''} data-testid="link-admin-video-settings"><Play size={18}/> Site settings & offers</Link>
     <Link href="/admin/google-ads" onClick={()=>setMobileNavOpen(false)} className={active==='ads'?'active':''} data-testid="link-admin-google-ads"><Megaphone size={18}/> Google Ads</Link>
     </nav><div className="admin-sidebar-bottom"><div className="session-user"><span className="user-avatar">{(session.data?.username||'A').slice(0,1).toUpperCase()}</span><div><b>{session.data?.username}</b><small>Administrator</small></div></div><button className="logout-button" onClick={()=>logout.mutate(undefined,{onSuccess:finishLogout,onError:(error)=>{if(isUnauthorizedApiError(error))finishExpiredSession();}})} disabled={logout.isPending} data-testid="button-admin-logout"><LogOut size={16}/> Sign out</button>{logout.isError&&!isUnauthorizedApiError(logout.error)&&<small className="logout-error" role="alert" data-testid="state-admin-logout-error">Sign out failed. Check your connection and try again.</small>}</div></aside>
          {mobileNavOpen&&<button type="button" className="admin-mobile-nav-backdrop" onClick={()=>setMobileNavOpen(false)} aria-label="Close admin navigation"/>}
          <div className="admin-main"><header className="admin-topbar"><div><span className="admin-top-label">WEBTOAPP CLOUD</span><span className="admin-top-separator">/</span><span>{active==='dashboard'?'Overview':active==='apps'?'App requests':active==='reviews'?t(ENGLISH_MESSAGES.reviewNav):active==='playstore'?'Play Store packages':active==='storage'?'Storage':active==='settings'?'Settings':active==='video'?'Site settings & offers':'Google Ads'}</span></div><div className="admin-top-actions"><AdminSessionControls onExpired={finishExpiredSession}/><SiteLanguageSelect/><span className="admin-live"><i/> SYSTEM READY</span></div></header><main className="admin-content">{session.data?.authenticated&&session.isError&&!isUnauthorizedApiError(session.error)&&<div className="error-box" role="alert" data-testid="warning-admin-session-refresh">Session refresh failed. Your current session is still active; retry the check. <FeedbackRefreshButton className="inline-retry" onRefresh={()=>session.refetch()} isFetching={session.isFetching} label="Try again" workingLabel="Retrying…" successLabel="Checked" failureLabel="Retry failed" testId="button-retry-admin-session"/></div>}{children}</main></div></div></LocalizedTree>;
}
function AdminDashboard() {
  const query=useGetAdminDashboard();const data=query.data;
  const capacityQuery=useGetAdminGitHubActionsCapacity({query:{queryKey:getGetAdminGitHubActionsCapacityQueryKey(),refetchInterval:60_000}});
  const updateAllowance=useUpdateAdminGitHubActionsCapacity();
  const queryClient=useQueryClient();
  const [allowanceInput,setAllowanceInput]=useState('2000');
  const [refreshing,setRefreshing]=useState(false);
  const [refreshResult,setRefreshResult]=useState<'success'|'error'|null>(null);
  const refreshDashboard=async()=>{
    if(refreshing||query.isFetching)return;
    setRefreshing(true);
    setRefreshResult(null);
    const startedAt=Date.now();
    let failed=false;
    try {
      const result=await query.refetch();
      failed=result.isError;
    } catch {
      failed=true;
    }
    const remaining=Math.max(0,450-(Date.now()-startedAt));
    if(remaining>0)await new Promise<void>(resolve=>window.setTimeout(resolve,remaining));
    setRefreshing(false);
    setRefreshResult(failed?'error':'success');
  };
  const refreshPending=refreshing||query.isFetching;
  const refreshMessage=refreshPending?'Refreshing dashboard…':refreshResult==='success'?'Dashboard updated just now':refreshResult==='error'?'Refresh failed. Please try again.':'';
  const rows=data?[
    ['Daily visitors',data.dailyVisitors,'Across the service'],['Returning visitors',data.returningVisitors,'People coming back'],
    ['Total app requests',data.totalApps,'All build requests'],['Builds in progress',data.buildsInProgress,'Currently building'],
    ['Ready to download',data.readyApps,'Builds completed'],['Unlocked apps',data.unlockedApps,'Downloads available'],
    ['Play Store inquiries',data.playStoreInquiries,'Publishing interest'],
  ]:[];
  const capacity=capacityQuery.data;
  useEffect(()=>{
    if(capacity?.includedMinutes!==null&&capacity?.includedMinutes!==undefined)setAllowanceInput(String(capacity.includedMinutes));
  },[capacity?.includedMinutes]);
  const saveAllowance=(event:FormEvent)=>{
    event.preventDefault();
    const value=Number(allowanceInput);
    if(!Number.isSafeInteger(value)||value<1||value>1_000_000)return;
    updateAllowance.mutate({data:{includedMinutes:value}},{onSuccess:(saved)=>{
      setAllowanceInput(String(saved.includedMinutes??value));
      queryClient.setQueryData(getGetAdminGitHubActionsCapacityQueryKey(),saved);
    }});
  };
  const formatMinutes=(value:number|null)=>value===null?'—':`${value.toLocaleString()} min`;
  const capacityPercent=capacity?.includedMinutes&&capacity.usedMinutes!==null
    ?Math.min(100,Math.round(capacity.usedMinutes/capacity.includedMinutes*100)):0;
  return <AdminGate><AdminShell active="dashboard"><div className="admin-page-heading"><div><div className="eyebrow">THE DAY, IN VIEW</div><h1>Operations overview</h1><p>A live read on app builds and customer activity.</p></div><div className="admin-dashboard-refresh"><button type="button" className="btn-quiet dashboard-refresh-button" onClick={()=>void refreshDashboard()} disabled={refreshPending} aria-busy={refreshPending} aria-label={refreshPending?'Refreshing dashboard':'Refresh dashboard'} data-testid="button-refresh-dashboard"><RefreshCw size={15} className={refreshPending?'spin':undefined} aria-hidden="true"/> {refreshPending?'Refreshing…':'Refresh'}</button>{refreshMessage&&<span className="dashboard-refresh-status" data-state={refreshPending?'pending':refreshResult??undefined} role="status" aria-live="polite" data-testid="status-dashboard-refresh">{refreshMessage}</span>}</div></div>
    {query.isLoading?<div className="dashboard-skeleton"><i/><i/><i/><i/></div>:query.isError?<LoadError retry={()=>query.refetch()}/>:<><div className="metrics-grid">{rows.map(([label,value,note],i)=><article className={`metric-card ${i===2?'metric-focus':''}`} key={label as string} data-testid={`metric-${String(label).toLowerCase().replaceAll(' ','-')}`}><span>{label}</span><strong>{value}</strong><small>{note}</small></article>)}</div>
     {capacityQuery.isLoading?<section className="github-capacity-card card-surface" data-testid="github-actions-capacity-loading">Loading GitHub Actions capacity…</section>:capacityQuery.isError?<section className="github-capacity-card card-surface" data-testid="github-actions-capacity-error"><p>GitHub Actions usage could not be loaded. This does not stop customer builds.</p><FeedbackRefreshButton onRefresh={()=>capacityQuery.refetch()} isFetching={capacityQuery.isFetching} label="Try again" workingLabel="Retrying…" successLabel="Loaded" failureLabel="Retry failed" testId="button-retry-github-capacity"/></section>:capacity&&<section className="github-capacity-card card-surface" data-testid="github-actions-capacity">
      <div className="github-capacity-heading">
        <div><div className="eyebrow">GITHUB ACTIONS</div><h2>Build minutes and capacity</h2></div>
         <div className="github-capacity-actions"><FeedbackRefreshButton onRefresh={()=>capacityQuery.refetch()} isFetching={capacityQuery.isFetching} testId="button-refresh-github-capacity"/><a href={capacity.billingUrl} target="_blank" rel="noreferrer">View GitHub usage</a></div>
      </div>
      <div className="github-capacity-stats">
         <div><span>Configured monthly allowance</span><strong>{capacity.unlimited?'Unlimited':formatMinutes(capacity.includedMinutes)}</strong></div>
        <div><span>Minutes used {capacity.scope==='account'?'on account':'in this repository'}</span><strong>{formatMinutes(capacity.usedMinutes)}</strong></div>
         <div><span>{capacity.scope==='repository'?'Estimated remaining (repo-only)':'Estimated remaining'}</span><strong>{capacity.unlimited?'Unlimited':formatMinutes(capacity.remainingMinutes)}</strong></div>
      </div>
       <form className="github-allowance-form" onSubmit={saveAllowance} data-testid="form-github-actions-allowance">
         <div><label htmlFor="github-actions-included-minutes">Included monthly minutes</label><small>Default 2,000. This changes the allowance used for estimates; GitHub usage is still reported from available billing data or the repository estimate.</small></div>
         <div className="github-allowance-input-row"><input id="github-actions-included-minutes" type="number" min="1" max="1000000" step="1" value={allowanceInput} onChange={event=>{updateAllowance.reset();setAllowanceInput(event.target.value);}} required data-testid="input-github-actions-allowance"/><button type="submit" className="btn-primary" disabled={updateAllowance.isPending} data-testid="button-save-github-actions-allowance">{updateAllowance.isPending?'Saving…':'Save allowance'} <Check size={15}/></button></div>
         {updateAllowance.isError&&<p className="github-allowance-error" role="alert" data-testid="error-github-actions-allowance">Allowance could not be saved. Refresh the dashboard and try again.</p>}
         {updateAllowance.isSuccess&&<p className="github-allowance-success" role="status" data-testid="status-github-actions-allowance">Monthly allowance saved.</p>}
       </form>
      {!capacity.unlimited&&capacity.includedMinutes!==null&&<div className="github-capacity-meter" aria-label={`${capacityPercent}% of configured monthly allowance used`}><span style={{width:`${capacityPercent}%`}}/></div>}
      <div className="github-build-estimates">
        <div><span>APK builds possible</span><strong>{capacity.unlimited?'Unlimited':capacity.estimatedApkBuilds??'—'}</strong><small>About {capacity.apkAverageMinutes} min per build</small></div>
        <div><span>AAB builds possible</span><strong>{capacity.unlimited?'Unlimited':capacity.estimatedAabBuilds??'—'}</strong><small>About {capacity.aabAverageMinutes} min per build</small></div>
        <div><span>APK runner limit</span><strong>{capacity.maxParallelBuilds} at a time</strong><small>Queued requests start in order</small></div>
      </div>
      <div className="github-queue-summary">
        <span>{capacity.runningBuilds} running</span><span>{capacity.waitingForRunner} waiting for a GitHub runner</span><span>{capacity.queuedBuilds} waiting in our queue</span>
      </div>
      <p className={`github-capacity-note ${capacity.scope==='repository'?'is-estimate':''}`} role="note">{capacity.note}</p>
    </section>}
    <AdminOverviewActivityChart data={data?.activity ?? []}/><div className="admin-lower-grid"><section className="admin-welcome card-surface"><div className="welcome-cloud"><Cloud size={45}/></div><div className="eyebrow">BUILT AROUND CLARITY</div><h2>Keep every build moving.</h2><p>Review customer requests, track progress, and unlock downloads when they’re ready.</p><Link href="/admin/apps" className="btn-primary" data-testid="link-dashboard-apps">Manage app requests <ArrowRight size={15}/></Link></section><section className="quick-links card-surface"><div className="eyebrow">QUICK ACCESS</div><Link href="/admin/apps" data-testid="link-quick-apps"><span className="quick-icon"><AppWindow size={18}/></span><div><b>App requests</b><small>Review, lock or unlock downloads</small></div><ArrowRight size={16}/></Link><Link href="/admin/settings" data-testid="link-quick-settings"><span className="quick-icon"><Settings2 size={18}/></span><div><b>Service settings</b><small>Payment methods and contacts</small></div><ArrowRight size={16}/></Link></section></div></>}
  </AdminShell></AdminGate>;
}
function formatStorageGb(bytes:number) {
  return `${(bytes / 1_000_000_000).toFixed(2)} GB`;
}
function AdminStorage() {
  const query=useGetAdminStorageUsage({query:{queryKey:getGetAdminStorageUsageQueryKey(),refetchInterval:60_000}});
  const update=useUpdateAdminStorageLimit();
  const qc=useQueryClient();
  const [limitGb,setLimitGb]=useState('');
  const data=query.data;
  useEffect(()=>{
    if(data) setLimitGb((data.limitBytes/1_000_000_000).toFixed(1));
  },[data?.limitBytes]);
  const usagePercent=data?Math.min(100,Math.round(((data.usedBytes+data.reservedBytes)/data.limitBytes)*100)):0;
  const saveLimit=(event:FormEvent)=>{
    event.preventDefault();
    const value=Number(limitGb);
    if(!Number.isFinite(value)||value<0.1||value>1000)return;
    if(data&&value*1_000_000_000<data.usedBytes+data.reservedBytes&&!window.confirm('This limit is below current usage. Saving may immediately delete APKs and invalidate their PINs, starting with already-downloaded apps. Continue?'))return;
    update.mutate({data:{limitGb:value}},{onSuccess:(saved)=>{
      qc.setQueryData(getGetAdminStorageUsageQueryKey(),saved);
    }});
  };
  return <AdminGate><AdminShell active="storage">
    <div className="admin-page-heading">
      <div><div className="eyebrow">OBJECT STORAGE</div><h1>Storage usage</h1><p>Monitor bucket space and adjust automatic APK cleanup.</p></div>
      <FeedbackRefreshButton onRefresh={()=>query.refetch()} isFetching={query.isFetching} testId="button-refresh-storage"/>
    </div>
    {query.isLoading?<div className="dashboard-skeleton"><i/><i/></div>:query.isError?<LoadError retry={()=>query.refetch()}/>:data&&<>
      <section className="card-surface storage-capacity-card" data-testid="storage-capacity-summary">
        <div className="storage-capacity-heading"><div><div className="eyebrow">CURRENT USAGE</div><h2>{formatStorageGb(data.usedBytes)}</h2></div><span className={`storage-state ${data.isOverLimit?'is-over':''}`}>{data.isOverLimit?'Over limit':'Within limit'}</span></div>
        <div className="storage-meter" role="progressbar" aria-label="Storage used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={usagePercent}><span style={{width:`${usagePercent}%`}}/></div>
        <div className="storage-capacity-stats"><span>Limit <b>{formatStorageGb(data.limitBytes)}</b></span><span>Upload reservations <b>{formatStorageGb(data.reservedBytes)}</b></span><span>Available <b>{formatStorageGb(data.availableBytes)}</b></span></div>
        <small>Includes all objects in the dedicated bucket. Last checked {new Date(data.checkedAt).toLocaleString()}.</small>
        {data.lastError&&<p className="storage-warning" role="status">{data.lastError}</p>}
        {data.evictedApps>0&&<p className="storage-warning" role="status">{data.evictedApps} older app file(s) were removed to stay within this limit.</p>}
      </section>
      <section className="card-surface storage-limit-card">
        <div className="eyebrow">AUTOMATIC CLEANUP</div><h2>Storage limit</h2>
        <p>Default: 9.5 GB. Change this value here if your Cloudflare plan allowance changes; it is saved in the database and does not require a code edit.</p>
        <p className="storage-limit-warning">If you lower the limit below current usage, existing APKs may be deleted early and their PINs invalidated. Downloaded apps are removed first.</p>
        <form onSubmit={saveLimit} className="storage-limit-form">
          <label htmlFor="storage-limit-gb">Maximum bucket size (GB)</label>
          <div><input id="storage-limit-gb" type="number" min="0.1" max="1000" step="0.1" value={limitGb} onChange={event=>setLimitGb(event.target.value)} required data-testid="input-storage-limit"/><button className="btn-primary" disabled={update.isPending} data-testid="button-save-storage-limit">{update.isPending?'Saving…':'Save limit'} <Check size={15}/></button></div>
        </form>
        {update.isError&&<p className="storage-warning" role="alert">The storage limit could not be saved. Refresh the page and try again.</p>}
      </section>
      <section className="storage-policy-note"><b>When the limit is reached</b><p>The system removes APKs with a successful download first, starting with the oldest download. It then removes the oldest APKs that have not been downloaded. Their PINs stop working immediately; the normal 2-hour and 73-hour retention windows may be shortened to protect storage.</p></section>
    </>}
  </AdminShell></AdminGate>;
}
type PlayStorePackageTarget = {
  pin: string;
  appName: string;
  websiteUrl: string;
  applicationId?: string;
  signingSourceAvailable?: boolean;
  keyVaultAvailable?: boolean;
  packageGeneratedAt?: string | null;
  versionName?: string | null;
  versionCode?: number | null;
};

type PackageNameAvailability = {
  applicationId: string;
  available: boolean;
  suggestedApplicationId: string | null;
};

const PLAY_STORE_PACKAGE_NAME_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){2,}$/;

function suggestNextVersionName(versionName?: string | null, hasPreviousPackage = false): string {
  const match = versionName?.match(/^(\d{1,6})\.(\d{1,6})\.(\d{1,6})$/);
  if (!match) return hasPreviousPackage ? '1.0.1' : '1.0.0';
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (patch < 999999) return `${major}.${minor}.${patch + 1}`;
  if (minor < 999999) return `${major}.${minor + 1}.0`;
  if (major < 999999) return `${major + 1}.0.0`;
  return '1.0.0';
}

function PlayStorePackageDialog({
  target,
  onClose,
  onComplete,
}: {
  target: PlayStorePackageTarget | null;
  onClose: () => void;
  onComplete: () => void;
}) {
  const [applicationId, setApplicationId] = useState('');
  const [versionName, setVersionName] = useState('1.0.0');
  const [signingKeyFile, setSigningKeyFile] = useState<File | null>(null);
  const [signingKeySource, setSigningKeySource] = useState<'automatic' | 'vault' | 'uploaded'>('automatic');
  const [savedSigningKeyStatus, setSavedSigningKeyStatus] = useState<'idle' | 'checking' | 'ready' | 'error'>('idle');
  const [savedSigningKeyAvailable, setSavedSigningKeyAvailable] = useState(Boolean(target?.keyVaultAvailable));
  const [savedSigningKeyError, setSavedSigningKeyError] = useState('');
  const [keyAlias, setKeyAlias] = useState('');
  const [keystorePassword, setKeystorePassword] = useState('');
  const [keyPassword, setKeyPassword] = useState('');
  const [phase, setPhase] = useState<'idle' | 'checking' | 'uploading' | 'building'>('idle');
  const [error, setError] = useState('');
  const [availability, setAvailability] = useState<PackageNameAvailability | null>(null);
  const [availabilityError, setAvailabilityError] = useState('');
  const [checkingAvailability, setCheckingAvailability] = useState(false);
  const [generatedApplicationId, setGeneratedApplicationId] = useState('');
  const signingKeyInputRef = useRef<HTMLInputElement>(null);
  const availabilityRequestIdRef = useRef(0);
  const packageNameCheck = useCheckAdminPlayStorePackageName();
  const checkPackageNameRef = useRef(packageNameCheck.mutateAsync);
  checkPackageNameRef.current = packageNameCheck.mutateAsync;
  const requestUpload = useRequestAdminPlayStoreSigningSourceUpload();
  const completeUpload = useCompleteAdminPlayStoreSigningSourceUpload();
  const verifySavedSigningKey = useVerifyAdminPlayStoreSigningKey();
  const generate = useGenerateAdminPlayStorePackage();

  useEffect(() => {
    setApplicationId(target?.applicationId ?? '');
    setVersionName(suggestNextVersionName(
      target?.versionName,
      Boolean(target?.packageGeneratedAt),
    ));
    setSigningKeyFile(null);
    setSigningKeySource('automatic');
    setSavedSigningKeyStatus('idle');
    setSavedSigningKeyAvailable(Boolean(target?.keyVaultAvailable));
    setSavedSigningKeyError('');
    setKeyAlias('');
    setKeystorePassword('');
    setKeyPassword('');
    setPhase('idle');
    setError('');
    setAvailability(null);
    setAvailabilityError('');
    setCheckingAvailability(false);
    setGeneratedApplicationId('');
    if (signingKeyInputRef.current) signingKeyInputRef.current.value = '';
  }, [target?.pin, target?.applicationId, target?.keyVaultAvailable]);

  useEffect(() => {
    const requestId = ++availabilityRequestIdRef.current;
    const pin = target?.pin;
    const normalizedId = applicationId.trim().toLowerCase();
    if (!pin || !normalizedId || !PLAY_STORE_PACKAGE_NAME_PATTERN.test(normalizedId)) {
      setAvailability(null);
      setAvailabilityError('');
      setCheckingAvailability(false);
      return;
    }

    setAvailability(null);
    setAvailabilityError('');
    setCheckingAvailability(true);
    const timer = window.setTimeout(() => {
      void checkPackageNameRef.current({
        pin,
        data: { applicationId: normalizedId },
      })
        .then(result => {
          if (availabilityRequestIdRef.current === requestId) setAvailability(result);
        })
        .catch(() => {
          if (availabilityRequestIdRef.current === requestId) {
            setAvailabilityError('Could not check this package name. Try checking again.');
          }
        })
        .finally(() => {
          if (availabilityRequestIdRef.current === requestId) setCheckingAvailability(false);
        });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [applicationId, target?.pin]);

  if (!target) return null;
  const busy = phase !== 'idle';
  const isRegeneration = Boolean(target.packageGeneratedAt);
  const savedKeyIsAvailable = Boolean(target.keyVaultAvailable && savedSigningKeyAvailable);
  const normalizedApplicationId = applicationId.trim().toLowerCase();
  const packageNameIsValid = PLAY_STORE_PACKAGE_NAME_PATTERN.test(normalizedApplicationId);
  const versionNameIsValid = /^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(versionName.trim());
  const requiresKeyUpload =
    isRegeneration &&
    !savedKeyIsAvailable &&
    !target.signingSourceAvailable &&
    signingKeySource === 'automatic';
  const needsSavedKeyVerification =
    signingKeySource === 'vault' && savedSigningKeyStatus !== 'ready';
  const packageNameIsAvailable =
    availability?.applicationId === normalizedApplicationId && availability.available;
  const checkPackageNameNow = (candidate: string, pin: string) =>
    checkPackageNameRef.current({ pin, data: { applicationId: candidate } });

  const suggestPackageName = async () => {
    const pin = target.pin;
    const baseName = suggestPlayStorePackageName(target.appName);
    const requestId = ++availabilityRequestIdRef.current;
    setAvailability(null);
    setAvailabilityError('');
    setCheckingAvailability(true);
    try {
      const result = await checkPackageNameNow(baseName, pin);
      if (availabilityRequestIdRef.current !== requestId) return;
      if (!result.suggestedApplicationId) {
        throw new Error('Could not find an available package name. Enter another name.');
      }
      setApplicationId(result.suggestedApplicationId);
      setGeneratedApplicationId(result.suggestedApplicationId);
      setAvailability({
        applicationId: result.suggestedApplicationId,
        available: true,
        suggestedApplicationId: result.suggestedApplicationId,
      });
    } catch (caught) {
      if (availabilityRequestIdRef.current === requestId) {
        setAvailabilityError(
          caught instanceof Error ? caught.message : 'Could not suggest a package name.',
        );
      }
    } finally {
      if (availabilityRequestIdRef.current === requestId) setCheckingAvailability(false);
    }
  };

  const useAvailableSuggestion = () => {
    const suggestion = availability?.suggestedApplicationId;
    if (!suggestion) return;
    availabilityRequestIdRef.current += 1;
    setGeneratedApplicationId('');
    setApplicationId(suggestion);
  };

  const retryAvailabilityCheck = async () => {
    if (!target || !packageNameIsValid) return;
    const requestId = ++availabilityRequestIdRef.current;
    setAvailability(null);
    setAvailabilityError('');
    setCheckingAvailability(true);
    try {
      const result = await checkPackageNameNow(normalizedApplicationId, target.pin);
      if (availabilityRequestIdRef.current === requestId) setAvailability(result);
    } catch {
      if (availabilityRequestIdRef.current === requestId) {
        setAvailabilityError('Could not check this package name. Try checking again.');
      }
    } finally {
      if (availabilityRequestIdRef.current === requestId) setCheckingAvailability(false);
    }
  };

  const useSavedSigningKey = async () => {
    if (!savedKeyIsAvailable) return;
    setSigningKeySource('vault');
    setSavedSigningKeyStatus('checking');
    setSavedSigningKeyError('');
    setSigningKeyFile(null);
    setKeyAlias('');
    setKeystorePassword('');
    setKeyPassword('');
    if (signingKeyInputRef.current) signingKeyInputRef.current.value = '';
    setError('');
    try {
      const result = await verifySavedSigningKey.mutateAsync({ pin: target.pin });
      if (!result.available) {
        throw new Error('No usable saved signing key was found. Upload the original .p12 or .pfx file.');
      }
      setSavedSigningKeyStatus('ready');
    } catch (caught) {
      setSavedSigningKeyStatus('error');
      const errorRecord =
        typeof caught === 'object' && caught !== null
          ? caught as { status?: unknown; data?: unknown }
          : null;
      const responseMessage =
        typeof errorRecord?.data === 'object' &&
        errorRecord.data !== null &&
        'message' in errorRecord.data &&
        typeof errorRecord.data.message === 'string'
          ? errorRecord.data.message.trim()
          : '';
      const isKnownVaultMessage =
        /^(No saved signing key|The saved signing-key record exists, but its private file is missing|Saved signing-key storage could not be reached|The saved signing key could not be unlocked or verified)/i.test(responseMessage);
      const fallbackMessage = errorMessage(caught);
      const message = isKnownVaultMessage ? responseMessage : fallbackMessage;
      const isDefinitivelyUnavailable =
        errorRecord?.status === 404 ||
        errorRecord?.status === 409 ||
        /^(No saved signing key|The saved signing-key record exists, but its private file is missing|The saved signing key could not be unlocked or verified|No usable saved signing key)/i.test(message);
      if (isDefinitivelyUnavailable) setSavedSigningKeyAvailable(false);
      setSavedSigningKeyError(message);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    const normalizedId = normalizedApplicationId;
    if (!PLAY_STORE_PACKAGE_NAME_PATTERN.test(normalizedId)) {
      setError('Enter the exact package name from Google Play Console (for example, com.example.myapp).');
      return;
    }
    if (!versionNameIsValid) {
      setError('Enter a version in the format 1.0.1.');
      return;
    }
    if (requiresKeyUpload && !signingKeyFile) {
      setError('Upload the same signing key used by the existing Play Store app before regenerating this ZIP.');
      return;
    }
    if (needsSavedKeyVerification) {
      setError(savedSigningKeyError || 'Verify the saved signing key or upload the original .p12 or .pfx file.');
      return;
    }
    if (signingKeySource === 'uploaded' && !signingKeyFile) {
      setError('Choose the .p12 or .pfx signing key file again.');
      return;
    }
    let activePhase: 'checking' | 'uploading' | 'building' = 'checking';
    try {
      setPhase('checking');
      const checkedName = await checkPackageNameNow(normalizedId, target.pin);
      setAvailability(checkedName);
      if (!checkedName.available) {
        setError(
          checkedName.suggestedApplicationId
            ? `This package name is already reserved. Use ${checkedName.suggestedApplicationId}, after creating it in Google Play Console.`
            : 'This package name is already reserved. Enter another package name.',
        );
        setPhase('idle');
        return;
      }
      if (signingKeyFile) {
        activePhase = 'uploading';
        setPhase('uploading');
        const signingBundle = await createPlayStoreSigningBundle(signingKeyFile, {
          alias: keyAlias,
          keystorePassword,
          keyPassword,
        });
        const upload = await requestUpload.mutateAsync({
          pin: target.pin,
          data: { sizeBytes: signingBundle.size },
        });
        const result = await fetch(upload.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/zip' },
          body: signingBundle,
        });
        if (!result.ok) {
          const responseBody = await result.json().catch(() => null);
          throw new Error(
            typeof responseBody?.message === 'string'
              ? responseBody.message
              : 'The signing key could not be uploaded. ZIP generation has not started; please retry.',
          );
        }
        await completeUpload.mutateAsync({
          pin: target.pin,
          data: { objectKey: upload.objectKey },
        });
      }
      activePhase = 'building';
      setPhase('building');
      await generate.mutateAsync({
        pin: target.pin,
        data: {
          applicationId: normalizedId,
          versionName: versionName.trim(),
          ...(signingKeySource === 'vault'
            ? { signingKeySource: 'vault' as const }
            : signingKeySource === 'uploaded'
              ? { signingKeySource: 'uploaded' as const }
              : {}),
        },
      });
      onComplete();
      onClose();
    } catch (caught) {
      const fetchFailure =
        caught instanceof TypeError && /fetch/i.test(caught.message);
      const uploadErrorData =
        typeof caught === 'object' && caught !== null && 'data' in caught
          ? caught.data
          : null;
      const uploadResponseMessage =
        typeof uploadErrorData === 'object' &&
        uploadErrorData !== null &&
        'message' in uploadErrorData &&
        typeof uploadErrorData.message === 'string'
          ? uploadErrorData.message.trim()
          : '';
      const safeSigningUploadMessage =
        /^(The signing-key upload is temporarily unavailable|The signing-key vault is not ready|The signing-key vault is temporarily unavailable|This app profile is no longer retained|Wait for the current Play Store package build to finish|Object storage is full|The uploaded signing-key bundle is missing, invalid, or expired|The signing-key bundle is larger than allowed)/i.test(uploadResponseMessage)
          ? uploadResponseMessage
          : '';
      setError(
        fetchFailure
          ? activePhase === 'checking'
            ? 'The server could not check this package name. No signing key was uploaded and ZIP generation did not start. Please retry.'
            : activePhase === 'uploading'
              ? 'The signing key upload could not be confirmed. ZIP generation did not start; please retry the upload.'
              : 'The response was lost while starting ZIP generation. A build may already be running; refresh the Play Store list before retrying.'
          : activePhase === 'uploading' && safeSigningUploadMessage
            ? safeSigningUploadMessage
            : caught instanceof Error
            ? caught.message
            : 'The package could not be prepared. Check the package name and signing key.',
      );
      setPhase('idle');
    }
  };

  return <div className="modal-backdrop" role="presentation" onClick={()=>{if(!busy)onClose();}}>
    <div className="settings-modal card-surface playstore-generate-dialog" role="dialog" aria-modal="true" aria-labelledby="playstore-generate-title" onClick={event=>event.stopPropagation()}>
      <div className="modal-head">
         <div><div className="eyebrow">GOOGLE PLAY PACKAGE</div><h2 id="playstore-generate-title">{isRegeneration?'Regenerate ZIP':'Prepare ZIP'} for {target.appName}</h2></div>
        <button className="icon-button" type="button" onClick={onClose} disabled={busy} aria-label="Close dialog"><X/></button>
      </div>
       <p className="field-help">{isRegeneration?'Keep the existing package name for Play Store updates and enter a version higher than the latest version in Google Play Console. The internal version code increases automatically.':'Create or select the app in Google Play Console first. Suggested names use'}{!isRegeneration&&<> <strong>com.webtoappcloud.&lt;app-name&gt;</strong> and are checked against names assigned by this service. Google Play may already use a name, so confirm it in the Console before generating the ZIP.</>}</p>
      <form onSubmit={submit} className="playstore-generate-form">
        <label htmlFor="playstore-application-id">Google Play package name</label>
         <input id="playstore-application-id" value={applicationId} onChange={event=>{availabilityRequestIdRef.current+=1;setApplicationId(event.target.value.toLowerCase());setGeneratedApplicationId('');setError('');}} placeholder="com.webtoappcloud.myapp" autoComplete="off" required disabled={isRegeneration} data-testid="input-playstore-application-id"/>
         <label htmlFor="playstore-version-name">Version name</label>
         <input id="playstore-version-name" value={versionName} onChange={event=>setVersionName(event.target.value.trim())} placeholder="1.0.1" inputMode="decimal" pattern="[0-9]{1,6}\.[0-9]{1,6}\.[0-9]{1,6}" required data-testid="input-playstore-version-name"/>
         <small className="field-help">Play Store’s numeric version code is assigned automatically and increases with each generated version.</small>
        {generatedApplicationId===normalizedApplicationId&&<p className="generated-package-name" data-testid="text-generated-package-name"><strong>Generated Package Name:</strong> <code>{generatedApplicationId}</code></p>}
        {checkingAvailability&&<p className="package-name-status" role="status" data-testid="state-package-name-checking">Checking package name…</p>}
        {!checkingAvailability&&availability?.applicationId===normalizedApplicationId&&availability.available&&<p className="package-name-status available" role="status" data-testid="state-package-name-available">Available in WebToApp Cloud records. Confirm it in Google Play Console before generating.</p>}
        {!checkingAvailability&&availability?.applicationId===normalizedApplicationId&&!availability.available&&<div className="package-name-status unavailable" role="alert" data-testid="state-package-name-taken">This package name is already assigned in WebToApp Cloud.{availability.suggestedApplicationId&&<button type="button" className="package-name-alternative" onClick={useAvailableSuggestion} data-testid="button-use-package-name-suggestion">Use available suggestion: {availability.suggestedApplicationId}</button>}</div>}
        {availabilityError&&<p className="package-name-status unavailable" role="alert" data-testid="state-package-name-check-error">{availabilityError}</p>}
         {!applicationId.trim()&&<p className="package-name-status unavailable" role="alert" data-testid="state-package-name-required">Enter a Google Play package name before generating the ZIP.</p>}
        {Boolean(applicationId.trim())&&!packageNameIsValid&&<p className="package-name-status unavailable" role="alert">Enter a valid package name, such as com.webtoappcloud.myapp.</p>}
        {availabilityError&&<button type="button" className="package-name-retry" onClick={()=>void retryAvailabilityCheck()} disabled={!packageNameIsValid||checkingAvailability} data-testid="button-retry-package-name-check">Check again</button>}
         {!isRegeneration&&<div className="playstore-package-name-actions">
           <button className="btn-quiet" type="button" onClick={()=>void suggestPackageName()} disabled={busy} data-testid="button-suggest-playstore-id">Suggest package name</button>
           <a className="btn-quiet" href="https://play.google.com/console/" target="_blank" rel="noreferrer" data-testid="link-google-play-console">Open Google Play Console <ExternalLink size={13}/></a>
         </div>}
        <div className="playstore-signing-upload">
           <strong>{isRegeneration?'Signing key for this app':'Signing key (optional)'}</strong>
            <p>{isRegeneration?'Use the saved key or choose the same signing key used by the existing Play Store app.':'Use a saved key or upload a PKCS#12 key to keep using an existing Play Store signing key. Without either, a new key is created.'} The ZIP includes the AAB, listing assets, signing key, and credentials—not Android source code.</p>
             {savedKeyIsAvailable&&signingKeySource==='automatic'&&<p className="playstore-signing-note" role="status">A verified saved key is available in private storage and will be reused unless you choose another source.</p>}
             {!savedKeyIsAvailable&&target.signingSourceAvailable&&signingKeySource==='automatic'&&<p className="playstore-signing-note" role="status">A previous ZIP or uploaded key is available to reuse. Any manually uploaded key is encrypted for retries and added to the permanent recovery vault after a successful signed build.</p>}
             {signingKeySource==='uploaded'&&signingKeyFile&&<p className="playstore-signing-note" role="status">The key will be encrypted and saved with this app profile for retries; its permanent recovery copy is added after a successful signed build.</p>}
           {requiresKeyUpload&&<p className="package-name-status unavailable" role="alert">The previous ZIP and saved key are no longer available. Upload the original .p12 or .pfx signing key to continue.</p>}
          <label htmlFor="playstore-signing-key">Signing key file (.p12 or .pfx)</label>
           <input ref={signingKeyInputRef} className="visually-hidden" id="playstore-signing-key" type="file" accept=".p12,.pfx,application/x-pkcs12" tabIndex={-1} aria-hidden="true" onChange={event=>{const file=event.target.files?.[0]??null;setSigningKeyFile(file);if(file){setSigningKeySource('uploaded');setSavedSigningKeyStatus('idle');setSavedSigningKeyError('');}else{setKeyAlias('');setKeystorePassword('');setKeyPassword('');if(signingKeySource==='uploaded')setSigningKeySource('automatic');}}} data-testid="input-playstore-signing-key"/>
          <div className="signing-file-picker">
             <div className="signing-key-source-actions">
               <button type="button" className="btn-quiet" onClick={()=>signingKeyInputRef.current?.click()} disabled={busy||savedSigningKeyStatus==='checking'} data-testid="button-choose-signing-key">{signingKeyFile?'Change signing key':'Choose signing key file'}</button>
                <button type="button" className="btn-quiet" onClick={()=>void useSavedSigningKey()} disabled={busy||savedSigningKeyStatus==='checking'||!savedKeyIsAvailable} aria-pressed={signingKeySource==='vault'&&savedSigningKeyStatus==='ready'} data-testid="button-use-saved-signing-key">{savedSigningKeyStatus==='checking'?'Checking saved key…':signingKeySource==='vault'&&savedSigningKeyStatus==='ready'?'Saved key selected':savedKeyIsAvailable&&savedSigningKeyStatus==='error'?'Retry saved-key check':savedKeyIsAvailable?'Use saved key':'Saved key unavailable'}</button>
             </div>
               <span role="status" data-testid="text-signing-key-selection">{signingKeyFile?`${signingKeyFile.name} · ${(signingKeyFile.size/1024/1024).toFixed(1)} MB`:signingKeySource==='vault'&&savedSigningKeyStatus==='ready'?'Saved key verified and selected.':signingKeySource==='vault'&&savedSigningKeyStatus==='checking'?'Checking the saved private key…':signingKeySource==='vault'&&savedSigningKeyStatus==='error'?'Saved key could not be selected.':savedKeyIsAvailable?'No new file selected. The saved key will be reused.':target.signingSourceAvailable?'No new file selected. The saved source will be reused.':isRegeneration?'No key selected. The original signing key is required.':'No file selected. A new signing key will be created.'}</span>
          </div>
           {signingKeySource==='vault'&&savedSigningKeyStatus==='ready'&&<p className="playstore-signing-note" role="status" data-testid="state-saved-signing-key-selected">Saved key selected from private storage. Its file and passwords stay on the server.</p>}
           {savedSigningKeyError&&<p className="package-name-status unavailable" role="alert" data-testid="state-saved-signing-key-error">{savedSigningKeyError}</p>}
          {signingKeyFile&&<>
            <label htmlFor="playstore-key-alias">Key alias</label>
            <input id="playstore-key-alias" value={keyAlias} onChange={event=>setKeyAlias(event.target.value)} required autoComplete="off" data-testid="input-playstore-key-alias"/>
            <label htmlFor="playstore-keystore-password">Keystore password</label>
            <input id="playstore-keystore-password" type="password" value={keystorePassword} onChange={event=>setKeystorePassword(event.target.value)} required autoComplete="new-password" data-testid="input-playstore-keystore-password"/>
            <label htmlFor="playstore-key-password">Key password</label>
            <input id="playstore-key-password" type="password" value={keyPassword} onChange={event=>setKeyPassword(event.target.value)} required autoComplete="new-password" data-testid="input-playstore-key-password"/>
            <small>Credentials are bundled with the private key for this build and included in the downloadable ZIP. Keep that ZIP private.</small>
          </>}
        </div>
        {error&&<p className="delete-dialog-error" role="alert" data-testid="state-playstore-generate-error">{error}</p>}
        <div className="dialog-actions">
          <button className="btn-quiet" type="button" onClick={onClose} disabled={busy}>Cancel</button>
           <button className="btn-primary" type="submit" disabled={busy||savedSigningKeyStatus==='checking'||checkingAvailability||!packageNameIsValid||!packageNameIsAvailable||!versionNameIsValid||needsSavedKeyVerification||(requiresKeyUpload&&!signingKeyFile)||(signingKeySource==='uploaded'&&!signingKeyFile)} data-testid="button-confirm-generate-playstore">
             {phase==='checking'?'Checking package name…':phase==='uploading'?'Saving signing key…':phase==='building'?'Starting build…':isRegeneration?'Regenerate ZIP':'Generate ZIP'} <ArrowRight size={15}/>
          </button>
        </div>
      </form>
    </div>
  </div>;
}

function AdminApps() {
  const [page,setPage]=useState(1);const [status,setStatus]=useState('');const [pinInput,setPinInput]=useState('');const [pinFilter,setPinFilter]=useState('');
  const [restartNotice,setRestartNotice]=useState('');
  const [deleteTarget,setDeleteTarget]=useState<AdminApp|null>(null);
  const [playStoreTarget,setPlayStoreTarget]=useState<PlayStorePackageTarget|null>(null);
  const queueOnly=status==='queue';
  const appStatus=status&& !queueOnly?status as 'queued'|'building'|'ready'|'failed'|'expired':undefined;
  const listParams={page,pageSize:10,...(appStatus?{status:appStatus}:{}),...(queueOnly?{queueOnly:true}:{}),...(pinFilter?{pin:pinFilter}:{})};
  const queueCountParams={page:1,pageSize:1,queueOnly:true};
  const queueCountQuery=useListAdminApps(queueCountParams,{query:{queryKey:getListAdminAppsQueryKey(queueCountParams),refetchInterval:15_000}});
  const query=useListAdminApps(listParams,{query:{queryKey:getListAdminAppsQueryKey(listParams),refetchInterval:15_000}});
  const publicConfig=useGetPublicConfig();
  const buildEstimateMinutes=publicConfig.data?.buildEstimateMinutes??60;
  const downloadPolicy=useGetAdminSiteSettings({query:{queryKey:getGetAdminSiteSettingsQueryKey()}});
  const update=useUpdateAdminApp();const deleteRequest=useDeleteAdminApp();const restartBuild=useRestartAdminAppBuild();const updatePolicy=useUpdateAdminSiteSettings();const qc=useQueryClient();const result=query.data;
  const apkConcurrencyLimit=result?.apkConcurrencyLimit??2;
  const changeLock=(pin:string,isUnlocked:boolean)=>update.mutate({pin,data:{isUnlocked}},{onSuccess:()=>qc.invalidateQueries({queryKey:getListAdminAppsQueryKey(listParams)})});
  const toggleGlobalDownloadPolicy=()=>{
    const settings=downloadPolicy.data;
    if(!settings||updatePolicy.isPending)return;
    updatePolicy.mutate(
      {data:{...settings,downloadFeeRequired:!settings.downloadFeeRequired}},
      {onSuccess:(saved)=>{
        qc.setQueryData(getGetAdminSiteSettingsQueryKey(),saved);
        void qc.invalidateQueries({queryKey:getGetPublicConfigQueryKey()});
        void qc.invalidateQueries({queryKey:getListAdminAppsQueryKey()});
      }},
    );
  };
  const startPlayStorePackage=(app:AdminApp)=>setPlayStoreTarget({
    pin:app.pin,
    appName:app.appName,
    websiteUrl:app.websiteUrl,
    signingSourceAvailable:app.signingSourceAvailable,
  });
  const permanentlyDeleteRequest=()=>{
    if(!deleteTarget||deleteRequest.isPending)return;
    deleteRequest.mutate({pin:deleteTarget.pin},{onSuccess:()=>{
      setDeleteTarget(null);
      setPage(1);
      setPinInput('');
      setPinFilter('');
      void qc.invalidateQueries({queryKey:getListAdminAppsQueryKey()});
      void qc.invalidateQueries({queryKey:getListAdminPlayStoreRequestsQueryKey()});
      void qc.invalidateQueries({queryKey:getGetAdminDashboardQueryKey()});
    }});
  };
  const restartFailedBuild=(app:AdminApp)=>{
    if(restartBuild.isPending)return;
    setRestartNotice('');
    restartBuild.reset();
    restartBuild.mutate({pin:app.pin},{onSuccess:()=>{
      setRestartNotice(`Build restart queued for PIN ${app.pin}. Saved request data, including any saved logo, was reused.`);
      void qc.invalidateQueries({queryKey:getListAdminAppsQueryKey()});
      void qc.invalidateQueries({queryKey:getGetAdminDashboardQueryKey()});
    }});
  };
  const submitPinSearch=(event:FormEvent)=>{event.preventDefault();if(!/^[A-Z0-9]{6,12}$/.test(pinInput))return;setPage(1);setPinFilter(pinInput);};
  const clearPinSearch=()=>{setPage(1);setPinInput('');setPinFilter('');};
  return <AdminGate><AdminShell active="apps">
    <div className="admin-page-heading">
      <div><div className="eyebrow">CUSTOMER BUILDS</div><h1>App requests</h1><p>Review build status and manage download access.</p></div>
      <FeedbackRefreshButton onRefresh={()=>query.refetch()} isFetching={query.isFetching} testId="button-refresh-apps"/>
    </div>
    <div className="admin-request-tabs" role="group" aria-label="App request views">
      <button type="button" className={`admin-request-tab ${!queueOnly?'is-active':''}`} aria-pressed={!queueOnly} onClick={()=>{setPage(1);setStatus('');}} data-testid="button-tab-all-apps">
        <span>All requests</span><small>Newest first</small>
      </button>
      <button type="button" className={`admin-request-tab ${queueOnly?'is-active':''}`} aria-pressed={queueOnly} onClick={()=>{setPage(1);setStatus('queue');}} data-testid="button-tab-build-queue">
        <span className="admin-request-tab-title"><span>Build queue</span>{queueCountQuery.data&&<span className="admin-request-queue-count" data-testid="badge-admin-build-queue" aria-label={`${queueCountQuery.data.total} active build requests`}>{queueCountQuery.data.total}</span>}</span><small>Waiting and building · oldest first</small>
      </button>
      <Link href="/admin/playstore" className="admin-request-tab" data-testid="link-tab-playstore-packages">
        <span>Play Store packages</span><small>14 days, renewed when a package build starts</small>
      </Link>
    </div>
    <section className="download-policy-card card-surface" data-testid="section-global-download-policy">
      <div>
        <div className="eyebrow">GLOBAL APK DOWNLOAD ACCESS</div>
        <h2>Download button access</h2>
        <p>{downloadPolicy.data?.downloadFeeRequired
          ? 'Locked mode is active. Customers see the existing payment instructions and download-support WhatsApp option. You can still unlock an individual request after payment.'
          : 'Downloads are unlocked for everyone by default. No payment or payment WhatsApp option is shown; the Google Play publishing offer stays available.'}</p>
        {updatePolicy.isError&&<p className="error-inline" role="alert" data-testid="state-download-policy-error">Download access could not be updated. Please try again.</p>}
        {downloadPolicy.isError&&<p className="error-inline" role="alert" data-testid="state-download-policy-load-error">Download access setting could not be loaded.</p>}
      </div>
      {downloadPolicy.isLoading
        ? <span className="field-help">Loading access setting…</span>
        : downloadPolicy.isError
          ? <FeedbackRefreshButton onRefresh={()=>downloadPolicy.refetch()} isFetching={downloadPolicy.isFetching} label="Retry" workingLabel="Retrying…" successLabel="Loaded" failureLabel="Retry failed" testId="button-retry-download-policy"/>
          : <button
              className={`download-policy-switch ${downloadPolicy.data?.downloadFeeRequired?'is-locked':''}`}
              type="button"
              role="switch"
              aria-checked={!downloadPolicy.data?.downloadFeeRequired}
              aria-label="Unlock APK downloads for everyone"
              disabled={updatePolicy.isPending}
              onClick={toggleGlobalDownloadPolicy}
              data-testid="switch-global-download-policy"
            >
              <span aria-hidden="true"/>
              <b>{updatePolicy.isPending?'Saving…':downloadPolicy.data?.downloadFeeRequired?'Payment required':'Unlocked for everyone'}</b>
            </button>}
    </section>
    <div className="table-toolbar">
      <div className="table-count">{result?`${result.total} ${queueOnly?'active build':'request'}${result.total===1?'':'s'}`:'Loading requests'}</div>
      <div className="table-toolbar-controls">
        <form className="pin-search-form" onSubmit={submitPinSearch} role="search">
          <Search size={15}/>
           <input type="search" inputMode="text" autoCapitalize="off" value={pinInput} onChange={e=>setPinInput(e.target.value.replace(/[^A-Za-z0-9_~-]/g,'').slice(0,12))} placeholder="Search PIN" aria-label="Search app requests by PIN" data-testid="input-search-app-pin"/>
           <button type="submit" disabled={!/^(?:[A-Za-z0-9_~-]{6}|[A-Z0-9]{12})$/.test(pinInput)} data-testid="button-search-app-pin">Search</button>
          {pinFilter&&<button type="button" className="pin-search-clear" onClick={clearPinSearch} aria-label="Clear PIN search" data-testid="button-clear-app-pin">Clear</button>}
        </form>
        {!queueOnly&&<label className="filter-select"><select value={status} onChange={e=>{setPage(1);setStatus(e.target.value);}} aria-label="Filter by status" data-testid="select-app-status">
           <option value="">All requests · newest first</option><option value="queued">Queued</option><option value="building">Building</option><option value="ready">Ready</option><option value="failed">Failed</option><option value="expired">Expired</option>
        </select></label>}
      </div>
    </div>
    {queueOnly&&<p className="queue-order-note">Waiting and building requests are ordered first-in, first-out. Queue numbers show each request’s current position.</p>}
    <div className="table-card card-surface">
      {query.isLoading?<div className="table-skeleton"><i/><i/><i/><i/></div>:query.isError?<LoadError retry={()=>query.refetch()}/>:!result?.items.length?
        <div className="empty-state"><div className="empty-icon"><AppWindow/></div><h3>{pinFilter?'No matching request':queueOnly?'The build queue is empty':'No requests here yet'}</h3><p>{pinFilter?`No app request matches PIN ${pinFilter}.`:queueOnly?'There are no active builds waiting or running right now.':'When customers request an app, their build details will appear here.'}</p></div>:
        <div className="table-scroll"><table><thead><tr>{queueOnly&&<th>QUEUE</th>}<th>APP</th><th>WEBSITE</th><th>STATUS</th><th>REQUEST / EST. READY</th><th>DOWNLOAD ACCESS</th><th>PLAY STORE</th><th>ACTIONS</th></tr></thead>
          <tbody>{result.items.map(app=><tr key={app.pin} data-testid={`row-app-${app.pin}`}>
            {queueOnly&&<td className="font-mono" data-testid={`text-queue-number-${app.pin}`}>{app.queueNumber===null||app.queueNumber===undefined?'—':`#${app.queueNumber}`}</td>}
            <td><b>{app.appName}</b><small className="pin-small font-mono">PIN {app.pin}</small><small className="app-download-summary" data-testid={`text-app-download-count-${app.pin}`}>APK downloads <b>{(app.downloadCount ?? 0).toLocaleString()}</b></small></td>
            <td><a href={app.websiteUrl} target="_blank" rel="noreferrer" className="table-link">{app.websiteUrl}<ExternalLink size={12}/></a></td>
              <td><span className={`status-pill status-${app.status}`}>{app.status}</span>{(app.status==='queued'||app.status==='building')&&<small>{app.status==='building'?'Running on GitHub':app.githubBuildDispatchedAt?'Waiting for a GitHub runner':'Waiting for an APK runner slot'}</small>}{app.status==='failed'&&app.buildError&&<small className="admin-app-build-error" data-testid={`text-build-error-${app.pin}`}>{app.buildError}</small>}</td>
              <td><span>{new Date(app.createdAt).toLocaleString([], {dateStyle:'medium',timeStyle:'short'})}</span>{(app.status==='queued'||app.status==='building')&&<small>{app.queueNumber!==null&&app.queueNumber!==undefined?`${app.status==='building'?'Active build':'Waiting request'} · ${Math.max(0,Math.floor((Date.now()-Date.parse(app.buildQueueEnteredAt))/60_000))} min · queue #${app.queueNumber} · est. ready ${new Date(Date.parse(app.buildQueueEnteredAt)+Math.ceil(app.queueNumber/apkConcurrencyLimit)*buildEstimateMinutes*60_000).toLocaleString([], {dateStyle:'medium',timeStyle:'short'})}`:'Queue estimate unavailable'}</small>}</td>
            <td><span className={`access-tag ${app.isUnlocked?'is-unlocked':''}`}>{app.isUnlocked?'Unlocked':'Locked'}</span></td>
            <td>{Date.parse(app.profileExpiresAt)<=Date.now()
              ? <button className="small-action playstore-action" type="button" disabled aria-label={`Play Store profile expired for ${app.appName}`} title="The 14-day app profile has expired." data-testid={`button-generate-playstore-${app.pin}`}>Profile expired</button>
              : !app.playStoreStatus||app.playStoreStatus==='available'
               ? <button className="small-action playstore-action" type="button" onClick={()=>startPlayStorePackage(app)} aria-label={`Set up Play Store ZIP for ${app.appName}`} data-testid={`button-generate-playstore-${app.pin}`}>
                   <GooglePlayMark/> Generate ZIP
                </button>
              : <Link className="small-action playstore-action" href="/admin/playstore" data-testid={`link-playstore-package-${app.pin}`}>View package</Link>}
            </td>
             <td><div className="admin-app-actions">
                {app.status==='failed'&&<button
                  className="small-action restart-action"
                  type="button"
                  onClick={()=>restartFailedBuild(app)}
                  disabled={restartBuild.isPending}
                  aria-label={`Restart APK build for ${app.appName}`}
                  title="Reuse saved request data without entering it again"
                  data-testid={`button-restart-app-${app.pin}`}
                ><RefreshCw size={14}/>{restartBuild.isPending?'Restarting…':'Restart'}</button>}
               <button
                 className="small-action delete-action"
                 type="button"
                 onClick={()=>{deleteRequest.reset();setDeleteTarget(app);}}
                 disabled={deleteRequest.isPending}
                 aria-label={`Delete ${app.appName} permanently`}
                 title={`Delete ${app.appName} permanently`}
                 data-testid={`button-delete-app-${app.pin}`}
               ><Trash2 size={15}/></button>
               {downloadPolicy.data?.downloadFeeRequired
                 ? <button className={`small-action ${app.isUnlocked?'lock-action':'unlock-action'}`} onClick={()=>changeLock(app.pin,!app.isUnlocked)} disabled={update.isPending} data-testid={`button-toggle-lock-${app.pin}`}>{app.isUnlocked?<><LockKeyhole size={13}/> Lock</>:<><Check size={13}/> Unlock</>}</button>
                 : null}
             </div></td>
          </tr>)}</tbody>
        </table></div>}
    </div>
    {restartBuild.isError&&<div className="error-box admin-action-error" role="alert" data-testid="state-restart-app-error">{errorMessage(restartBuild.error)}</div>}
    {restartNotice&&<div className="success-box admin-action-success" role="status" data-testid="state-restart-app-success">{restartNotice}</div>}
    {update.isError&&<div className="error-box admin-action-error" data-testid="state-lock-error">Could not update request-specific download access. Please retry the action.</div>}
    {deleteRequest.isError&&<div className="error-box admin-action-error" role="alert" data-testid="state-delete-app-error">The request was not removed completely. Its record was kept; check storage and GitHub access, then retry.</div>}
    <div className="pagination"><span>{result?`Page ${result.page} of ${Math.max(1,Math.ceil(result.total/result.pageSize))}`:'—'}</span><div>
      <button className="page-button" onClick={()=>setPage(Math.max(1,page-1))} disabled={page<=1} aria-label="Previous page" data-testid="button-page-previous"><ChevronLeft size={16}/></button>
      <button className="page-button" onClick={()=>setPage(page+1)} disabled={!result||page>=Math.ceil(result.total/result.pageSize)} aria-label="Next page" data-testid="button-page-next"><ChevronRight size={16}/></button>
    </div></div>
    <AlertDialog
      open={Boolean(deleteTarget)}
      onOpenChange={(open)=>{if(!open&&!deleteRequest.isPending)setDeleteTarget(null);}}
    >
      <AlertDialogContent data-testid="dialog-delete-app">
        <AlertDialogHeader>
          <AlertDialogTitle>Permanently delete this app request?</AlertDialogTitle>
          <AlertDialogDescription>
            {deleteTarget
              ? `This permanently removes “${deleteTarget.appName}” (PIN ${deleteTarget.pin}) and its saved files. Its package name will be released for reuse unless another retained request still uses it. Automatic expiry does not release package names.`
              : 'This request and all its related data will be permanently removed.'}
          </AlertDialogDescription>
          {deleteRequest.isError&&<p className="delete-dialog-error" role="alert" data-testid="state-delete-app-dialog-error">Some files could not be removed. The request is still saved; retry after storage and GitHub are available.</p>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteRequest.isPending}>Cancel</AlertDialogCancel>
          <button
            className="btn-danger-confirm"
            type="button"
            onClick={permanentlyDeleteRequest}
            disabled={deleteRequest.isPending}
            data-testid="button-confirm-delete-app"
          >{deleteRequest.isPending?'Deleting files…':'Delete permanently'}</button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    <PlayStorePackageDialog
      target={playStoreTarget}
      onClose={()=>setPlayStoreTarget(null)}
      onComplete={()=>{
        void qc.invalidateQueries({queryKey:getListAdminAppsQueryKey()});
        void qc.invalidateQueries({queryKey:getListAdminPlayStoreRequestsQueryKey()});
      }}
    />
  </AdminShell></AdminGate>;
}

function AdminPlayStorePackageNameRecovery() {
  const [applicationId, setApplicationId] = useState('');
  const [confirmationName, setConfirmationName] = useState('');
  const [releaseMessage, setReleaseMessage] = useState('');
  const [releaseError, setReleaseError] = useState('');
  const [packageNameValidationError, setPackageNameValidationError] = useState('');
  const packageNameInputRef = useRef<HTMLInputElement>(null);
  const releasePackageName = useReleaseAdminPlayStorePackageName();
  const normalizedApplicationId = applicationId.trim().toLowerCase();
  const validPackageName = PLAY_STORE_PACKAGE_NAME_PATTERN.test(normalizedApplicationId);

  const requestRelease = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setReleaseMessage('');
    setReleaseError('');
    if (!normalizedApplicationId) {
      setPackageNameValidationError('Enter the Google Play package name first.');
      packageNameInputRef.current?.focus();
      return;
    }
    if (!validPackageName) {
      setPackageNameValidationError('Enter a valid package name, such as com.example.app.');
      packageNameInputRef.current?.focus();
      return;
    }
    setPackageNameValidationError('');
    setConfirmationName(normalizedApplicationId);
  };

  const confirmRelease = async () => {
    if (!confirmationName) return;
    try {
      const result = await releasePackageName.mutateAsync({
        data: { applicationId: confirmationName },
      });
      setReleaseMessage(
        result.status === 'released'
          ? `${result.applicationId} is now available.`
          : `${result.applicationId} was already available.`,
      );
      setApplicationId('');
    } catch (caught) {
      const details = caught as {
        message?: string;
        status?: number;
        statusCode?: number;
        data?: { message?: string };
        response?: { data?: { message?: string } };
      };
      setReleaseError(
        details.data?.message ??
          details.response?.data?.message ??
          (details.status === 409 || details.statusCode === 409
            ? 'This package name is still linked to an app request and cannot be released.'
            : undefined) ??
          details.message ??
          'The package name could not be released. Please try again.',
      );
    } finally {
      setConfirmationName('');
    }
  };

  return <>
    <section className="playstore-package-recovery card-surface" aria-labelledby="package-recovery-title">
      <div>
        <h2 id="package-recovery-title">Release an unused package name</h2>
        <p>Manual request deletion releases its package name. Automatic profile or file expiry keeps reservations. Use this for an orphaned name; one linked to a retained request is protected.</p>
      </div>
      <form className="playstore-package-recovery-form" onSubmit={requestRelease}>
        <label className="application-id-field">
          <span>Google Play package name</span>
          <input
            className="field"
            type="text"
            value={applicationId}
            ref={packageNameInputRef}
            onChange={(event) => {
              setApplicationId(event.target.value);
              setPackageNameValidationError('');
              setReleaseMessage('');
              setReleaseError('');
            }}
            placeholder="com.example.app"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-required="true"
            aria-invalid={Boolean(packageNameValidationError)}
            aria-describedby={packageNameValidationError ? 'release-package-name-validation-error' : undefined}
            data-testid="input-package-name-release"
          />
          {packageNameValidationError && <small className="package-name-validation-error" id="release-package-name-validation-error" role="alert" data-testid="state-release-package-name-validation-error">{packageNameValidationError}</small>}
        </label>
        <button className="btn-quiet" type="submit" disabled={releasePackageName.isPending} data-testid="button-release-package-name">
          Release package name <ArrowRight size={15}/>
        </button>
      </form>
      {releaseMessage && <p className="package-recovery-success" role="status">{releaseMessage}</p>}
      {releaseError && <p className="package-recovery-error" role="alert">{releaseError}</p>}
    </section>

    <AlertDialog
      open={Boolean(confirmationName)}
      onOpenChange={(open) => {
        if (!open && !releasePackageName.isPending) setConfirmationName('');
      }}
    >
      <AlertDialogContent data-testid="dialog-release-package-name">
        <AlertDialogHeader>
          <AlertDialogTitle>Make this package name available?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes WebToApp Cloud’s reservation for {confirmationName}. The name can then be used for another request. A name linked to a retained app request will be protected.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={releasePackageName.isPending}>Cancel</AlertDialogCancel>
          <button className="btn-primary" type="button" onClick={() => void confirmRelease()} disabled={releasePackageName.isPending} aria-busy={releasePackageName.isPending} data-testid="button-confirm-release-package-name">
            {releasePackageName.isPending ? <><RefreshCw size={14} className="spin"/> Releasing…</> : <>Make available <ArrowRight size={15}/></>}
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>;
}

function AdminSigningKeyRecovery() {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [downloaded, setDownloaded] = useState(false);

  const recover = async (event: FormEvent) => {
    event.preventDefault();
    if (!/^(?:[0-9]{6}|[A-Z0-9]{12})$/.test(pin) || busy) return;
    setBusy(true);
    setError('');
    setDownloaded(false);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/admin/playstore-signing-vault/download`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin }),
          credentials: 'include',
          cache: 'no-store',
        },
      );
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(
          typeof body?.message === 'string'
            ? body.message
            : 'The signing-key backup could not be downloaded.',
        );
      }
      const content = await response.blob();
      const objectUrl = URL.createObjectURL(content);
      const disposition = response.headers.get('Content-Disposition') ?? '';
      const filename = disposition.match(/filename="?([^";]+)"?/i)?.[1]
        ?? 'WebToAppCloud-signing-key.zip';
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
      setDownloaded(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The signing-key backup could not be downloaded.');
    } finally {
      setBusy(false);
    }
  };

  return <section className="editor-panel card-surface signing-vault-recovery" data-testid="section-signing-key-recovery">
    <div className="editor-section-title"><span className="quick-icon"><ShieldCheck size={18}/></span><div><b>Recover a signing-key backup</b><small>Available only to an authenticated administrator.</small></div></div>
    <p>Enter the request PIN to download its encrypted-vault backup. It contains the private signing key and its passwords; store the ZIP offline and keep it private. Customer PIN access can expire while this admin recovery record remains available.</p>
    <form className="settings-form" onSubmit={recover}>
      <label htmlFor="signing-recovery-pin">Request PIN</label>
      <input
        id="signing-recovery-pin"
        className="field font-mono"
        value={pin}
        onChange={event=>setPin(event.target.value.replace(/[^A-Za-z0-9_~-]/g,'').slice(0,12))}
        inputMode="text"
        autoCapitalize="off"
        autoComplete="off"
        maxLength={12}
        required
        placeholder="Enter the request PIN"
        data-testid="input-signing-recovery-pin"
      />
      <div className="dialog-actions">
        <button className="btn-primary" type="submit" disabled={busy||!(/^(?:[A-Za-z0-9_~-]{6}|[A-Z0-9]{12})$/.test(pin))} data-testid="button-recover-signing-key">
          <ArrowDownToLine size={15}/>{busy?'Preparing download…':'Download key backup'}
        </button>
      </div>
    </form>
    {downloaded&&<p className="package-name-status available" role="status" data-testid="state-signing-key-downloaded">The recovery ZIP was downloaded. Keep it secure.</p>}
    {error&&<p className="error-inline" role="alert" data-testid="state-signing-key-recovery-error">{error}</p>}
  </section>;
}

function AdminPlayStoreRequests() {
  const [page,setPage]=useState(1);
  const [view,setView]=useState<'packages'|'signing-keys'>('packages');
  const [playStoreTarget,setPlayStoreTarget]=useState<PlayStorePackageTarget|null>(null);
  const [stopTarget,setStopTarget]=useState<{pin:string;appName:string}|null>(null);
  const [stopError,setStopError]=useState('');
  const pageSize=10;
  const params={page,pageSize};
  const query=useListAdminPlayStoreRequests(params,{query:{queryKey:getListAdminPlayStoreRequestsQueryKey(params),refetchInterval:15_000}});
  const qc=useQueryClient();
  const cancelBuild=useCancelAdminPlayStorePackage({
    mutation:{
      onSuccess:()=>{
        setStopTarget(null);
        setStopError('');
        void qc.invalidateQueries({queryKey:getListAdminPlayStoreRequestsQueryKey()});
      },
      onError:(error)=>setStopError(errorMessage(error)),
    },
  });
  const result=query.data;
  const pageCount=Math.max(1,Math.ceil((result?.total??0)/pageSize));
  const packageHref=(pin:string)=>`${API_BASE_URL}/api/admin/playstore-requests/${encodeURIComponent(pin)}/download`;
  return <AdminGate><AdminShell active="playstore">
    <div className="admin-page-heading">
      <div><div className="eyebrow">SELECTED REQUESTS</div><h1>Play Store packages</h1><p>Package status and ZIP downloads.</p></div>
      <FeedbackRefreshButton onRefresh={()=>query.refetch()} isFetching={query.isFetching} testId="button-refresh-playstore"/>
    </div>
    <div className="admin-request-tabs" role="tablist" aria-label="Play Store tools">
      <button type="button" role="tab" aria-selected={view==='packages'} className={`admin-request-tab ${view==='packages'?'is-active':''}`} onClick={()=>setView('packages')} data-testid="tab-playstore-packages"><span>Packages</span><small>Generate and manage ZIPs</small></button>
      <button type="button" role="tab" aria-selected={view==='signing-keys'} className={`admin-request-tab ${view==='signing-keys'?'is-active':''}`} onClick={()=>setView('signing-keys')} data-testid="tab-signing-key-recovery"><span>Signing-key recovery</span><small>Download a secure backup by PIN</small></button>
    </div>
    {view==='signing-keys'
      ? <AdminSigningKeyRecovery/>
      : <>
    <div className="playstore-security-note"><ShieldCheck size={15}/><span>Signing keys are encrypted in private storage and are never sent to customers as separate recovery links.</span></div>
    <AdminPlayStorePackageNameRecovery/>
    <div className="table-toolbar"><div className="table-count">{result?`${result.total} selected request${result.total===1?'':'s'}`:'Loading packages'}</div><span className="field-help">Newest first</span></div>
    {query.isLoading?<div className="table-card card-surface"><div className="table-skeleton"><i/><i/><i/></div></div>:query.isError?<LoadError retry={()=>query.refetch()}/>:!result?.items.length?
      <div className="empty-state card-surface"><div className="empty-icon"><GooglePlayMark/></div><h3>No selected requests</h3><p>Start a Play Store ZIP from the App requests tab.</p></div>:
      <div className="playstore-request-list">{result.items.map(app=>{
        const profileRetained=Date.parse(app.profileExpiresAt)>Date.now();
        const openGenerator=()=>setPlayStoreTarget({
          pin:app.pin,
          appName:app.appName,
          websiteUrl:app.websiteUrl,
          applicationId:app.applicationId,
          signingSourceAvailable:app.signingSourceAvailable,
          keyVaultAvailable:app.keyVaultAvailable,
          packageGeneratedAt:app.packageGeneratedAt,
          versionName:app.versionName,
          versionCode:app.versionCode,
        });
        return <article className="playstore-request-card card-surface" key={app.pin} data-testid={`row-playstore-${app.pin}`}>
          <div className="playstore-request-main">
            {app.logoUrl?<img className="playstore-request-logo" src={app.logoUrl} alt={`${app.appName} app logo`} loading="lazy"/>:<span className="playstore-request-logo is-empty"><Smartphone size={20}/></span>}
            <div className="playstore-request-details">
              <div className="playstore-request-title"><div><h2>{app.appName}</h2><span className="pin-small font-mono">PIN {app.pin}</span></div><span className={`status-pill status-${app.packageStatus==='ready'?'ready':app.packageStatus==='building'?'building':app.packageStatus==='available'?'queued':'failed'}`}>{app.packageStatus.replace('_',' ')}</span></div>
              <a className="table-link" href={app.websiteUrl} target="_blank" rel="noreferrer">{app.websiteUrl}<ExternalLink size={12}/></a>
              <div className="playstore-request-meta"><span className="font-mono">{app.applicationId||'Package name not set'}</span>{app.versionName&&<span>Version {app.versionName}{app.versionCode?` · code ${app.versionCode}`:''}</span>}{app.packageStatus==='ready'&&app.packageExpiresAt&&<span>ZIP expires {new Date(app.packageExpiresAt).toLocaleString()}</span>}</div>
              {app.packageRemovedEarlyAt&&<p className="storage-warning" role="status">Storage cleanup removed the previous package early on {new Date(app.packageRemovedEarlyAt).toLocaleString()}. The saved profile is still available.</p>}
              {app.packageError&&<p className="storage-warning" role="alert">{app.packageError}</p>}
            </div>
          </div>
          <div className="playstore-request-actions">
            {!profileRetained
              ? <button className="btn-primary" type="button" disabled data-testid={`button-profile-expired-${app.pin}`}>Profile expired</button>
              : app.packageStatus==='ready'
                ? <><a className="btn-primary" href={packageHref(app.pin)} target="_blank" rel="noreferrer noopener" data-testid={`button-download-playstore-${app.pin}`}><ArrowDownToLine size={15}/> Download ZIP</a><button className="btn-quiet" type="button" onClick={openGenerator} data-testid={`button-regenerate-playstore-${app.pin}`}>Regenerate ZIP <RefreshCw size={14}/></button></>
                : app.packageStatus==='building'
                  ? <div className="playstore-building-state">
                      <span><RefreshCw size={14} className="spin"/> {app.cancellationRequested?'Stop requested; checking GitHub…':'Package is building…'}</span>
                      <button
                        className="btn-quiet"
                        type="button"
                        onClick={()=>{setStopError('');setStopTarget({pin:app.pin,appName:app.appName});}}
                        aria-label={`Stop package build for ${app.appName}`}
                        data-testid={`button-stop-playstore-${app.pin}`}
                      ><Square size={13}/> {app.cancellationRequested?'Retry stop':'Stop'}</button>
                    </div>
                  : <button className="btn-primary" type="button" onClick={openGenerator} data-testid={app.packageGeneratedAt?`button-regenerate-playstore-${app.pin}`:`button-generate-playstore-${app.pin}`}>{app.packageGeneratedAt?'Regenerate ZIP':app.packageStatus==='failed'?'Retry package':'Generate Play Store ZIP'} <ArrowRight size={15}/></button>}
          </div>
        </article>;
      })}</div>}
    <div className="pagination"><span>Page {page} of {pageCount}</span><div><button className="page-button" onClick={()=>setPage(Math.max(1,page-1))} disabled={page<=1} aria-label="Previous page"><ChevronLeft size={16}/></button><button className="page-button" onClick={()=>setPage(page+1)} disabled={!result||page>=pageCount} aria-label="Next page"><ChevronRight size={16}/></button></div></div>
    <PlayStorePackageDialog
      target={playStoreTarget}
      onClose={()=>setPlayStoreTarget(null)}
      onComplete={()=>{
        void qc.invalidateQueries({queryKey:getListAdminPlayStoreRequestsQueryKey()});
        void qc.invalidateQueries({queryKey:getListAdminAppsQueryKey()});
      }}
    />
    <AlertDialog
      open={Boolean(stopTarget)}
      onOpenChange={(open)=>{if(!open&&!cancelBuild.isPending){setStopTarget(null);setStopError('');}}}
    >
      <AlertDialogContent data-testid="dialog-stop-playstore-build">
        <AlertDialogHeader>
          <AlertDialogTitle>Stop this Play Store build?</AlertDialogTitle>
          <AlertDialogDescription>
            {stopTarget
              ? `This will stop only the GitHub Actions build for “${stopTarget.appName}” (PIN ${stopTarget.pin}). If the run has already failed, its stale Building state will be recovered so you can retry. Any previously ready ZIP and the saved signing key will be kept.`
              : 'This stops only the matching Play Store package build.'}
          </AlertDialogDescription>
          {stopError&&<p className="delete-dialog-error" role="alert" data-testid="state-stop-playstore-error">{stopError}</p>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={cancelBuild.isPending}>Keep building</AlertDialogCancel>
          <button
            className="btn-danger-confirm"
            type="button"
            onClick={()=>{if(stopTarget)cancelBuild.mutate({pin:stopTarget.pin});}}
            disabled={cancelBuild.isPending}
            aria-busy={cancelBuild.isPending}
            data-testid="button-confirm-stop-playstore-build"
          >{cancelBuild.isPending?<><RefreshCw size={14} className="spin"/> Stopping…</>:<><Square size={13}/> Stop build</>}</button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
      </>}
  </AdminShell></AdminGate>;
}

function AdminLogs() {
  const [page, setPage] = useState(1);
  const [copyCount, setCopyCount] = useState(50);
  const [bulkCopyStatus, setBulkCopyStatus] = useState<'idle' | 'copying' | 'copied' | 'failed'>('idle');
  const [copyState, setCopyState] = useState<{
    id: AdminSystemLog['id'];
    status: 'copied' | 'failed';
  } | null>(null);
  const pageSize = 20;
  const query = useListAdminSystemLogs({ page, pageSize });
  const result = query.data;
  const pageCount = Math.max(1, Math.ceil((result?.total ?? 0) / pageSize));
  const getLogLastSeenAt = (log: AdminSystemLog) => (
    log.occurrenceCount > 1 ? log.lastSeenAt : log.createdAt
  );
  const getLogSource = (log: AdminSystemLog) => (
    typeof log.meta.source === 'string'
      ? log.meta.source.replaceAll('_', ' ').replaceAll('.', ' / ')
      : 'api server'
  );
  const copyLogDetails = async (log: AdminSystemLog) => {
    const content = [
      `Level: ${log.level}`,
      `Source: ${getLogSource(log)}`,
      `Occurrences: ${log.occurrenceCount}`,
      `First seen: ${new Date(log.createdAt).toLocaleString()}`,
      `Last seen: ${new Date(getLogLastSeenAt(log)).toLocaleString()}`,
      `Message: ${log.message}`,
      `Metadata:\n${JSON.stringify(log.meta, null, 2) ?? 'No metadata'}`,
      `Stack trace:\n${log.stack || 'No stack trace was captured.'}`,
    ].join('\n\n');
    try {
      await navigator.clipboard.writeText(content);
      setCopyState({ id: log.id, status: 'copied' });
      window.setTimeout(() => {
        setCopyState((current) => current?.id === log.id ? null : current);
      }, 1800);
    } catch {
      setCopyState({ id: log.id, status: 'failed' });
      window.setTimeout(() => {
        setCopyState((current) => current?.id === log.id ? null : current);
      }, 2500);
    }
  };
  const copyLatestLogs = async () => {
    setBulkCopyStatus('copying');
    try {
      const latest = await listAdminSystemLogs({ page: 1, pageSize: copyCount });
      const content = latest.items.map((log) => [
        `Level: ${log.level}`,
        `Source: ${getLogSource(log)}`,
          `Occurrences: ${log.occurrenceCount}`,
          `First seen: ${new Date(log.createdAt).toLocaleString()}`,
          `Last seen: ${new Date(getLogLastSeenAt(log)).toLocaleString()}`,
        `Message: ${log.message}`,
        `Metadata:\n${JSON.stringify(log.meta, null, 2) ?? 'No metadata'}`,
        `Stack trace:\n${log.stack || 'No stack trace was captured.'}`,
      ].join('\n\n')).join('\n\n------------------------------\n\n');
      await navigator.clipboard.writeText(content
        ? `Latest ${latest.items.length} system logs (newest first)\n\n${content}`
        : 'No system logs are available.');
      setBulkCopyStatus('copied');
      window.setTimeout(() => setBulkCopyStatus('idle'), 2000);
    } catch {
      setBulkCopyStatus('failed');
      window.setTimeout(() => setBulkCopyStatus('idle'), 2500);
    }
  };

  return <AdminGate><AdminShell active="logs">
    <div className="admin-page-heading">
      <div><div className="eyebrow">APP DIAGNOSTICS</div><h1>System logs</h1><p>App server, browser, GitHub build, and forwarded hosting-runtime errors stay here for three days.</p><p>If your hosting provider supports an HTTP/JSON log drain, set <code>RUNTIME_LOG_SINK_TOKEN</code> on the API service and send warning/error logs with Bearer authentication to <code>/api/telemetry/runtime</code>. Build and platform control-plane logs stay separate unless your provider forwards them.</p></div>
      <FeedbackRefreshButton onRefresh={() => query.refetch()} isFetching={query.isFetching} testId="button-refresh-system-logs"/>
    </div>
    <div className="table-toolbar system-log-toolbar">
      <div className="table-count">{result ? `${result.total} unique log entr${result.total === 1 ? 'y' : 'ies'}` : 'Loading logs'}</div>
      {result && <span className="system-log-page-count">Page {result.page} of {pageCount}</span>}
      <div className="system-log-bulk-copy">
        <label htmlFor="system-log-copy-count">Copy latest</label>
        <select
          id="system-log-copy-count"
          value={copyCount}
          onChange={(event) => setCopyCount(Number(event.target.value))}
          aria-label="Number of latest logs to copy"
          data-testid="select-system-log-copy-count"
        >
          <option value={50}>50 logs</option>
          <option value={100}>100 logs</option>
        </select>
        <button
          type="button"
          className="btn-quiet"
          onClick={() => void copyLatestLogs()}
          disabled={!result?.total || bulkCopyStatus === 'copying'}
          aria-label={bulkCopyStatus === 'copied' ? 'Latest logs copied' : 'Copy latest system logs'}
          data-testid="button-copy-latest-system-logs"
        >
          {bulkCopyStatus === 'copied' ? <Check size={15}/> : bulkCopyStatus === 'failed' ? <X size={15}/> : <Copy size={15}/>}
          {bulkCopyStatus === 'copying' ? 'Preparing…' : bulkCopyStatus === 'copied' ? 'Copied' : bulkCopyStatus === 'failed' ? 'Copy failed' : `Copy latest ${copyCount}`}
        </button>
      </div>
    </div>
    <div className="system-log-list" aria-live="polite">
      {query.isLoading ? <div className="table-skeleton"><i/><i/><i/><i/></div> :
        query.isError ? <LoadError retry={() => query.refetch()} message="Could not load system logs."/> :
        !result?.items.length ? <div className="empty-state"><div className="empty-icon"><FileText/></div><h3>No logs yet</h3><p>App server, browser, GitHub build, and forwarded hosting-runtime errors will appear here.</p></div> :
        result.items.map((log: AdminSystemLog) => <article className={`system-log-card system-log-${log.level}`} key={log.id} data-testid={`system-log-${log.id}`}>
          <div className="system-log-card-header">
            <span className={`system-log-level system-log-level-${log.level}`}>{log.level}</span>
            <div className="system-log-card-actions">
              <span className="system-log-source">{getLogSource(log)}</span>
              {log.occurrenceCount > 1 && <span className="system-log-occurrence-count" data-testid={`system-log-occurrences-${log.id}`}>{log.occurrenceCount} occurrences</span>}
              <time dateTime={getLogLastSeenAt(log)}>Last seen {new Date(getLogLastSeenAt(log)).toLocaleString()}</time>
              <button
                type="button"
                className="system-log-copy-button"
                aria-label={copyState?.id === log.id
                  ? copyState.status === 'copied' ? 'Log details copied' : 'Copy failed'
                  : 'Copy log details'}
                title={copyState?.id === log.id
                  ? copyState.status === 'copied' ? 'Copied' : 'Copy failed'
                  : 'Copy log details'}
                onClick={() => void copyLogDetails(log)}
                data-testid={`button-copy-system-log-${log.id}`}
              >
                {copyState?.id === log.id && copyState.status === 'copied'
                  ? <Check size={14}/>
                  : copyState?.id === log.id && copyState.status === 'failed'
                    ? <X size={14}/>
                    : <Copy size={14}/>}
              </button>
            </div>
          </div>
          <p className="system-log-message">{log.message}</p>
          <details className="system-log-details">
            <summary>View error details</summary>
            <div className="system-log-detail-block"><b>Metadata</b><pre>{JSON.stringify(log.meta, null, 2)}</pre></div>
            <div className="system-log-detail-block"><b>Stack trace</b><pre>{log.stack || 'No stack trace was captured.'}</pre></div>
          </details>
        </article>)}
    </div>
    {result && result.total > 0 && <div className="system-log-pagination" aria-label="System log pagination">
      <span>Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, result.total)} of {result.total}</span>
      <div>
        <button type="button" className="pagination-button" aria-label="Previous log page" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} data-testid="button-previous-logs"><ChevronLeft size={16}/></button>
        <button type="button" className="pagination-button" aria-label="Next log page" disabled={page >= pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))} data-testid="button-next-logs"><ChevronRight size={16}/></button>
      </div>
    </div>}
  </AdminShell></AdminGate>;
}

type ModalKind='payment'|'contact'|null;
function AdminSettings() {
  const payments=useListPaymentMethods();const contacts=useListContacts();const qc=useQueryClient();
  const uploadUrl=useRequestUploadUrl();
  const createPayment=useCreatePaymentMethod();const updatePayment=useUpdatePaymentMethod();const deletePayment=useDeletePaymentMethod();
  const createContact=useCreateContact();const updateContact=useUpdateContact();const deleteContact=useDeleteContact();
  const [modal,setModal]=useState<ModalKind>(null);const [editPayment,setEditPayment]=useState<PaymentMethod|null>(null);const [editContact,setEditContact]=useState<Contact|null>(null);
  const [currency,setCurrency]=useState('');const [details,setDetails]=useState('');const [qr,setQr]=useState('');const [qrFileName,setQrFileName]=useState('');const [uploadError,setUploadError]=useState('');const [uploadingQr,setUploadingQr]=useState(false);const [active,setActive]=useState(true);
  const [category,setCategory]=useState<Contact['category']>('general_inquiry');const [label,setLabel]=useState('');const [phone,setPhone]=useState('');const [template,setTemplate]=useState('');
  const refreshContacts=()=>{void qc.invalidateQueries({queryKey:getListContactsQueryKey()});void qc.invalidateQueries({queryKey:getGetPublicConfigQueryKey()});};
  const openPayment=(item?:PaymentMethod)=>{setEditPayment(item||null);setCurrency(item?.currencyName||'');setDetails(item?.extraDetails||'');setQr(item?.qrObjectKey||'');setQrFileName('');setUploadError('');setUploadingQr(false);setActive(item?.isActive??true);setModal('payment');};
  const openContact=(item?:Contact)=>{setEditContact(item||null);setCategory(item?.category||'general_inquiry');setLabel(item?.labelName||'');setPhone(item?.phoneNumber||'');setTemplate(item?.messageTemplate||'');setActive(item?.isActive??true);setModal('contact');};
  const savePayment=(e:FormEvent)=>{e.preventDefault();if(uploadingQr)return;const data:PaymentMethodInput={currencyName:currency,extraDetails:details||null,qrObjectKey:qr||null,isActive:active};const done=()=>{qc.invalidateQueries({queryKey:getListPaymentMethodsQueryKey()});setModal(null);};if(editPayment)updatePayment.mutate({id:editPayment.id,data},{onSuccess:done});else createPayment.mutate({data},{onSuccess:done});};
  const saveContact=(e:FormEvent)=>{e.preventDefault();const data:ContactInput={category,labelName:label,phoneNumber:phone,messageTemplate:template,isActive:active};const done=()=>{refreshContacts();setModal(null);};if(editContact)updateContact.mutate({id:editContact.id,data},{onSuccess:done});else createContact.mutate({data},{onSuccess:done});};
  const removePayment=(item:PaymentMethod)=>{if(confirm(`Remove ${item.currencyName}?`))deletePayment.mutate({id:item.id},{onSuccess:()=>qc.invalidateQueries({queryKey:getListPaymentMethodsQueryKey()})});};
  const toggleContact=(item:Contact)=>{updateContact.mutate({id:item.id,data:{category:item.category,labelName:item.labelName,phoneNumber:item.phoneNumber,messageTemplate:item.messageTemplate,isActive:!item.isActive}},{onSuccess:refreshContacts});};
  const removeContact=(item:Contact)=>{if(confirm(`Remove ${item.labelName}?`))deleteContact.mutate({id:item.id},{onSuccess:refreshContacts});};
  const contactCategoryLabel=(item:Contact)=>item.category==='unlock_download'?'Download support':item.category==='playstore_publishing'?'Play Store publishing':'Homepage inquiries';
  const uploadQr=async(file?:File)=>{if(!file)return;if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>5*1024*1024){setUploadError('Choose a PNG, JPG or WebP image under 5 MB.');return;}setUploadError('');setUploadingQr(true);try{const signed=await uploadUrl.mutateAsync({data:{fileName:file.name.slice(0,120),contentType:file.type as 'image/png'|'image/jpeg'|'image/webp',sizeBytes:file.size,purpose:'payment_qr'}});const uploadTarget=new URL(signed.uploadUrl,import.meta.env.VITE_API_BASE_URL?.trim()||window.location.origin).toString();const response=await fetch(uploadTarget,{method:'PUT',headers:{'Content-Type':file.type},body:file});if(!response.ok)throw new Error('The QR image could not be uploaded.');setQr(signed.objectKey);setQrFileName(file.name);}catch(err){setUploadError(errorMessage(err));}finally{setUploadingQr(false);}};
  return <AdminGate><AdminShell active="settings"><div className="admin-page-heading"><div><div className="eyebrow">SERVICE CONFIGURATION</div><h1>Settings</h1><p>Keep payment instructions and customer support contacts up to date.</p></div></div>
    <AdminAuthenticatorSettings/>
    <section className="settings-section"><div className="settings-heading"><div><h2>Payment methods</h2><p>Shown to customers when a download is ready to unlock.</p></div><button className="btn-primary" onClick={()=>openPayment()} data-testid="button-add-payment"><Plus size={16}/> Add payment method</button></div>
      {payments.isLoading?<div className="settings-skeleton"><i/><i/></div>:payments.isError?<LoadError retry={()=>payments.refetch()}/>:!payments.data?.length?<div className="settings-empty card-surface" data-testid="empty-payment-methods"><span><Settings2/></span><div><b>No payment methods yet</b><p>Add a method to provide customers with payment instructions.</p></div></div>:<div className="settings-list">{payments.data.map(item=><article className="setting-row card-surface" key={item.id} data-testid={`payment-method-${item.id}`}><div className="setting-kind payment-kind"><span className={`active-dot ${item.isActive?'':'inactive'}`}/><div><b>{item.currencyName}</b><small>{item.extraDetails||'No additional instructions'} · {item.isActive?'Active':'Inactive'}</small></div></div><div className="row-actions"><button className="icon-button" onClick={()=>openPayment(item)} aria-label={`Edit ${item.currencyName}`} data-testid={`button-edit-payment-${item.id}`}><Pencil size={16}/></button><button className="icon-button danger-icon" onClick={()=>removePayment(item)} aria-label={`Delete ${item.currencyName}`} data-testid={`button-delete-payment-${item.id}`}><Trash2 size={16}/></button></div></article>)}</div>}
    </section>
    <section className="settings-section"><div className="settings-heading"><div><h2>WhatsApp contacts</h2><p>Provide a helpful contact route for customer questions.</p></div><button className="btn-primary" onClick={()=>openContact()} data-testid="button-add-contact"><Plus size={16}/> Add contact</button></div>
      {contacts.isLoading?<div className="settings-skeleton"><i/><i/></div>:contacts.isError?<LoadError retry={()=>contacts.refetch()}/>:!contacts.data?.length?<div className="settings-empty card-surface" data-testid="empty-contacts"><span><Globe2/></span><div><b>No contacts configured</b><p>Add a homepage inquiry, download-support, or Play Store contact.</p></div></div>:<div className="settings-list">{contacts.data.map(item=><article className="setting-row card-surface" key={item.id} data-testid={`contact-${item.id}`}><div className="setting-kind"><span className={`active-dot ${item.isActive?'':'inactive'}`}/><div><b>{item.labelName}</b><small>{item.phoneNumber} · {contactCategoryLabel(item)} · {item.isActive?'Active':'Inactive'}</small></div></div><div className="row-actions"><button className="btn-quiet contact-toggle-button" onClick={()=>toggleContact(item)} disabled={updateContact.isPending} aria-pressed={item.isActive} data-testid={`button-toggle-contact-${item.id}`}>{item.isActive?'Disable':'Enable'}</button><button className="icon-button" onClick={()=>openContact(item)} aria-label={`Edit ${item.labelName}`} data-testid={`button-edit-contact-${item.id}`}><Pencil size={16}/></button><button className="icon-button danger-icon" onClick={()=>removeContact(item)} aria-label={`Delete ${item.labelName}`} data-testid={`button-delete-contact-${item.id}`}><Trash2 size={16}/></button></div></article>)}</div>}
    </section>
    {(deletePayment.isError||deleteContact.isError)&&<div className="error-box admin-action-error" data-testid="state-settings-delete-error">Could not remove that item. Please try again.</div>}
    {modal&&<div className="modal-backdrop" role="presentation" onClick={()=>setModal(null)}><div className="settings-modal card-surface" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><div className="eyebrow">{modal==='payment'?'PAYMENT SETUP':'CONTACT SETUP'}</div><h2>{modal==='payment'?(editPayment?'Edit payment method':'Add payment method'):(editContact?'Edit contact':'Add WhatsApp contact')}</h2></div><button className="icon-button" onClick={()=>setModal(null)} aria-label="Close dialog" data-testid="button-close-settings-modal"><X/></button></div>
      <form onSubmit={modal==='payment'?savePayment:saveContact} className="settings-form">
        {modal==='payment'?<><label><span className="label">Currency / method name</span><input className="field" required minLength={2} maxLength={50} value={currency} onChange={e=>setCurrency(e.target.value)} placeholder="e.g. Mobile Money" data-testid="input-payment-currency"/></label><label><span className="label">Payment instructions</span><textarea className="field" rows={3} maxLength={255} value={details} onChange={e=>setDetails(e.target.value)} placeholder="Instructions customers should follow" data-testid="input-payment-details"/></label><label><span className="label">Payment QR image <small className="optional">Optional</small></span><span className={`upload-wrap ${qr||uploadingQr?'upload-wrap-selected':''}`}><UploadCloud size={17}/><span>{uploadingQr?'Uploading image…':qrFileName||(qr?'QR image uploaded':'Choose PNG, JPG or WebP · up to 5 MB')}</span><input type="file" accept="image/png,image/jpeg,image/webp" disabled={uploadingQr} onChange={e=>{void uploadQr(e.currentTarget.files?.[0]);e.currentTarget.value='';}} data-testid="input-payment-qr-file" aria-label="Choose payment QR image"/></span><small className="payment-upload-hint">{uploadingQr?'Please wait for the image upload to finish.':'The image uploads when selected. Click Save changes to save the payment method.'}</small></label>{uploadError&&<div className="error-box" role="alert" data-testid="state-payment-qr-upload-error">{uploadError}</div>}</>:<><label><span className="label">Contact name</span><input className="field" required value={label} onChange={e=>setLabel(e.target.value)} placeholder="e.g. Download support" data-testid="input-contact-label"/></label><label><span className="label">WhatsApp phone number</span><input className="field" required value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+1 555 012 3456" data-testid="input-contact-phone"/></label><label><span className="label">Contact purpose</span><select className="field" value={category} onChange={e=>setCategory(e.target.value as typeof category)} data-testid="select-contact-category"><option value="general_inquiry">Homepage inquiry</option><option value="unlock_download">Download support</option><option value="playstore_publishing">Play Store publishing</option></select></label><label><span className="label">Message template</span><textarea className="field" required rows={4} value={template} onChange={e=>setTemplate(e.target.value)} placeholder={category==='general_inquiry'?'Hello! I have a question about WebToApp Cloud. Please share more information.':'Use {PIN}, {APP_NAME}, and {URL} to fill in request details.'} data-testid="input-contact-template"/><small className="field-help" data-testid="contact-template-hint">{category==='general_inquiry'?'Homepage visitors may not have an app PIN. Do not include a PIN placeholder.':'Use {PIN} or [Enter PIN] to insert the customer PIN in status or build messages. {APP_NAME} and {URL} are filled when available.'}</small></label></>}
        <label className="active-toggle"><input type="checkbox" checked={active} onChange={e=>setActive(e.target.checked)} data-testid="input-setting-active"/> Active and available to customers</label>
        {(createPayment.isError||updatePayment.isError||createContact.isError||updateContact.isError)&&<div className="error-box" data-testid="state-settings-save-error">Could not save changes. Please check the fields and try again.</div>}
        <div className="modal-actions"><button type="button" className="btn-quiet" onClick={()=>setModal(null)} data-testid="button-cancel-settings">Cancel</button><button type="submit" className="btn-primary" disabled={uploadingQr||createPayment.isPending||updatePayment.isPending||createContact.isPending||updateContact.isPending} data-testid="button-save-settings">{uploadingQr?'Uploading image…':createPayment.isPending||updatePayment.isPending||createContact.isPending||updateContact.isPending?'Saving…':'Save changes'} <Check size={15}/></button></div>
      </form>
    </div></div>}
  </AdminShell></AdminGate>;
}

function AdminVideoSettings() {
  const query=useGetAdminSiteSettings({query:{queryKey:getGetAdminSiteSettingsQueryKey()}});
  const update=useUpdateAdminSiteSettings();
  const qc=useQueryClient();
  const [title,setTitle]=useState('');
  const [videoUrl,setVideoUrl]=useState('');
  const [tagId,setTagId]=useState('');
  const [playStoreOfferUsd,setPlayStoreOfferUsd]=useState('');
  const [downloadFeeRequired,setDownloadFeeRequired]=useState(false);
  const [appRequestLimitEnabled,setAppRequestLimitEnabled]=useState(true);
  const [appRequestLimitHours,setAppRequestLimitHours]=useState('12');
  const [saved,setSaved]=useState(false);
  useEffect(()=>{if(query.data){setTitle(query.data.demoVideoTitle);setVideoUrl(query.data.demoVideoUrl||'');setTagId(query.data.googleTagId||'');setPlayStoreOfferUsd(query.data.playStoreOfferUsd.toFixed(2));setDownloadFeeRequired(query.data.downloadFeeRequired);setAppRequestLimitEnabled(query.data.appRequestLimitEnabled);setAppRequestLimitHours(String(query.data.appRequestLimitHours));}},[query.data]);
  const submit=(e:FormEvent)=>{e.preventDefault();setSaved(false);const data:AdminSiteSettingsInput={demoVideoTitle:title.trim(),demoVideoUrl:videoUrl.trim()||null,playStoreOfferUsd:Number(playStoreOfferUsd),downloadFeeRequired,appRequestLimitEnabled,appRequestLimitHours:Number(appRequestLimitHours),googleTagId:tagId.trim()||null};update.mutate({data},{onSuccess:()=>{setSaved(true);qc.invalidateQueries({queryKey:getGetAdminSiteSettingsQueryKey()});qc.invalidateQueries({queryKey:getGetPublicConfigQueryKey()});}});};
  return <AdminGate><AdminShell active="video"><div className="admin-page-heading"><div><div className="eyebrow">PUBLIC HOMEPAGE</div><h1>Site settings & offers</h1><p>Set the live Play Store publishing offer, homepage tutorial and public GA4 or GTM tag.</p></div></div>
    {query.isLoading?<div className="settings-skeleton"><i/><i/></div>:query.isError?<LoadError retry={()=>query.refetch()} message="Homepage settings could not be loaded."/>:<form className="editor-panel card-surface settings-form" onSubmit={submit}>
      <div className="editor-section-title"><span className="quick-icon"><Smartphone size={18}/></span><div><b>Google Play publishing offer</b><small>This optional service is separate from the APK build. The amount is public and updates without a redeploy.</small></div></div>
      <label><span className="label">Current offer price (USD)</span><input className="field" type="number" min="0" max="99999999.99" step="0.01" required value={playStoreOfferUsd} onChange={e=>setPlayStoreOfferUsd(e.target.value)} data-testid="input-playstore-offer-price"/><small className="field-help">Customers see this price in the homepage banner and FAQ. Set 0.00 to show “Price on request”. Google controls Play Store account requirements and app approval.</small></label>
       <div className="editor-section-title editor-break"><span className="quick-icon"><ShieldCheck size={18}/></span><div><b>App request cooldown</b><small>Check this before customers fill out the build form. The same network or device is limited to one app request per period.</small></div></div>
       <label className="active-toggle"><input type="checkbox" checked={appRequestLimitEnabled} onChange={e=>setAppRequestLimitEnabled(e.target.checked)} data-testid="input-app-request-limit-enabled"/> Enforce IP and device cooldown</label>
       <label><span className="label">Cooldown duration (hours)</span><input className="field" type="number" min="1" max="168" step="1" required value={appRequestLimitHours} onChange={e=>setAppRequestLimitHours(e.target.value)} data-testid="input-app-request-limit-hours"/><small className="field-help">Default: 12 hours. Choose 1–168 hours. Turning the toggle off removes this cooldown; the separate short-term abuse safeguard remains active.</small></label>
      <div className="editor-section-title"><span className="quick-icon"><Play size={18}/></span><div><b>Managed tutorial</b><small>The video title is visible on the homepage.</small></div></div>
      <label><span className="label">Video title</span><input className="field" required minLength={3} maxLength={120} value={title} onChange={e=>setTitle(e.target.value)} data-testid="input-demo-video-title"/></label>
      <label><span className="label">YouTube embed code or video URL <span className="optional">Optional</span></span><input className="field" type="text" maxLength={2000} value={videoUrl} onChange={e=>setVideoUrl(e.target.value)} placeholder="https://youtu.be/… or a YouTube iframe embed" data-testid="input-demo-video-url"/><small className="field-help">Only YouTube video links and standard iframe embeds are accepted. Visitors receive the normalized embed URL.</small></label>
      <div className="editor-section-title editor-break"><span className="quick-icon"><Tags size={18}/></span><div><b>Measurement tag</b><small>Loaded on public marketing and request pages only.</small></div></div>
      <label><span className="label">GA4 measurement ID or GTM container ID</span><input className="field font-mono" value={tagId} onChange={e=>setTagId(e.target.value.toUpperCase())} pattern="(G-[A-Z0-9]{6,16}|GTM-[A-Z0-9]{4,16})?" placeholder="G-ABC1234567 or GTM-ABC1234" data-testid="input-google-tag-id"/><small className="field-help">Accepted formats: G- followed by 6–16 letters or digits, or GTM- followed by 4–16 letters or digits. This tag is never loaded on status or admin pages.</small></label>
      {update.isError&&<LoadError retry={()=>update.reset()} message={errorMessage(update.error)}/>}
      {saved&&<div className="success-message" role="status" data-testid="state-video-settings-saved"><Check size={15}/> Changes saved. The public homepage now uses the updated settings.</div>}
      <div className="editor-actions"><button className="btn-primary" disabled={update.isPending} data-testid="button-save-video-settings">{update.isPending?'Saving…':'Save site settings'} <Check size={15}/></button></div>
    </form>}
  </AdminShell></AdminGate>;
}

function AdminGoogleAds() {
  const query=useListAdminAdUnits({query:{queryKey:getListAdminAdUnitsQueryKey()}});
  const create=useCreateAdminAdUnit();const update=useUpdateAdminAdUnit();const remove=useDeleteAdminAdUnit();const qc=useQueryClient();
  const [editing,setEditing]=useState<AdminAdUnit|null>(null);
  const [open,setOpen]=useState(false);
  const [name,setName]=useState('');const [placement,setPlacement]=useState<AdminAdUnitInput['placement']>('content');const [snippet,setSnippet]=useState('');const [active,setActive]=useState(true);
  const reset=()=>{setEditing(null);setName('');setPlacement('content');setSnippet('');setActive(true);setOpen(false);};
  const begin=(item?:AdminAdUnit)=>{setEditing(item||null);setName(item?.name||'');setPlacement(item?.placement==='footer'?'footer':'content');setSnippet(item?.codeSnippet||'');setActive(item?.isActive??true);setOpen(true);};
  const save=(e:FormEvent)=>{e.preventDefault();const data:AdminAdUnitInput={name:name.trim(),placement,codeSnippet:snippet,isActive:active};const done=()=>{qc.invalidateQueries({queryKey:getListAdminAdUnitsQueryKey()});qc.invalidateQueries({queryKey:getGetPublicConfigQueryKey()});reset();};if(editing)update.mutate({id:editing.id,data},{onSuccess:done});else create.mutate({data},{onSuccess:done});};
  const deleteUnit=(item:AdminAdUnit)=>{if(confirm(`Delete the ad unit “${item.name}”?`))remove.mutate({id:item.id},{onSuccess:()=>{qc.invalidateQueries({queryKey:getListAdminAdUnitsQueryKey()});qc.invalidateQueries({queryKey:getGetPublicConfigQueryKey()});}});};
  return <AdminGate><AdminShell active="ads"><div className="admin-page-heading"><div><div className="eyebrow">PUBLIC MONETIZATION</div><h1>Google AdSense units</h1><p>Only content and footer placements are served on informational pages, after useful page content. Build forms, PIN status, contact, error, and admin screens stay ad-free. Legacy header or sidebar units are not served.</p></div><button className="btn-primary" onClick={()=>begin()} data-testid="button-add-ad-unit"><Plus size={16}/> Add ad unit</button></div>
     <div className="ad-placement-summary">{(['content','footer'] as const).map(place=><div key={place}><span>{place}</span><b>{query.data?.filter(unit=>unit.placement===place&&unit.isActive).length??'—'}</b><small>active</small></div>)}<div><span>Legacy</span><b>{query.data?.filter(unit=>(unit.placement==='header'||unit.placement==='sidebar')&&unit.isActive).length??'—'}</b><small>not served</small></div></div>
     {query.isLoading?<div className="settings-skeleton"><i/><i/><i/></div>:query.isError?<LoadError retry={()=>isUnauthorizedApiError(query.error)?window.location.assign(`${import.meta.env.BASE_URL}admin/login`):query.refetch()} message={isUnauthorizedApiError(query.error)?'Admin session expired. Sign in again to load ad units.':`Ad units could not be loaded. ${errorMessage(query.error)}`}/>:!query.data?.length?<div className="settings-empty card-surface" data-testid="empty-ad-units"><span><Megaphone/></span><div><b>No ad units configured</b><p>Add a validated AdSense snippet to begin serving ads after content on public information pages.</p></div></div>:<div className="settings-list">{query.data.map(unit=><article className="setting-row card-surface ad-setting-row" key={unit.id} data-testid={`ad-unit-${unit.id}`}><div className="setting-kind"><span className={`active-dot ${unit.isActive?'':'inactive'}`}/><div><b>{unit.name}</b><small>{unit.placement==='header'||unit.placement==='sidebar'?'Legacy placement — not served':unit.placement} · {unit.clientId} · slot {unit.slotId} · {unit.isActive?'Active':'Inactive'}</small></div></div><div className="row-actions"><button className="icon-button" onClick={()=>begin(unit)} aria-label={`Edit ${unit.name}`} data-testid={`button-edit-ad-${unit.id}`}><Pencil size={16}/></button><button className="icon-button danger-icon" onClick={()=>deleteUnit(unit)} aria-label={`Delete ${unit.name}`} data-testid={`button-delete-ad-${unit.id}`}><Trash2 size={16}/></button></div></article>)}</div>}
    {(create.isError||update.isError||remove.isError)&&<div className="error-box admin-action-error" role="alert" data-testid="state-ad-unit-error">The ad unit could not be saved or removed. Check the validated AdSense snippet and try again.</div>}
    {open&&<div className="modal-backdrop" role="presentation" onClick={reset}><div className="settings-modal card-surface" role="dialog" aria-modal="true" aria-labelledby="ad-modal-title" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><div className="eyebrow">ADSENSE UNIT</div><h2 id="ad-modal-title">{editing?'Edit ad unit':'Add ad unit'}</h2></div><button className="icon-button" onClick={reset} aria-label="Close dialog" data-testid="button-close-ad-modal"><X/></button></div>
      <form onSubmit={save} className="settings-form"><label><span className="label">Unit name</span><input className="field" required minLength={2} maxLength={100} value={name} onChange={e=>setName(e.target.value)} placeholder="Homepage content placement" data-testid="input-ad-name"/></label>
         <label><span className="label">Public placement</span><select className="field" value={placement} onChange={e=>setPlacement(e.target.value as AdminAdUnitInput['placement'])} data-testid="select-ad-placement"><option value="content">After page content</option><option value="footer">Footer</option></select><small className="field-help">Ads are not shown on build, status, contact, error, or admin screens.</small></label>
        <label><span className="label">Canonical AdSense code snippet</span><textarea className="field ad-code-field font-mono" rows={7} required minLength={20} maxLength={10000} value={snippet} onChange={e=>setSnippet(e.target.value)} placeholder="Paste the AdSense unit snippet provided by Google" data-testid="input-ad-code"/></label>
        <p className="field-help safety-note"><ShieldCheck size={14}/> Snippet is sent to the API for validation and is never executed or inserted into the page. Public ads render using validated client and slot IDs with Google's fixed script URL.</p>
        <label className="active-toggle"><input type="checkbox" checked={active} onChange={e=>setActive(e.target.checked)} data-testid="input-ad-active"/> Active on public pages</label>
        <div className="modal-actions"><button type="button" className="btn-quiet" onClick={reset} data-testid="button-cancel-ad">Cancel</button><button type="submit" className="btn-primary" disabled={create.isPending||update.isPending} data-testid="button-save-ad">{create.isPending||update.isPending?'Saving…':'Save ad unit'} <Check size={15}/></button></div>
      </form>
    </div></div>}
  </AdminShell></AdminGate>;
}

function usePublicStatusSessionLifecycle() {
  const [location]=useLocation();
  const qc = useQueryClient();
  const previousLocation = useRef(location);
  useEffect(() => {
    const wasOnStatusPage = previousLocation.current === '/status';
    previousLocation.current = location;
    if (!wasOnStatusPage || location === '/status') return;
    void fetch(`${API_BASE_URL}/api/apps/logout`, {
      method: 'POST',
      credentials: 'include',
      keepalive: true,
    }).catch(() => undefined);
    qc.removeQueries({queryKey:getGetCurrentAppStatusQueryKey()});
  }, [location, qc]);
  useEffect(() => {
    if (location !== '/status') return;
    const endSessionOnExit = () => {
      const url = `${API_BASE_URL}/api/apps/logout`;
      if ('sendBeacon' in navigator) {
        navigator.sendBeacon(url, new Blob([], {type:'text/plain'}));
        return;
      }
      void fetch(url, {method:'POST', credentials:'include', keepalive:true}).catch(() => undefined);
    };
    window.addEventListener('pagehide', endSessionOnExit);
    return () => window.removeEventListener('pagehide', endSessionOnExit);
  }, [location]);
  return location;
}

function PublicRouter() {
  const location=usePublicStatusSessionLifecycle();
  return <ErrorBoundary resetKey={location}><Switch>
    <Route path="/" component={Home}/><Route path="/create" component={CreatePage}/><Route path="/status" component={StatusPage}/><Route path="/reviews" component={()=><PublicFrame><ReviewsPage/></PublicFrame>}/><Route path="/about" component={PublicAboutPage}/>
    <Route component={NotFound}/>
  </Switch></ErrorBoundary>;
}

function AdminReviewsRoute() {
  return <AdminGate><AdminShell active="reviews"><AdminReviewsPage/></AdminShell></AdminGate>;
}

function AdminRouter() {
  const [location]=useLocation();
  return <ErrorBoundary resetKey={location}><Switch>
    <Route path="/admin/login" component={AdminLogin}/><Route path="/admin/dashboard" component={AdminDashboard}/>
    <Route path="/admin/reviews" component={AdminReviewsRoute}/>
    <Route path="/admin/storage" component={AdminStorage}/>
    <Route path="/admin/apps" component={AdminApps}/><Route path="/admin/playstore" component={AdminPlayStoreRequests}/><Route path="/admin/logs" component={AdminLogs}/><Route path="/admin/settings" component={AdminSettings}/>
    <Route path="/admin/video-settings" component={AdminVideoSettings}/><Route path="/admin/google-ads" component={AdminGoogleAds}/>
    <Route path="/admin" component={AdminLogin}/><Route component={NotFound}/>
  </Switch></ErrorBoundary>;
}

function RouteScrollManager() {
  const [location] = useLocation();
  useLayoutEffect(() => {
    scrollToCurrentLocation();
  }, [location]);
  return null;
}

function Router() {
  const location=usePublicStatusSessionLifecycle();
  return <ErrorBoundary resetKey={location}><Switch>
    <Route path="/" component={Home}/><Route path="/create" component={CreatePage}/><Route path="/status" component={StatusPage}/><Route path="/reviews" component={()=><PublicFrame><ReviewsPage/></PublicFrame>}/><Route path="/about" component={PublicAboutPage}/>
    <Route path="/admin/login" component={AdminLogin}/><Route path="/admin/dashboard" component={AdminDashboard}/>
    <Route path="/admin/reviews" component={AdminReviewsRoute}/>
    <Route path="/admin/storage" component={AdminStorage}/>
    <Route path="/admin/apps" component={AdminApps}/><Route path="/admin/playstore" component={AdminPlayStoreRequests}/><Route path="/admin/logs" component={AdminLogs}/><Route path="/admin/settings" component={AdminSettings}/>
    <Route path="/admin/video-settings" component={AdminVideoSettings}/><Route path="/admin/google-ads" component={AdminGoogleAds}/>
    <Route path="/admin" component={NotFound}/><Route component={NotFound}/>
  </Switch></ErrorBoundary>;
}
function AppContent({children}:{children:ReactNode}) {
  const { ready, loadFailed, setLanguage } = useLanguage();
  useLayoutEffect(() => {
    const previousScrollRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    const restoreTop = () => scrollToCurrentLocation();
    restoreTop();
    window.addEventListener('pageshow', restoreTop);
    return () => {
      window.removeEventListener('pageshow', restoreTop);
      window.history.scrollRestoration = previousScrollRestoration;
    };
  }, []);
  useEffect(() => {
    const captureInstallPrompt = (event: Event) => {
      const promptEvent = event as PwaInstallPromptEvent;
      if (typeof promptEvent.prompt !== 'function') return;
      event.preventDefault();
      deferredPwaInstallPrompt = promptEvent;
      window.dispatchEvent(new Event(PWA_INSTALL_READY_EVENT));
    };
    const onInstalled = () => {
      deferredPwaInstallPrompt = null;
      window.dispatchEvent(new Event(PWA_INSTALLED_EVENT));
    };
    window.addEventListener('beforeinstallprompt', captureInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', captureInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    if (navigator.serviceWorker.controller) {
      navigator.serviceWorker.addEventListener(
        'controllerchange',
        () => window.location.reload(),
        { once: true },
      );
    }
    const register = () => {
      navigator.serviceWorker
        .register(`${import.meta.env.BASE_URL}sw.js`, {
          scope: import.meta.env.BASE_URL,
          updateViaCache: 'none',
        })
        .then((registration) =>
          registration.update().catch((error) => {
            console.warn('Could not check for app updates.', error);
          }),
        )
        .catch((error) => console.warn('Offline support is unavailable.', error));
    };
    if (document.readyState === 'complete') {
      register();
      return;
    }
    window.addEventListener('load', register, { once: true });
    return () => window.removeEventListener('load', register);
  }, []);
  if (!ready && loadFailed) return <div className="language-load-error" role="alert"><p>Could not load the selected language.</p><button className="btn-quiet" onClick={()=>setLanguage('en')}>Use English</button></div>;
  if (!ready) return <div className="language-loading" aria-busy="true"/>;
  return <QueryClientProvider client={client}><TooltipProvider><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/,'')}><RouteScrollManager/>{children}<Toaster/></WouterRouter></TooltipProvider></QueryClientProvider>;
}
function App() {
  return <LanguageProvider><AppContent><Router/></AppContent></LanguageProvider>;
}
export function PublicApp() {
  return <LanguageProvider><AppContent><PublicRouter/></AppContent></LanguageProvider>;
}
export function AdminApp() {
  return <LanguageProvider><AppContent><AdminRouter/></AppContent></LanguageProvider>;
}
export default App;
