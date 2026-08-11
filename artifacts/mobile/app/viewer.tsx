import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  BackHandler,
  Platform,
} from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { loadConfig, type AppConfig } from '@/constants/storage';
import { getTheme } from '@/constants/themes';
// react-native-webview 14 ships platform-specific declarations that TypeScript
// can resolve as `never` under Expo Router's web/native compiler. The runtime
// component is the normal typed native WebView on Android and iOS.
const NativeWebView = WebView as unknown as React.ComponentType<any>;

export default function ViewerScreen() {
  const insets = useSafeAreaInsets();
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const webviewRef = useRef<any>(null);

  useEffect(() => {
    (async () => {
      const cfg = await loadConfig();
      if (!cfg) { router.replace('/setup' as any); return; }
      setConfig(cfg);
    })();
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

  if (!config) return null;

  const theme = getTheme(config.theme);
  const HEADER_H = 52 + insets.top;

  const onNavState = (state: WebViewNavigation) => {
    setCanGoBack(state.canGoBack);
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor={theme.bg} />

      {/* App Chrome Header */}
      <View style={[styles.header, { backgroundColor: theme.bg, height: HEADER_H, paddingTop: insets.top }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.replace('/custom-splash' as any)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Feather name="chevron-left" size={26} color={theme.accent} />
        </TouchableOpacity>
        <View style={styles.headerMid}>
          <Text style={[styles.headerBrand, { color: theme.text }]} numberOfLines={1}>
            {config.brand}
          </Text>
          <Text style={[styles.headerUrl, { color: theme.subtext ?? '#94a3b8' }]} numberOfLines={1}>
            {config.url.replace(/^https?:\/\//, '')}
          </Text>
        </View>
        <View style={[styles.headerDot, { backgroundColor: theme.accent }]} />
      </View>

      {/* Divider */}
      <View style={[styles.divider, { backgroundColor: theme.accent + '44' }]} />

      {/* WebView */}
      <NativeWebView
        ref={webviewRef}
        source={{ uri: config.url }}
        style={styles.webview}
        javaScriptEnabled
        domStorageEnabled
        startInLoadingState
        mixedContentMode="always"
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        allowsFullscreenVideo
        onNavigationStateChange={onNavState}
        renderLoading={() => (
          <View style={[styles.loadingOverlay, { backgroundColor: theme.bg }]}>
            <View style={[styles.loadingBar, { backgroundColor: theme.accent }]} />
          </View>
        )}
      />

    </View>
  );
}

const styles = StyleSheet.create({
  root:           { flex: 1, backgroundColor: '#0f172a' },
  header:         { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 8 },
  backBtn:        { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  headerMid:      { flex: 1 },
  headerBrand:    { fontSize: 15, fontWeight: '700' },
  headerUrl:      { fontSize: 11, marginTop: 1 },
  headerDot:      { width: 8, height: 8, borderRadius: 4 },
  divider:        { height: 1 },
  webview:        { flex: 1 },
  loadingOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', paddingTop: 60 },
  loadingBar:     { height: 3, width: 80, borderRadius: 2 },
});
