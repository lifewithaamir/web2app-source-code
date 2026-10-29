import type { MessageKey } from '../messages';

const messages: Partial<Record<MessageKey, string>> = {
  websiteLanguage: '웹사이트 언어', howItWorks: '이용 방법', checkBuild: '빌드 상태 확인', startBuild: '빌드 시작',
  home: '홈', makeMyApp: '내 앱 만들기', iHavePin: 'PIN이 있어요', explore: '둘러보기', support: '지원',
  footerTagline: '웹 비즈니스를 위한 실용적인 앱.', allRightsReserved: '모든 권리 보유.', backToHome: '홈으로 돌아가기',
  heroEyebrow: '내 웹사이트를 Android 앱으로', heroTitle: '웹사이트를', heroTitleEmphasis: 'Android 앱으로 바꾸세요.',
  heroDescription: '웹사이트 주소를 입력하고 앱 이름과 테마를 선택한 다음 Android APK를 신청하세요. 계정이나 이메일은 필요하지 않습니다. PIN을 저장해 빌드 상태를 확인하고 완료 후 앱을 다운로드하세요.',
  typicalBuild: 'APK 빌드는 보통 약', buildMinutes: '분이 걸립니다. 예상 시간이며 보장되지 않습니다. 대기열과 빌드 시간은 달라질 수 있으니 PIN을 저장하고 나중에 확인하세요.',
  noAccountNeeded: '계정 불필요', sixDigitPin: '6자리 빌드 PIN', websiteStaysYours: '웹사이트는 그대로 유지됩니다',
  processHeading: '세 단계.', processHeadingEmphasis: '이제 앱이 준비됩니다.', startWithWebsite: '웹사이트에서 시작',
  prepareApp: '앱을 준비해 드립니다', installAndShare: '설치하고 공유하기', pinIsYourKey: 'PIN이 접속 키입니다.',
  pinSecurityCopy: '계정이나 이메일 주소를 요청하지 않습니다. 빌드로 돌아올 수 있도록 PIN을 안전한 곳에 보관하세요.',
  createHeading: '나만의 앱을', createHeadingEmphasis: '만들어 보세요.', createIntro: '이미 운영 중인 웹사이트로 시작하세요. 계정이나 이메일 없이 필요한 정보만 입력하면 됩니다.',
  appDetails: '앱 정보', appName: '앱 이름', websiteAddress: '웹사이트 주소', chooseTheme: '앱 테마 선택', themePreview: '테마 미리보기', themePreviewHint: '선택한 테마가 앱 화면, 아이콘, 시작 화면에서 어떻게 보이는지 확인하세요.', logoRatio: '로고 비율',
  appLogo: '앱 로고', optional: '선택 사항', languages: '언어', chooseAppLanguages: '앱에서 지원할 언어 선택',
  chooseDefaultLanguage: '앱 기본 언어 선택', lastCheck: '마지막 확인', captchaPrompt: '표시된 4자리 문자를 입력하세요',
  requestMyApp: '앱 만들기 요청', sendingRequest: '요청을 보내는 중…', requestReceived: '요청 접수 완료', buildHasPin: '빌드 PIN이 발급되었습니다.',
  savePinCopy: '이 6자리 PIN을 저장하세요. 계정 없이 보안 확인과 함께 입력하면 빌드로 돌아올 수 있습니다.',
  whereIsApp: '앱 진행 상황', enterPinCopy: '빌드를 요청할 때 받은 PIN을 입력하세요.',
  openBuild: '빌드 열기', viewBuildStatus: '빌드 상태 보기', requestStep: '요청 접수', building: '빌드 중',
  ready: '준비 완료', queued: '대기 중', failed: '실패', downloadReady: '앱을 다운로드할 수 있습니다', downloadStarted: '브라우저에서 다운로드가 시작되었습니다. 다운로드 패널에서 진행 상황을 확인하세요.',
  unlockDownload: '최종 APK 다운로드 잠금 해제', appBeingPrepared: '앱을 준비하고 있습니다', paymentInstructions: '결제 안내',
  checkAnotherPin: '다른 PIN 확인', tryAgain: '다시 시도', adminOverview: '개요', adminRequests: '앱 요청',
  adminLogs: '로그', adminSettings: '설정', adminSiteOffers: '사이트 설정 및 혜택', adminGoogleAds: 'Google Ads',
  signOut: '로그아웃', administrator: '관리자', systemReady: '시스템 준비 완료', refresh: '새로고침',
};
export default messages;
