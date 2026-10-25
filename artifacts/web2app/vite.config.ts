import path from 'path';
import { config as loadEnv } from 'dotenv';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

import runtimeErrorOverlay from '@replit/vite-plugin-runtime-error-modal';

loadEnv({ path: path.resolve(import.meta.dirname, '../../.env') });

const rawPort = process.env.PORT;

if (!rawPort) {
  throw new Error(
    'PORT environment variable is required but was not provided.',
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH;

if (!basePath) {
  throw new Error(
    'BASE_PATH environment variable is required but was not provided.',
  );
}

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
const playStoreOfferUsd = priceFromEnv("PLAYSTORE_OFFER_USD", 20);
const buildEstimateMinutes = (() => {
  const raw = process.env.BUILD_ESTIMATE_MINUTES;
  const value = raw === undefined ? 25 : Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 180) {
    throw new Error("BUILD_ESTIMATE_MINUTES must be a whole number between 1 and 180.");
  }
  return value;
})();
const homepageStructuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": ["WebApplication", "SoftwareApplication"],
      name: "WebToApp Cloud",
      url: configuredSiteUrl,
      description: "Convert a website into a branded Android app using a guided build flow. Build requests and APK downloads are retained for 73 hours.",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Any",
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
        ...(playStoreOfferUsd > 0 ? [{
          "@type": "Offer",
          price: playStoreOfferUsd.toFixed(2),
          priceCurrency: "USD",
          description: "Optional Play Store publishing support.",
        }] : []),
      ],
    },
    {
      "@type": "HowTo",
      name: "How to create and download an Android app from your website",
      description: "Submit a website, follow its protected build status, then download the ready APK.",
      step: [
        {
          "@type": "HowToStep",
          position: 1,
          name: "Enter your website and app details",
          text: "Provide your website URL, app name, color, and preferred languages.",
        },
        {
          "@type": "HowToStep",
          position: 2,
          name: "Save your build PIN",
          text: "Save the six-digit PIN shown after submitting your request. Use the PIN to return to the private build status.",
        },
        {
          "@type": "HowToStep",
          position: 3,
          name: "Unlock and download the APK",
          text: "When the build is ready, follow the download instructions and install the Android APK on a device.",
        },
      ],
    },
    {
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "How long does an Android app build take?",
          acceptedAnswer: {
            "@type": "Answer",
          text: `Recent GitHub Actions builds typically take about ${buildEstimateMinutes} minutes. Queue and build times can vary, so save your PIN and check the status after this estimate.`,
          },
        },
        {
          "@type": "Question",
          name: "How do I track my app build?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Save the six-digit PIN shown after you submit. Enter it on the Check a build page to view private progress and download details. Requests and build records are retained for 73 hours.",
          },
        },
        {
          "@type": "Question",
          name: "What does it cost to download the app?",
          acceptedAnswer: {
            "@type": "Answer",
            text: downloadFeeUsd > 0
              ? `The current public download and handling fee is $${downloadFeeUsd.toFixed(2)}, payable when the app is ready. Submitting a request does not charge you.`
              : "There is currently no mandatory download or handling fee. Any applicable fee is shown before you submit.",
          },
        },
        {
          "@type": "Question",
          name: "Can you publish my app on Google Play?",
          acceptedAnswer: {
            "@type": "Answer",
            text: `Play Store publishing support is an optional offer, separate from creating an APK. The current offer is ${playStoreOfferUsd > 0 ? `$${playStoreOfferUsd.toFixed(2)}.` : "shown when available; contact support for details."}`,
          },
        },
        {
          "@type": "Question",
          name: "Do I need an account or email?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "No. A six-digit PIN is used to return to your request. Keep it private and somewhere safe.",
          },
        },
      ],
    },
  ],
};

const robotsTxt = `User-agent: *
Allow: /
Disallow: /admin
Disallow: /status

Sitemap: ${configuredSiteUrl}/sitemap.xml
`;

const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${configuredSiteUrl}/</loc>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${configuredSiteUrl}/create</loc>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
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
