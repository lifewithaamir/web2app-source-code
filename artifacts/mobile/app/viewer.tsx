import React, { useCallback, useState, useEffect, useRef } from 'react';
import {
  AppState,
  RefreshControl,
  ScrollView,
  View,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  BackHandler,
  Platform,
} from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { getTheme } from '@/constants/themes';
import BrandSplashOverlay from '@/components/BrandSplashOverlay';
import appConfig from '../config';
// react-native-webview 14 ships platform-specific declarations that TypeScript
// can resolve as `never` under Expo Router's web/native compiler. The runtime
// component is the normal typed native WebView on Android and iOS.
const NativeWebView = WebView as unknown as React.ComponentType<any>;

const nativeAppPwaPolicy = `
(function () {
  if (window.__webToAppCloudPwaPolicyInstalled) return;
  window.__webToAppCloudPwaPolicyInstalled = true;
  window.__WEBTOAPPCLOUD_NATIVE_APP__ = true;
  window.__WEBTOAPPCLOUD_DISABLE_PWA_INSTALL_PROMPT__ = true;
  var active = true;
  function suppressInstall(event) {
    if (!active || !event) return;
    try { if (typeof event.preventDefault === 'function') event.preventDefault(); } catch (_) {}
    try { if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation(); } catch (_) {}
  }
  function cleanup() {
    if (!active) return;
    active = false;
    window.removeEventListener('beforeinstallprompt', suppressInstall, true);
    window.removeEventListener('pagehide', cleanup);
  }
  window.addEventListener('beforeinstallprompt', suppressInstall, true);
  window.addEventListener('pagehide', cleanup, { once: true });
})();
true;
`;

