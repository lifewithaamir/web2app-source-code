import {
  cloneElement,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Globe2 } from 'lucide-react';
import buildContract from '../../../mobile/constants/app-build-contract.json';
import { ENGLISH_MESSAGES, type MessageKey } from './i18n/messages';

const SITE_LANGUAGES = buildContract.languages.map(({ code, name, dir }) => ({
  code,
  name,
  dir,
}));
type SiteLanguage = (typeof SITE_LANGUAGES)[number]['code'];
type MessageDictionary = Partial<Record<MessageKey, string>>;

const localeLoaders: Record<SiteLanguage, () => Promise<{ default: MessageDictionary }>> = {
  en: () => import('./i18n/locales/en'),
  de: () => import('./i18n/locales/de'),
  fr: () => import('./i18n/locales/fr'),
  es: () => import('./i18n/locales/es'),
  it: () => import('./i18n/locales/it'),
  nl: () => import('./i18n/locales/nl'),
  pt: () => import('./i18n/locales/pt'),
  pl: () => import('./i18n/locales/pl'),
  tr: () => import('./i18n/locales/tr'),
  ar: () => import('./i18n/locales/ar'),
  ur: () => import('./i18n/locales/ur'),
  ru: () => import('./i18n/locales/ru'),
  zh: () => import('./i18n/locales/zh'),
  ja: () => import('./i18n/locales/ja'),
  ko: () => import('./i18n/locales/ko'),
};

const STORAGE_KEY = 'webtoappcloud-language';
const warnedUntranslatedStrings = new Set<string>();
const preservedTechnicalTerms = new Set<string>([
  'AAB', 'AAMIR', 'ANDROID', 'APK', 'CH', 'CLOUD', 'GOOGLE', 'HABIB', 'HTTP',
  'HTTPS', 'IP', 'IPV4', 'JPG', 'PIN', 'PLAY', 'PNG', 'URL', 'WEBP', 'WEBTOAPP',
  'WHATSAPP',
]);
const englishByText = new Map<string, MessageKey[]>();
for (const [key, text] of Object.entries(ENGLISH_MESSAGES)) {
  const keys = englishByText.get(text) ?? [];
  keys.push(key as MessageKey);
  englishByText.set(text, keys);
}
interface LanguageContextValue {
  language: SiteLanguage;
  ready: boolean;
  loadFailed: boolean;
  setLanguage: (language: SiteLanguage) => void;
  t: (source: string) => string;
}
const LanguageContext = createContext<LanguageContextValue | null>(null);

function isSiteLanguage(value: string | null): value is SiteLanguage {
  return SITE_LANGUAGES.some((language) => language.code === value);
}

function containsUntranslatedWords(source: string) {
  if (/^(?:https?:\/\/)?(?:[\w-]+\.)+[\w-]+(?:\/\S*)?$/i.test(source.trim())) return false;
  const words: string[] = source.match(/[A-Za-z]{2,}/g) ?? [];
  return words.some((word) => !preservedTechnicalTerms.has(word.toUpperCase()));
}

function readSavedLanguage(): SiteLanguage {
  try {
    const requested = new URLSearchParams(window.location.search).get('lang');
    if (isSiteLanguage(requested)) {
      window.localStorage.setItem(STORAGE_KEY, requested);
      return requested;
    }
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return isSiteLanguage(saved) ? saved : 'en';
  } catch {
    return 'en';
  }
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [initialLanguage] = useState(readSavedLanguage);
  const [language, setLanguageState] = useState<SiteLanguage>(initialLanguage);
  const [dictionary, setDictionary] = useState<MessageDictionary | null>(() =>
    initialLanguage === 'en' ? {} : null,
  );
  const translatedValues = useMemo(() => new Set(Object.values(dictionary ?? {})), [dictionary]);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let current = true;
    setLoadFailed(false);
    const selected = SITE_LANGUAGES.find((item) => item.code === language);
    document.documentElement.lang = language;
    document.documentElement.dir = selected?.dir ?? 'ltr';
    if (language === 'en') {
      setDictionary({});
      return () => {
        current = false;
      };
    }
    setDictionary(null);
    localeLoaders[language]()
      .then((module) => {
        if (current) setDictionary(module.default);
      })
      .catch(() => {
        if (current) setLoadFailed(true);
      });
    return () => {
      current = false;
    };
  }, [language]);

  const setLanguage = useCallback((next: SiteLanguage) => {
    setLanguageState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // The current selection still applies for this page view if storage is unavailable.
    }
  }, []);
  const t = useCallback(
    (source: string) => {
      if (translatedValues.has(source)) return source;
      const keys = englishByText.get(source);
      if (keys) {
        const translation = keys.map((key) => dictionary?.[key]).find(Boolean);
        if (translation) return translation;
      }
      if (
        import.meta.env.DEV &&
        language !== 'en' &&
        dictionary !== null &&
        source.trim().length > 2 &&
        containsUntranslatedWords(source) &&
        !warnedUntranslatedStrings.has(source)
      ) {
        warnedUntranslatedStrings.add(source);
        console.warn(`[site-i18n] Missing ${language} translation:`, source);
      }
      return source;
    },
    [dictionary, language, translatedValues],
  );
  const value = useMemo(
    () => ({ language, ready: dictionary !== null, loadFailed, setLanguage, t }),
    [dictionary, language, loadFailed, setLanguage, t],
  );
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('useLanguage must be used inside LanguageProvider.');
  return context;
}

function translateNode(node: ReactNode, translate: (source: string) => string): ReactNode {
  if (typeof node === 'string') {
    const leading = node.match(/^\s*/)?.[0] ?? '';
    const trailing = node.match(/\s*$/)?.[0] ?? '';
    const source = node.slice(leading.length, node.length - trailing.length || undefined);
    return source ? `${leading}${translate(source)}${trailing}` : node;
  }
  if (Array.isArray(node)) {
    return node.map((child, index) => {
      const translated = translateNode(child, translate);
      return isValidElement(translated) && translated.key === null
        ? cloneElement(translated, { key: `localized-${index}` })
        : translated;
    });
  }
  if (!isValidElement<{ children?: ReactNode }>(node)) return node;

  const props = { ...node.props } as Record<string, unknown> & { children?: ReactNode };
  for (const attribute of ['aria-label', 'aria-description', 'alt', 'placeholder', 'title'] as const) {
    if (typeof props[attribute] === 'string') props[attribute] = translate(props[attribute] as string);
  }
  if (props.children !== undefined) props.children = translateNode(props.children, translate);
  return cloneElement(node, props);
}

export function LocalizedTree({ children }: { children: ReactNode }) {
  const { t } = useLanguage();
  return <>{translateNode(children, t)}</>;
}

export function SiteLanguageSelect({ className = '' }: { className?: string }) {
  const { language, setLanguage, t } = useLanguage();
  return (
    <label className={`site-language-picker ${className}`}>
      <Globe2 size={14} aria-hidden="true"/>
      <select
        aria-label={t(ENGLISH_MESSAGES.websiteLanguage)}
        value={language}
        onChange={(event) => setLanguage(event.target.value as SiteLanguage)}
        data-testid="select-site-language"
      >
        {SITE_LANGUAGES.map((item) => (
          <option value={item.code} key={item.code}>{item.name}</option>
        ))}
      </select>
    </label>
  );
}
