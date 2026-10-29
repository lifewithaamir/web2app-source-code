import type { MessageKey } from '../messages';

const messages: Partial<Record<MessageKey, string>> = {
  websiteLanguage: 'Lingua del sito', howItWorks: 'Come funziona', checkBuild: 'Controlla una build', startBuild: 'Avvia una build',
  home: 'Home', makeMyApp: 'Crea la mia app', iHavePin: 'Ho un PIN', explore: 'Esplora', support: 'Assistenza',
  footerTagline: 'App pratiche per le aziende che operano sul web.', allRightsReserved: 'Tutti i diritti riservati.', backToHome: 'Torna alla home',
  heroEyebrow: 'IL TUO SITO WEB, PRONTO PER ANDROID', heroTitle: 'Trasforma il tuo sito web', heroTitleEmphasis: 'in un’app Android.',
  heroDescription: 'Inserisci l’URL del sito, scegli un nome e un tema per l’app e richiedi un APK Android. Non servono account né e-mail: conserva il PIN per seguire la build e scaricare l’app quando sarà pronta.',
  typicalBuild: 'Una build APK richiede in genere', buildMinutes: 'minuti. È una stima, non una garanzia; coda e tempi possono variare. Conserva il PIN per controllare più tardi.',
  noAccountNeeded: 'Nessun account necessario', sixDigitPin: 'PIN build a sei cifre', websiteStaysYours: 'Il tuo sito resta tuo',
  processHeading: 'Tre passaggi.', processHeadingEmphasis: 'E poi è tua.', startWithWebsite: 'Parti dal tuo sito web',
  prepareApp: 'Prepariamo l’app', installAndShare: 'Installa e condividi', pinIsYourKey: 'Il PIN è la tua chiave.',
  pinSecurityCopy: 'Non chiediamo di creare un account né di fornire un indirizzo e-mail. Conserva il PIN in un luogo sicuro: ti servirà per ritrovare questa build.',
  createHeading: 'Creiamola', createHeadingEmphasis: 'come vuoi tu.', createIntro: 'Parti dal sito web che hai già. Nessun account o e-mail: ci servono solo alcuni dettagli.',
  appDetails: 'Dettagli app', appName: 'Nome app', websiteAddress: 'Indirizzo del sito web', chooseTheme: 'Scegli un tema', themePreview: 'Anteprima del tema', themePreviewHint: 'Scopri come appare il tema scelto nella schermata dell’app, nell’icona e nella schermata iniziale.', logoRatio: 'Proporzioni del logo',
  appLogo: 'Logo app', optional: 'Facoltativo', languages: 'Lingue', chooseAppLanguages: 'Scegli le lingue supportate dall’app',
  chooseDefaultLanguage: 'Scegli la lingua predefinita', lastCheck: 'Ultimo controllo', captchaPrompt: 'Inserisci i 4 caratteri mostrati',
  requestMyApp: 'Richiedi la mia app', sendingRequest: 'Invio della richiesta…', requestReceived: 'RICHIESTA RICEVUTA', buildHasPin: 'La tua build ha un PIN.',
  savePinCopy: 'Salva questo PIN a sei cifre. Usalo con il controllo di sicurezza per tornare alla build; non serve un account.',
  whereIsApp: 'Dov’è la tua app?', enterPinCopy: 'Inserisci il PIN ricevuto dopo aver richiesto la build.',
  openBuild: 'Apri la build', viewBuildStatus: 'Visualizza lo stato della build', requestStep: 'Richiesta ricevuta', building: 'In creazione',
  ready: 'Pronta', queued: 'In coda', failed: 'Non riuscita', downloadReady: 'La tua app è pronta da scaricare', downloadStarted: 'Il download è iniziato nel browser. Controlla il pannello dei download per seguirne l’avanzamento.',
  unlockDownload: 'Sblocca il download dell’APK finale', appBeingPrepared: 'Stiamo preparando la tua app', paymentInstructions: 'Istruzioni di pagamento',
  checkAnotherPin: 'Controlla un altro PIN', tryAgain: 'Riprova', adminOverview: 'Panoramica', adminRequests: 'Richieste app',
  adminLogs: 'Log', adminSettings: 'Impostazioni', adminSiteOffers: 'Impostazioni e offerte del sito', adminGoogleAds: 'Google Ads',
  signOut: 'Esci', administrator: 'Amministratore', systemReady: 'SISTEMA PRONTO', refresh: 'Aggiorna',
};
export default messages;
