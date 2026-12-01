import Purchases, { LOG_LEVEL, STOREKIT_VERSION } from 'react-native-purchases';
import { Platform } from 'react-native';

export const REVENUECAT_API_KEYS = {
  // Chaves públicas dos SDKs; podem ser incluídas no aplicativo distribuído.
  apple: process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY?.trim() || 'appl_UzqLynGzJFsrevqDWCzknDtLxtB',
  google: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY?.trim() || 'goog_oLicaPNhWwAkxAlgAWizYLvhOgm',
};

let configuredPlatform: 'ios' | 'android' | null = null;

export const configurePurchases = async (): Promise<boolean> => {
  if (Platform.OS === 'web') return false;

  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  if (configuredPlatform === platform) return true;

  const apiKey = platform === 'ios'
    ? REVENUECAT_API_KEYS.apple
    : REVENUECAT_API_KEYS.google;

  if (!apiKey) {
    console.warn(`RevenueCat não configurado para ${platform}: chave pública ausente.`);
    return false;
  }

  Purchases.setLogLevel(__DEV__ ? LOG_LEVEL.DEBUG : LOG_LEVEL.INFO);
  Purchases.configure({ apiKey, ...(platform === 'ios' ? { storeKitVersion: STOREKIT_VERSION.STOREKIT_2 } : {}) });
  configuredPlatform = platform;

  return true;
};
