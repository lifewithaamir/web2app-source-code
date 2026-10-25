import { useEffect, useRef } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  Animated,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { getTheme } from '@/constants/themes';
import appConfig from '../config';

export default function CustomSplashScreen() {
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.85)).current;

  useEffect(() => {
    // Fade in logo
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 6, tension: 80, useNativeDriver: true }),
    ]).start();

    // After 2 seconds, decide where to go
    const timer = setTimeout(async () => {
      router.replace('/viewer' as any);
    }, 2000);

    return () => clearTimeout(timer);
  }, []);

  return <SplashContent opacity={opacity} scale={scale} />;
}

function SplashContent({
  opacity,
  scale,
}: {
  opacity: Animated.Value;
  scale: Animated.Value;
}) {
  const theme = getTheme(appConfig.themeSettings.defaultTheme);
  const brand = appConfig.appName;
  const logo = appConfig.logo;

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <StatusBar barStyle="light-content" backgroundColor={theme.bg} />
      <View style={[styles.accentBar, { backgroundColor: theme.accent }]} />

      <Animated.View style={[styles.content, { opacity, transform: [{ scale }] }]}>
        {logo ? (
          <Image
            source={{ uri: logo }}
            style={[styles.logo, { borderColor: theme.accent }]}
            resizeMode="contain"
          />
        ) : (
          <Image
            source={require('../assets/images/icon.png')}
            style={[styles.logo, { borderColor: theme.accent }]}
            resizeMode="contain"
            accessibilityLabel="WebToApp Cloud logo"
          />
        )}
        <Text
          style={[
            styles.brandName,
            {
              color: theme.text,
              writingDirection:
                appConfig.languageDirection === 'rtl' ? 'rtl' : 'ltr',
            },
          ]}
        >
          {brand}
        </Text>
        <Text style={[styles.tagline, { color: theme.subtext ?? '#94a3b8' }]}>
          {appConfig.themeSettings.splashTagline}
        </Text>
        <ActivityIndicator
          size="small"
          color={theme.accent}
          style={styles.loader}
          accessibilityLabel="Loading"
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root:            { flex: 1, alignItems: 'center', justifyContent: 'center' },
  accentBar:       { position: 'absolute', top: 0, left: 0, right: 0, height: 4 },
  content:         { alignItems: 'center', gap: 16 },
  logo:            { width: 120, height: 120, borderRadius: 28, borderWidth: 3 },
  brandName:       { fontSize: 34, fontWeight: '800', letterSpacing: -1, textAlign: 'center' },
  tagline:         { fontSize: 14, letterSpacing: 0.4 },
  loader:          { marginTop: 8 },
});
