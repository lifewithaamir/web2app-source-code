import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { getTheme } from '@/constants/themes';
import appConfig from '../config';

type BrandSplashOverlayProps = {
  visible: boolean;
  onHidden: () => void;
};

function getStatusBarStyle(color: string): 'dark-content' | 'light-content' {
  const match = /^#?([0-9a-f]{6})$/i.exec(color);
  if (!match) return 'dark-content';

  const hex = match[1];
  const channels = [0, 2, 4].map((offset) =>
    Number.parseInt(hex.slice(offset, offset + 2), 16) / 255,
  );
  const luminance =
    0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];

  return luminance > 0.55 ? 'dark-content' : 'light-content';
}

export default function BrandSplashOverlay({
  visible,
  onHidden,
}: BrandSplashOverlayProps) {
  const theme = getTheme(appConfig.themeSettings.defaultTheme);
  const useNativeDriver = Platform.OS !== 'web';
  const [logoFailed, setLogoFailed] = useState(false);
  const overlayOpacity = useRef(new Animated.Value(1)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.84)).current;
  const brandOpacity = useRef(new Animated.Value(0)).current;
  const brandOffset = useRef(new Animated.Value(10)).current;
  const haloProgress = useRef(new Animated.Value(0)).current;
  const lineProgress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) {
      const fadeOut = Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: 280,
        useNativeDriver,
      });
      fadeOut.start(({ finished }) => {
        if (finished) onHidden();
      });
      return () => fadeOut.stop();
    }

    overlayOpacity.setValue(1);
    logoOpacity.setValue(0);
    logoScale.setValue(0.84);
    brandOpacity.setValue(0);
    brandOffset.setValue(10);

    const entrance = Animated.parallel([
      Animated.parallel([
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: 420,
          useNativeDriver,
        }),
        Animated.spring(logoScale, {
          toValue: 1,
          damping: 13,
          stiffness: 150,
          mass: 0.8,
          useNativeDriver,
        }),
      ]),
      Animated.sequence([
        Animated.delay(100),
        Animated.parallel([
          Animated.timing(brandOpacity, {
            toValue: 1,
            duration: 360,
          useNativeDriver,
          }),
          Animated.timing(brandOffset, {
            toValue: 0,
            duration: 360,
          useNativeDriver,
          }),
        ]),
      ]),
    ]);
    const haloLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(haloProgress, {
          toValue: 1,
          duration: 1000,
          useNativeDriver,
        }),
        Animated.timing(haloProgress, {
          toValue: 0,
          duration: 1000,
          useNativeDriver,
        }),
      ]),
    );
    const lineLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(lineProgress, {
          toValue: 1,
          duration: 850,
          useNativeDriver,
        }),
        Animated.timing(lineProgress, {
          toValue: 0,
          duration: 850,
          useNativeDriver,
        }),
      ]),
    );

    entrance.start();
    haloLoop.start();
    lineLoop.start();

    return () => {
      entrance.stop();
      haloLoop.stop();
      lineLoop.stop();
    };
  }, [
    visible,
    onHidden,
    overlayOpacity,
    logoOpacity,
    logoScale,
    brandOpacity,
    brandOffset,
    haloProgress,
    lineProgress,
  ]);

  const logoSource =
    appConfig.logo && !logoFailed
      ? { uri: appConfig.logo }
      : require('../assets/images/icon.png');
  const haloScale = haloProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.92, 1.12],
  });
  const haloOpacity = haloProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.34, 0.08],
  });
  const lineScale = lineProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.18, 1],
  });

  return (
    <Animated.View
      style={[
        styles.root,
        { backgroundColor: theme.bg, opacity: overlayOpacity },
      ]}
      accessibilityLabel={`Loading ${appConfig.appName}`}
      accessibilityRole="progressbar"
    >
      <StatusBar
        barStyle={getStatusBarStyle(theme.bg)}
        backgroundColor={theme.bg}
      />
      <View style={styles.content}>
        <View style={styles.logoStage}>
          <Animated.View
            style={[
              styles.halo,
              {
                borderColor: theme.accent,
                opacity: haloOpacity,
                transform: [{ scale: haloScale }],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.logoFrame,
              {
                backgroundColor: theme.bg,
                borderColor: theme.accent,
                opacity: logoOpacity,
                transform: [{ scale: logoScale }],
              },
            ]}
          >
            <Image
              source={logoSource}
              style={styles.logo}
              resizeMode="contain"
              accessibilityLabel={`${appConfig.appName} logo`}
              onError={() => setLogoFailed(true)}
            />
          </Animated.View>
        </View>

        <Animated.View
          style={[
            styles.brandText,
            {
              opacity: brandOpacity,
              transform: [{ translateY: brandOffset }],
            },
          ]}
        >
          <Text
            style={[
              styles.brandName,
              {
                color: theme.text,
                writingDirection:
                  appConfig.languageDirection === 'rtl' ? 'rtl' : 'ltr',
              },
            ]}
            numberOfLines={2}
            adjustsFontSizeToFit
          >
            {appConfig.appName}
          </Text>
          <Text style={[styles.tagline, { color: theme.subtext ?? theme.text }]}>
            {appConfig.themeSettings.splashTagline}
          </Text>
        </Animated.View>

        <View
          style={[
            styles.progressTrack,
            {
              backgroundColor: theme.bg,
              borderColor: theme.accent,
            },
          ]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Animated.View
            style={[
              styles.progressFill,
              {
                backgroundColor: theme.accent,
                transform: [{ scaleX: lineScale }],
              },
            ]}
          />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
    elevation: 20,
  },
  content: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 30,
  },
  logoStage: {
    width: 164,
    height: 164,
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    borderWidth: 1.5,
  },
  logoFrame: {
    width: 112,
    height: 112,
    padding: 7,
    borderRadius: 32,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 7,
  },
  logo: {
    width: 96,
    height: 96,
    borderRadius: 25,
  },
  brandText: {
    alignItems: 'center',
    marginTop: 18,
  },
  brandName: {
    maxWidth: 300,
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  tagline: {
    marginTop: 7,
    fontSize: 13,
    letterSpacing: 0.35,
    textAlign: 'center',
  },
  progressTrack: {
    width: 86,
    height: 5,
    marginTop: 28,
    borderRadius: 3,
    borderWidth: 1,
    overflow: 'hidden',
  },
  progressFill: {
    width: '100%',
    height: 3,
    borderRadius: 2,
  },
});
