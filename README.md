# WebToApp Cloud

WebToApp Cloud is a commercial-ready Web2App template built with React, TypeScript, and Expo. It includes a customer-facing web app, an API service, PostgreSQL-backed request and admin data, and an Expo Android app that can be branded for each build.

## Features

- Full-screen Android WebView with no app header or footer
- Native pull-to-refresh using React Native `RefreshControl`
- Clean website navigation and an automatic back-to-top control that stays hidden when the website already has one
- Customer app requests, PIN-based status checks, download unlocking, and admin tools
- Progressive Web App manifest and offline app shell; API actions still require a connection
- Local GitHub Actions APK builds and automatic per-request builds through `.github/workflows/build.yml`
- Host-portable API: standard PostgreSQL, local persistent storage, or S3-compatible object storage

## Configure the Android app

Edit `artifacts/mobile/config.js` to customize the app:

| Setting | Purpose |
| --- | --- |
| `appName` | Name shown in the app |
| `websiteUrl` | Website loaded by the WebView |
| `primaryColor` | App accent color |
| `logo` | Optional logo URL |
| `themeSettings.splashTagline` | Splash-screen tagline |
| `showAppHeader` | Keep `false` for the full-screen layout |
| `enableBackToTop` | Enable the native fallback when the website has no back-to-top control |

For local builds, update the Expo app name, icon, and splash assets in `artifacts/mobile/app.json` and `artifacts/mobile/assets/images/`. Cloud requests apply their app name, URL, color, and uploaded logo during the GitHub Actions build.

## Run locally

Requirements: Node.js 24, pnpm 10, and a PostgreSQL database.

1. Install dependencies and create local settings:

   ```bash
   pnpm install
   cp .env.example .env
   ```

2. Set `DATABASE_URL`, `SESSION_SECRET`, and a private `ADMIN_LOGIN_ID` in `.env`. The ID can be short or long; the login field must exactly match it. Short IDs are accepted but less secure. Admin sign-in also requires a four-digit CAPTCHA and is rate-limited.

3. Apply the database schema:

   ```bash
   pnpm --filter @workspace/db run push
   ```

4. Start the API and web app in separate terminals:

   ```bash
   pnpm --filter @workspace/api-server run dev
   ```

   ```bash
   PORT=5173 BASE_PATH=/ pnpm --filter @workspace/web2app run dev
   ```

The web development server proxies `/api` to `API_SERVER_URL` (default `http://127.0.0.1:8080`). For production, serve the web build and route `/api` to the API service through the same origin. If using separate web and API domains, set `VITE_API_BASE_URL`, `PUBLIC_BASE_URL`, `CORS_ORIGINS`, `COOKIE_SAME_SITE=None`, and `COOKIE_SECURE=true`; use HTTPS so secure session cookies work. Set `TRUST_PROXY=true` only when the API is behind a trusted reverse proxy.

## Hosting and storage

The application does not require Replit-specific services. Host the web app and API on any platform that supports Node.js, and connect them to any compatible PostgreSQL provider. Set `FILE_STORAGE_DRIVER` explicitly; the API refuses to start if it is missing or invalid. For uploads, choose one:

- `FILE_STORAGE_DRIVER=local` with a persistent volume mounted at `FILE_STORAGE_LOCAL_DIR`. This is suitable for development or a single server with a durable volume; do not use an ephemeral container filesystem for production uploads.
- `FILE_STORAGE_DRIVER=s3` with any S3-compatible service, independent of the hosting provider. Set `S3_BUCKET`, `S3_ACCESS_KEY_ID`, and `S3_SECRET_ACCESS_KEY`. Set `S3_ENDPOINT` for non-AWS services, `S3_REGION` where required, and `S3_FORCE_PATH_STYLE=true` for providers that require path-style requests. If S3 is selected but required settings are missing, the API reports the missing configuration and exits before accepting requests. Customer image uploads are sent through the API, so browser-side S3 CORS configuration is not required.

Use the same bucket and S3 settings on every API instance. Uploaded logos and completed APKs are stored as objects, while PostgreSQL stores their object keys, so they remain readable after a restart or when another API instance handles the request.

