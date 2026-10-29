import type { MessageKey } from '../messages';

const messages: Partial<Record<MessageKey, string>> = {
  websiteLanguage: 'Website-taal', howItWorks: 'Zo werkt het', checkBuild: 'Bouwstatus bekijken', startBuild: 'Bouw starten',
  home: 'Home', makeMyApp: 'Maak mijn app', iHavePin: 'Ik heb een pincode', explore: 'Ontdek', support: 'Ondersteuning',
  footerTagline: 'Praktische apps voor de bedrijven achter het web.', allRightsReserved: 'Alle rechten voorbehouden.', backToHome: 'Terug naar home',
  heroEyebrow: 'JOUW WEBSITE, KLAAR VOOR ANDROID', heroTitle: 'Verander je website', heroTitleEmphasis: 'in een Android-app.',
  heroDescription: 'Vul de URL van je website in, kies een appnaam en thema en vraag een Android-APK aan. Geen account of e-mail nodig: bewaar je pincode om de bouw te volgen en de app te downloaden zodra die klaar is.',
  typicalBuild: 'Een APK-bouw duurt meestal ongeveer', buildMinutes: 'minuten. Dit is een schatting, geen garantie; wachtrij en bouwtijd kunnen verschillen. Bewaar je pincode en controleer later opnieuw.',
  noAccountNeeded: 'Geen account nodig', sixDigitPin: 'Zescijferige bouwpincode', websiteStaysYours: 'Je website blijft van jou',
  processHeading: 'Drie stappen.', processHeadingEmphasis: 'Dan is hij van jou.', startWithWebsite: 'Begin met je website',
  prepareApp: 'Wij maken de app klaar', installAndShare: 'Installeren en delen', pinIsYourKey: 'Je pincode is je sleutel.',
  pinSecurityCopy: 'We vragen je niet om een account of e-mailadres. Bewaar je pincode veilig; daarmee vind je deze bouw later terug.',
  createHeading: 'Laten we hem', createHeadingEmphasis: 'voor jou maken.', createIntro: 'Begin met de website die je al hebt. Geen account of e-mail, alleen de gegevens die we nodig hebben.',
  appDetails: 'Appgegevens', appName: 'Appnaam', websiteAddress: 'Websiteadres', chooseTheme: 'Kies een appthema', themePreview: 'Thema bekijken', themePreviewHint: 'Bekijk het gekozen thema op het appscherm, als pictogram en op het opstartscherm.', logoRatio: 'Logoverhouding',
  appLogo: 'Applogo', optional: 'Optioneel', languages: 'Talen', chooseAppLanguages: 'Kies welke talen je app ondersteunt',
  chooseDefaultLanguage: 'Kies de standaardtaal van de app', lastCheck: 'Nog één controle', captchaPrompt: 'Voer de 4 getoonde tekens in',
  requestMyApp: 'Mijn app aanvragen', sendingRequest: 'Aanvraag versturen…', requestReceived: 'AANVRAAG ONTVANGEN', buildHasPin: 'Je bouw heeft een pincode.',
  savePinCopy: 'Bewaar deze zescijferige pincode. Gebruik hem samen met de beveiligingscontrole om je bouw terug te vinden; een account is niet nodig.',
  whereIsApp: 'Waar is je app?', enterPinCopy: 'Voer de pincode in die je na je aanvraag hebt gekregen.',
  openBuild: 'Bouw openen', viewBuildStatus: 'Bouwstatus bekijken', requestStep: 'Aanvraag ontvangen', building: 'Wordt gebouwd',
  ready: 'Klaar', queued: 'In wachtrij', failed: 'Mislukt', downloadReady: 'Je app kan worden gedownload', downloadStarted: 'De download is gestart in je browser. Bekijk de voortgang in het downloadvenster.',
  unlockDownload: 'Definitieve APK-download ontgrendelen', appBeingPrepared: 'Je app wordt voorbereid', paymentInstructions: 'Betaalinstructies',
  checkAnotherPin: 'Andere pincode controleren', tryAgain: 'Opnieuw proberen', adminOverview: 'Overzicht', adminRequests: 'App-aanvragen',
  adminLogs: 'Logboeken', adminSettings: 'Instellingen', adminSiteOffers: 'Site-instellingen en aanbiedingen', adminGoogleAds: 'Google Ads',
  signOut: 'Uitloggen', administrator: 'Beheerder', systemReady: 'SYSTEEM GEREED', refresh: 'Vernieuwen',
};
export default messages;
