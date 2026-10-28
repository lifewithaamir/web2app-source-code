import path from 'path';
import { config as loadEnv } from 'dotenv';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

import runtimeErrorOverlay from '@replit/vite-plugin-runtime-error-modal';

loadEnv({ path: path.resolve(import.meta.dirname, '../../.env') });

const rawPort = process.env.PORT ?? '5173';

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH || '/';

const configuredSiteUrl = (() => {
  const value = process.env.SITE_URL?.trim() || "https://webtoappcloud.com";
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("SITE_URL must be an absolute HTTP or HTTPS URL.");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("SITE_URL must use HTTP or HTTPS.");
  }
  return parsed.origin;
})();

function priceFromEnv(key: string, fallback: number): number {
  const raw = process.env[key];
  const value = raw === undefined ? fallback : Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${key} must be a non-negative number.`);
  }
  return value;
}

const downloadFeeUsd = priceFromEnv("DOWNLOAD_FEE_USD", 5);
const homepageStructuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${configuredSiteUrl}/#organization`,
      name: "WebToApp Cloud",
      url: configuredSiteUrl,
      logo: {
        "@type": "ImageObject",
        url: `${configuredSiteUrl}/android-chrome-512x512.png`,
        width: 512,
        height: 512,
      },
    },
    {
      "@type": "WebSite",
      "@id": `${configuredSiteUrl}/#website`,
      url: configuredSiteUrl,
      name: "WebToApp Cloud",
      inLanguage: "en",
      publisher: { "@id": `${configuredSiteUrl}/#organization` },
    },
    {
      "@type": ["WebApplication", "SoftwareApplication"],
      "@id": `${configuredSiteUrl}/#web-application`,
      name: "WebToApp Cloud",
      url: configuredSiteUrl,
      description: "Turn a website URL into a branded Android app, then track its build and download using a private PIN.",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      publisher: { "@id": `${configuredSiteUrl}/#organization` },
      image: `${configuredSiteUrl}/og-image.png`,
      offers: [
        {
          "@type": "Offer",
          price: downloadFeeUsd.toFixed(2),
          priceCurrency: "USD",
          description: downloadFeeUsd > 0
            ? "Current public download and handling fee; charged when the app is ready."
            : "No mandatory download and handling fee.",
        },
      ],
    },
  ],
};

const robotsTxt = `User-agent: *
Allow: /
Disallow: /admin

Sitemap: ${configuredSiteUrl}/sitemap.xml
`;

const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${configuredSiteUrl}/</loc>
  </url>
  <url>
    <loc>${configuredSiteUrl}/create</loc>
  </url>
</urlset>
`;

const siteMetadataPlugin: Plugin = {
  name: "web2app-site-metadata",
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const pathname = (req.url ?? "/").split("?")[0];
      if (pathname === "/robots.txt" || pathname === "/sitemap.xml") {
        const isRobots = pathname === "/robots.txt";
        res.statusCode = 200;
        res.setHeader("Content-Type", isRobots ? "text/plain; charset=utf-8" : "application/xml; charset=utf-8");
        res.setHeader("Cache-Control", "public, max-age=300");
        res.end(isRobots ? robotsTxt : sitemapXml);
        return;
      }
      next();
    });
  },
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "robots.txt", source: robotsTxt });
    this.emitFile({ type: "asset", fileName: "sitemap.xml", source: sitemapXml });
  },
  transformIndexHtml(html: string) {
    return html
      .replaceAll("__SITE_URL__", configuredSiteUrl)
      .replace("__HOMEPAGE_STRUCTURED_DATA__", JSON.stringify(homepageStructuredData));
  },
};

export default defineConfig({
  base: basePath,
  plugins: [
    siteMetadataPlugin,
    react(),
    tailwindcss(),
    runtimeErrorOverlay(),
    ...(process.env.NODE_ENV !== 'production' &&
    process.env.REPL_ID !== undefined
      ? [
          await import('@replit/vite-plugin-cartographer').then((m) =>
            m.cartographer({
              root: path.resolve(import.meta.dirname, '..'),
            }),
          ),
          await import('@replit/vite-plugin-dev-banner').then((m) =>
            m.devBanner(),
          ),
        ]
      : []),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      '@assets': path.resolve(
        import.meta.dirname,
        '..',
        '..',
        'attached_assets',
      ),
    },
    dedupe: ['react', 'react-dom'],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, 'dist/public'),
    emptyOutDir: true,
  },
  server: {
    port,
    strictPort: true,
    host: '0.0.0.0',
    allowedHosts: true,
    proxy: {
      '/api': {
        target: process.env.API_SERVER_URL ?? 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
    },
    fs: {
      strict: true,
    },
  },
  preview: {
    port,
    host: '0.0.0.0',
    allowedHosts: true,
  },
});
