import { useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import appConfig from '../config';

/**
 * Entry-point router. Checks AsyncStorage once, then navigates.
 * Shows a brief dark splash while loading.
 */
export default function IndexScreen() {
  useEffect(() => {
    let cancelled = false;
    router.replace('/custom-splash' as any);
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