const webPageBridge = `
${nativeAppPwaPolicy}
(function () {
  if (window.__web2appBridgeInstalled) {
    true;
    return;
  }
  window.__web2appBridgeInstalled = true;

  var active = true;
  var disposed = false;
  var observer = null;
  var timers = [];
  var lastBackToTopState = null;
  var lastPullToRefreshState = null;
  var lastScrollState = null;

  function sendMessage(message) {
    if (!active) return false;
    try {
      var bridge = window.ReactNativeWebView;
      if (!bridge || typeof bridge.postMessage !== 'function') return false;
      bridge.postMessage(JSON.stringify(message));
      return true;
    } catch (_) {
      return false;
    }
  }

  function isVisible(element) {
    if (!element || !element.isConnected) return false;
    try {
      var style = window.getComputedStyle(element);
      var rect = element.getBoundingClientRect();
      return style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        Number(style.opacity || 1) > 0.01 &&
        rect.width > 0 &&
        rect.height > 0;
    } catch (_) {
      return false;
    }
  }

  function hasBackToTopControl() {
    var elements = document.querySelectorAll('a, button, [role="button"], input[type="button"], input[type="submit"]');
    var pattern = /(back[\\s_-]*to[\\s_-]*top|scroll[\\s_-]*to[\\s_-]*top|go[\\s_-]*to[\\s_-]*top|page[\\s_-]*top|to[\\s_-]*top)/i;

    for (var i = 0; i < elements.length; i += 1) {
      var element = elements[i];
      if (!isVisible(element)) continue;

      var label = [
        element.id,
        element.className,
        element.getAttribute('aria-label'),
        element.getAttribute('title'),
        element.getAttribute('data-testid'),
        element.getAttribute('href'),
        element.textContent
      ].join(' ');

      if (pattern.test(label) || /(^|[#/])top([/?#]|$)/i.test(element.getAttribute('href') || '')) {
        return true;
      }

      var inlineHandler = element.getAttribute('onclick') || '';
      if (/scroll(To|By)|scrollTop/i.test(inlineHandler) && /top|0/i.test(inlineHandler)) {
        return true;
      }
    }
    return false;
  }

  function hasPullToRefreshControl() {
    if (window.__WEBTOAPPCLOUD_WEBSITE_PULL_TO_REFRESH__ === true) return true;
    if (document.querySelector('[data-webtoapp-pull-to-refresh], [data-pull-to-refresh], .pull-to-refresh, .pulltorefresh, .swipe-refresh, .ptr')) {
      return true;
    }
    var elements = document.querySelectorAll('a, button, [role="button"], [aria-label], [title]');
    var pattern = /(pull[\\s_-]*to[\\s_-]*refresh|pull[\\s_-]*down[\\s_-]*(to[\\s_-]*)?refresh|swipe[\\s_-]*down[\\s_-]*(to[\\s_-]*)?(refresh|reload)|refresh[\\s_-]*on[\\s_-]*pull)/i;
    for (var i = 0; i < elements.length; i += 1) {
      var element = elements[i];
      if (!isVisible(element)) continue;
      var label = [
        element.id,
        element.className,
        element.getAttribute('aria-label'),
        element.getAttribute('title'),
        element.getAttribute('data-testid'),
        element.textContent
      ].join(' ');
      if (pattern.test(label)) return true;
    }
    return false;
  }

  function report() {
    if (!active) return;
    var root = document.documentElement;
    if (!root) return;
    try {
      var backToTop = hasBackToTopControl();
      var pullToRefresh = hasPullToRefreshControl();
      var scrollY = window.pageYOffset || root.scrollTop || (document.body && document.body.scrollTop) || 0;
      var canScroll = root.scrollHeight > window.innerHeight + 24;
      if (backToTop !== lastBackToTopState && sendMessage({
        type: 'web2app-back-to-top',
        available: backToTop
      })) lastBackToTopState = backToTop;
      if (pullToRefresh !== lastPullToRefreshState && sendMessage({
        type: 'web2app-pull-to-refresh',
        available: pullToRefresh
      })) lastPullToRefreshState = pullToRefresh;
      var scrollState = String(Math.round(scrollY)) + ':' + String(canScroll);
      if (scrollState !== lastScrollState && sendMessage({
        type: 'web2app-scroll',
        y: scrollY,
        canScroll: canScroll
      })) lastScrollState = scrollState;
    } catch (_) {
      // A site can replace or remove its document while this observer runs.
    }
  }

  function stop() {
    active = false;
    window.removeEventListener('scroll', report);
    window.removeEventListener('resize', report);
    document.removeEventListener('DOMContentLoaded', attach);
    if (observer) {
      try { observer.disconnect(); } catch (_) {}
      observer = null;
    }
    timers.forEach(function (timer) { window.clearTimeout(timer); });
    timers = [];
  }

  function attach() {
    if (!active || disposed || observer) return;
    var root = document.documentElement;
    if (!root) {
      document.addEventListener('DOMContentLoaded', attach, { once: true });
      return;
    }
    window.addEventListener('scroll', report, { passive: true });
    window.addEventListener('resize', report);
    if (typeof MutationObserver === 'function') {
      try {
        observer = new MutationObserver(report);
        observer.observe(root, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['id', 'class', 'style', 'aria-label', 'title', 'href', 'data-testid', 'data-pull-to-refresh', 'data-webtoapp-pull-to-refresh']
        });
      } catch (_) {
        observer = null;
      }
    }
    timers = [0, 600, 1500].map(function (delay) {
      return window.setTimeout(report, delay);
    });
  }

  function pause() {
    if (disposed || !active) return;
    stop();
  }

  function resume() {
    if (disposed || active) return;
    active = true;
    attach();
    report();
  }

  function cleanup() {
    if (disposed) return;
    stop();
    disposed = true;
    window.removeEventListener('pagehide', cleanup);
    window.__web2appBridgePause = null;
    window.__web2appBridgeResume = null;
  }

  window.__web2appBridgePause = pause;
  window.__web2appBridgeResume = resume;
  window.addEventListener('pagehide', cleanup, { once: true });
  attach();
})();
true;
`;

