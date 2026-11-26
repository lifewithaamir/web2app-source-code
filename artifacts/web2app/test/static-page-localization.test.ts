import fs from 'node:fs/promises';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

const publicDirectory = path.join(process.cwd(), 'public');
const localeDirectory = path.join(publicDirectory, 'page-locales');
const pages = ['about', 'guides', 'faq', 'contact', 'privacy-policy', 'terms', '404'];
const localeCodes = ['ar', 'de', 'es', 'fr', 'it', 'ja', 'ko', 'nl', 'pl', 'pt', 'ru', 'tr', 'ur', 'zh'];
const unchangedIdentifiers = new Set([
  'CH Aamir Habib',
  'webtoappcloud.com',
  'WebToApp',
  'Cloud',
  'WebToApp Cloud',
  '192.168.1.1',
  'article',
  'en_US',
  'index,follow',
  'noindex,nofollow',
  'summary_large_image',
  'website',
  'width=device-width, initial-scale=1',
  'https://webtoappcloud.com/about',
  'https://webtoappcloud.com/contact',
  'https://webtoappcloud.com/faq',
  'https://webtoappcloud.com/guides',
  'https://webtoappcloud.com/og-image.png',
  'https://webtoappcloud.com/privacy-policy',
  'https://webtoappcloud.com/terms',
]);

async function getSourceStrings() {
  const sourceStrings = new Set<string>();
  for (const page of pages) {
    const html = await fs.readFile(path.join(publicDirectory, `${page}.html`), 'utf8');
    const document = new JSDOM(html).window.document;
    const walker = document.createTreeWalker(document.body, document.defaultView!.NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const text = (node.textContent ?? '').trim().replace(/\s+/g, ' ');
      if (text) sourceStrings.add(text);
    }
    for (const element of document.querySelectorAll(
      'title, meta[content], [aria-label], [title], [alt], [placeholder]',
    )) {
      for (const attribute of ['content', 'aria-label', 'title', 'alt', 'placeholder']) {
        const value = element.getAttribute(attribute)?.trim();
        if (value) sourceStrings.add(value);
      }
    }
  }
  return sourceStrings;
}

describe('static public page localization', () => {
  it('provides one valid offline bundle for each supported non-English language', async () => {
    for (const locale of localeCodes) {
      const bundle = JSON.parse(await fs.readFile(path.join(localeDirectory, `${locale}.json`), 'utf8')) as {
        dir: string;
        strings: Record<string, string>;
      };
      expect(bundle.dir, `${locale} direction`).toBe(locale === 'ar' || locale === 'ur' ? 'rtl' : 'ltr');
      expect(Object.keys(bundle.strings).length, `${locale} entries`).toBeGreaterThan(250);
      expect(Object.values(bundle.strings).every((value) => value.trim().length > 0), `${locale} values`).toBe(true);
    }
  });

  it('translates all public-page text and metadata while preserving identifiers', async () => {
    const sourceStrings = await getSourceStrings();
    for (const locale of localeCodes) {
      const bundle = JSON.parse(await fs.readFile(path.join(localeDirectory, `${locale}.json`), 'utf8')) as {
        strings: Record<string, string>;
      };
      const missing = [...sourceStrings].filter((source) =>
        source.length > 2 && !unchangedIdentifiers.has(source) && !bundle.strings[source],
      );
      expect(missing, `${locale} missing static page translations`).toEqual([]);
      expect(bundle.strings['Translation disclaimer'], `${locale} legal translation notice`).toBeTruthy();
    }
  });

  it('loads the locale controller on every static public page', async () => {
    for (const page of pages) {
      const html = await fs.readFile(path.join(publicDirectory, `${page}.html`), 'utf8');
      expect(html, `${page} language controller`).toContain('src="/page-i18n.js"');
    }
  });

  it('links every public header brand home and gives logo marks a reduced-motion-safe animation', async () => {
    for (const page of pages) {
      const html = await fs.readFile(path.join(publicDirectory, `${page}.html`), 'utf8');
      const document = new JSDOM(html).window.document;
      expect(document.querySelector('.legal-header .legal-brand')?.getAttribute('href'), `${page} brand link`).toBe('/');
    }

    const app = await fs.readFile(path.join(process.cwd(), 'src/App.tsx'), 'utf8');
    const about = await fs.readFile(path.join(process.cwd(), 'src/pages/about-page.tsx'), 'utf8');
    const notFound = await fs.readFile(path.join(process.cwd(), 'src/pages/not-found.tsx'), 'utf8');
    const appStyles = await fs.readFile(path.join(process.cwd(), 'src/index.css'), 'utf8');
    const legalStyles = await fs.readFile(path.join(publicDirectory, 'legal-pages.css'), 'utf8');
    expect(app).toContain('aria-label="WebToApp Cloud home"');
    expect(about).toContain('<Link href="/" className="about-brand"');
    expect(notFound).toContain('className="not-found-brand-link"');
    expect(appStyles).toContain('@keyframes brand-shimmer');
    expect(legalStyles).toContain('@keyframes legal-brand-float');
    expect(legalStyles).toContain('prefers-reduced-motion: reduce');
  });

  it('loads only the selected locale and caches that bundle for offline visits', async () => {
    const script = await fs.readFile(path.join(process.cwd(), 'src/page-i18n.ts'), 'utf8');
    const serviceWorker = await fs.readFile(path.join(publicDirectory, 'sw.js'), 'utf8');
    expect(script).toMatch(/page-locales\/\$\{language\}\.json/);
    expect(script).not.toMatch(/Promise\.all|fetchAllLocales|page-locales\/\*|import\.meta\.glob/);
    expect(serviceWorker).toMatch(/json\|svg/);
    expect(serviceWorker).toMatch(/url\.origin !== self\.location\.origin/);
  });
});
