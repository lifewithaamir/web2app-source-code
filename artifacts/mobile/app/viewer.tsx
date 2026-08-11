import React, { useState, useEffect, useRef } from 'react';
import {
  Dimensions,
  RefreshControl,
  ScrollView,
  View,
  StyleSheet,
  StatusBar,
  BackHandler,
  Platform,
} from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getTheme } from '@/constants/themes';
import appConfig from '../config';
// react-native-webview 14 ships platform-specific declarations that TypeScript
// can resolve as `never` under Expo Router's web/native compiler. The runtime
// component is the normal typed native WebView on Android and iOS.
const NativeWebView = WebView as unknown as React.ComponentType<any>;

export default function ViewerScreen() {
  const insets = useSafeAreaInsets();
  const [canGoBack, setCanGoBack] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const webviewRef = useRef<any>(null);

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
  const webViewHeight = Math.max(
    1,
    Dimensions.get('window').height - insets.top - insets.bottom,
  );

  const onNavState = (state: WebViewNavigation) => {
    setCanGoBack(state.canGoBack);
  };

  const onRefresh = () => {
    setRefreshing(true);
    webviewRef.current?.reload();
  };

  const onLoadEnd = () => {
    setRefreshing(false);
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
    >
      <StatusBar barStyle="light-content" backgroundColor={theme.bg} />
      <ScrollView
        style={styles.refreshContainer}
        contentContainerStyle={styles.refreshContent}
        alwaysBounceVertical
        bounces
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.accent}
            colors={[theme.accent]}
          />
        }
      >
        <NativeWebView
          ref={webviewRef}
          source={{ uri: appConfig.websiteUrl }}
          style={[styles.webview, { height: webViewHeight }]}
          javaScriptEnabled
          domStorageEnabled
          startInLoadingState
          mixedContentMode="always"
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          allowsFullscreenVideo
          onNavigationStateChange={onNavState}
          onLoadEnd={onLoadEnd}
          renderLoading={() => (
            <View style={[styles.loadingOverlay, { backgroundColor: theme.bg }]}>
              <View style={[styles.loadingBar, { backgroundColor: theme.accent }]} />
            </View>
          )}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root:            { flex: 1 },
  refreshContainer:{ flex: 1 },
  refreshContent:  { flexGrow: 1 },
  webview:         { width: '100%' },
  loadingOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', paddingTop: 60 },
  loadingBar:     { height: 3, width: 80, borderRadius: 2 },
});
