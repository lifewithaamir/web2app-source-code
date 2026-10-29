import type { MessageKey } from '../messages';

const messages: Partial<Record<MessageKey, string>> = {
  websiteLanguage: '网站语言', howItWorks: '使用方式', checkBuild: '查询构建状态', startBuild: '开始构建',
  home: '首页', makeMyApp: '创建我的应用', iHavePin: '我有 PIN', explore: '浏览', support: '支持',
  footerTagline: '为网络业务打造的实用应用。', allRightsReserved: '版权所有。', backToHome: '返回首页',
  heroEyebrow: '您的网站已准备好适配 Android', heroTitle: '将您的网站', heroTitleEmphasis: '转换为 Android 应用。',
  heroDescription: '输入网站地址，选择应用名称和主题，然后申请 Android APK。无需账户或电子邮件；请保存 PIN，以便跟踪构建进度并在完成后下载应用。',
  typicalBuild: 'APK 通常需要约', buildMinutes: '分钟完成。这是预估时间，并非保证；排队和构建时间可能变化。请保存 PIN，稍后查询。',
  noAccountNeeded: '无需账户', sixDigitPin: '六位数构建 PIN', websiteStaysYours: '网站始终归您所有',
  processHeading: '三个步骤。', processHeadingEmphasis: '应用就属于您。', startWithWebsite: '从您的网站开始',
  prepareApp: '我们来准备应用', installAndShare: '安装并分享', pinIsYourKey: 'PIN 是您的访问凭证。',
  pinSecurityCopy: '我们不会要求您创建账户或提供电子邮件。请妥善保存 PIN，以便再次查看此次构建。',
  createHeading: '一起打造', createHeadingEmphasis: '您的应用。', createIntro: '从现有网站开始。无需账户或电子邮件，只需填写必要信息。',
  appDetails: '应用详情', appName: '应用名称', websiteAddress: '网站地址', chooseTheme: '选择应用主题', themePreview: '主题预览', themePreviewHint: '查看所选主题在应用屏幕、图标和启动屏幕上的效果。', logoRatio: 'Logo 比例',
  appLogo: '应用 Logo', optional: '可选', languages: '语言', chooseAppLanguages: '选择应用支持的语言',
  chooseDefaultLanguage: '选择应用默认语言', lastCheck: '最后一步验证', captchaPrompt: '请输入图中显示的 4 个字符',
  requestMyApp: '申请创建应用', sendingRequest: '正在发送申请…', requestReceived: '申请已收到', buildHasPin: '您的构建已分配 PIN。',
  savePinCopy: '请保存这个六位数 PIN。使用 PIN 和安全验证即可重新查看构建，无需账户。',
  whereIsApp: '您的应用在哪里？', enterPinCopy: '请输入申请构建后收到的 PIN。',
  openBuild: '打开构建记录', viewBuildStatus: '查看构建状态', requestStep: '已收到申请', building: '正在构建',
  ready: '已就绪', queued: '排队中', failed: '失败', downloadReady: '您的应用已准备好下载', downloadStarted: '下载已在浏览器中开始。请在下载面板中查看进度。',
  unlockDownload: '解锁最终 APK 下载', appBeingPrepared: '正在准备您的应用', paymentInstructions: '付款说明',
  checkAnotherPin: '查询另一个 PIN', tryAgain: '重试', adminOverview: '概览', adminRequests: '应用申请',
  adminLogs: '日志', adminSettings: '设置', adminSiteOffers: '网站设置与优惠', adminGoogleAds: 'Google Ads',
  signOut: '退出登录', administrator: '管理员', systemReady: '系统正常', refresh: '刷新',
};
export default messages;
