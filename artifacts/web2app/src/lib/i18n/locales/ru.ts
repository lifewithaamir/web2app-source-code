import type { MessageKey } from '../messages';

const messages: Partial<Record<MessageKey, string>> = {
  websiteLanguage: 'Язык сайта', howItWorks: 'Как это работает', checkBuild: 'Проверить сборку', startBuild: 'Начать сборку',
  home: 'Главная', makeMyApp: 'Создать приложение', iHavePin: 'У меня есть PIN', explore: 'Обзор', support: 'Поддержка',
  footerTagline: 'Практичные приложения для компаний, работающих в интернете.', allRightsReserved: 'Все права защищены.', backToHome: 'Вернуться на главную',
  heroEyebrow: 'ВАШ САЙТ ГОТОВ ДЛЯ ANDROID', heroTitle: 'Превратите свой сайт', heroTitleEmphasis: 'в приложение Android.',
  heroDescription: 'Введите адрес сайта, выберите название и тему приложения, затем запросите APK для Android. Аккаунт и электронная почта не нужны: сохраните PIN, чтобы следить за сборкой и скачать приложение после завершения.',
  typicalBuild: 'Сборка APK обычно занимает', buildMinutes: 'минут. Это оценка, а не гарантия; очередь и сроки могут меняться. Сохраните PIN и проверьте статус позже.',
  noAccountNeeded: 'Аккаунт не нужен', sixDigitPin: 'Шестизначный PIN сборки', websiteStaysYours: 'Ваш сайт остаётся вашим',
  processHeading: 'Три шага.', processHeadingEmphasis: 'И приложение готово.', startWithWebsite: 'Начните со своего сайта',
  prepareApp: 'Мы подготовим приложение', installAndShare: 'Установите и поделитесь', pinIsYourKey: 'Ваш PIN — это ключ.',
  pinSecurityCopy: 'Мы не просим создавать аккаунт или указывать электронную почту. Храните PIN в безопасном месте, чтобы вернуться к этой сборке.',
  createHeading: 'Создадим приложение', createHeadingEmphasis: 'под ваши задачи.', createIntro: 'Начните с уже существующего сайта. Без аккаунта и почты — нужны только основные данные.',
  appDetails: 'Данные приложения', appName: 'Название приложения', websiteAddress: 'Адрес сайта', chooseTheme: 'Выберите тему приложения', themePreview: 'Предпросмотр темы', themePreviewHint: 'Посмотрите, как выбранная тема выглядит на экране приложения, значке и экране запуска.', logoRatio: 'Соотношение логотипа',
  appLogo: 'Логотип приложения', optional: 'Необязательно', languages: 'Языки', chooseAppLanguages: 'Выберите языки приложения',
  chooseDefaultLanguage: 'Выберите язык по умолчанию', lastCheck: 'Последняя проверка', captchaPrompt: 'Введите 4 показанных символа',
  requestMyApp: 'Запросить приложение', sendingRequest: 'Отправка запроса…', requestReceived: 'ЗАПРОС ПОЛУЧЕН', buildHasPin: 'Для сборки создан PIN.',
  savePinCopy: 'Сохраните этот шестизначный PIN. Используйте его вместе с проверкой безопасности, чтобы вернуться к сборке; аккаунт не нужен.',
  whereIsApp: 'Где моё приложение?', enterPinCopy: 'Введите PIN, полученный после отправки запроса.',
  openBuild: 'Открыть сборку', viewBuildStatus: 'Посмотреть статус сборки', requestStep: 'Запрос получен', building: 'Собирается',
  ready: 'Готово', queued: 'В очереди', failed: 'Ошибка', downloadReady: 'Приложение готово к скачиванию', downloadStarted: 'Загрузка началась в браузере. Следите за ходом в панели загрузок.',
  unlockDownload: 'Разблокировать загрузку готового APK', appBeingPrepared: 'Приложение готовится', paymentInstructions: 'Инструкция по оплате',
  checkAnotherPin: 'Проверить другой PIN', tryAgain: 'Повторить', adminOverview: 'Обзор', adminRequests: 'Запросы приложений',
  adminLogs: 'Журналы', adminSettings: 'Настройки', adminSiteOffers: 'Настройки сайта и предложения', adminGoogleAds: 'Google Ads',
  signOut: 'Выйти', administrator: 'Администратор', systemReady: 'СИСТЕМА ГОТОВА', refresh: 'Обновить',
};
export default messages;
