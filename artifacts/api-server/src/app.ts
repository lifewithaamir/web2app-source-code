import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import { ZodError } from "zod";
import router from "./routes";
import { logger } from "./lib/logger";
import { shouldPersistHttpFailure } from "./lib/request-log-policy";
import { persistSystemLog } from "./lib/system-logs";
import { StorageUnavailableError } from "./lib/storage";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    customLogLevel() {
      // Request failures are persisted once by the response observer below.
      return "info";
    },
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use((req, res, next) => {
  res.once("finish", () => {
    if (
      res.statusCode < 400 ||
      res.locals.systemLogCaptured === true ||
      !shouldPersistHttpFailure({
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
      })
    ) {
      return;
    }
    void persistSystemLog({
      level: res.statusCode >= 500 ? "error" : "warn",
      message: `HTTP ${res.statusCode} ${req.method} ${req.path}`,
      stack: null,
      meta: {
        source: "api_server.http",
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
      },
    });
  });
  next();
});
app.set("trust proxy", process.env.TRUST_PROXY === "true" ? 1 : false);
const allowedOrigins = new Set(
  (process.env.CORS_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);
app.use(
  cors({
    credentials: true,
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
  }),
);
app.use(express.json({ limit: "64kb" }));
app.use(express.urlencoded({ extended: false, limit: "16kb" }));

app.use("/api", router);
const webPublicDirectory = path.resolve(
  process.env.WEB_PUBLIC_DIR ??
    path.resolve(import.meta.dirname, "../../../artifacts/web2app/dist/public"),
);
const webIndexFile = path.join(webPublicDirectory, "index.html");
const webIndexContent = existsSync(webIndexFile) ? readFileSync(webIndexFile) : null;
const adminIndexFile = path.join(webPublicDirectory, "admin", "index.html");
const adminIndexContent = existsSync(adminIndexFile) ? readFileSync(adminIndexFile) : null;

const publicContentPages = new Map([
  ["/about", "about.html"],
  ["/guides", "guides.html"],
  ["/faq", "faq.html"],
  ["/contact", "contact.html"],
  ["/privacy-policy", "privacy-policy.html"],
  ["/terms", "terms.html"],
]);
const noindexPublicRoutes = new Set(["/create", "/status"]);
const publicAppRoutes = new Set(["/", "/create", "/status", "/reviews"]);

function reviewsPageHtml(indexContent: Buffer): string {
  const shell = indexContent.toString("utf8");
  const shellCanonical = shell.match(/<link rel="canonical" href="(https?:\/\/[^/]+)\/?"/)?.[1];
  const siteOrigin = shellCanonical ?? "https://webtoappcloud.com";
  const canonicalUrl = new URL("/reviews", siteOrigin).toString();
  const title = "Customer Reviews of WebToApp Cloud | Verified Feedback";
  const description =
    "Read approved reviews from customers who downloaded their WebToApp Cloud APK, and share feedback after your build.";

  return shell
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${title}</title>`)
    .replace(
      /<meta name="description" content="[^"]*"\s*\/?>/,
      `<meta name="description" content="${description}" />`,
    )
    .replace(
      /<meta name="robots" content="[^"]*"\s*\/?>/,
      '<meta name="robots" content="index, follow" />',
    )
    .replace(
      /<link rel="canonical" href="[^"]*"\s*\/?>/,
      `<link rel="canonical" href="${canonicalUrl}" />`,
    )
    .replace(
      /<link rel="alternate" hreflang="en" href="[^"]*"\s*\/?>/,
      `<link rel="alternate" hreflang="en" href="${canonicalUrl}" />`,
    )
    .replace(
      /<link rel="alternate" hreflang="x-default" href="[^"]*"\s*\/?>/,
      `<link rel="alternate" hreflang="x-default" href="${canonicalUrl}" />`,
    )
    .replace(
      /<meta property="og:title" content="[^"]*"\s*\/?>/,
      `<meta property="og:title" content="${title}" />`,
    )
    .replace(
      /<meta property="og:description" content="[^"]*"\s*\/?>/,
      `<meta property="og:description" content="${description}" />`,
    )
    .replace(
      /<meta property="og:url" content="[^"]*"\s*\/?>/,
      `<meta property="og:url" content="${canonicalUrl}" />`,
    )
    .replace(
      /<meta name="twitter:title" content="[^"]*"\s*\/?>/,
      `<meta name="twitter:title" content="${title}" />`,
    )
    .replace(
      /<meta name="twitter:description" content="[^"]*"\s*\/?>/,
      `<meta name="twitter:description" content="${description}" />`,
    );
}

app.use((req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    next();
    return;
  }
  const routePath = req.path.length > 1 ? req.path.replace(/\/+$/, "") : req.path;
  if (routePath === "/privacy.html") {
    res.redirect(301, "/privacy-policy");
    return;
  }
  const fileName = publicContentPages.get(routePath);
  if (!fileName) {
    next();
    return;
  }
  const filePath = path.join(webPublicDirectory, fileName);
  if (!existsSync(filePath)) {
    next();
    return;
  }
  if (routePath !== req.path) {
    res.redirect(301, routePath);
    return;
  }
  res.setHeader("Cache-Control", "public, max-age=300");
  res.sendFile(filePath);
});

app.use(
  express.static(webPublicDirectory, {
    index: false,
    setHeaders(res, filePath) {
      if (path.basename(filePath) === "sw.js") {
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      }
    },
  }),
);
app.use((req, res, next) => {
  if (
    (req.method !== "GET" && req.method !== "HEAD") ||
    req.path === "/api" ||
    req.path.startsWith("/api/")
  ) {
    next();
    return;
  }

  const isAdminPage = req.path === "/admin" || req.path.startsWith("/admin/");
  const routePath = req.path.length > 1 ? req.path.replace(/\/+$/, "") : req.path;
  if (req.path.startsWith("/assets/") || path.extname(req.path)) {
    res.status(404).type("text/plain").send("Requested static asset is not available.");
    return;
  }
  if (!isAdminPage && !publicAppRoutes.has(routePath)) {
    const notFoundFile = path.join(webPublicDirectory, "404.html");
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    if (existsSync(notFoundFile)) {
      res.status(404).sendFile(notFoundFile);
    } else {
      res.status(404).type("text/plain").send("Page not found.");
    }
    return;
  }
  const indexContent = isAdminPage ? adminIndexContent : webIndexContent;
  if (!indexContent) {
    next();
    return;
  }

  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  if (!isAdminPage && noindexPublicRoutes.has(routePath)) {
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  }
  const responseHtml =
    !isAdminPage && routePath === "/reviews"
      ? reviewsPageHtml(indexContent)
      : indexContent;
  res.type("html").send(responseHtml);
});

app.use((_req, res) => {
  res.status(404).json({ message: "API route not found." });
});
app.use(
  (error: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (error instanceof ZodError) {
      res.locals.systemLogCaptured = true;
      void persistSystemLog({
        level: "warn",
        message: "Request validation failed.",
        stack: error.stack ?? null,
        meta: {
          source: "api_server",
          method: req.method,
          path: req.path,
          statusCode: 400,
          issues: error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        },
      });
      res.status(400).json({
        message: "Request validation failed.",
        issues: error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
      return;
    }
    if (error instanceof Error && error.message.includes("Upload exceeds")) {
      res.locals.systemLogCaptured = true;
      void persistSystemLog({
        level: "warn",
        message: "Uploaded file exceeds the allowed size.",
        stack: error.stack ?? null,
        meta: { source: "api_server", method: req.method, path: req.path, statusCode: 413 },
      });
      res.status(413).json({ message: "The uploaded file is larger than allowed." });
      return;
    }
    if (error instanceof StorageUnavailableError) {
      res.locals.systemLogCaptured = true;
      void persistSystemLog({
        level: "error",
        message: "Object storage could not complete a request.",
        stack: error.stack ?? null,
        meta: {
          source: "api_server",
          method: req.method,
          path: req.path,
          statusCode: 503,
        },
      });
      logger.error({ err: error, skipSystemLog: true }, "Object storage is temporarily unavailable");
      res.status(503).json({
        message: "Storage is temporarily unavailable. Please try again shortly.",
      });
      return;
    }
    res.locals.systemLogCaptured = true;
    void persistSystemLog({
      level: "error",
      message: error instanceof Error ? error.message : "API request failed.",
      stack: error instanceof Error ? error.stack ?? null : null,
      meta: { source: "api_server", method: req.method, path: req.path, statusCode: 500 },
    });
    logger.error({ err: error, skipSystemLog: true }, "API request failed");
    res.status(500).json({ message: "The server could not complete this request." });
  },
);

export default app;
