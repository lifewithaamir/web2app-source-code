import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const publicDirectory = path.join(root, 'public');
const pageFiles = ['about.html', 'privacy-policy.html', 'terms.html'];

describe('public publisher-content pages', () => {
  it('ships substantive, crawlable pages with controlled content ad slots', async () => {
    const pages = await Promise.all(pageFiles.map(async (file) => [
      file,
      await fs.readFile(path.join(publicDirectory, file), 'utf8'),
    ]));

    for (const [file, html] of pages) {
      expect(html, `${file} has a title`).toMatch(/<title>[^<]+<\/title>/);
      expect(html, `${file} has a description`).toMatch(/name="description"/);
      expect(html, `${file} is indexable`).toMatch(/name="robots" content="index,follow"/);
      expect(html, `${file} has a canonical URL`).toMatch(/rel="canonical"/);
      expect(html, `${file} has a real main heading`).toMatch(/<h1\b[^>]*>[^<]+/);
      expect(html, `${file} keeps the Google loader out of static markup`).not.toMatch(/adsbygoogle|pagead2\.googlesyndication/);
      expect(html, `${file} loads the page-scoped ad controller in the head`).toContain('<script defer src="/page-ads.js"></script>');
      expect(html, `${file} has a content-only ad location`).toContain('data-adsense-slot="content"');
      expect(html.length, `${file} has substantial static content`).toBeGreaterThan(1800);
      expect(html).toContain('/privacy-policy');
      expect(html).toContain('/terms');
    }
  });

  it('includes the disclosed operator, age and current service providers', async () => {
    const privacy = await fs.readFile(path.join(publicDirectory, 'privacy-policy.html'), 'utf8');
    const terms = await fs.readFile(path.join(publicDirectory, 'terms.html'), 'utf8');

    expect(privacy).toContain('CH Aamir Habib');
    expect(privacy).toContain('Pakistan');
    expect(privacy).toContain('under 13');
    expect(privacy).toContain('Northflank');
    expect(privacy).toContain('GitHub Actions');
    expect(privacy).toContain('S3-compatible');
    expect(terms).toContain('CH Aamir Habib');
    expect(terms).toContain('Google reviews submissions and makes its own decisions');
  });

  it('does not load AdSense globally on utility routes through the shared app shell', async () => {
    const index = await fs.readFile(path.join(root, 'index.html'), 'utf8');
    const app = await fs.readFile(path.join(root, 'src/App.tsx'), 'utf8');
    const pageAds = await fs.readFile(path.join(publicDirectory, 'page-ads.js'), 'utf8');

    expect(index).not.toMatch(/adsbygoogle\.js/);
    expect(app).toContain("script[id^=\"webtoapp-adsense-loader-\"]");
    expect(app).toContain('if (document.querySelector');
    expect(pageAds).toContain("candidate.placement === 'content'");
    expect(pageAds).toContain('document.head.append(script)');
    expect(pageAds).not.toContain('innerHTML');
  });

  it('serves the static pages on their clean routes and includes them in the sitemap', async () => {
    const viteConfig = await fs.readFile(path.join(root, 'vite.config.ts'), 'utf8');
    const apiApp = await fs.readFile(path.resolve(root, '../api-server/src/app.ts'), 'utf8');
    const sitemap = viteConfig.slice(viteConfig.indexOf('const publicSitemapPaths'), viteConfig.indexOf('const sitemapXml'));

    for (const route of ['/about', '/privacy-policy', '/terms']) {
      expect(viteConfig).toContain(`"${route}"`);
      expect(apiApp).toContain(`["${route}"`);
      expect(sitemap).toContain(`"${route}"`);
    }
    expect(viteConfig).toContain('privacy.html');
    expect(apiApp).toContain('privacy.html');
  });
});
