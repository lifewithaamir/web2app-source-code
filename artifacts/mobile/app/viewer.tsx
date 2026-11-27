import React, { useCallback, useState, useEffect, useRef } from 'react';
import {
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
  if (window.__webToAppCloudPwaPolicyInstalled) {
    true;
    return;
  }
  window.__webToAppCloudPwaPolicyInstalled = true;
  // Website owners can use this signal to hide only their own PWA install UI.
  // The native wrapper does not hide or rewrite other website controls.
  window.__WEBTOAPPCLOUD_NATIVE_APP__ = true;
  window.__WEBTOAPPCLOUD_DISABLE_PWA_INSTALL_PROMPT__ = true;

  window.addEventListener('beforeinstallprompt', function (event) {
    if (!event || typeof event.preventDefault !== 'function') return;
    event.preventDefault();
    if (typeof event.stopImmediatePropagation === 'function') {
      event.stopImmediatePropagation();
    }
  }, true);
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

  var lastBackToTopState = null;
  var lastPullToRefreshState = null;
  var lastScrollState = null;

  function isVisible(element) {
    var style = window.getComputedStyle(element);
    var rect = element.getBoundingClientRect();
    return style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      Number(style.opacity || 1) > 0.01 &&
      rect.width > 0 &&
      rect.height > 0;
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
    var backToTop = hasBackToTopControl();
    var pullToRefresh = hasPullToRefreshControl();
    var scrollY = window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
    var canScroll = document.documentElement.scrollHeight > window.innerHeight + 24;

    if (backToTop !== lastBackToTopState) {
      lastBackToTopState = backToTop;
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'web2app-back-to-top',
        available: backToTop
      }));
    }

    if (pullToRefresh !== lastPullToRefreshState) {
      lastPullToRefreshState = pullToRefresh;
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'web2app-pull-to-refresh',
        available: pullToRefresh
      }));
    }

    var scrollState = String(Math.round(scrollY)) + ':' + String(canScroll);
    if (scrollState !== lastScrollState) {
      lastScrollState = scrollState;
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'web2app-scroll',
        y: scrollY,
        canScroll: canScroll
      }));
    }
  }

  window.addEventListener('scroll', report, { passive: true });
  window.addEventListener('resize', report);
  new MutationObserver(report).observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['id', 'class', 'style', 'aria-label', 'title', 'href', 'data-testid', 'data-pull-to-refresh', 'data-webtoapp-pull-to-refresh']
  });
  window.setTimeout(report, 0);
  window.setTimeout(report, 600);
  window.setTimeout(report, 1500);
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
  const hideStartupSplash = useCallback(() => {
    setShowStartupSplash(false);
  }, []);

  // Android hardware back → WebView back if possible
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack) {
        webviewRef.current?.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [canGoBack]);

  const theme = getTheme(appConfig.themeSettings.defaultTheme);

  const onNavState = (state: WebViewNavigation) => {
    setCanGoBack(state.canGoBack);
  };

  const onRefresh = () => {
    setRefreshing(true);
    webviewRef.current?.reload();
  };

  const onLoadEnd = () => {
    setRefreshing(false);
    if (startupPageReady) return;
    if (initialLoadTimerRef.current) clearTimeout(initialLoadTimerRef.current);
    const loadCycle = initialLoadCycleRef.current;
    initialLoadTimerRef.current = setTimeout(() => {
      if (loadCycle === initialLoadCycleRef.current) setStartupPageReady(true);
      initialLoadTimerRef.current = null;
    }, 650);
  };

  const onLoadFailure = (event?: { nativeEvent?: { isForMainFrame?: boolean } }) => {
    if (event?.nativeEvent?.isForMainFrame === false) return;
    if (initialLoadTimerRef.current) clearTimeout(initialLoadTimerRef.current);
    initialLoadTimerRef.current = null;
    setRefreshing(false);
    setStartupPageReady(true);
  };

  const onLoadStart = () => {
    if (!startupPageReady) {
      initialLoadCycleRef.current += 1;
      if (initialLoadTimerRef.current) clearTimeout(initialLoadTimerRef.current);
      initialLoadTimerRef.current = null;
    }
    setWebsiteHasBackToTop(false);
    setPageCanScroll(false);
    setScrollY(0);
  };

  useEffect(
    () => () => {
      if (initialLoadTimerRef.current) clearTimeout(initialLoadTimerRef.current);
    },
    [],
  );

  const onWebViewMessage = (event: { nativeEvent: { data: string } }) => {
    try {
      const message = JSON.parse(event.nativeEvent.data);
      if (message.type === 'web2app-back-to-top') {
        setWebsiteHasBackToTop(Boolean(message.available));
      }
      if (message.type === 'web2app-pull-to-refresh') {
        setWebsiteHasPullToRefresh(Boolean(message.available));
      }
      if (message.type === 'web2app-scroll') {
        setScrollY(Number(message.y) || 0);
        setPageCanScroll(Boolean(message.canScroll));
      }
    } catch {
      // Ignore messages sent by the website that are not JSON bridge events.
    }
  };

  const scrollToTop = () => {
    webviewRef.current?.injectJavaScript(
      'window.scrollTo({ top: 0, behavior: "smooth" }); true;',
    );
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