To move a local-storage deployment to S3, keep the local volume available and configure the target bucket credentials. First run the migration command without flags; it only checks referenced files and prints a dry-run report. Add `--apply` to copy files and verify each destination's size and file signature. The command does not switch `FILE_STORAGE_DRIVER` or alter database records. Keep the local source files until the S3 copy and application cutover have been checked. Only use `--delete-source` after a separate backup and verification; it removes each local file only after its S3 copy passes checks.

Keep secrets in the hosting provider’s secret manager. Never commit `.env`, database credentials, GitHub tokens, or storage keys. Configure `PUBLIC_BASE_URL` as the public **API origin**. For automatic builds, set `GITHUB_REPOSITORY` and a `GITHUB_TOKEN` that can dispatch workflows in that repository.

### Provider-neutral deployment

The production app uses the repository's standard Node.js and pnpm commands; it does not require a provider SDK, provider-specific build script, or provider-specific start command. Any Node.js host that supports the requirements below can build and run it:

1. Provide Node.js 24, pnpm 10.26.1, PostgreSQL, and the required secrets.
2. Install and build from the repository root:

   ```bash
   pnpm install --frozen-lockfile
   pnpm run build
   ```

3. Start the combined API and web service with `pnpm start` (also declared in `Procfile`). The server listens on `0.0.0.0` using the host-provided `PORT`, with `8080` as a local default.
4. Configure the platform health check to request `/api/healthz`.
5. Choose persistent local storage for a single server with a durable volume, or shared S3-compatible storage for ephemeral or multi-instance deployments. Keep PostgreSQL and object-storage credentials in the host's secret manager.

The default setup serves the built website and API from the same origin. For separate web and API domains, use the CORS, cookie, and API-origin settings described above. When moving hosts, migrate the database and persistent files before switching traffic; changing the hosting provider alone does not move stored data.

The app-download and handling fee is configured separately with `DOWNLOAD_FEE_USD`. The optional Play Store publishing offer is managed from **Admin → Public site settings** and is stored in the database, so changing it updates the public homepage without a rebuild or redeploy. Add a Play Store publishing WhatsApp contact under **Admin → Settings** to give customers a direct inquiry link.

## Build an Android APK locally

From the repository root:

```bash
pnpm install
cd artifacts/mobile
npx expo prebuild --platform android
cd android
./gradlew assembleRelease
```

The APK is written under `artifacts/mobile/android/app/build/outputs/apk/release/`. The default workflow build is for install/testing; configure a stable private release keystore before distributing updates through Google Play.

## Build with GitHub Actions

1. Push the source to GitHub and configure the repository’s `GITHUB_TOKEN` and `GITHUB_REPOSITORY` values for the API service.
2. Push to `main` or run **Build Android APK** from the repository’s Actions tab for a standard build.
3. For a customer request, the API dispatches a `web2app_build` event. The workflow applies the request branding, builds the APK, uploads it to the configured storage, and updates the PIN status automatically.
4. Download manual builds from the workflow’s **Artifacts** section. Customer builds appear on the PIN status page after the admin unlocks the download.

### Calibrate the customer build estimate

The public estimate is approximate, not a completion guarantee. `BUILD_ESTIMATE_MINUTES` controls the value returned by the API and embedded in the web build; set the same value in both runtime/build environments.

Each successful customer-triggered `repository_dispatch` run writes a **Customer build timing** summary. It measures from the PIN request's creation through workflow completion, including time waiting in GitHub's queue. To keep the estimate grounded in customer experience, use the median of the latest 10 successful customer-triggered runs and round up to the next whole minute. Until at least five such runs are available, retain the existing estimate rather than recalibrating from unrelated push or manual builds. Update `BUILD_ESTIMATE_MINUTES` when the recent customer-run median materially changes.

## Important environment settings

See `.env.example` for the full list. At minimum, production needs:

- `DATABASE_URL`, `SESSION_SECRET`
- `ADMIN_LOGIN_ID` (private access ID of any non-empty length; entered with the four-digit CAPTCHA)
- `PUBLIC_BASE_URL`
- `GITHUB_REPOSITORY`, `GITHUB_TOKEN` for automatic APK builds
- Persistent local storage or S3-compatible storage settings

