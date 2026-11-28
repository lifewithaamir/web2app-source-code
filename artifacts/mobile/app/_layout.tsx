import React, { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nManager, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { reloadAppAsync } from 'expo';
import appConfig from '../config';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';

void SplashScreen.preventAutoHideAsync().catch((error) => {
  console.warn('Could not keep the startup screen visible while fonts load.', error);
});

const queryClient = new QueryClient();
const isNativePlatform = Platform.OS !== 'web';
const appUsesRTL = appConfig.languageDirection === 'rtl';
const directionReloadRequired =
  isNativePlatform && I18nManager.isRTL !== appUsesRTL;

if (isNativePlatform) {
  I18nManager.allowRTL(true);
  I18nManager.forceRTL(appUsesRTL);
}

function RootLayoutNav() {
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="custom-splash" options={{ animation: 'fade' }} />
      <Stack.Screen name="viewer" options={{ animation: 'fade' }} />
      {/* Keep (tabs) registered so Expo Router doesn't error on discovery */}
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [directionReloadFailed, setDirectionReloadFailed] = React.useState(false);
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync().catch((error) => {
        console.warn('Could not hide the startup screen.', error);
      });
    }
  }, [fontsLoaded, fontError]);

  useEffect(() => {
    if (!directionReloadRequired) return;

    let mounted = true;
    void reloadAppAsync().catch((error) => {
      console.warn('Could not restart the app to apply its text direction.', error);
      if (mounted) setDirectionReloadFailed(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  if (!fontsLoaded && !fontError) return null;
  if (directionReloadRequired && !directionReloadFailed) return null;

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <GestureHandlerRootView style={{ flex: 1 }}>
            <RootLayoutNav />
          </GestureHandlerRootView>
        </QueryClientProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
