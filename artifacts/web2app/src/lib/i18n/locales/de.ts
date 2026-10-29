import type { MessageKey } from '../messages';

const messages: Partial<Record<MessageKey, string>> = {
  websiteLanguage: 'Webseitensprache', howItWorks: 'So funktioniert es', checkBuild: 'Build prüfen', startBuild: 'Build starten',
  home: 'Startseite', makeMyApp: 'Meine App erstellen', iHavePin: 'Ich habe eine PIN', explore: 'Entdecken', support: 'Support',
  footerTagline: 'Praktische Apps für die Unternehmen hinter dem Web.', allRightsReserved: 'Alle Rechte vorbehalten.', backToHome: 'Zurück zur Startseite',
  heroEyebrow: 'IHRE WEBSITE, BEREIT FÜR ANDROID', heroTitle: 'Verwandeln Sie Ihre Website', heroTitleEmphasis: 'in eine Android-App.',
  heroDescription: 'Geben Sie Ihre Website-URL ein, wählen Sie einen App-Namen und ein Design und fordern Sie eine Android-APK an. Kein Konto und keine E-Mail erforderlich—speichern Sie Ihre PIN, um den Build zu verfolgen und die APK nach Fertigstellung herunterzuladen.',
  typicalBuild: 'Typischer APK-Build: etwa', buildMinutes: 'Minuten. Dies ist eine Schätzung, keine Garantie; Warte- und Build-Zeiten können variieren. Speichern Sie Ihre PIN, um später nachzusehen.',
  noAccountNeeded: 'Kein Konto nötig', sixDigitPin: 'Sechsstellige Build-PIN', websiteStaysYours: 'Ihre Website bleibt Ihre',
  processHeading: 'Drei Schritte.', processHeadingEmphasis: 'Dann gehört sie Ihnen.', startWithWebsite: 'Beginnen Sie mit Ihrer Website',
  prepareApp: 'Wir erstellen die App', installAndShare: 'Installieren und teilen', pinIsYourKey: 'Ihre PIN ist Ihr Schlüssel.',
  pinSecurityCopy: 'Wir verlangen kein Kundenkonto und keine E-Mail-Adresse. Bewahren Sie Ihre PIN sicher auf—damit kehren Sie zu diesem Build zurück.',
  createHeading: 'Machen wir es', createHeadingEmphasis: 'zu Ihrer App.', createIntro: 'Beginnen Sie mit Ihrer bestehenden Website. Kein Konto, keine E-Mail—nur die nötigen Angaben.',
  appDetails: 'App-Details', appName: 'App-Name', websiteAddress: 'Website-Adresse', chooseTheme: 'App-Design wählen', themePreview: 'Themenvorschau', themePreviewHint: 'Sieh dir das gewählte Design auf dem App-Bildschirm, Symbol und Startbildschirm an.', logoRatio: 'Logo-Seitenverhältnis',
  appLogo: 'App-Logo', optional: 'Optional', languages: 'Sprachen', chooseAppLanguages: 'Wählen Sie die unterstützten App-Sprachen',
  chooseDefaultLanguage: 'Standardsprache der App wählen', lastCheck: 'Noch eine Prüfung', captchaPrompt: 'Geben Sie die 4 angezeigten Zeichen ein',
  requestMyApp: 'App anfordern', sendingRequest: 'Anfrage wird gesendet…', requestReceived: 'ANFRAGE ERHALTEN', buildHasPin: 'Ihr Build hat eine PIN.',
  savePinCopy: 'Speichern Sie diese sechsstellige PIN. Mit ihr und der Sicherheitsprüfung können Sie Ihren Build wieder aufrufen; ein Konto ist nicht nötig.',
  whereIsApp: 'Wo ist Ihre App?', enterPinCopy: 'Geben Sie die PIN ein, die Sie nach Ihrer Build-Anfrage erhalten haben.',
  openBuild: 'Build öffnen', viewBuildStatus: 'Build-Status ansehen', requestStep: 'Anfrage erhalten', building: 'Wird erstellt',
  ready: 'Bereit', queued: 'In der Warteschlange', failed: 'Fehlgeschlagen', downloadReady: 'Ihre App ist zum Download bereit', downloadStarted: 'Der Download wurde im Browser gestartet. Den Fortschritt findest du im Downloadbereich.',
  unlockDownload: 'Finalen APK-Download freischalten', appBeingPrepared: 'Ihre App wird vorbereitet', paymentInstructions: 'Zahlungsanweisungen',
  checkAnotherPin: 'Andere PIN prüfen', tryAgain: 'Erneut versuchen', adminOverview: 'Übersicht', adminRequests: 'App-Anfragen',
  adminLogs: 'Protokolle', adminSettings: 'Einstellungen', adminSiteOffers: 'Website-Einstellungen und Angebote', adminGoogleAds: 'Google Ads',
  signOut: 'Abmelden', administrator: 'Administrator', systemReady: 'SYSTEM BEREIT', refresh: 'Aktualisieren',
};
export default messages;
