import type { MessageKey } from '../messages';

const messages: Partial<Record<MessageKey, string>> = {
  websiteLanguage: 'Langue du site', howItWorks: 'Comment ça marche', checkBuild: 'Suivre une compilation', startBuild: 'Lancer une compilation',
  home: 'Accueil', makeMyApp: 'Créer mon application', iHavePin: 'J’ai un code PIN', explore: 'Explorer', support: 'Assistance',
  footerTagline: 'Des applications pratiques pour les entreprises du web.', allRightsReserved: 'Tous droits réservés.', backToHome: 'Retour à l’accueil',
  heroEyebrow: 'VOTRE SITE WEB, PRÊT POUR ANDROID', heroTitle: 'Transformez votre site web', heroTitleEmphasis: 'en application Android.',
  heroDescription: 'Saisissez l’URL de votre site, choisissez un nom et un thème, puis demandez un APK Android. Aucun compte ni e-mail requis : gardez votre code PIN pour suivre la compilation et télécharger l’application prête.',
  typicalBuild: 'Compilation APK habituelle : environ', buildMinutes: 'minutes. Cette durée est une estimation, pas une garantie ; la file et la compilation peuvent varier. Gardez votre code PIN pour vérifier plus tard.',
  noAccountNeeded: 'Aucun compte requis', sixDigitPin: 'Code PIN de compilation à six chiffres', websiteStaysYours: 'Votre site reste le vôtre',
  processHeading: 'Trois étapes.', processHeadingEmphasis: 'Et c’est à vous.', startWithWebsite: 'Commencez par votre site web',
  prepareApp: 'Nous préparons l’application', installAndShare: 'Installez et partagez', pinIsYourKey: 'Votre code PIN est votre clé.',
  pinSecurityCopy: 'Nous ne demandons ni compte ni adresse e-mail. Conservez votre code PIN en lieu sûr : il vous permettra de retrouver cette compilation.',
  createHeading: 'Créons une app', createHeadingEmphasis: 'à votre image.', createIntro: 'Commencez avec le site que vous avez déjà. Pas de compte ni d’e-mail, seulement les informations nécessaires.',
  appDetails: 'Détails de l’application', appName: 'Nom de l’application', websiteAddress: 'Adresse du site web', chooseTheme: 'Choisir un thème', themePreview: 'Aperçu du thème', themePreviewHint: 'Découvrez le thème choisi sur l’écran de l’application, l’icône et l’écran de démarrage.', logoRatio: 'Format du logo',
  appLogo: 'Logo de l’application', optional: 'Facultatif', languages: 'Langues', chooseAppLanguages: 'Choisissez les langues de votre application',
  chooseDefaultLanguage: 'Choisir la langue par défaut', lastCheck: 'Dernière vérification', captchaPrompt: 'Saisissez les 4 caractères affichés',
  requestMyApp: 'Demander mon application', sendingRequest: 'Envoi de votre demande…', requestReceived: 'DEMANDE REÇUE', buildHasPin: 'Votre compilation a un code PIN.',
  savePinCopy: 'Gardez ce code PIN à six chiffres. Utilisez-le avec la vérification de sécurité pour retrouver votre compilation ; aucun compte n’est nécessaire.',
  whereIsApp: 'Où est votre application ?', enterPinCopy: 'Saisissez le code PIN reçu après votre demande.',
  openBuild: 'Ouvrir votre compilation', viewBuildStatus: 'Voir l’état de la compilation', requestStep: 'Demande reçue', building: 'En cours',
  ready: 'Prête', queued: 'En attente', failed: 'Échec', downloadReady: 'Votre application est prête à télécharger', downloadStarted: 'Le téléchargement a démarré dans votre navigateur. Suivez sa progression dans le panneau des téléchargements.',
  unlockDownload: 'Débloquer le téléchargement final de l’APK', appBeingPrepared: 'Votre application est en préparation', paymentInstructions: 'Instructions de paiement',
  checkAnotherPin: 'Vérifier un autre code PIN', tryAgain: 'Réessayer', adminOverview: 'Vue d’ensemble', adminRequests: 'Demandes d’applications',
  adminLogs: 'Journaux', adminSettings: 'Paramètres', adminSiteOffers: 'Paramètres du site et offres', adminGoogleAds: 'Google Ads',
  signOut: 'Déconnexion', administrator: 'Administrateur', systemReady: 'SYSTÈME PRÊT', refresh: 'Actualiser',
};
export default messages;
