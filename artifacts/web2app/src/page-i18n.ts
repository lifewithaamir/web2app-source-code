interface PageLanguageBundle {
  dir: 'ltr' | 'rtl';
  strings: Record<string, string>;
}

const languages = [
  ['en', 'English', 'ltr', 'Website language'],
  ['de', 'Deutsch', 'ltr', 'Website-Sprache'],
  ['fr', 'Français', 'ltr', 'Langue du site'],
  ['es', 'Español', 'ltr', 'Idioma del sitio'],
  ['it', 'Italiano', 'ltr', 'Lingua del sito'],
  ['nl', 'Nederlands', 'ltr', 'Website-taal'],
  ['pt', 'Português', 'ltr', 'Idioma do site'],
  ['pl', 'Polski', 'ltr', 'Język witryny'],
  ['tr', 'Türkçe', 'ltr', 'Web sitesi dili'],
  ['ar', 'العربية', 'rtl', 'لغة الموقع'],
  ['ur', 'اردو', 'rtl', 'ویب سائٹ کی زبان'],
  ['ru', 'Русский', 'ltr', 'Язык сайта'],
  ['zh', '中文', 'ltr', '网站语言'],
  ['ja', '日本語', 'ltr', 'サイトの言語'],
  ['ko', '한국어', 'ltr', '웹사이트 언어'],
] as const;

const languageStorageKey = 'webtoappcloud-language';
const languageCodes = new Set(languages.map(([code]) => code));
const openGraphLocales: Record<string, string> = {
  en: 'en_US', de: 'de_DE', fr: 'fr_FR', es: 'es_ES', it: 'it_IT', nl: 'nl_NL',
  pt: 'pt_PT', pl: 'pl_PL', tr: 'tr_TR', ar: 'ar_AR', ur: 'ur_PK', ru: 'ru_RU',
  zh: 'zh_CN', ja: 'ja_JP', ko: 'ko_KR',
};

function getLanguage() {
  const requested = new URLSearchParams(location.search).get('lang');
  if (requested && languageCodes.has(requested as (typeof languages)[number][0])) {
    try {
      localStorage.setItem(languageStorageKey, requested);
    } catch {
      // The requested language still applies for this page view.
    }
    return requested;
  }
  try {
    const saved = localStorage.getItem(languageStorageKey);
    if (saved && languageCodes.has(saved as (typeof languages)[number][0])) return saved;
  } catch {
    // Keep the page usable when browser storage is unavailable.
  }
  return 'en';
}

function getBasePath() {
  const script = document.querySelector<HTMLScriptElement>('script[src*="page-i18n"]');
  const pathname = script ? new URL(script.src, location.href).pathname : '/page-i18n.js';
  return pathname
    .replace(/(?:src\/page-i18n\.ts|page-i18n\.js)$/, '')
    .replace(/\/$/, '');
}

function installLanguagePicker(language: string) {
  const nav = document.querySelector('.legal-header nav');
  if (!nav || nav.querySelector('[data-site-language-picker]')) return;

  const label = document.createElement('label');
  label.className = 'legal-language-picker';
  label.dataset.siteLanguagePicker = 'true';
  const select = document.createElement('select');
  const languageLabel = languages.find(([code]) => code === language)?.[3] ?? 'Website language';
  label.setAttribute('aria-label', languageLabel);
  select.setAttribute('aria-label', languageLabel);
  for (const [code, name] of languages) {
    const option = document.createElement('option');
    option.value = code;
    option.textContent = name;
    option.selected = code === language;
    select.append(option);
  }
  select.addEventListener('change', () => {
    const next = select.value;
    try {
      localStorage.setItem(languageStorageKey, next);
    } catch {
      // The current page still changes language without storage.
    }
    const url = new URL(location.href);
    url.searchParams.set('lang', next);
    location.assign(url);
  });
  label.append(select);
  nav.append(label);
}

function applyTranslations(strings: Record<string, string>) {
  const textWalker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      return parent && !parent.closest('script, style, noscript, [data-site-language-picker]')
        ? NodeFilter.FILTER_ACCEPT
        : NodeFilter.FILTER_REJECT;
    },
  });
  let node: Node | null;
  while ((node = textWalker.nextNode())) {
    const original = node.textContent ?? '';
    const source = original.trim().replace(/\s+/g, ' ');
    const translated = strings[source];
    if (!translated) continue;
    const leading = original.match(/^\s*/)?.[0] ?? '';
    const trailing = original.match(/\s*$/)?.[0] ?? '';
    node.textContent = `${leading}${translated}${trailing}`;
  }

  const title = document.querySelector('title');
  const titleTranslation = title ? strings[title.textContent?.trim() ?? ''] : undefined;
  if (title && titleTranslation) title.textContent = titleTranslation;

  for (const element of document.querySelectorAll<HTMLElement>(
    'meta[content], [aria-label], [title], [alt], [placeholder]',
  )) {
    const attrs = element instanceof HTMLMetaElement
      ? ['content']
      : ['aria-label', 'title', 'alt', 'placeholder'];
    for (const attribute of attrs) {
      const value = element.getAttribute(attribute);
      const translated = value ? strings[value.trim()] : undefined;
      if (translated) element.setAttribute(attribute, translated);
    }
  }
}

function addLegalTranslationNote(language: string, strings: Record<string, string>) {
  if (language === 'en' || !['/privacy-policy', '/terms'].includes(location.pathname.replace(/\/+$/, ''))) {
    return;
  }
  const text = strings['Translation disclaimer'];
  const main = document.querySelector('main.legal-main');
  if (!text || !main) return;
  const notice = document.createElement('aside');
  notice.className = 'legal-translation-note';
  notice.setAttribute('role', 'note');
  notice.textContent = text;
  const firstNotice = main.querySelector('.legal-notice, .legal-details, h2');
  main.insertBefore(notice, firstNotice ?? main.firstChild);
}

async function start() {
  const language = getLanguage();
  const languageInfo = languages.find(([code]) => code === language);
  document.documentElement.lang = language;
  document.documentElement.dir = languageInfo?.[2] ?? 'ltr';
  const openGraphLocale = document.querySelector<HTMLMetaElement>('meta[property="og:locale"]');
  if (openGraphLocale) openGraphLocale.content = openGraphLocales[language] ?? 'en_US';
  if (language === 'en') {
    installLanguagePicker(language);
    return;
  }

  const basePath = getBasePath();
  try {
    const response = await fetch(`${basePath}/page-locales/${language}.json`);
    if (!response.ok) throw new Error(`Language file returned ${response.status}.`);
    const bundle = (await response.json()) as PageLanguageBundle;
    document.documentElement.dir = bundle.dir;
    installLanguagePicker(language);
    applyTranslations(bundle.strings);
    addLegalTranslationNote(language, bundle.strings);
  } catch (error) {
    console.error(`Could not load the selected website language: ${language}.`, error);
    installLanguagePicker(language);
  }
}

void start();
