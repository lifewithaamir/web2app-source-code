# Web2App Source Template

Web2App is a lifetime-unlocked white-label template that wraps a website in a polished mobile app experience. The original UI theme, setup flow, logo picker, language selector, and splash screen are preserved.

## Quick setup

```bash
pnpm install
```

Run the web preview:

```bash
pnpm --filter @workspace/web2app run dev
```

Run the Expo app:

```bash
pnpm --filter @workspace/mobile run dev
```

## White-label configuration

Primary settings live in:

- `artifacts/mobile/config.js` — mobile app defaults
- `artifacts/web2app/src/config.js` — web preview defaults

Edit `appName`, `websiteUrl`, `primaryColor`, and `themeSettings` there when rebranding. Runtime setup still allows the end user to select a website, brand name, logo, language, and theme.

### Icons and splash screens

Replace the source images in `artifacts/mobile/assets/images/` and update the matching paths in `artifacts/mobile/app.json`:

- `icon.png` — app icon and web favicon
- `splash` image — native launch splash

The branded in-app splash screen is `artifacts/mobile/app/custom-splash.tsx`.

## Build Android binaries

Install and configure EAS CLI, then run:

```bash
eas build -p android
```

Use an APK profile for direct device installation and an AAB profile for Google Play submission. The generated Android project is also available under `artifacts/mobile/android/`.

## Project layout

- `artifacts/mobile` — Expo mobile app
- `artifacts/web2app` — browser preview
- `artifacts/api-server` — shared API server scaffold
- `lib` — shared workspace libraries

## Git remote

The local `origin` remote points to:

`https://github.com/lifewithaamir/web2app-source-code.git`