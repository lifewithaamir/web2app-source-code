import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const publicDirectory = path.join(root, 'public');
const contentPageFiles = [
  'about.html',
  'guides.html',
  'faq.html',
  'privacy-policy.html',
  'terms.html',
];
const indexableRoutes = [
  '/',
  '/about',
  '/guides',
  '/faq',
  '/contact',
  '/privacy-policy',
  '/terms',
  '/reviews',
];

describe('public publisher-content pages', () => {
  it('ships substantive, crawlable pages with ads only after page content', async () => {
    const pages = await Promise.all(contentPageFiles.map(async (file) => [
      file,
      await fs.readFile(path.join(publicDirectory, file), 'utf8'),
    ]));

    for (const [file, html] of pages) {
      expect(html, `${file} has a title`).toMatch(/<title>[^<]+<\/title>/);
      expect(html, `${file} has a description`).toMatch(/name="description"/);
      expect(html, `${file} is indexable`).toMatch(/name="robots" content="index,follow"/);
      expect(html, `${file} has a canonical URL`).toMatch(/rel="canonical"/);
      expect(html, `${file} has a real main heading`).toMatch(/<h1\b[^>]*>[^<]+/);
      expect(html, `${file} has social metadata`).toMatch(/property="og:site_name"/);
      expect(html, `${file} has a Twitter card`).toMatch(/name="twitter:card"/);
      expect(html, `${file} loads the page-scoped ad controller inside the head`).toMatch(/<head>[\s\S]*<script defer src="\/page-ads\.js"><\/script>[\s\S]*<\/head>/);
      expect(html, `${file} loads the current publisher script in the head`).toMatch(/<head>[\s\S]*<script async src="https:\/\/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js\?client=ca-pub-4267720257522503" crossorigin="anonymous"><\/script>[\s\S]*<\/head>/);
      expect(html, `${file} has a post-content ad slot`).toMatch(/<\/main>\s*<section class="legal-ad-slot" data-adsense-slot="content"/);
      expect(html, `${file} has no above-content ad slot`).not.toContain('data-adsense-slot="header"');
      expect(html.length, `${file} has substantial static content`).toBeGreaterThan(1800);
      expect(html).toContain('/privacy-policy');
      expect(html).toContain('/terms');
    }
  });

  it('keeps operator, provider, and language disclosures accurate', async () => {
    const about = await fs.readFile(path.join(publicDirectory, 'about.html'), 'utf8');
    const privacy = await fs.readFile(path.join(publicDirectory, 'privacy-policy.html'), 'utf8');
    const terms = await fs.readFile(path.join(publicDirectory, 'terms.html'), 'utf8');
    const localeDirectory = path.join(publicDirectory, 'page-locales');
    const localeFiles = (await fs.readdir(localeDirectory)).filter((file) => file.endsWith('.json'));

    expect(about).toContain('CH Aamir Habib');
    expect(about).toContain('six themes');
    expect(about).toContain('15-language interface');
    expect(privacy).toContain('CH Aamir Habib');
    expect(privacy).toContain('Pakistan');
    expect(privacy).toContain('under 13');
    expect(privacy).toContain('Hosting and database providers:');
    expect(privacy).toContain('They may change if we move servers');
    expect(privacy).not.toContain('Northflank');
    expect(privacy).toContain('GitHub Actions');
    expect(privacy).toContain('S3-compatible');
    expect(privacy).toContain('selected language for the WebToApp Cloud website interface');
    expect(privacy).not.toContain('selected theme and languages');
    expect(terms).toContain('CH Aamir Habib');
    expect(terms).toContain('generated wrapper’s built-in controls are in English');
    expect(terms).not.toContain('Language choices apply to the app’s own interface');
    expect(terms).toContain('Google reviews submissions and makes its own decisions');

    for (const file of localeFiles) {
      const translations = JSON.parse(await fs.readFile(path.join(localeDirectory, file), 'utf8'));
      expect(translations.strings['Hosting and database providers:'], `${file} has the generic provider heading`).toBeTruthy();
      expect(
        translations.strings['These providers host the website and API and operate or store the service database. They may change if we move servers; the data types and purposes described here remain the same.'],
        `${file} explains provider changes without naming a host`,
      ).toBeTruthy();
      expect(translations.strings['November 28, 2026'], `${file} has the revised policy date`).toBeTruthy();
      expect(JSON.stringify(translations), `${file} no longer names the previous host`).not.toContain('Northflank');
    }
  });

  it('keeps AdSense off utility pages and only serves content or footer placements', async () => {
    const index = await fs.readFile(path.join(root, 'index.html'), 'utf8');
    const app = await fs.readFile(path.join(root, 'src/App.tsx'), 'utf8');
    const pageAds = await fs.readFile(path.join(publicDirectory, 'page-ads.js'), 'utf8');

    expect(index).not.toMatch(/adsbygoogle\.js/);
    expect(app).toContain("script[id^=\"webtoapp-adsense-loader-\"]");
    expect(app).toContain('if (document.querySelector');
    expect(app).not.toContain('AdPlacementBlock placement="header"');
    expect(app.match(/<PublicFrame ads/g) ?? []).toHaveLength(1);
    expect(pageAds).toContain("['content', 'footer']");
    expect(pageAds).toContain('document.head.append(script)');
    expect(pageAds).not.toContain('innerHTML');
  });

  it('lets the homepage tutorial video shrink to narrow mobile widths', async () => {
    const css = await fs.readFile(path.join(root, 'src/index.css'), 'utf8');
    const mobileRules = css.match(/@media \(max-width: 767px\) \{([\s\S]*?)\n\}/)?.[1] ?? '';

    expect(css).toMatch(/\.video-frame\s*\{[^}]*width:\s*100%;[^}]*min-width:\s*0;/);
    expect(mobileRules).toContain('.tutorial-section > * { min-width: 0; }');
    expect(mobileRules).toContain('.video-frame { min-height: 0; }');
  });

  it('provides a contact route and a noindex 404 page without ads', async () => {
    const contact = await fs.readFile(path.join(publicDirectory, 'contact.html'), 'utf8');
    const notFound = await fs.readFile(path.join(publicDirectory, '404.html'), 'utf8');
    const faq = await fs.readFile(path.join(publicDirectory, 'faq.html'), 'utf8');
    const app = await fs.readFile(path.join(root, 'src/App.tsx'), 'utf8');
    expect(contact).toMatch(/<title>WebToApp Cloud Customer Support \| Build and Download Help<\/title>/);
    expect(contact).toContain('href="/#contact"');
    expect(contact).not.toContain('page-ads.js');
    expect(contact).not.toContain('adsbygoogle');
    expect(notFound).toContain('name="robots" content="noindex,nofollow"');
    expect(notFound).not.toContain('page-ads.js');
    expect(notFound).not.toContain('adsbygoogle');
    expect(faq).toContain('<details id="google-play">');
    expect(app).not.toContain('Tutorial coming soon');
  });

  it('serves all public content routes, lists them in the sitemap, and keeps ads.txt valid', async () => {
    const viteConfig = await fs.readFile(path.join(root, 'vite.config.ts'), 'utf8');
    const apiApp = await fs.readFile(path.resolve(root, '../api-server/src/app.ts'), 'utf8');
    const sitemap = viteConfig.slice(viteConfig.indexOf('const publicSitemapPaths'), viteConfig.indexOf('const sitemapXml'));

    for (const route of indexableRoutes.filter((item) => item !== '/')) {
      expect(viteConfig).toContain(`"${route}"`);
      if (route === '/reviews') {
        expect(apiApp).toContain('"/reviews"');
      } else {
        expect(apiApp).toContain(`["${route}"`);
      }
      expect(sitemap).toContain(`"${route}"`);
    }
    expect(viteConfig).toContain('privacy.html');
    expect(apiApp).toContain('privacy.html');
    expect(apiApp).toContain('new Set(["/", "/create", "/status", "/reviews"])');
    expect(apiApp).toContain('reviewsPageHtml(indexContent)');
    expect(viteConfig).toContain('res.statusCode = 404');
    expect(apiApp).toContain('res.status(404).sendFile(notFoundFile)');
    expect(viteConfig).toContain('Allow: /api/public/reviews');
    const adsTxt = await fs.readFile(path.join(publicDirectory, 'ads.txt'), 'utf8');
    expect(adsTxt.trim()).toBe('google.com, pub-4267720257522503, DIRECT, f08c47fec0942fa0');
  });

  it('publishes multiple practical guides and explicit ad-preference choices', async () => {
    const guides = await fs.readFile(path.join(publicDirectory, 'guides.html'), 'utf8');
    const about = await fs.readFile(path.join(publicDirectory, 'about.html'), 'utf8');
    const contact = await fs.readFile(path.join(publicDirectory, 'contact.html'), 'utf8');
    const privacy = await fs.readFile(path.join(publicDirectory, 'privacy-policy.html'), 'utf8');
    const reviews = await fs.readFile(path.join(root, 'src/pages/reviews-page.tsx'), 'utf8');
    const adminReviews = await fs.readFile(path.join(root, 'src/pages/admin-reviews-page.tsx'), 'utf8');
    const reviewCopy = await fs.readFile(path.join(root, 'src/lib/review-copy.ts'), 'utf8');
    const reviewStyles = await fs.readFile(path.join(root, 'src/index.css'), 'utf8');

    for (const section of ['mobile-readiness', 'apk-or-aab', 'app-identity', 'offline-readiness', 'troubleshooting']) {
      expect(guides).toContain(`id="${section}"`);
    }
    expect(guides).toContain('"@type":"CollectionPage"');
    expect(about).toContain('test the website features your customers rely on');
    expect(contact).toContain('active WhatsApp contact configured for the service');
    expect(privacy).toContain('opt out of personalized advertising');
    expect(privacy).toContain('https://adssettings.google.com/');
    expect(reviews).toContain("rating: undefined");
    expect(reviews).not.toContain('select-review-badge');
    expect(reviews).not.toContain('review.badge');
    expect(adminReviews).not.toContain('review-badge');
    expect(reviewCopy).not.toContain('Enter your private PIN');
    expect(reviewCopy.match(/pinPlaceholder:/g)).toHaveLength(15);
    expect(reviewStyles).toContain('.review-pin-input {');
    expect(reviewStyles).toContain('font-size:clamp(.78rem,3vw,.94rem)');
    expect(reviews).toContain("setLink('canonical', canonicalUrl)");
    expect(reviews).toContain("setMeta('robots', 'index, follow')");
  });

  it('keeps local links in static pages pointed at known routes or shipped assets', async () => {
    const pageFiles = [...contentPageFiles, 'contact.html', '404.html'];
    const knownRoutes = new Set([...indexableRoutes, '/create', '/status']);
    for (const file of pageFiles) {
      const html = await fs.readFile(path.join(publicDirectory, file), 'utf8');
      const hrefs = [...html.matchAll(/href="(\/[^"]*)"/g)].map((match) => match[1]);
      for (const href of hrefs) {
        const target = href.split(/[?#]/, 1)[0] || '/';
        if (knownRoutes.has(target)) continue;
        await expect(fs.access(path.join(publicDirectory, target.slice(1)))).resolves.toBeUndefined();
      }
    }
  });
});
