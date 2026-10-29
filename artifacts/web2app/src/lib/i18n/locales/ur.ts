import type { MessageKey } from '../messages';

const messages: Partial<Record<MessageKey, string>> = {
  websiteLanguage: 'ویب سائٹ کی زبان', howItWorks: 'یہ کیسے کام کرتا ہے', checkBuild: 'ایپ کی صورتحال دیکھیں', startBuild: 'ایپ بنانا شروع کریں',
  home: 'ہوم', makeMyApp: 'میری ایپ بنائیں', iHavePin: 'میرے پاس PIN ہے', explore: 'مزید دیکھیں', support: 'مدد',
  footerTagline: 'ویب کاروباروں کے لیے آسان اور عملی ایپس۔', allRightsReserved: 'تمام حقوق محفوظ ہیں۔', backToHome: 'ہوم پر واپس جائیں',
  heroEyebrow: 'آپ کی ویب سائٹ، اینڈرائیڈ کے لیے تیار', heroTitle: 'اپنی ویب سائٹ کو', heroTitleEmphasis: 'اینڈرائیڈ ایپ میں بدلیں۔',
  heroDescription: 'اپنی ویب سائٹ کا لنک درج کریں، ایپ کا نام اور تھیم منتخب کریں، پھر Android APK کی درخواست دیں۔ اکاؤنٹ یا ای میل کی ضرورت نہیں؛ اپنی PIN محفوظ رکھیں تاکہ تعمیر کی صورتحال دیکھ سکیں اور تیار ہونے پر ایپ ڈاؤن لوڈ کر سکیں۔',
  typicalBuild: 'APK بنانے میں عموماً', buildMinutes: 'منٹ لگتے ہیں۔ یہ اندازہ ہے، ضمانت نہیں؛ قطار اور وقت بدل سکتے ہیں۔ بعد میں دیکھنے کے لیے اپنی PIN محفوظ رکھیں۔',
  noAccountNeeded: 'اکاؤنٹ کی ضرورت نہیں', sixDigitPin: 'چھ ہندسوں کی build PIN', websiteStaysYours: 'آپ کی ویب سائٹ آپ کی ہی رہے گی',
  processHeading: 'تین آسان مرحلے۔', processHeadingEmphasis: 'پھر ایپ آپ کی۔', startWithWebsite: 'اپنی ویب سائٹ سے شروع کریں',
  prepareApp: 'ہم ایپ تیار کرتے ہیں', installAndShare: 'انسٹال کریں اور شیئر کریں', pinIsYourKey: 'آپ کی PIN ہی آپ کی چابی ہے۔',
  pinSecurityCopy: 'ہم اکاؤنٹ بنانے یا ای میل دینے کو نہیں کہتے۔ اپنی PIN محفوظ جگہ رکھیں—اسی سے آپ اس درخواست پر واپس آ سکیں گے۔',
  createHeading: 'آئیے ایپ', createHeadingEmphasis: 'آپ کے لیے بنائیں۔', createIntro: 'اپنی موجودہ ویب سائٹ سے آغاز کریں۔ اکاؤنٹ یا ای میل نہیں، صرف ضروری معلومات۔',
  appDetails: 'ایپ کی تفصیلات', appName: 'ایپ کا نام', websiteAddress: 'ویب سائٹ کا پتہ', chooseTheme: 'ایپ کا تھیم منتخب کریں', themePreview: 'تھیم کا پیش نظارہ', themePreviewHint: 'دیکھیں کہ منتخب تھیم ایپ اسکرین، آئیکن اور اسپلیش اسکرین پر کیسا نظر آئے گا۔', logoRatio: 'لوگو کا تناسب',
  appLogo: 'ایپ کا لوگو', optional: 'اختیاری', languages: 'زبانیں', chooseAppLanguages: 'اپنی ایپ کے لیے زبانیں منتخب کریں',
  chooseDefaultLanguage: 'ایپ کی ڈیفالٹ زبان منتخب کریں', lastCheck: 'ایک آخری جانچ', captchaPrompt: 'دکھائے گئے 4 حروف درج کریں',
  requestMyApp: 'میری ایپ کی درخواست دیں', sendingRequest: 'درخواست بھیجی جا رہی ہے…', requestReceived: 'درخواست موصول ہوگئی', buildHasPin: 'آپ کی ایپ کے لیے PIN بن گئی ہے۔',
  savePinCopy: 'یہ چھ ہندسوں والی PIN محفوظ کریں۔ اپنی درخواست دوبارہ دیکھنے کے لیے اسے سیکیورٹی چیک کے ساتھ استعمال کریں؛ اکاؤنٹ ضروری نہیں۔',
  whereIsApp: 'آپ کی ایپ کہاں ہے؟', enterPinCopy: 'ایپ کی درخواست کے بعد موصول ہونے والی PIN درج کریں۔',
  openBuild: 'اپنی درخواست کھولیں', viewBuildStatus: 'ایپ کی صورتحال دیکھیں', requestStep: 'درخواست موصول ہوئی', building: 'ایپ بن رہی ہے',
  ready: 'تیار', queued: 'قطار میں', failed: 'ناکام', downloadReady: 'آپ کی ایپ ڈاؤن لوڈ کے لیے تیار ہے', downloadStarted: 'ڈاؤن لوڈ براؤزر میں شروع ہو گیا ہے۔ پیش رفت دیکھنے کے لیے ڈاؤن لوڈز پینل کھولیں۔',
  unlockDownload: 'حتمی APK ڈاؤن لوڈ کھولیں', appBeingPrepared: 'آپ کی ایپ تیار کی جا رہی ہے', paymentInstructions: 'ادائیگی کی ہدایات',
  checkAnotherPin: 'دوسری PIN چیک کریں', tryAgain: 'دوبارہ کوشش کریں', adminOverview: 'جائزہ', adminRequests: 'ایپ کی درخواستیں',
  adminLogs: 'لاگز', adminSettings: 'ترتیبات', adminSiteOffers: 'ویب سائٹ کی ترتیبات اور آفرز', adminGoogleAds: 'Google Ads',
  signOut: 'سائن آؤٹ', administrator: 'ایڈمن', systemReady: 'سسٹم تیار ہے', refresh: 'تازہ کریں',
};
export default messages;
