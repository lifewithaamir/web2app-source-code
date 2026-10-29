import type { MessageKey } from '../messages';

const messages: Partial<Record<MessageKey, string>> = {
  websiteLanguage: 'Idioma do site', howItWorks: 'Como funciona', checkBuild: 'Consultar compilação', startBuild: 'Iniciar compilação',
  home: 'Início', makeMyApp: 'Criar meu app', iHavePin: 'Tenho um PIN', explore: 'Explorar', support: 'Suporte',
  footerTagline: 'Apps práticos para as empresas por trás da web.', allRightsReserved: 'Todos os direitos reservados.', backToHome: 'Voltar ao início',
  heroEyebrow: 'SEU SITE, PRONTO PARA ANDROID', heroTitle: 'Transforme seu site', heroTitleEmphasis: 'em um app Android.',
  heroDescription: 'Informe o endereço do seu site, escolha um nome e tema para o app e solicite um APK Android. Não precisa de conta nem e-mail: guarde seu PIN para acompanhar a compilação e baixar o app quando estiver pronto.',
  typicalBuild: 'Uma compilação APK costuma levar', buildMinutes: 'minutos. É uma estimativa, não uma garantia; a fila e o tempo podem variar. Guarde seu PIN para consultar depois.',
  noAccountNeeded: 'Não precisa de conta', sixDigitPin: 'PIN de compilação com seis dígitos', websiteStaysYours: 'Seu site continua sendo seu',
  processHeading: 'Três etapas.', processHeadingEmphasis: 'E o app é seu.', startWithWebsite: 'Comece pelo seu site',
  prepareApp: 'Nós preparamos o app', installAndShare: 'Instale e compartilhe', pinIsYourKey: 'Seu PIN é sua chave.',
  pinSecurityCopy: 'Não pedimos a criação de uma conta nem um endereço de e-mail. Guarde seu PIN em um lugar seguro para acessar esta compilação novamente.',
  createHeading: 'Vamos criar', createHeadingEmphasis: 'do seu jeito.', createIntro: 'Comece com o site que você já tem. Sem conta ou e-mail—só precisamos dos detalhes necessários.',
  appDetails: 'Detalhes do app', appName: 'Nome do app', websiteAddress: 'Endereço do site', chooseTheme: 'Escolha um tema', themePreview: 'Prévia do tema', themePreviewHint: 'Veja como o tema escolhido fica na tela do app, no ícone e na tela inicial.', logoRatio: 'Proporção do logo',
  appLogo: 'Logo do app', optional: 'Opcional', languages: 'Idiomas', chooseAppLanguages: 'Escolha os idiomas do seu app',
  chooseDefaultLanguage: 'Escolha o idioma padrão do app', lastCheck: 'Uma última verificação', captchaPrompt: 'Digite os 4 caracteres exibidos',
  requestMyApp: 'Solicitar meu app', sendingRequest: 'Enviando solicitação…', requestReceived: 'SOLICITAÇÃO RECEBIDA', buildHasPin: 'Sua compilação tem um PIN.',
  savePinCopy: 'Guarde este PIN de seis dígitos. Use-o com a verificação de segurança para voltar à compilação; não é preciso ter uma conta.',
  whereIsApp: 'Onde está seu app?', enterPinCopy: 'Digite o PIN recebido depois de solicitar sua compilação.',
  openBuild: 'Abrir compilação', viewBuildStatus: 'Ver status da compilação', requestStep: 'Solicitação recebida', building: 'Compilando',
  ready: 'Pronto', queued: 'Na fila', failed: 'Falhou', downloadReady: 'Seu app está pronto para baixar', downloadStarted: 'O download começou no navegador. Acompanhe o progresso no painel de downloads.',
  unlockDownload: 'Desbloquear o download final do APK', appBeingPrepared: 'Seu app está sendo preparado', paymentInstructions: 'Instruções de pagamento',
  checkAnotherPin: 'Consultar outro PIN', tryAgain: 'Tentar novamente', adminOverview: 'Visão geral', adminRequests: 'Solicitações de apps',
  adminLogs: 'Registros', adminSettings: 'Configurações', adminSiteOffers: 'Configurações e ofertas do site', adminGoogleAds: 'Google Ads',
  signOut: 'Sair', administrator: 'Administrador', systemReady: 'SISTEMA PRONTO', refresh: 'Atualizar',
};
export default messages;
