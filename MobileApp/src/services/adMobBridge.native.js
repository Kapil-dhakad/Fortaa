import { Platform, NativeModules, TurboModuleRegistry } from 'react-native';

let cachedSdk = null;
let initializedPromise = null;

/**
 * Safely detects whether Google Mobile Ads native binary is linked in this build.
 * Returns false in Expo Go (preventing TurboModuleRegistry.getEnforcing crash) and true in EAS / Dev Builds.
 */
export function isAdMobNativeAvailable() {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
    return false;
  }
  try {
    const turboMod =
      typeof TurboModuleRegistry?.get === 'function'
        ? TurboModuleRegistry.get('RNGoogleMobileAdsModule')
        : null;
    return Boolean(turboMod || NativeModules?.RNGoogleMobileAdsModule);
  } catch {
    return false;
  }
}

export function getGoogleMobileAdsSdk() {
  if (!isAdMobNativeAvailable()) return null;
  if (cachedSdk) return cachedSdk;

  try {
    cachedSdk = require('react-native-google-mobile-ads');
    return cachedSdk;
  } catch (err) {
    console.warn('[AdMob Bridge] Could not load react-native-google-mobile-ads:', err?.message);
    return null;
  }
}

export async function initializeAdMobSdk() {
  const sdk = getGoogleMobileAdsSdk();
  if (!sdk || !sdk.MobileAds) return false;

  if (!initializedPromise) {
    initializedPromise = (async () => {
      try {
        if (sdk.AdsConsent?.requestInfoUpdate) {
          await sdk.AdsConsent.requestInfoUpdate().catch(() => {});
        }
        await sdk.MobileAds().initialize();
        return true;
      } catch (err) {
        console.warn('[AdMob Bridge] Initialization warning:', err?.message);
        return false;
      }
    })();
  }
  return initializedPromise;
}

/**
 * Resolves either Official Google TestIds (during testMode or missing production unit IDs)
 * or Admin-configured Production AdMob Unit IDs.
 */
export function resolveAdMobUnitId({ format = 'native', placement = 'feed', config = null }) {
  const sdk = getGoogleMobileAdsSdk();
  if (!sdk?.TestIds) return null;

  const isTest = config?.testMode !== false;
  if (isTest) {
    if (format === 'interstitial') return sdk.TestIds.INTERSTITIAL;
    if (format === 'banner') return sdk.TestIds.BANNER;
    return sdk.TestIds.NATIVE;
  }

  const isIos = Platform.OS === 'ios';
  let liveUnitId = '';

  if (format === 'interstitial') {
    liveUnitId = isIos
      ? config?.admobIosInterstitialUnitId
      : config?.admobAndroidInterstitialUnitId;
    return liveUnitId || sdk.TestIds.INTERSTITIAL;
  }

  if (placement === 'story') {
    liveUnitId = isIos ? config?.admobIosStoryUnitId : config?.admobAndroidStoryUnitId;
  } else {
    liveUnitId = isIos ? config?.admobIosFeedUnitId : config?.admobAndroidFeedUnitId;
  }

  if (liveUnitId) return liveUnitId;
  return format === 'banner' ? sdk.TestIds.BANNER : sdk.TestIds.NATIVE;
}
