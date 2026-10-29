import type { MessageKey } from '../messages';

const messages: Partial<Record<MessageKey, string>> = {
  websiteLanguage: 'لغة الموقع', howItWorks: 'كيف يعمل', checkBuild: 'تحقّق من التطبيق', startBuild: 'ابدأ الإنشاء',
  home: 'الرئيسية', makeMyApp: 'أنشئ تطبيقي', iHavePin: 'لديّ رمز PIN', explore: 'استكشف', support: 'الدعم',
  footerTagline: 'تطبيقات عملية للأعمال التي تدير الويب.', allRightsReserved: 'جميع الحقوق محفوظة.', backToHome: 'العودة إلى الرئيسية',
  heroEyebrow: 'موقعك جاهز لنظام أندرويد', heroTitle: 'حوّل موقعك الإلكتروني', heroTitleEmphasis: 'إلى تطبيق أندرويد.',
  heroDescription: 'أدخل رابط موقعك، واختر اسم التطبيق ومظهره، ثم اطلب ملف APK لنظام أندرويد. لا تحتاج إلى حساب أو بريد إلكتروني؛ احتفظ برمز PIN لمتابعة الإنشاء وتنزيل التطبيق عند اكتماله.',
  typicalBuild: 'يستغرق إنشاء APK عادةً', buildMinutes: 'دقيقة. هذا تقدير وليس ضماناً؛ قد يختلف وقت الانتظار والإنشاء. احتفظ برمز PIN للتحقق لاحقاً.',
  noAccountNeeded: 'لا حاجة إلى حساب', sixDigitPin: 'رمز PIN من ستة أرقام', websiteStaysYours: 'يبقى موقعك ملكك',
  processHeading: 'ثلاث خطوات.', processHeadingEmphasis: 'ثم يصبح التطبيق لك.', startWithWebsite: 'ابدأ بموقعك الإلكتروني',
  prepareApp: 'نجهّز التطبيق', installAndShare: 'ثبّته وشاركه', pinIsYourKey: 'رمز PIN هو مفتاحك.',
  pinSecurityCopy: 'لا نطلب إنشاء حساب أو تقديم بريد إلكتروني. احتفظ برمز PIN في مكان آمن لتتمكن من العودة إلى هذا الطلب.',
  createHeading: 'لننشئ التطبيق', createHeadingEmphasis: 'بالطريقة التي تريدها.', createIntro: 'ابدأ بموقعك الحالي. لا حساب ولا بريد إلكتروني—نحتاج فقط إلى بعض التفاصيل.',
  appDetails: 'تفاصيل التطبيق', appName: 'اسم التطبيق', websiteAddress: 'عنوان الموقع', chooseTheme: 'اختر مظهر التطبيق', themePreview: 'معاينة المظهر', themePreviewHint: 'شاهد كيف يظهر المظهر المحدد على شاشة التطبيق والأيقونة وشاشة البداية.', logoRatio: 'نسبة أبعاد الشعار',
  appLogo: 'شعار التطبيق', optional: 'اختياري', languages: 'اللغات', chooseAppLanguages: 'اختر اللغات التي سيدعمها التطبيق',
  chooseDefaultLanguage: 'اختر اللغة الافتراضية للتطبيق', lastCheck: 'فحص أخير', captchaPrompt: 'أدخل الأحرف الأربعة الظاهرة',
  requestMyApp: 'اطلب تطبيقي', sendingRequest: 'جارٍ إرسال طلبك…', requestReceived: 'تم استلام الطلب', buildHasPin: 'تم إنشاء رمز PIN لطلبك.',
  savePinCopy: 'احفظ رمز PIN المكوّن من ستة أرقام. استخدمه مع فحص الأمان للعودة إلى طلبك؛ لا تحتاج إلى حساب.',
  whereIsApp: 'أين تطبيقي؟', enterPinCopy: 'أدخل رمز PIN الذي تلقيته بعد طلب الإنشاء.',
  openBuild: 'افتح الطلب', viewBuildStatus: 'عرض حالة الإنشاء', requestStep: 'تم استلام الطلب', building: 'جارٍ الإنشاء',
  ready: 'جاهز', queued: 'في قائمة الانتظار', failed: 'فشل', downloadReady: 'تطبيقك جاهز للتنزيل', downloadStarted: 'بدأ التنزيل في المتصفح. تابع تقدمه من لوحة التنزيلات.',
  unlockDownload: 'افتح تنزيل ملف APK النهائي', appBeingPrepared: 'جارٍ تجهيز تطبيقك', paymentInstructions: 'تعليمات الدفع',
  checkAnotherPin: 'تحقّق من رمز PIN آخر', tryAgain: 'حاول مرة أخرى', adminOverview: 'نظرة عامة', adminRequests: 'طلبات التطبيقات',
  adminLogs: 'السجلات', adminSettings: 'الإعدادات', adminSiteOffers: 'إعدادات الموقع والعروض', adminGoogleAds: 'إعلانات Google',
  signOut: 'تسجيل الخروج', administrator: 'المسؤول', systemReady: 'النظام جاهز', refresh: 'تحديث',
};
export default messages;
