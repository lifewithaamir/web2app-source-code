import type { MessageKey } from '../messages';

const messages: Partial<Record<MessageKey, string>> = {
  websiteLanguage: 'Site dili', howItWorks: 'Nasıl çalışır', checkBuild: 'Derlemeyi kontrol et', startBuild: 'Derlemeyi başlat',
  home: 'Ana sayfa', makeMyApp: 'Uygulamamı oluştur', iHavePin: 'PIN’im var', explore: 'Keşfet', support: 'Destek',
  footerTagline: 'Webin arkasındaki işletmeler için pratik uygulamalar.', allRightsReserved: 'Tüm hakları saklıdır.', backToHome: 'Ana sayfaya dön',
  heroEyebrow: 'WEB SİTENİZ ANDROID İÇİN HAZIR', heroTitle: 'Web sitenizi', heroTitleEmphasis: 'bir Android uygulamasına dönüştürün.',
  heroDescription: 'Web sitesi adresinizi girin, uygulama adı ve teması seçin, ardından Android APK isteyin. Hesap veya e-posta gerekmez; derlemeyi takip etmek ve hazır olduğunda indirmek için PIN’inizi saklayın.',
  typicalBuild: 'APK derlemesi genellikle', buildMinutes: 'dakika sürer. Bu bir tahmindir, garanti değildir; sıra ve derleme süresi değişebilir. PIN’inizi saklayıp daha sonra kontrol edin.',
  noAccountNeeded: 'Hesap gerekmez', sixDigitPin: 'Altı haneli derleme PIN’i', websiteStaysYours: 'Web siteniz size ait kalır',
  processHeading: 'Üç adım.', processHeadingEmphasis: 'Sonra uygulama sizin.', startWithWebsite: 'Web sitenizle başlayın',
  prepareApp: 'Uygulamayı hazırlayalım', installAndShare: 'Yükleyin ve paylaşın', pinIsYourKey: 'PIN’iniz anahtarınızdır.',
  pinSecurityCopy: 'Hesap oluşturmanızı veya e-posta adresi vermenizi istemiyoruz. Bu derlemeye tekrar erişmek için PIN’inizi güvenli bir yerde saklayın.',
  createHeading: 'Uygulamanızı', createHeadingEmphasis: 'birlikte oluşturalım.', createIntro: 'Mevcut web sitenizle başlayın. Hesap veya e-posta gerekmez—yalnızca gerekli bilgiler.',
  appDetails: 'Uygulama ayrıntıları', appName: 'Uygulama adı', websiteAddress: 'Web sitesi adresi', chooseTheme: 'Uygulama teması seçin', themePreview: 'Tema önizlemesi', themePreviewHint: 'Seçtiğiniz temanın uygulama ekranında, simgede ve açılış ekranında nasıl göründüğünü görün.', logoRatio: 'Logo oranı',
  appLogo: 'Uygulama logosu', optional: 'İsteğe bağlı', languages: 'Diller', chooseAppLanguages: 'Uygulamanızın destekleyeceği dilleri seçin',
  chooseDefaultLanguage: 'Uygulamanın varsayılan dilini seçin', lastCheck: 'Son bir kontrol', captchaPrompt: 'Gösterilen 4 karakteri girin',
  requestMyApp: 'Uygulamamı iste', sendingRequest: 'İsteğiniz gönderiliyor…', requestReceived: 'İSTEK ALINDI', buildHasPin: 'Derlemeniz için bir PIN oluşturuldu.',
  savePinCopy: 'Bu altı haneli PIN’i saklayın. Derlemenize geri dönmek için güvenlik kontrolüyle birlikte kullanın; hesap gerekmez.',
  whereIsApp: 'Uygulamanız nerede?', enterPinCopy: 'Derleme isteğinizden sonra aldığınız PIN’i girin.',
  openBuild: 'Derlemeyi aç', viewBuildStatus: 'Derleme durumunu görüntüle', requestStep: 'İstek alındı', building: 'Derleniyor',
  ready: 'Hazır', queued: 'Sırada', failed: 'Başarısız', downloadReady: 'Uygulamanız indirilmeye hazır', downloadStarted: 'İndirme tarayıcınızda başladı. İlerlemeyi İndirilenler panelinden takip edin.',
  unlockDownload: 'Son APK indirmesinin kilidini açın', appBeingPrepared: 'Uygulamanız hazırlanıyor', paymentInstructions: 'Ödeme talimatları',
  checkAnotherPin: 'Başka bir PIN’i kontrol et', tryAgain: 'Tekrar deneyin', adminOverview: 'Genel bakış', adminRequests: 'Uygulama istekleri',
  adminLogs: 'Kayıtlar', adminSettings: 'Ayarlar', adminSiteOffers: 'Site ayarları ve teklifler', adminGoogleAds: 'Google Ads',
  signOut: 'Çıkış yap', administrator: 'Yönetici', systemReady: 'SİSTEM HAZIR', refresh: 'Yenile',
};
export default messages;
