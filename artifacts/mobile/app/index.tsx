import { useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { loadConfig } from '@/constants/storage';
import appConfig from '../config';

/**
 * Entry-point router. Checks AsyncStorage once, then navigates.
 * Shows a brief dark splash while loading.
 */
export default function IndexScreen() {
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const config = await loadConfig();
      if (cancelled) return;
      if (!config) {
        // First run — show setup
        router.replace('/setup' as any);
      } else {
        // Already configured — go to the branded splash, then the viewer.
        router.replace('/custom-splash' as any);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return (
    <View style={styles.root}>
      <ActivityIndicator size="large" color={appConfig.primaryColor} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
