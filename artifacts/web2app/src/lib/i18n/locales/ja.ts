import type { MessageKey } from '../messages';

const messages: Partial<Record<MessageKey, string>> = {
  websiteLanguage: 'サイトの言語', howItWorks: '使い方', checkBuild: 'ビルド状況を確認', startBuild: 'ビルドを開始',
  home: 'ホーム', makeMyApp: 'アプリを作成', iHavePin: 'PINを持っています', explore: 'メニュー', support: 'サポート',
  footerTagline: 'ウェブ上のビジネスに役立つ実用的なアプリ。', allRightsReserved: '無断転載を禁じます。', backToHome: 'ホームに戻る',
  heroEyebrow: 'ウェブサイトをAndroid向けアプリに', heroTitle: 'ウェブサイトを', heroTitleEmphasis: 'Androidアプリに変換。',
  heroDescription: 'ウェブサイトのURLを入力し、アプリ名とテーマを選んでAndroid APKを申請します。アカウントやメールは不要です。PINを保存して、ビルド状況の確認や完成後のダウンロードにお使いください。',
  typicalBuild: 'APKの作成には通常約', buildMinutes: '分かかります。目安であり、完了を保証するものではありません。待ち時間やビルド時間は変動します。PINを保存して後でご確認ください。',
  noAccountNeeded: 'アカウント不要', sixDigitPin: '6桁のビルドPIN', websiteStaysYours: 'ウェブサイトはそのまま',
  processHeading: '3つのステップ。', processHeadingEmphasis: 'アプリが完成します。', startWithWebsite: 'ウェブサイトから開始',
  prepareApp: 'アプリを準備します', installAndShare: 'インストールして共有', pinIsYourKey: 'PINがアクセスキーです。',
  pinSecurityCopy: 'アカウントやメールアドレスは必要ありません。ビルドに戻るためにPINを安全な場所に保存してください。',
  createHeading: 'あなたのアプリを', createHeadingEmphasis: '作りましょう。', createIntro: '今お使いのウェブサイトから始めましょう。アカウントやメールは不要です。',
  appDetails: 'アプリの詳細', appName: 'アプリ名', websiteAddress: 'ウェブサイトURL', chooseTheme: 'アプリのテーマを選択', themePreview: 'テーマプレビュー', themePreviewHint: '選択したテーマをアプリ画面、アイコン、起動画面で確認できます。', logoRatio: 'ロゴの比率',
  appLogo: 'アプリのロゴ', optional: '任意', languages: '言語', chooseAppLanguages: 'アプリで使う言語を選択',
  chooseDefaultLanguage: 'アプリの既定の言語を選択', lastCheck: '最後の確認', captchaPrompt: '表示された4文字を入力',
  requestMyApp: 'アプリを申請', sendingRequest: '申請を送信中…', requestReceived: '申請を受け付けました', buildHasPin: 'ビルド用PINが発行されました。',
  savePinCopy: 'この6桁のPINを保存してください。安全確認と一緒に入力すると、アカウントなしでビルドを確認できます。',
  whereIsApp: 'アプリの状況', enterPinCopy: '申請時に受け取ったPINを入力してください。',
  openBuild: 'ビルドを開く', viewBuildStatus: 'ビルド状況を見る', requestStep: '申請受付', building: 'ビルド中',
  ready: '準備完了', queued: '待機中', failed: '失敗', downloadReady: 'アプリをダウンロードできます', downloadStarted: 'ブラウザーでダウンロードが始まりました。ダウンロードパネルで進行状況を確認できます。',
  unlockDownload: 'APKのダウンロードを解除', appBeingPrepared: 'アプリを準備中です', paymentInstructions: 'お支払い方法',
  checkAnotherPin: '別のPINを確認', tryAgain: '再試行', adminOverview: '概要', adminRequests: 'アプリ申請',
  adminLogs: 'ログ', adminSettings: '設定', adminSiteOffers: 'サイト設定とオファー', adminGoogleAds: 'Google Ads',
  signOut: 'ログアウト', administrator: '管理者', systemReady: 'システム稼働中', refresh: '更新',
};
export default messages;
