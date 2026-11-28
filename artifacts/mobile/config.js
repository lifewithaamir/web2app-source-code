/**
 * Primary white-label settings.
 *
 * Update this file when rebranding the app. These values are loaded directly
 * when the app launches; no in-app configuration screen is required.
 */
import contract from './constants/app-build-contract.json';

export default {
  appName: 'WebToApp Cloud',
  websiteUrl: 'https://example.com',
  showAppHeader: false,
  enablePullToRefresh: false,
  enableBackToTop: false,
  logo: null,
  language: contract.defaultLanguage,
  languageDirection: contract.languages.find(
    (language) => language.code === contract.defaultLanguage,
  )?.dir ?? 'ltr',
  selectedLanguages: [contract.defaultLanguage],
  primaryColor: contract.themes[0].colors.accent,
  themeSettings: {
    defaultTheme: contract.themes[0].id,
    splashTagline: 'Build, convert, launch',
  },
};