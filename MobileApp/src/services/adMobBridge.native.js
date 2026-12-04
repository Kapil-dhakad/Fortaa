// Native bridge for Feed & Story Ads in MobileApp.
// Safely stays in Sponsored-card fallback mode until real Google AdMob App IDs & native config are enabled.

export function isAdMobNativeAvailable() {
  return false;
}

export function getGoogleMobileAdsSdk() {
  return null;
}

export async function initializeAdMobSdk() {
  return false;
}

export function resolveAdMobUnitId() {
  return null;
}