export default function ViewerScreen() {
  const insets = useSafeAreaInsets();
  const [canGoBack, setCanGoBack] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [websiteHasBackToTop, setWebsiteHasBackToTop] = useState(false);
  const [websiteHasPullToRefresh, setWebsiteHasPullToRefresh] = useState(false);
  const [pageCanScroll, setPageCanScroll] = useState(false);
  const [scrollY, setScrollY] = useState(0);
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);
  const [startupPageReady, setStartupPageReady] = useState(false);
  const [showStartupSplash, setShowStartupSplash] = useState(true);
  const webviewRef = useRef<any>(null);
  const initialLoadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialLoadCycleRef = useRef(0);
  const currentUrlRef = useRef<string | null>(null);
  const mountedRef = useRef(false);
  const screenFocusedRef = useRef(false);
  const screenHasBlurredRef = useRef(false);
  const appActiveRef = useRef(
    AppState.currentState !== 'background' && AppState.currentState !== 'inactive',
  );
  const canGoBackRef = useRef(canGoBack);
  const startupPageReadyRef = useRef(startupPageReady);
  canGoBackRef.current = canGoBack;
  startupPageReadyRef.current = startupPageReady;

  const clearInitialLoadTimer = useCallback(() => {
    if (initialLoadTimerRef.current) clearTimeout(initialLoadTimerRef.current);
    initialLoadTimerRef.current = null;
  }, []);

  const isScreenActive = useCallback(
    () => mountedRef.current && screenFocusedRef.current && appActiveRef.current,
    [],
  );

  const controlPageBridge = useCallback((action: 'Pause' | 'Resume') => {
    try {
      webviewRef.current?.injectJavaScript(
        `if (typeof window.__web2appBridge${action} === "function") window.__web2appBridge${action}(); true;`,
      );
    } catch {
      // The native WebView can finish tearing down before navigation cleanup runs.
    }
  }, []);

  const hideStartupSplash = useCallback(() => {
    if (mountedRef.current) setShowStartupSplash(false);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      screenFocusedRef.current = false;
      clearInitialLoadTimer();
    };
  }, [clearInitialLoadTimer]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      appActiveRef.current = nextState !== 'background' && nextState !== 'inactive';
      if (!appActiveRef.current) {
        clearInitialLoadTimer();
        if (mountedRef.current && screenFocusedRef.current) {
          controlPageBridge('Pause');
          setRefreshing(false);
        }
        return;
      }
      if (mountedRef.current && screenFocusedRef.current) {
        controlPageBridge('Resume');
        if (!startupPageReadyRef.current) setStartupPageReady(true);
      }
    });
    return () => subscription.remove();
  }, [clearInitialLoadTimer, controlPageBridge]);

  useFocusEffect(
    useCallback(() => {
      screenFocusedRef.current = true;
      if (screenHasBlurredRef.current) {
        controlPageBridge('Resume');
        if (mountedRef.current && !startupPageReadyRef.current) {
          setStartupPageReady(true);
        }
      }

      const backSubscription = Platform.OS === 'android'
        ? BackHandler.addEventListener('hardwareBackPress', () => {
            if (!isScreenActive() || !canGoBackRef.current) return false;
            try {
              webviewRef.current?.goBack();
              return true;
            } catch {
              return false;
            }
          })
        : null;

      return () => {
        screenFocusedRef.current = false;
        screenHasBlurredRef.current = true;
        clearInitialLoadTimer();
        controlPageBridge('Pause');
        backSubscription?.remove();
      };
    }, [clearInitialLoadTimer, controlPageBridge, isScreenActive]),
  );

  const theme = getTheme(appConfig.themeSettings.defaultTheme);

  const onNavState = (state: WebViewNavigation) => {
    if (!isScreenActive() || !state) return;
    setCanGoBack(state.canGoBack);
  };

  const onRefresh = () => {
    if (!isScreenActive() || !webviewRef.current) {
      if (mountedRef.current) setRefreshing(false);
      return;
    }
    setRefreshing(true);
    try {
      webviewRef.current.reload();
    } catch {
      setRefreshing(false);
    }
  };

  const eventMatchesCurrentUrl = (event?: { nativeEvent?: { url?: string } }) => {
    const eventUrl = event?.nativeEvent?.url;
    return !eventUrl || !currentUrlRef.current || eventUrl === currentUrlRef.current;
  };

  const onLoadEnd = (event?: { nativeEvent?: { url?: string } }) => {
    if (!isScreenActive() || !eventMatchesCurrentUrl(event)) return;
    setRefreshing(false);
    if (startupPageReadyRef.current) return;
    clearInitialLoadTimer();
    const loadCycle = initialLoadCycleRef.current;
    let timer: ReturnType<typeof setTimeout>;
    timer = setTimeout(() => {
      if (initialLoadTimerRef.current !== timer) return;
      initialLoadTimerRef.current = null;
      if (
        loadCycle === initialLoadCycleRef.current &&
        isScreenActive()
      ) {
        setStartupPageReady(true);
      }
    }, 650);
    initialLoadTimerRef.current = timer;
  };

  const onLoadFailure = (event?: { nativeEvent?: { isForMainFrame?: boolean; url?: string } }) => {
    if (!isScreenActive() || !eventMatchesCurrentUrl(event)) return;
    if (event?.nativeEvent?.isForMainFrame === false) return;
    initialLoadCycleRef.current += 1;
    clearInitialLoadTimer();
    setRefreshing(false);
    setStartupPageReady(true);
  };

  const onLoadStart = (event?: { nativeEvent?: { url?: string } }) => {
    if (!isScreenActive()) return;
    currentUrlRef.current = event?.nativeEvent?.url ?? currentUrlRef.current;
    initialLoadCycleRef.current += 1;
    clearInitialLoadTimer();
    setRefreshing(false);
    setWebsiteHasBackToTop(false);
    setWebsiteHasPullToRefresh(false);
    setPageCanScroll(false);
    setScrollY(0);
  };

  const onWebViewMessage = (event: { nativeEvent?: { data?: string } }) => {
    if (!isScreenActive()) return;
    const rawData = event?.nativeEvent?.data;
    if (typeof rawData !== 'string' || rawData.length > 16_384) return;
    try {
      const message = JSON.parse(rawData);
      if (!message || typeof message !== 'object' || Array.isArray(message)) return;
      if (message.type === 'web2app-back-to-top') {
        if (typeof message.available === 'boolean') {
          setWebsiteHasBackToTop(message.available);
        }
      }
      if (message.type === 'web2app-pull-to-refresh') {
        if (typeof message.available === 'boolean') {
          setWebsiteHasPullToRefresh(message.available);
        }
      }
      if (message.type === 'web2app-scroll') {
        const y = Number(message.y);
        if (Number.isFinite(y) && y >= 0 && typeof message.canScroll === 'boolean') {
          setScrollY(Math.min(Math.round(y), 1_000_000));
          setPageCanScroll(message.canScroll);
        }
      }
    } catch {
      // Ignore messages sent by the website that are not JSON bridge events.
    }
  };

  const scrollToTop = () => {
    if (!isScreenActive()) return;
    try {
      webviewRef.current?.injectJavaScript(
        'window.scrollTo({ top: 0, behavior: "smooth" }); true;',
      );
    } catch {
      // The WebView may be navigating or already disposed.
    }
  };

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: theme.bg,
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
        },
      ]}
      onLayout={(event) => {
        if (!mountedRef.current) return;
        const measuredHeight = Math.max(
          1,
          event.nativeEvent.layout.height - insets.top - insets.bottom,
        );
        setViewportHeight((current) =>
          current !== null && Math.abs(current - measuredHeight) < 1
            ? current
            : measuredHeight,
        );
      }}
    >
      <StatusBar barStyle="light-content" backgroundColor={theme.bg} />
      <ScrollView
        style={styles.refreshContainer}
        contentContainerStyle={styles.refreshContent}
        alwaysBounceVertical
        bounces
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        refreshControl={appConfig.enablePullToRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            enabled={!websiteHasPullToRefresh && (Platform.OS !== 'android' || scrollY <= 0)}
            tintColor={theme.accent}
            colors={[theme.accent]}
          />
        ) : undefined}
      >
        {viewportHeight !== null && <NativeWebView
          ref={webviewRef}
          source={{ uri: appConfig.websiteUrl }}
          style={[styles.webview, { height: viewportHeight }]}
          nestedScrollEnabled
          javaScriptEnabled
          domStorageEnabled
          mixedContentMode="always"
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          allowsFullscreenVideo
          injectedJavaScriptBeforeContentLoaded={nativeAppPwaPolicy}
          injectedJavaScript={webPageBridge}
          onNavigationStateChange={onNavState}
          onLoadStart={onLoadStart}
          onLoadEnd={onLoadEnd}
          onError={onLoadFailure}
          onHttpError={onLoadFailure}
          onMessage={onWebViewMessage}
        />}
      </ScrollView>
      {appConfig.enableBackToTop === true &&
        !websiteHasBackToTop &&
        pageCanScroll &&
        scrollY > 160 && (
          <TouchableOpacity
            style={[
              styles.backToTop,
              {
                backgroundColor: theme.accent,
                bottom: insets.bottom + 24,
              },
            ]}
            onPress={scrollToTop}
            accessibilityLabel="Back to top"
            accessibilityRole="button"
            activeOpacity={0.8}
          >
            <Feather name="arrow-up" size={22} color={theme.bg} />
          </TouchableOpacity>
        )}
      {showStartupSplash && (
        <BrandSplashOverlay
          visible={!startupPageReady}
          onHidden={hideStartupSplash}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root:            { flex: 1 },
  refreshContainer:{ flex: 1 },
  refreshContent:  { flexGrow: 1 },
  webview:         { width: '100%' },
  backToTop:       {
    position: 'absolute',
    end: 18,
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
  },
});
