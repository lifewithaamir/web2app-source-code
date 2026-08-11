import { useEffect, useRef, useState } from 'react';
import { View, Text, Image, StyleSheet, Animated, StatusBar } from 'react-native';
import { router } from 'expo-router';
import { loadConfig } from '@/constants/storage';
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
      const config = await loadConfig();
      if (!config) {
        router.replace('/setup' as any);
        return;
      }
      router.replace('/viewer' as any);
    }, 2000);

    return () => clearTimeout(timer);
  }, []);

  return <SplashContent opacity={opacity} scale={scale} />;
}

// Inner component reads config synchronously from storage on mount for display
function SplashContent({
  opacity,
  scale,
}: {
  opacity: Animated.Value;
  scale: Animated.Value;
}) {
  const [config, setConfig] = useState<any>(null);

  useEffect(() => {
    loadConfig().then(setConfig);
  }, []);

  const theme = config ? getTheme(config.theme) : getTheme('dark-luxury');
  const brand = config?.brand ?? appConfig.appName;
  const logo = config?.logo ?? null;

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <StatusBar barStyle="light-content" backgroundColor={theme.bg} />
      <View style={[styles.accentBar, { backgroundColor: theme.accent }]} />

      <Animated.View style={[styles.content, { opacity, transform: [{ scale }] }]}>
        {logo ? (
          <Image
            source={{ uri: logo }}
            style={[styles.logo, { borderColor: theme.accent }]}
            resizeMode="cover"
          />
        ) : (
          <View style={[styles.logoPlaceholder, { borderColor: theme.accent, backgroundColor: theme.accent + '22' }]}>
            <Text style={[styles.logoMark, { color: theme.accent }]}>W</Text>
          </View>
        )}
        <Text style={[styles.brandName, { color: theme.text }]}>{brand}</Text>
        <Text style={[styles.tagline, { color: theme.subtext ?? '#94a3b8' }]}>
          {appConfig.themeSettings.splashTagline}
        </Text>
        <View style={[styles.accentDot, { backgroundColor: theme.accent }]} />
      </Animated.View>

      <Text style={[styles.devCredit, { color: theme.subtext ?? '#475569' }]}>
        Developed by CH Aamir Habib
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root:            { flex: 1, alignItems: 'center', justifyContent: 'center' },
  accentBar:       { position: 'absolute', top: 0, left: 0, right: 0, height: 4 },
  content:         { alignItems: 'center', gap: 16 },
  logo:            { width: 120, height: 120, borderRadius: 28, borderWidth: 3 },
  logoPlaceholder: { width: 120, height: 120, borderRadius: 28, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  logoMark:        { fontSize: 48, fontWeight: '800' },
  brandName:       { fontSize: 34, fontWeight: '800', letterSpacing: -1, textAlign: 'center' },
  tagline:         { fontSize: 14, letterSpacing: 0.4 },
  accentDot:       { width: 8, height: 8, borderRadius: 4, marginTop: 8 },
  devCredit:       { position: 'absolute', bottom: 40, fontSize: 12 },
});
