import type { MessageKey } from '../messages';

const messages: Partial<Record<MessageKey, string>> = {
  websiteLanguage: 'Język strony', howItWorks: 'Jak to działa', checkBuild: 'Sprawdź kompilację', startBuild: 'Rozpocznij kompilację',
  home: 'Strona główna', makeMyApp: 'Utwórz moją aplikację', iHavePin: 'Mam PIN', explore: 'Odkrywaj', support: 'Pomoc',
  footerTagline: 'Praktyczne aplikacje dla firm działających w sieci.', allRightsReserved: 'Wszelkie prawa zastrzeżone.', backToHome: 'Wróć na stronę główną',
  heroEyebrow: 'TWOJA STRONA GOTOWA NA ANDROIDA', heroTitle: 'Zmień swoją stronę', heroTitleEmphasis: 'w aplikację na Androida.',
  heroDescription: 'Podaj adres swojej strony, wybierz nazwę i motyw aplikacji, a następnie zamów plik APK na Androida. Konto ani e-mail nie są potrzebne—zachowaj PIN, aby śledzić kompilację i pobrać gotową aplikację.',
  typicalBuild: 'Kompilacja APK trwa zwykle około', buildMinutes: 'minut. To szacunek, nie gwarancja; kolejka i czas kompilacji mogą się różnić. Zachowaj PIN i sprawdź później.',
  noAccountNeeded: 'Konto nie jest potrzebne', sixDigitPin: 'Sześciocyfrowy PIN kompilacji', websiteStaysYours: 'Twoja strona pozostaje Twoja',
  processHeading: 'Trzy kroki.', processHeadingEmphasis: 'I gotowe.', startWithWebsite: 'Zacznij od swojej strony',
  prepareApp: 'Przygotujemy aplikację', installAndShare: 'Zainstaluj i udostępnij', pinIsYourKey: 'PIN jest Twoim kluczem.',
  pinSecurityCopy: 'Nie wymagamy konta ani adresu e-mail. Zachowaj PIN w bezpiecznym miejscu—dzięki niemu wrócisz do tej kompilacji.',
  createHeading: 'Stwórzmy ją', createHeadingEmphasis: 'po Twojemu.', createIntro: 'Zacznij od swojej obecnej strony. Bez konta i e-maila—potrzebujemy tylko kilku informacji.',
  appDetails: 'Szczegóły aplikacji', appName: 'Nazwa aplikacji', websiteAddress: 'Adres strony', chooseTheme: 'Wybierz motyw aplikacji', themePreview: 'Podgląd motywu', themePreviewHint: 'Zobacz wybrany motyw na ekranie aplikacji, ikonie i ekranie startowym.', logoRatio: 'Proporcje logo',
  appLogo: 'Logo aplikacji', optional: 'Opcjonalnie', languages: 'Języki', chooseAppLanguages: 'Wybierz obsługiwane języki aplikacji',
  chooseDefaultLanguage: 'Wybierz domyślny język aplikacji', lastCheck: 'Ostatnie sprawdzenie', captchaPrompt: 'Wpisz 4 widoczne znaki',
  requestMyApp: 'Zamów moją aplikację', sendingRequest: 'Wysyłanie zgłoszenia…', requestReceived: 'ZGŁOSZENIE OTRZYMANE', buildHasPin: 'Twoja kompilacja ma PIN.',
  savePinCopy: 'Zapisz ten sześciocyfrowy PIN. Użyj go wraz z kontrolą bezpieczeństwa, aby wrócić do kompilacji; konto nie jest potrzebne.',
  whereIsApp: 'Gdzie jest Twoja aplikacja?', enterPinCopy: 'Wpisz PIN otrzymany po złożeniu zamówienia.',
  openBuild: 'Otwórz kompilację', viewBuildStatus: 'Zobacz stan kompilacji', requestStep: 'Zgłoszenie otrzymane', building: 'W trakcie',
  ready: 'Gotowa', queued: 'W kolejce', failed: 'Nieudana', downloadReady: 'Aplikacja jest gotowa do pobrania', downloadStarted: 'Pobieranie rozpoczęło się w przeglądarce. Sprawdź postęp w panelu pobierania.',
  unlockDownload: 'Odblokuj końcowe pobranie APK', appBeingPrepared: 'Przygotowujemy aplikację', paymentInstructions: 'Instrukcje płatności',
  checkAnotherPin: 'Sprawdź inny PIN', tryAgain: 'Spróbuj ponownie', adminOverview: 'Przegląd', adminRequests: 'Zamówienia aplikacji',
  adminLogs: 'Logi', adminSettings: 'Ustawienia', adminSiteOffers: 'Ustawienia strony i oferty', adminGoogleAds: 'Google Ads',
  signOut: 'Wyloguj się', administrator: 'Administrator', systemReady: 'SYSTEM GOTOWY', refresh: 'Odśwież',
};
export default messages;
