import path from 'path';
import { readFileSync } from 'node:fs';
import { config as loadEnv } from 'dotenv';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

import runtimeErrorOverlay from '@replit/vite-plugin-runtime-error-modal';

loadEnv({ path: path.resolve(import.meta.dirname, '../../.env') });

const rawPort = process.env.PORT ?? '5173';
const appSurface = process.env.APP_SURFACE;

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH || '/';
const basePathPrefix = basePath === '/' ? '' : new URL(basePath, 'http://vite.local').pathname.replace(/\/$/, '');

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
      alternateName: "WebToAppCloud",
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
      alternateName: "WebToAppCloud",
      inLanguage: "en",
      publisher: { "@id": `${configuredSiteUrl}/#organization` },
    },
    {
      "@type": ["WebApplication", "SoftwareApplication"],
      "@id": `${configuredSiteUrl}/#web-application`,
      name: "WebToApp Cloud",
      alternateName: "WebToAppCloud",
      url: configuredSiteUrl,
      description: "Packages a website you own as an Android app while keeping the website as the source of its pages and features.",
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

const crawlerAgents = [
  "Googlebot",
  "Bingbot",
  "Google-Extended",
  "GPTBot",
  "OAI-SearchBot",
  "PerplexityBot",
  "*",
] as const;
const robotsTxt = `${crawlerAgents
  .map(
    (agent) =>
      `User-agent: ${agent}\nAllow: /\nAllow: /api/public/reviews\nDisallow: /admin\nDisallow: /api\n`,
  )
  .join("\n")}\nSitemap: ${configuredSiteUrl}/sitemap.xml\n`;

// Keep this list limited to canonical, indexable customer-facing pages.
// /status is intentionally noindex; admin and API paths are private/non-page routes.
const publicSitemapPaths = ["/", "/about", "/guides", "/faq", "/contact", "/privacy-policy", "/terms", "/reviews"] as const;
const noindexPublicRoutes = new Set(["/create", "/status"]);
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${publicSitemapPaths
  .map((pathname) => {
    const url = new URL(pathname, `${configuredSiteUrl}/`).toString();
    return `  <url>\n    <loc>${url}</loc>\n  </url>`;
  })
  .join("\n")}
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
      const requestPath = new URL(req.url ?? "/", "http://vite.local").pathname;
      const appPath = basePathPrefix && requestPath.startsWith(basePathPrefix)
        ? requestPath.slice(basePathPrefix.length) || "/"
        : requestPath;
      const cleanAppPath = appPath.length > 1 ? appPath.replace(/\/+$/, "") : appPath;
      if (
        (req.method === "GET" || req.method === "HEAD") &&
        noindexPublicRoutes.has(cleanAppPath)
      ) {
        res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
      }
      if ((req.method === "GET" || req.method === "HEAD") && cleanAppPath === "/privacy.html") {
        res.statusCode = 301;
        res.setHeader("Location", `${basePathPrefix}/privacy-policy`);
        res.end();
        return;
      }
      const publicPageFiles: Record<string, string> = {
        "/about": "about.html",
        "/guides": "guides.html",
        "/faq": "faq.html",
        "/contact": "contact.html",
        "/privacy-policy": "privacy-policy.html",
        "/terms": "terms.html",
      };
      const publicPageFile = publicPageFiles[cleanAppPath];
      if ((req.method === "GET" || req.method === "HEAD") && publicPageFile) {
        if (cleanAppPath !== appPath) {
          const search = new URL(req.url ?? "/", "http://vite.local").search;
          res.statusCode = 301;
          res.setHeader("Location", `${basePathPrefix}${cleanAppPath}${search}`);
          res.end();
          return;
        }
        const html = readFileSync(path.resolve(import.meta.dirname, "public", publicPageFile), "utf8");
        const htmlWithPageLocalization = appSurface !== 'admin'
          ? html.replaceAll('src="/page-i18n.js"', 'src="/src/page-i18n.ts"')
          : html;
        const htmlForPageLocalization = basePathPrefix
          ? htmlWithPageLocalization.replace(/(href|src)="\/(?!\/)/g, `$1="${basePathPrefix}/`)
          : htmlWithPageLocalization;
        res.statusCode = 200;
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache");
        res.end(req.method === "HEAD" ? undefined : htmlForPageLocalization);
        return;
      }
      if (
        (req.method === "GET" || req.method === "HEAD") &&
        req.headers.accept?.includes("text/html") &&
        (appPath === "/admin" || appPath.startsWith("/admin/")) &&
        !path.extname(appPath)
      ) {
        const search = new URL(req.url ?? "/", "http://vite.local").search;
        req.url = `${basePathPrefix}/admin/index.html${search}`;
        next();
        return;
      }
      const isPublicAppRoute =
        cleanAppPath === "/" ||
        cleanAppPath === "/create" ||
        cleanAppPath === "/status" ||
        cleanAppPath === "/reviews";
      if (
        (req.method === "GET" || req.method === "HEAD") &&
        req.headers.accept?.includes("text/html") &&
        !isPublicAppRoute &&
        !path.extname(appPath)
      ) {
        const notFoundHtml = readFileSync(path.resolve(import.meta.dirname, "public", "404.html"), "utf8");
        const notFoundWithLocalization = appSurface !== 'admin'
          ? notFoundHtml.replaceAll('src="/page-i18n.js"', 'src="/src/page-i18n.ts"')
          : notFoundHtml;
        const htmlForBasePath = basePathPrefix
          ? notFoundWithLocalization.replace(/(href|src)="\/(?!\/)/g, `$1="${basePathPrefix}/`)
          : notFoundWithLocalization;
        res.statusCode = 404;
        res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(req.method === "HEAD" ? undefined : htmlForBasePath);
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
    emptyOutDir: appSurface !== 'admin',
    rollupOptions: {
      input: appSurface === 'public'
        ? {
            public: path.resolve(import.meta.dirname, 'index.html'),
            'page-i18n': path.resolve(import.meta.dirname, 'src/page-i18n.ts'),
          }
        : appSurface === 'admin'
          ? { admin: path.resolve(import.meta.dirname, 'admin/index.html') }
          : {
              public: path.resolve(import.meta.dirname, 'index.html'),
              'page-i18n': path.resolve(import.meta.dirname, 'src/page-i18n.ts'),
              admin: path.resolve(import.meta.dirname, 'admin/index.html'),
            },
      output: {
        entryFileNames: (chunk) => chunk.name === 'page-i18n'
          ? 'page-i18n.js'
          : 'assets/[name]-[hash].js',
      },
    },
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
