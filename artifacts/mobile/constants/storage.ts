import * as SecureStore from 'expo-secure-store';

// SecureStore uses Android Keystore-backed encrypted SharedPreferences on
// Android and the iOS Keychain on iOS. Keeping one JSON record also makes the
// locked configuration atomic: it can never be partially saved.
const CONFIG_KEY = 'web2app_locked_config';

export interface AppConfig {
  url: string;
  brand: string;
  logo: string | null;
  theme: string;
  language: string;
  locked: boolean;
}

/** Returns null if the app has never been locked (first-run). */
export async function loadConfig(): Promise<AppConfig | null> {
  try {
    const raw = await SecureStore.getItemAsync(CONFIG_KEY);
    if (!raw) return null;
    const config = JSON.parse(raw) as AppConfig;
    return config.locked ? config : null;
  } catch {
    return null;
  }
}

/** Saves config and permanently locks the app. */
export async function saveAndLockConfig(config: Omit<AppConfig, 'locked'>) {
  const lockedConfig: AppConfig = {
    ...config,
    locked: true,
  };
  await SecureStore.setItemAsync(CONFIG_KEY, JSON.stringify(lockedConfig));
}
