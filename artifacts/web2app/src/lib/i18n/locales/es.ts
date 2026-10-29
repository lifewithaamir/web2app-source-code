import type { MessageKey } from '../messages';

const messages: Partial<Record<MessageKey, string>> = {
  websiteLanguage: 'Idioma del sitio', howItWorks: 'Cómo funciona', checkBuild: 'Consultar una compilación', startBuild: 'Iniciar una compilación',
  home: 'Inicio', makeMyApp: 'Crear mi app', iHavePin: 'Tengo un PIN', explore: 'Explorar', support: 'Ayuda',
  footerTagline: 'Aplicaciones prácticas para los negocios que hay detrás de la web.', allRightsReserved: 'Todos los derechos reservados.', backToHome: 'Volver al inicio',
  heroEyebrow: 'TU SITIO WEB, LISTO PARA ANDROID', heroTitle: 'Convierte tu sitio web', heroTitleEmphasis: 'en una app para Android.',
  heroDescription: 'Introduce la URL de tu sitio web, elige un nombre y un tema, y solicita un APK para Android. No necesitas cuenta ni correo: guarda tu PIN para seguir la compilación y descargar la app cuando esté lista.',
  typicalBuild: 'La compilación APK suele tardar', buildMinutes: 'minutos. Es una estimación, no una garantía; la cola y el tiempo pueden variar. Guarda tu PIN para consultarlo más tarde.',
  noAccountNeeded: 'No necesitas cuenta', sixDigitPin: 'PIN de compilación de seis dígitos', websiteStaysYours: 'Tu sitio sigue siendo tuyo',
  processHeading: 'Tres pasos.', processHeadingEmphasis: 'Y será tuya.', startWithWebsite: 'Empieza con tu sitio web',
  prepareApp: 'Preparamos la app', installAndShare: 'Instálala y compártela', pinIsYourKey: 'Tu PIN es tu llave.',
  pinSecurityCopy: 'No pedimos que crees una cuenta ni que proporciones un correo. Guarda tu PIN en un lugar seguro: te permitirá volver a esta compilación.',
  createHeading: 'Hagámosla', createHeadingEmphasis: 'a tu medida.', createIntro: 'Empieza con el sitio web que ya tienes. Sin cuenta ni correo, solo necesitamos unos datos.',
  appDetails: 'Detalles de la app', appName: 'Nombre de la app', websiteAddress: 'Dirección del sitio web', chooseTheme: 'Elige un tema', themePreview: 'Vista previa del tema', themePreviewHint: 'Mira cómo se ve el tema seleccionado en la pantalla, el icono y la pantalla de inicio.', logoRatio: 'Proporción del logo',
  appLogo: 'Logo de la app', optional: 'Opcional', languages: 'Idiomas', chooseAppLanguages: 'Elige los idiomas de tu app',
  chooseDefaultLanguage: 'Elige el idioma predeterminado', lastCheck: 'Una última comprobación', captchaPrompt: 'Escribe los 4 caracteres mostrados',
  requestMyApp: 'Solicitar mi app', sendingRequest: 'Enviando solicitud…', requestReceived: 'SOLICITUD RECIBIDA', buildHasPin: 'Tu compilación tiene un PIN.',
  savePinCopy: 'Guarda este PIN de seis dígitos. Úsalo con la verificación de seguridad para volver a tu compilación; no necesitas una cuenta.',
  whereIsApp: '¿Dónde está tu app?', enterPinCopy: 'Introduce el PIN que recibiste al solicitar la compilación.',
  openBuild: 'Abrir compilación', viewBuildStatus: 'Ver estado de compilación', requestStep: 'Solicitud recibida', building: 'En proceso',
  ready: 'Lista', queued: 'En cola', failed: 'Fallida', downloadReady: 'Tu app está lista para descargar', downloadStarted: 'La descarga se inició en tu navegador. Consulta el panel de descargas para ver el progreso.',
  unlockDownload: 'Desbloquear la descarga final del APK', appBeingPrepared: 'Estamos preparando tu app', paymentInstructions: 'Instrucciones de pago',
  checkAnotherPin: 'Consultar otro PIN', tryAgain: 'Intentar de nuevo', adminOverview: 'Resumen', adminRequests: 'Solicitudes de apps',
  adminLogs: 'Registros', adminSettings: 'Configuración', adminSiteOffers: 'Ajustes del sitio y ofertas', adminGoogleAds: 'Google Ads',
  signOut: 'Cerrar sesión', administrator: 'Administrador', systemReady: 'SISTEMA LISTO', refresh: 'Actualizar',
};
export default messages;
