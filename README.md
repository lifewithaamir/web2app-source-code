# Web2App React Native Template

A clean, commercial-ready Web2App template built with React Native and Expo. Turn any website into a branded Android app without an in-app setup screen or trial restrictions.

## Features

- **Full-screen UI** — the website fills the screen with no app header, footer, or unnecessary chrome.
- **Native pull-to-refresh** — swipe down from the top of the page to reload the current website.
- **Smart back-to-top button** — automatically detects an existing website back-to-top control and only adds a native button when one is not already available.
- **Clean navigation** — website navigation stays inside the WebView, with Android back navigation support.
- **Config-driven branding** — update one configuration file to rebrand the app.
- **Automated APK builds** — GitHub Actions builds a release APK using `.github/workflows/build.yml`.

## Configuration

Edit the mobile configuration file:

```text
artifacts/mobile/config.js
```

Example:

```js
export default {
  appName: 'Your App Name',
  websiteUrl: 'https://your-website.com',
  showAppHeader: false,
  enableBackToTop: true,
  logo: null,
  language: 'en',
  primaryColor: '#d4af37',
  themeSettings: {
    defaultTheme: 'dark-luxury',
    splashTagline: 'Your tagline',
  },
};
```

Update these values:

| Setting | Purpose |
| --- | --- |
| `websiteUrl` | Website loaded when the app launches |
| `appName` | App name shown on the branded splash screen |
| `primaryColor` | Main accent color used by the app |
| `themeSettings.defaultTheme` | Splash and app theme |
| `themeSettings.splashTagline` | Text displayed below the app name |
| `enableBackToTop` | Enables the smart native back-to-top button |
| `logo` | Optional logo asset configuration |

The app reads these settings directly at launch. Buyers do not need to enter a URL inside the app.

### App icon and native splash

To replace the Android app icon or native launch splash, update the image assets in:

```text
artifacts/mobile/assets/images/
```

Then update the corresponding asset paths in:

```text
artifacts/mobile/app.json
```

## Install and preview locally

From the project root:

```bash
pnpm install
pnpm --filter @workspace/mobile run dev
```

Open the project with Expo Go or an Android development build, then edit `artifacts/mobile/config.js` to test your branding and website.

## Build an Android APK locally

1. Install dependencies from the project root:

   ```bash
   pnpm install
   ```

2. Enter the mobile project:

   ```bash
   cd artifacts/mobile
   ```

3. Generate the native Android project:

   ```bash
   npx expo prebuild --platform android
   ```

4. Build the release APK:

   ```bash
   cd android
   ./gradlew assembleRelease
   ```

The APK is generated at:

```text
artifacts/mobile/android/app/build/outputs/apk/release/
```

## Build with GitHub Actions

The workflow at `.github/workflows/build.yml` automatically:

1. Installs pnpm and project dependencies.
2. Runs Expo prebuild for Android.
3. Builds the release APK with Gradle.
4. Uploads the APK as a downloadable workflow artifact.

To start a build:

1. Push your changes to the `main` branch, **or**
2. Open the repository on GitHub.
3. Go to **Actions → Build Android APK**.
4. Select **Run workflow**.
5. Download `web2app-release-apk` from the completed workflow run.

## Project structure

```text
artifacts/mobile       Expo React Native app
artifacts/web2app      Browser preview
.github/workflows/     Automated Android build workflow
```

## License and customization

This source template is designed for commercial white-label use. Customize the website URL, branding, assets, and app metadata before distributing your finished app.